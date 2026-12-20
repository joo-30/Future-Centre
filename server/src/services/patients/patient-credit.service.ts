import type { PatientCreditTransaction } from '@future/shared';
import mongoose from 'mongoose';
import { ApiError } from '../../lib/api-error.js';
import { cairoTodayIso, extractPhoneVariants } from '../../lib/consultation-eligibility.js';
import { PatientCredit, type PatientCreditRecord } from '../../models/patient-credit.model.js';
import { User } from '../../models/user.model.js';

export function toPublicCreditHistory(
  entries: PatientCreditRecord['history'] | undefined,
): PatientCreditTransaction[] {
  return [...(entries || [])]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((c) => ({
      id: String(c._id || ''),
      type: c.type,
      amount: c.amount,
      balanceAfter: c.balanceAfter,
      note: c.note || '',
      date: c.date,
      appointmentRef: c.appointmentRef || undefined,
      actorName: c.actorName || undefined,
      createdAt: c.createdAt instanceof Date ? c.createdAt.toISOString() : String(c.createdAt),
    }));
}

export async function resolvePatientCreditIdentity(
  identifier: string,
  session?: mongoose.ClientSession,
): Promise<{
  phoneKey: string;
  phoneVariants: string[];
  userId: mongoose.Types.ObjectId | null;
  patientName: string;
}> {
  let user = null;
  if (mongoose.Types.ObjectId.isValid(identifier)) {
    const q = User.findById(identifier);
    if (session) q.session(session);
    user = await q;
  }

  const rawDigits = identifier.replace(/\D/g, '');
  const possibleFileNum = Number(rawDigits);
  if (!user && !isNaN(possibleFileNum) && rawDigits.length >= 1 && rawDigits.length <= 6) {
    const q = User.findOne({ fileNumber: possibleFileNum });
    if (session) q.session(session);
    user = await q;
  }

  const directVariants = extractPhoneVariants(identifier);
  if (!user && directVariants.length) {
    const q = User.findOne({ phone: { $in: directVariants } });
    if (session) q.session(session);
    user = await q;
  }

  const phoneVariants = user?.phone ? extractPhoneVariants(user.phone) : directVariants;
  const phoneKey = phoneVariants[0] || (user ? `user:${String(user._id)}` : '');

  if (!phoneKey) {
    throw new ApiError(400, 'PATIENT_IDENTIFIER_REQUIRED', 'يرجى توفير رقم هاتف المريض أو ملفه.');
  }

  return {
    phoneKey,
    phoneVariants,
    userId: user?._id ?? null,
    patientName: user?.name || '',
  };
}

export async function getPatientCreditSummary(params: {
  userId?: mongoose.Types.ObjectId | string | null;
  phoneVariants?: string[];
}): Promise<{ balance: number; history: PatientCreditTransaction[] }> {
  const orClauses: Record<string, unknown>[] = [];
  if (params.userId && mongoose.Types.ObjectId.isValid(String(params.userId))) {
    orClauses.push({ userId: new mongoose.Types.ObjectId(String(params.userId)) });
  }
  if (params.phoneVariants && params.phoneVariants.length > 0) {
    orClauses.push({ phoneKey: { $in: params.phoneVariants } });
  }
  if (orClauses.length === 0) return { balance: 0, history: [] };

  const creditDoc = await PatientCredit.findOne({ $or: orClauses }).lean();
  if (creditDoc) {
    return {
      balance: typeof creditDoc.balance === 'number' ? creditDoc.balance : 0,
      history: toPublicCreditHistory(creditDoc.history),
    };
  }

  // Fallback to legacy User.creditBalance if no PatientCredit doc exists yet
  if (params.userId && mongoose.Types.ObjectId.isValid(String(params.userId))) {
    const u = await User.findById(params.userId).select('creditBalance creditHistory').lean();
    if (u && (typeof u.creditBalance === 'number' || (u.creditHistory && u.creditHistory.length))) {
      return {
        balance: typeof u.creditBalance === 'number' ? u.creditBalance : 0,
        history: toPublicCreditHistory(u.creditHistory as PatientCreditRecord['history']),
      };
    }
  }

  return { balance: 0, history: [] };
}

export async function applyPatientCreditChange(params: {
  identifier: string;
  action: 'add' | 'deduct';
  amount: number;
  note?: string;
  date?: string;
  appointmentRef?: string;
  actorName?: string;
  patientName?: string;
  session?: mongoose.ClientSession;
}): Promise<{ balance: number; history: PatientCreditTransaction[]; targetId: string }> {
  const identity = await resolvePatientCreditIdentity(params.identifier, params.session);

  const orClauses: Record<string, unknown>[] = [{ phoneKey: { $in: [identity.phoneKey, ...identity.phoneVariants] } }];
  if (identity.userId) {
    orClauses.push({ userId: identity.userId });
  }

  const findQuery = PatientCredit.findOne({ $or: orClauses });
  if (params.session) findQuery.session(params.session);
  let creditDoc = await findQuery;

  if (!creditDoc) {
    let seedBalance = 0;
    let seedHistory: PatientCreditRecord['history'] = [];
    if (identity.userId) {
      const uQuery = User.findById(identity.userId).select('creditBalance creditHistory');
      if (params.session) uQuery.session(params.session);
      const u = await uQuery.lean();
      if (u) {
        seedBalance = typeof u.creditBalance === 'number' ? u.creditBalance : 0;
        seedHistory = (u.creditHistory || []) as PatientCreditRecord['history'];
      }
    }
    creditDoc = new PatientCredit({
      phoneKey: identity.phoneKey,
      userId: identity.userId,
      patientName: params.patientName || identity.patientName || '',
      balance: seedBalance,
      history: seedHistory,
    });
  } else {
    if (identity.userId && !creditDoc.userId) creditDoc.userId = identity.userId;
    if ((params.patientName || identity.patientName) && !creditDoc.patientName) {
      creditDoc.patientName = params.patientName || identity.patientName;
    }
  }

  const currentBalance = typeof creditDoc.balance === 'number' ? creditDoc.balance : 0;
  if (params.action === 'deduct' && params.amount > currentBalance) {
    throw new ApiError(
      400,
      'INSUFFICIENT_CREDIT',
      `الرصيد المتاح للمريض هو ${currentBalance} ج.م فقط ولا يكفي لخصم ${params.amount} ج.م.`,
    );
  }

  const nextBalance =
    params.action === 'add'
      ? Math.round((currentBalance + params.amount) * 100) / 100
      : Math.round((currentBalance - params.amount) * 100) / 100;

  creditDoc.balance = nextBalance;
  creditDoc.history.push({
    type: params.action,
    amount: params.amount,
    balanceAfter: nextBalance,
    note:
      params.note ||
      (params.action === 'add' ? 'إضافة رصيد متبقي للمريض' : 'خصم / تسوية من رصيد المريض'),
    date: params.date || cairoTodayIso(),
    appointmentRef: params.appointmentRef || '',
    actorName: params.actorName || '',
    createdAt: new Date(),
  });

  await creditDoc.save({ session: params.session });

  if (identity.userId) {
    await User.updateOne(
      { _id: identity.userId },
      { $set: { creditBalance: nextBalance, creditHistory: creditDoc.history } },
      { session: params.session },
    );
  }

  return {
    balance: nextBalance,
    history: toPublicCreditHistory(creditDoc.history),
    targetId: String(creditDoc._id),
  };
}
