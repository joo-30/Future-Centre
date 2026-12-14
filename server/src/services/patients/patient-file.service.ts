import type mongoose from 'mongoose';
import { extractPhoneVariants } from '../../lib/consultation-eligibility.js';
import { Appointment } from '../../models/appointment.model.js';
import { getNextFileNumber } from '../../models/counter.model.js';
import { DeviceCourseModel } from '../../models/device-course.model.js';
import { InBody } from '../../models/inbody.model.js';
import { Interest } from '../../models/interest.model.js';
import { Prescription } from '../../models/prescription.model.js';
import { SubscriptionModel } from '../../models/subscription.model.js';
import { User, type UserRecord } from '../../models/user.model.js';
import { createUser } from '../auth.service.js';

/**
 * Link all previously recorded guest records (appointments, interests, subscriptions,
 * InBody scans, prescriptions, and device courses) matching `phone` to `userId`.
 */
export async function linkGuestRecordsToUser(
  userId: mongoose.Types.ObjectId,
  phone: string,
): Promise<void> {
  const phoneVariants = extractPhoneVariants(phone);
  if (phoneVariants.length === 0) return;

  await Promise.all([
    Appointment.updateMany({ phone: { $in: phoneVariants }, userId: null }, { $set: { userId } }),
    Interest.updateMany({ phone: { $in: phoneVariants }, userId: null }, { $set: { userId } }),
    SubscriptionModel.updateMany(
      { phone: { $in: phoneVariants }, userId: null },
      { $set: { userId } },
    ),
    InBody.updateMany({ patientPhone: { $in: phoneVariants }, userId: null }, { $set: { userId } }),
    Prescription.updateMany(
      { patientPhone: { $in: phoneVariants }, userId: null },
      { $set: { userId } },
    ),
    DeviceCourseModel.updateMany(
      { patientPhone: { $in: phoneVariants }, patientId: null },
      { $set: { patientId: userId } },
    ),
  ]);
}

async function ensureUserHasFileNumber(user: UserRecord): Promise<number> {
  if (typeof user.fileNumber === 'number' && user.fileNumber > 0) {
    return user.fileNumber;
  }
  const fileNumber = await getNextFileNumber();
  await User.updateOne(
    { _id: user._id, $or: [{ fileNumber: null }, { fileNumber: { $exists: false } }] },
    { $set: { fileNumber } },
  );
  const refreshed = await User.findById(user._id).select('fileNumber').lean();
  return refreshed?.fileNumber ?? fileNumber;
}

/**
 * Ensure any patient (e.g. from device sessions) has a unified patient file account (`User` + `fileNumber`).
 * Reuses existing patient account by `patientId` or phone variants, or creates one automatically.
 */
export async function ensureUnifiedPatientFile(params: {
  patientId?: mongoose.Types.ObjectId | null;
  patientName: string;
  patientPhone: string;
  patientAge?: number | null;
}): Promise<{ patientId: mongoose.Types.ObjectId | null; fileNumber: number | null }> {
  let existing: UserRecord | null = null;

  if (params.patientId) {
    existing = await User.findOne({ _id: params.patientId, role: 'patient' }).lean();
  }

  const phoneVariants = extractPhoneVariants(params.patientPhone);
  if (!existing && phoneVariants.length > 0) {
    existing = await User.findOne({
      phone: { $in: phoneVariants },
      role: 'patient',
    }).lean();
  }

  if (existing) {
    const fileNumber = await ensureUserHasFileNumber(existing);
    await linkGuestRecordsToUser(existing._id, params.patientPhone);
    return { patientId: existing._id, fileNumber };
  }

  // Avoid creating duplicate phone if a staff user happens to use that exact phone
  if (phoneVariants.length > 0) {
    const nonPatient = await User.findOne({ phone: { $in: phoneVariants } })
      .select('_id')
      .lean();
    if (nonPatient) {
      return { patientId: null, fileNumber: null };
    }
  }

  const localDigits = params.patientPhone.replace(/^\+20/, '0').replace(/^\+/, '');
  const initialPassword = localDigits.length >= 6 ? localDigits : `fc${localDigits}00`;

  try {
    const created = await createUser(
      params.patientName.trim(),
      params.patientPhone,
      initialPassword,
      'patient',
      params.patientAge,
    );
    await linkGuestRecordsToUser(created.user._id, params.patientPhone);
    return {
      patientId: created.user._id,
      fileNumber: created.user.fileNumber ?? null,
    };
  } catch (err) {
    if ((err as { code?: number }).code === 11000 && phoneVariants.length > 0) {
      const raced = await User.findOne({
        phone: { $in: phoneVariants },
        role: 'patient',
      }).lean();
      if (raced) {
        const fileNumber = await ensureUserHasFileNumber(raced);
        return { patientId: raced._id, fileNumber };
      }
    }
    throw err;
  }
}

/**
 * Batch-resolve `fileNumber` for any list of records carrying `userId` / `patientId` and/or phone.
 */
export async function resolvePatientFileNumbers(
  records: Array<{ userId?: unknown; patientId?: unknown; phone?: string; patientPhone?: string }>,
): Promise<{
  byUserId: Map<string, number>;
  byPhone: Map<string, number>;
}> {
  const userIds: string[] = [];
  const phones: string[] = [];

  for (const r of records) {
    const uid = r.userId ?? r.patientId;
    if (uid) userIds.push(String(uid));
    const ph = r.phone || r.patientPhone;
    if (ph) phones.push(...extractPhoneVariants(ph));
  }

  if (userIds.length === 0 && phones.length === 0) {
    return { byUserId: new Map(), byPhone: new Map() };
  }

  const users = await User.find({
    role: 'patient',
    $or: [
      ...(userIds.length > 0 ? [{ _id: { $in: userIds } }] : []),
      ...(phones.length > 0 ? [{ phone: { $in: phones } }] : []),
    ],
  })
    .select('_id phone fileNumber')
    .lean();

  const byUserId = new Map<string, number>();
  const byPhone = new Map<string, number>();

  for (const u of users) {
    if (typeof u.fileNumber !== 'number') continue;
    byUserId.set(String(u._id), u.fileNumber);
    for (const pv of extractPhoneVariants(u.phone)) {
      byPhone.set(pv, u.fileNumber);
    }
  }

  return { byUserId, byPhone };
}
