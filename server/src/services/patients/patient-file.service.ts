import mongoose from 'mongoose';
import type { PatientDeletePreview } from '@future/shared';
import { extractPhoneVariants } from '../../lib/consultation-eligibility.js';
import { Appointment } from '../../models/appointment.model.js';
import { Clinic } from '../../models/clinic.model.js';
import { getNextFileNumber } from '../../models/counter.model.js';
import { DeviceCourseModel } from '../../models/device-course.model.js';
import { InBody } from '../../models/inbody.model.js';
import { Interest } from '../../models/interest.model.js';
import { Notification } from '../../models/notification.model.js';
import { PatientNote } from '../../models/patient-note.model.js';
import { Prescription } from '../../models/prescription.model.js';
import { PushSubscription } from '../../models/push-subscription.model.js';
import { Reservation } from '../../models/reservation.model.js';
import { Session } from '../../models/session.model.js';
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

export interface PatientCaseTarget {
  user: UserRecord | null;
  name: string;
  phone: string;
  extraPhones?: string[];
  fallbackAppointmentId?: mongoose.Types.ObjectId;
}

function buildCaseDeletionFilters(target: PatientCaseTarget) {
  const phoneSet = new Set<string>();
  for (const raw of [target.user?.phone, target.phone, ...(target.extraPhones || [])]) {
    for (const v of extractPhoneVariants(raw)) phoneSet.add(v);
  }
  const phoneVariants = Array.from(phoneSet);
  const patientId = target.user?._id ?? null;

  const orWithUser = (
    userField: string,
    phoneFields: string[],
    extra?: Record<string, unknown>[],
  ): Record<string, unknown> => {
    const conds: Record<string, unknown>[] = [];
    if (patientId) conds.push({ [userField]: patientId });
    if (phoneVariants.length > 0) {
      for (const pf of phoneFields) conds.push({ [pf]: { $in: phoneVariants } });
    }
    if (extra?.length) conds.push(...extra);
    if (conds.length === 0) return { _id: null };
    return { $or: conds };
  };

  return {
    appointment: orWithUser(
      'userId',
      ['phone', 'whatsapp'],
      target.fallbackAppointmentId ? [{ _id: target.fallbackAppointmentId }] : undefined,
    ),
    subscription: orWithUser('userId', ['phone']),
    deviceCourse: orWithUser('patientId', ['patientPhone']),
    inbody: orWithUser('userId', ['patientPhone']),
    prescription: orWithUser('userId', ['patientPhone']),
    note: orWithUser('userId', ['patientPhone']),
    interest: orWithUser('userId', ['phone']),
    notification: orWithUser('userId', ['patientPhone']),
    pushSubscription: orWithUser('userId', ['patientPhone']),
  };
}

export async function previewPatientCaseDeletion(
  target: PatientCaseTarget,
): Promise<PatientDeletePreview> {
  const filters = buildCaseDeletionFilters(target);

  const [
    appointments,
    subscriptions,
    deviceCourses,
    inbodyCount,
    prescriptionsCount,
    notesCount,
    interestsCount,
    notificationsCount,
  ] = await Promise.all([
    Appointment.find(filters.appointment)
      .select('reference serviceTitle date time status')
      .sort({ date: -1, time: -1 })
      .lean(),
    SubscriptionModel.find(filters.subscription)
      .select('programTitle status sessionsUsed sessionsTotal')
      .sort({ createdAt: -1 })
      .lean(),
    DeviceCourseModel.find(filters.deviceCourse)
      .select('reference packageTitle completedSessions totalSessions paidAmount finalPrice')
      .sort({ createdAt: -1 })
      .lean(),
    InBody.countDocuments(filters.inbody),
    Prescription.countDocuments(filters.prescription),
    PatientNote.countDocuments(filters.note),
    Interest.countDocuments(filters.interest),
    Notification.countDocuments(filters.notification),
  ]);

  const activeAppointmentsCount = appointments.filter((a) =>
    ['pending', 'confirmed'].includes(a.status),
  ).length;

  const totalLinkedRecords =
    appointments.length +
    subscriptions.length +
    deviceCourses.length +
    inbodyCount +
    prescriptionsCount +
    notesCount +
    interestsCount +
    notificationsCount;

  return {
    patient: {
      id: target.user ? String(target.user._id) : null,
      hasAccount: Boolean(target.user),
      fileNumber: target.user?.fileNumber,
      name: target.user?.name || target.name,
      phone: target.user?.phone || target.phone,
    },
    summary: {
      appointmentsCount: appointments.length,
      activeAppointmentsCount,
      appointmentsPreview: appointments.slice(0, 6).map((a) => ({
        reference: a.reference,
        serviceTitle: a.serviceTitle,
        date: a.date,
        time: a.time,
        status: a.status,
      })),
      subscriptionsCount: subscriptions.length,
      subscriptionsPreview: subscriptions.slice(0, 6).map((s) => ({
        id: String(s._id),
        programTitle: s.programTitle,
        status: s.status,
        sessionsUsed: s.sessionsUsed,
        sessionsTotal: s.sessionsTotal,
      })),
      deviceCoursesCount: deviceCourses.length,
      deviceCoursesPreview: deviceCourses.slice(0, 6).map((c) => ({
        id: String(c._id),
        reference: c.reference,
        packageTitle: c.packageTitle,
        completedSessions: c.completedSessions,
        totalSessions: c.totalSessions,
        paidAmount: c.paidAmount,
        finalPrice: c.finalPrice,
      })),
      inbodyCount,
      prescriptionsCount,
      notesCount,
      interestsCount,
      notificationsCount,
      totalLinkedRecords,
    },
  };
}

export async function executePatientCaseDeletion(target: PatientCaseTarget) {
  const filters = buildCaseDeletionFilters(target);
  let deletedSummary = {
    accountDeleted: false,
    appointments: 0,
    subscriptions: 0,
    deviceCourses: 0,
    inbody: 0,
    prescriptions: 0,
    notes: 0,
    interests: 0,
    notifications: 0,
  };

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const appts = await Appointment.find(filters.appointment)
        .select('_id')
        .session(session)
        .lean();
      const apptIds = appts.map((a) => a._id);
      if (apptIds.length > 0) {
        await Clinic.updateOne({ key: 'main' }, { $inc: { revision: 1 } }, { session });
        await Reservation.deleteMany({ appointmentId: { $in: apptIds } }, { session });
      }

      const [
        apptDel,
        subDel,
        courseDel,
        inbodyDel,
        rxDel,
        noteDel,
        interestDel,
        notifDel,
      ] = await Promise.all([
        Appointment.deleteMany(filters.appointment, { session }),
        SubscriptionModel.deleteMany(filters.subscription, { session }),
        DeviceCourseModel.deleteMany(filters.deviceCourse, { session }),
        InBody.deleteMany(filters.inbody, { session }),
        Prescription.deleteMany(filters.prescription, { session }),
        PatientNote.deleteMany(filters.note, { session }),
        Interest.deleteMany(filters.interest, { session }),
        Notification.deleteMany(filters.notification, { session }),
        PushSubscription.deleteMany(filters.pushSubscription, { session }),
        target.user ? Session.deleteMany({ userId: target.user._id }, { session }) : Promise.resolve(),
      ]);

      let accountDeleted = false;
      if (target.user) {
        const uDel = await User.deleteOne(
          { _id: target.user._id, role: 'patient' },
          { session },
        );
        accountDeleted = (uDel.deletedCount ?? 0) > 0;
      }

      deletedSummary = {
        accountDeleted,
        appointments: apptDel.deletedCount ?? 0,
        subscriptions: subDel.deletedCount ?? 0,
        deviceCourses: courseDel.deletedCount ?? 0,
        inbody: inbodyDel.deletedCount ?? 0,
        prescriptions: rxDel.deletedCount ?? 0,
        notes: noteDel.deletedCount ?? 0,
        interests: interestDel.deletedCount ?? 0,
        notifications: notifDel.deletedCount ?? 0,
      };
    });
  } finally {
    await session.endSession();
  }

  return deletedSummary;
}
