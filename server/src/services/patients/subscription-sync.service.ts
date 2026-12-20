import type { ActiveSubscriptionSummary } from '@future/shared';
import { DateTime } from 'luxon';
import mongoose, { type ClientSession } from 'mongoose';
import { ApiError } from '../../lib/api-error.js';
import { extractPhoneVariants } from '../../lib/consultation-eligibility.js';
import { nextSequentialNumericRef } from '../../lib/sequential-ref.js';
import type { AppointmentRecord } from '../../models/appointment.model.js';
import { ServiceModel } from '../../models/service.model.js';
import { SubscriptionModel } from '../../models/subscription.model.js';
import { User } from '../../models/user.model.js';
import {
  resolveSubscriptionPayment,
  resolveSubscriptionSessions,
} from '../../presenters/portal.js';

function inferProgramId(s: any): string {
  if (s?.programId) return String(s.programId);
  const title = String(s?.programTitle || '');
  if (title.includes('شهرية') || title.includes('متابعة شهر')) return 'monthly';
  if (title.includes('المرأة') || title.includes('الحمل')) return 'women';
  if (title.includes('إعادة')) return 'followup';
  return 'nutrition';
}

function toSummary(s: any): ActiveSubscriptionSummary | null {
  if (!s) return null;
  const { sessionsTotal, sessionsUsed } = resolveSubscriptionSessions(s);
  const remainingSessions = Math.max(0, sessionsTotal - sessionsUsed);
  if (remainingSessions <= 0) return null;
  const { paymentMode, perSessionPrice } = resolveSubscriptionPayment(s);
  return {
    id: String(s._id),
    programId: inferProgramId(s),
    programTitle: s.programTitle || 'برنامج متابعة شهرية',
    sessionsTotal,
    sessionsUsed,
    remainingSessions,
    startDate: s.startDate || '',
    endDate: s.endDate || '',
    paymentMode,
    perSessionPrice,
  };
}

function scoreSubscription(s: any): number {
  const pid = inferProgramId(s);
  return pid === 'monthly' ? 10 : 1;
}

export async function findActiveSubscriptionForPatient(params: {
  userId?: string | mongoose.Types.ObjectId | null;
  phone?: string | null;
  referenceDate?: string;
  session?: ClientSession;
}): Promise<ActiveSubscriptionSummary | null> {
  const phoneVariants = extractPhoneVariants(params.phone);
  let resolvedUserId: mongoose.Types.ObjectId | null =
    params.userId && mongoose.Types.ObjectId.isValid(String(params.userId))
      ? new mongoose.Types.ObjectId(String(params.userId))
      : null;

  if (!resolvedUserId && phoneVariants.length > 0) {
    const u = await User.findOne({ phone: { $in: phoneVariants }, role: 'patient' })
      .select('_id')
      .session(params.session || null)
      .lean();
    if (u) resolvedUserId = u._id;
  }

  const conds: Record<string, unknown>[] = [];
  if (resolvedUserId) conds.push({ userId: resolvedUserId });
  if (phoneVariants.length > 0) {
    conds.push({ phone: { $in: phoneVariants } });
    conds.push({ patientPhone: { $in: phoneVariants } });
  }
  if (conds.length === 0) return null;

  const docs = await SubscriptionModel.find({
    $or: [{ status: 'active' }, { status: 'pending', sourceAppointmentId: { $ne: null } }],
    $and: [{ $or: conds }],
  })
    .sort({ startDate: -1, createdAt: -1 })
    .session(params.session || null)
    .lean();

  const refDate = params.referenceDate || '';
  const candidates = docs
    .map((doc) => ({ doc, summary: toSummary(doc) }))
    .filter(
      (item): item is { doc: any; summary: ActiveSubscriptionSummary } =>
        item.summary !== null &&
        (!refDate || !item.summary.endDate || item.summary.endDate >= refDate),
    );

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => scoreSubscription(b.doc) - scoreSubscription(a.doc));
  return candidates[0].summary;
}

/**
 * Batch-resolves active subscriptions (with remaining sessions) for a list of appointments
 * without incurring per-row database queries.
 */
export async function buildActiveSubscriptionMapForAppointments(
  appointments: Array<{
    reference: string;
    userId?: string | null;
    phone?: string;
    whatsapp?: string;
    date?: string;
  }>,
): Promise<Map<string, ActiveSubscriptionSummary>> {
  const result = new Map<string, ActiveSubscriptionSummary>();
  if (!appointments.length) return result;

  const activeSubs = await SubscriptionModel.find({
    $or: [{ status: 'active' }, { status: 'pending', sourceAppointmentId: { $ne: null } }],
  })
    .sort({ startDate: -1, createdAt: -1 })
    .lean();
  if (!activeSubs.length) return result;

  const byUserId = new Map<string, any[]>();
  const byPhone = new Map<string, any[]>();

  for (const sub of activeSubs as any[]) {
    const summary = toSummary(sub);
    if (!summary) continue;
    if (sub.userId) {
      const key = String(sub.userId);
      const list = byUserId.get(key) || [];
      list.push(sub);
      byUserId.set(key, list);
    }
    for (const pv of extractPhoneVariants(sub.phone || sub.patientPhone)) {
      const list = byPhone.get(pv) || [];
      list.push(sub);
      byPhone.set(pv, list);
    }
  }

  for (const appt of appointments) {
    const matches: any[] = [];
    if (appt.userId && byUserId.has(String(appt.userId))) {
      matches.push(...(byUserId.get(String(appt.userId)) || []));
    }
    for (const pv of [
      ...extractPhoneVariants(appt.phone),
      ...extractPhoneVariants(appt.whatsapp),
    ]) {
      if (byPhone.has(pv)) {
        matches.push(...(byPhone.get(pv) || []));
      }
    }
    const valid = matches
      .map((doc) => ({ doc, summary: toSummary(doc) }))
      .filter(
        (item): item is { doc: any; summary: ActiveSubscriptionSummary } =>
          item.summary !== null &&
          (!appt.date || !item.summary.endDate || item.summary.endDate >= appt.date),
      );
    if (valid.length > 0) {
      valid.sort((a, b) => scoreSubscription(b.doc) - scoreSubscription(a.doc));
      result.set(appt.reference, valid[0].summary);
    }
  }

  return result;
}

/**
 * Creates a `pending` 4-session Monthly Subscription immediately when a `monthly` appointment
 * is booked manually from the clinic dashboard, so it appears in Subscriptions right away
 * (`0 / 4`) without realizing revenue until attendance is completed.
 */
export async function createPendingMonthlySubscriptionOnBooking(params: {
  appointmentId: mongoose.Types.ObjectId;
  appointmentReference: string;
  userId?: string;
  name: string;
  phone: string;
  date: string;
  service: { id: string; title: string; price: number | null; sessions?: number };
  recordedByName?: string;
  session: ClientSession;
}) {
  const {
    appointmentId,
    appointmentReference,
    userId,
    name,
    phone,
    date,
    service,
    recordedByName,
    session,
  } = params;

  let resolvedUserId: mongoose.Types.ObjectId | null =
    userId && mongoose.Types.ObjectId.isValid(userId)
      ? new mongoose.Types.ObjectId(userId)
      : null;

  if (!resolvedUserId && phone) {
    const phoneVariants = extractPhoneVariants(phone);
    if (phoneVariants.length > 0) {
      const matchedUser = await User.findOne({ phone: { $in: phoneVariants }, role: 'patient' })
        .select('_id')
        .session(session)
        .lean();
      if (matchedUser) resolvedUserId = matchedUser._id;
    }
  }

  const sessionsTotal = Math.max(1, Number(service.sessions) || 4);
  const price = typeof service.price === 'number' ? service.price : 280;
  const endDate =
    DateTime.fromISO(date, { zone: 'Africa/Cairo' }).plus({ days: 30 }).toISODate() || date;
  const nextRef = await nextSequentialNumericRef(SubscriptionModel);
  const programTitle = service.title || 'برنامج متابعة شهرية بالعيادة';

  const [createdSub] = await SubscriptionModel.create(
    [
      {
        reference: nextRef,
        userId: resolvedUserId,
        name,
        phone,
        programId: 'monthly',
        programTitle,
        price,
        sessionsTotal,
        sessionsUsed: 0,
        startDate: date,
        endDate,
        status: 'pending',
        paymentMode: 'per_session',
        notes: `تم الحجز من موعد #${appointmentReference} — بانتظار تسجيل حضور أول جلسة`,
        recordedByName: recordedByName || '',
        sourceAppointmentId: appointmentId,
      },
    ],
    { session },
  );

  return createdSub;
}

/**
 * Links/consumes a subscription session when an appointment is marked `completed`,
 * or activates a new 4-session monthly subscription when a `monthly` visit completes,
 * transferring the package fee to the subscription so clinic reports never double-count revenue.
 */
export async function syncSubscriptionOnAppointmentComplete(params: {
  appointment: mongoose.HydratedDocument<AppointmentRecord>;
  collectedPrice?: number | null;
  useSubscriptionId?: string;
  session: ClientSession;
}): Promise<{ messageSuffix: string }> {
  const { appointment, collectedPrice, useSubscriptionId, session } = params;

  // Guard against double-decrement if already synced
  if (typeof appointment.subscriptionSessionNumber === 'number') {
    return { messageSuffix: '' };
  }

  const targetSubId =
    useSubscriptionId && mongoose.Types.ObjectId.isValid(useSubscriptionId)
      ? new mongoose.Types.ObjectId(useSubscriptionId)
      : appointment.subscriptionId || null;

  if (targetSubId) {
    const sub: any = await SubscriptionModel.findById(targetSubId).session(session);
    if (!sub) {
      throw new ApiError(404, 'SUBSCRIPTION_NOT_FOUND', 'الاشتراك المرتبط غير موجود.');
    }
    if (sub.status !== 'active' && sub.status !== 'pending') {
      throw new ApiError(409, 'SUBSCRIPTION_INACTIVE', 'هذا الاشتراك غير نشط حالياً.');
    }
    const { sessionsTotal, sessionsUsed } = resolveSubscriptionSessions(sub);
    if (sessionsUsed >= sessionsTotal) {
      throw new ApiError(
        409,
        'SUBSCRIPTION_EXHAUSTED',
        `تم استهلاك جميع جلسات هذا الاشتراك (${sessionsTotal} من ${sessionsTotal}).`,
      );
    }

    const isSourceFirstVisit = Boolean(
      sub.sourceAppointmentId && String(sub.sourceAppointmentId) === String(appointment._id),
    );
    const { paymentMode, perSessionPrice } = resolveSubscriptionPayment(sub);
    const nextUsed = sessionsUsed + 1;
    sub.name = sub.name || sub.patientName || appointment.name;
    sub.phone = sub.phone || sub.patientPhone || appointment.phone || '';
    sub.programId = inferProgramId(sub);
    sub.sessionsTotal = sessionsTotal;
    sub.sessionsUsed = nextUsed;
    if (sub.status === 'pending') {
      sub.status = nextUsed >= sessionsTotal ? 'completed' : 'active';
      if (isSourceFirstVisit) {
        sub.startDate = appointment.date;
        sub.endDate =
          DateTime.fromISO(appointment.date, { zone: 'Africa/Cairo' })
            .plus({ days: 30 })
            .toISODate() || sub.endDate;
        if (paymentMode !== 'per_session' && typeof collectedPrice === 'number') {
          sub.price = collectedPrice;
        }
        sub.notes = `تفعيل تلقائي من موعد #${appointment.reference}`;
      }
    } else if (nextUsed >= sessionsTotal) {
      sub.status = 'completed';
    }
    await sub.save({ session });

    appointment.subscriptionId = sub._id;
    appointment.subscriptionTitle = sub.programTitle || 'برنامج متابعة شهرية';
    appointment.subscriptionSessionNumber = nextUsed;
    if (paymentMode === 'per_session') {
      const resolvedSessionFee =
        typeof collectedPrice === 'number'
          ? collectedPrice
          : typeof appointment.price === 'number'
            ? appointment.price
            : perSessionPrice;
      appointment.price = resolvedSessionFee;
    } else if (useSubscriptionId || isSourceFirstVisit) {
      // Upfront package: keep fee on Subscription record so reports never double-count it
      appointment.price = 0;
    }

    const sessionFeeText =
      paymentMode === 'per_session' ? ` · رسوم الجلسة: ${appointment.price ?? 0} ج.م` : '';

    return {
      messageSuffix: isSourceFirstVisit
        ? ` — تم تفعيل «${appointment.subscriptionTitle}» (${sessionsTotal} جلسات · ${sub.price ?? 280} ج.م) واحتساب جلسة ${nextUsed} من ${sessionsTotal}${sessionFeeText}`
        : ` — تم خصم جلسة (${nextUsed} من ${sessionsTotal}) من اشتراك «${appointment.subscriptionTitle}»${sessionFeeText}`,
    };
  }

  // Auto-activate a 4-session Monthly Subscription when a `monthly` visit is completed
  if (appointment.serviceId === 'monthly') {
    const existingAuto: any = await SubscriptionModel.findOne({
      sourceAppointmentId: appointment._id,
    }).session(session);
    if (existingAuto) {
      const { paymentMode, perSessionPrice } = resolveSubscriptionPayment(existingAuto);
      appointment.subscriptionId = existingAuto._id;
      appointment.subscriptionTitle = existingAuto.programTitle;
      appointment.subscriptionSessionNumber = 1;
      if (paymentMode === 'per_session') {
        appointment.price =
          typeof collectedPrice === 'number'
            ? collectedPrice
            : typeof appointment.price === 'number'
              ? appointment.price
              : perSessionPrice;
      } else {
        appointment.price = 0;
      }
      return { messageSuffix: '' };
    }

    let resolvedUserId = appointment.userId || null;
    const phoneVariants = extractPhoneVariants(appointment.phone || appointment.whatsapp);
    if (!resolvedUserId && phoneVariants.length > 0) {
      const matchedUser = await User.findOne({
        phone: { $in: phoneVariants },
        role: 'patient',
      })
        .select('_id')
        .session(session)
        .lean();
      if (matchedUser) resolvedUserId = matchedUser._id;
    }

    const service = await ServiceModel.findOne({ id: 'monthly' }).session(session).lean();
    const sessionsTotal = Math.max(1, Number(service?.sessions) || 4);
    const packagePrice = typeof service?.price === 'number' ? service.price : 280;
    const defaultSessionFee = Math.round((packagePrice / sessionsTotal) * 100) / 100;
    const effectiveSessionFee =
      typeof collectedPrice === 'number'
        ? collectedPrice
        : typeof appointment.price === 'number' &&
            (sessionsTotal <= 1 || appointment.price !== packagePrice)
          ? appointment.price
          : defaultSessionFee;
    const startDate = appointment.date;
    const endDate =
      DateTime.fromISO(startDate, { zone: 'Africa/Cairo' }).plus({ days: 30 }).toISODate() ||
      startDate;
    const nextRef = await nextSequentialNumericRef(SubscriptionModel);
    const programTitle =
      appointment.serviceTitle || service?.title || 'برنامج متابعة شهرية بالعيادة';

    const [createdSub] = await SubscriptionModel.create(
      [
        {
          reference: nextRef,
          userId: resolvedUserId,
          name: appointment.name,
          phone: appointment.phone || appointment.whatsapp || '',
          programId: 'monthly',
          programTitle,
          price: packagePrice,
          sessionsTotal,
          sessionsUsed: 1,
          startDate,
          endDate,
          status: sessionsTotal <= 1 ? 'completed' : 'active',
          paymentMode: 'per_session',
          notes: `تفعيل تلقائي من موعد #${appointment.reference}`,
          recordedByName: appointment.recordedByName || '',
          sourceAppointmentId: appointment._id,
        },
      ],
      { session },
    );

    appointment.subscriptionId = createdSub._id;
    appointment.subscriptionTitle = programTitle;
    appointment.subscriptionSessionNumber = 1;
    appointment.price = effectiveSessionFee;

    return {
      messageSuffix: ` — تم تفعيل «${programTitle}» (${sessionsTotal} جلسات · ${packagePrice} ج.م) واحتساب جلسة 1 من ${sessionsTotal} · رسوم الجلسة: ${effectiveSessionFee} ج.م`,
    };
  }

  return { messageSuffix: '' };
}

/**
 * Reverts subscription session usage (or cleans up a 1-session auto-activated subscription)
 * when a completed subscription-linked appointment is deleted.
 */
export async function revertSubscriptionOnAppointmentDelete(
  appointment: Pick<
    AppointmentRecord,
    '_id' | 'status' | 'subscriptionId' | 'subscriptionSessionNumber'
  >,
  session: ClientSession,
): Promise<void> {
  if (!appointment.subscriptionId) {
    return;
  }

  const sub: any = await SubscriptionModel.findById(appointment.subscriptionId).session(session);
  if (!sub) return;

  const { sessionsTotal, sessionsUsed } = resolveSubscriptionSessions(sub);
  if (
    sub.sourceAppointmentId &&
    String(sub.sourceAppointmentId) === String(appointment._id) &&
    sessionsUsed <= 1
  ) {
    await SubscriptionModel.deleteOne({ _id: sub._id }, { session });
    return;
  }

  if (
    appointment.status !== 'completed' ||
    typeof appointment.subscriptionSessionNumber !== 'number'
  ) {
    return;
  }

  const nextUsed = Math.max(0, sessionsUsed - 1);
  sub.sessionsTotal = sessionsTotal;
  sub.sessionsUsed = nextUsed;
  if (sub.status === 'completed' && nextUsed < sessionsTotal) {
    sub.status = 'active';
  }
  await sub.save({ session });
}
