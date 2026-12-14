import type { DoctorPauseReason, DoctorShiftPublic } from '@future/shared';
import mongoose from 'mongoose';
import { ApiError } from '../../lib/api-error.js';
import { Appointment } from '../../models/appointment.model.js';
import { DoctorShift, type DoctorShiftRecord } from '../../models/doctor-shift.model.js';
import { audit } from '../audit.service.js';

export function publicDoctorShift(doc: DoctorShiftRecord): DoctorShiftPublic {
  return {
    date: doc.date,
    doctorName: doc.doctorName || 'د. رنا ياسر الشوري',
    dayOpenedAt: doc.dayOpenedAt ? new Date(doc.dayOpenedAt).toISOString() : null,
    startedAt: doc.startedAt ? new Date(doc.startedAt).toISOString() : null,
    endedAt: doc.endedAt ? new Date(doc.endedAt).toISOString() : null,
    isPaused: Boolean(doc.isPaused),
    currentPauseStartedAt: doc.currentPauseStartedAt
      ? new Date(doc.currentPauseStartedAt).toISOString()
      : null,
    currentPauseReason: doc.currentPauseReason || null,
    currentPauseNotes: doc.currentPauseNotes || '',
    pauses: (doc.pauses || []).map((p) => ({
      id: p._id ? p._id.toString() : String(p.startedAt),
      startedAt: new Date(p.startedAt).toISOString(),
      endedAt: p.endedAt ? new Date(p.endedAt).toISOString() : null,
      durationMinutes: typeof p.durationMinutes === 'number' ? p.durationMinutes : null,
      reason: p.reason,
      notes: p.notes || '',
    })),
    totalPausedMinutes: doc.totalPausedMinutes || 0,
  };
}

export async function getDoctorShift(date: string): Promise<DoctorShiftRecord | null> {
  return DoctorShift.findOne({ date }).lean();
}

export async function getOrCreateDoctorShift(
  date: string,
  doctorName = 'د. رنا ياسر الشوري',
): Promise<DoctorShiftRecord> {
  let shift = await DoctorShift.findOne({ date });
  if (!shift) {
    shift = await DoctorShift.create({
      date,
      doctorName,
      startedAt: null,
      endedAt: null,
      isPaused: false,
      pauses: [],
      totalPausedMinutes: 0,
    });
  }
  return shift;
}

export async function openClinicDay(
  date: string,
  actorId?: string | mongoose.Types.ObjectId,
  doctorName = 'د. رنا ياسر الشوري',
): Promise<DoctorShiftPublic> {
  let shift = await DoctorShift.findOne({ date });
  const now = new Date();
  if (!shift) {
    shift = new DoctorShift({
      date,
      doctorName,
      dayOpenedAt: now,
      startedAt: null,
      endedAt: null,
      isPaused: false,
      pauses: [],
      totalPausedMinutes: 0,
    });
  } else {
    if (!shift.dayOpenedAt) {
      shift.dayOpenedAt = now;
    }
    shift.endedAt = null;
  }
  await shift.save();
  const auditActor =
    typeof actorId === 'string' && mongoose.isValidObjectId(actorId)
      ? new mongoose.Types.ObjectId(actorId)
      : typeof actorId === 'string'
        ? undefined
        : actorId;
  await audit(auditActor, 'clinic.day_open', date);
  return publicDoctorShift(shift.toObject());
}

export async function startDoctorShift(
  date: string,
  actorId?: string | mongoose.Types.ObjectId,
  doctorName = 'د. رنا ياسر الشوري',
): Promise<DoctorShiftPublic> {
  let shift = await DoctorShift.findOne({ date });
  const now = new Date();
  if (!shift) {
    shift = new DoctorShift({
      date,
      doctorName,
      dayOpenedAt: now,
      startedAt: now,
      endedAt: null,
      isPaused: false,
      pauses: [],
      totalPausedMinutes: 0,
    });
  } else {
    if (!shift.dayOpenedAt) {
      shift.dayOpenedAt = now;
    }
    // If not started yet, set start time
    if (!shift.startedAt) {
      shift.startedAt = now;
    }
    // If was ended and reopened, clear endedAt
    shift.endedAt = null;
  }
  await shift.save();
  const auditActor =
    typeof actorId === 'string' && mongoose.isValidObjectId(actorId)
      ? new mongoose.Types.ObjectId(actorId)
      : typeof actorId === 'string'
        ? undefined
        : actorId;
  await audit(auditActor, 'doctor.day_start', date);
  return publicDoctorShift(shift.toObject());
}

export async function endDoctorShift(
  date: string,
  actorId?: string | mongoose.Types.ObjectId,
): Promise<DoctorShiftPublic> {
  const activeSession = await Appointment.findOne({
    date,
    status: 'confirmed',
    sessionStartedAt: { $ne: null },
    $or: [{ sessionEndedAt: null }, { sessionEndedAt: { $exists: false } }],
  })
    .select('name reference')
    .lean();

  if (activeSession) {
    throw new ApiError(
      409,
      'ACTIVE_SESSION_OPEN',
      `يوجد مريض داخل غرفة الكشف حالياً (${activeSession.name}) — يرجى الضغط على «إنهاء الكشف» أو «إرجاع للصالة» أولاً قبل إنهاء اليوم.`,
    );
  }

  const shift = await DoctorShift.findOne({ date });
  if (!shift) throw new ApiError(404, 'NOT_FOUND', 'لا توجد وردية مسجلة لهذا اليوم.');
  const now = new Date();
  // If actively paused, close the active pause
  if (shift.isPaused && shift.currentPauseStartedAt) {
    const pauseDur = Math.max(
      1,
      Math.round((now.getTime() - new Date(shift.currentPauseStartedAt).getTime()) / 60000),
    );
    shift.pauses.push({
      _id: new mongoose.Types.ObjectId(),
      startedAt: shift.currentPauseStartedAt,
      endedAt: now,
      durationMinutes: pauseDur,
      reason: shift.currentPauseReason || 'break',
      notes: shift.currentPauseNotes || '',
    });
    shift.totalPausedMinutes = (shift.totalPausedMinutes || 0) + pauseDur;
    shift.isPaused = false;
    shift.currentPauseStartedAt = null;
    shift.currentPauseReason = null;
    shift.currentPauseNotes = '';
  }

  shift.endedAt = now;
  await shift.save();
  const auditActor =
    typeof actorId === 'string' && mongoose.isValidObjectId(actorId)
      ? new mongoose.Types.ObjectId(actorId)
      : typeof actorId === 'string'
        ? undefined
        : actorId;
  await audit(auditActor, 'doctor.day_end', date);
  return publicDoctorShift(shift.toObject());
}

export async function pauseDoctorShift(
  date: string,
  reason: DoctorPauseReason,
  notes = '',
  actorId?: string | mongoose.Types.ObjectId,
): Promise<DoctorShiftPublic> {
  let shift = await DoctorShift.findOne({ date });
  const now = new Date();
  if (!shift) {
    shift = new DoctorShift({
      date,
      doctorName: 'د. رنا ياسر الشوري',
      startedAt: now,
      endedAt: null,
      isPaused: true,
      currentPauseStartedAt: now,
      currentPauseReason: reason,
      currentPauseNotes: notes,
      pauses: [],
      totalPausedMinutes: 0,
    });
  } else {
    if (!shift.startedAt) shift.startedAt = now;
    if (shift.isPaused) {
      throw new ApiError(409, 'ALREADY_PAUSED', 'عمل الدكتورة متوقف مؤقتاً بالفعل.');
    }
    shift.isPaused = true;
    shift.currentPauseStartedAt = now;
    shift.currentPauseReason = reason;
    shift.currentPauseNotes = notes;
  }

  await shift.save();
  const auditActor =
    typeof actorId === 'string' && mongoose.isValidObjectId(actorId)
      ? new mongoose.Types.ObjectId(actorId)
      : typeof actorId === 'string'
        ? undefined
        : actorId;
  await audit(auditActor, 'doctor.pause', `${date}:reason=${reason}`);
  return publicDoctorShift(shift.toObject());
}

export async function resumeDoctorShift(
  date: string,
  actorId?: string | mongoose.Types.ObjectId,
): Promise<DoctorShiftPublic> {
  const shift = await DoctorShift.findOne({ date });
  if (!shift || !shift.isPaused) {
    throw new ApiError(409, 'NOT_PAUSED', 'العمل ليس في حالة توقف مؤقت.');
  }

  const now = new Date();
  const startedAt = shift.currentPauseStartedAt || now;
  const pauseDurationMinutes = Math.max(
    1,
    Math.round((now.getTime() - new Date(startedAt).getTime()) / 60000),
  );

  shift.pauses.push({
    _id: new mongoose.Types.ObjectId(),
    startedAt,
    endedAt: now,
    durationMinutes: pauseDurationMinutes,
    reason: shift.currentPauseReason || 'break',
    notes: shift.currentPauseNotes || '',
  });

  shift.totalPausedMinutes = (shift.totalPausedMinutes || 0) + pauseDurationMinutes;
  shift.isPaused = false;
  shift.currentPauseStartedAt = null;
  shift.currentPauseReason = null;
  shift.currentPauseNotes = '';

  await shift.save();
  const auditActor =
    typeof actorId === 'string' && mongoose.isValidObjectId(actorId)
      ? new mongoose.Types.ObjectId(actorId)
      : typeof actorId === 'string'
        ? undefined
        : actorId;
  await audit(auditActor, 'doctor.resume', `${date}:resumed_after=${pauseDurationMinutes}m`);
  return publicDoctorShift(shift.toObject());
}

export async function resetDoctorShift(
  date: string,
  actorId?: string | mongoose.Types.ObjectId,
): Promise<DoctorShiftPublic> {
  const activeSession = await Appointment.exists({
    date,
    status: 'confirmed',
    sessionStartedAt: { $ne: null },
    sessionEndedAt: null,
  });
  if (activeSession) {
    throw new ApiError(
      409,
      'ACTIVE_SESSION_EXISTS',
      'يوجد كشف جارٍ داخل الغرفة حالياً. أرجع الحالة للصالة أولاً ثم أعد ضبط اليوم.',
    );
  }
  const completedToday = await Appointment.exists({ date, status: 'completed' });
  if (completedToday) {
    throw new ApiError(
      409,
      'COMPLETED_VISITS_EXIST',
      'تم إنهاء كشوفات بالفعل اليوم، لذلك لا يمكن إلغاء بدء اليوم.',
    );
  }

  let shift = await DoctorShift.findOne({ date });
  if (!shift) {
    shift = await DoctorShift.create({
      date,
      doctorName: 'د. رنا ياسر الشوري',
      dayOpenedAt: null,
      startedAt: null,
      endedAt: null,
      isPaused: false,
      currentPauseStartedAt: null,
      currentPauseReason: null,
      currentPauseNotes: '',
      pauses: [],
      totalPausedMinutes: 0,
    });
  } else {
    shift.dayOpenedAt = null;
    shift.startedAt = null;
    shift.endedAt = null;
    shift.isPaused = false;
    shift.currentPauseStartedAt = null;
    shift.currentPauseReason = null;
    shift.currentPauseNotes = '';
    shift.pauses = [];
    shift.totalPausedMinutes = 0;
    await shift.save();
  }

  const auditActor =
    typeof actorId === 'string' && mongoose.isValidObjectId(actorId)
      ? new mongoose.Types.ObjectId(actorId)
      : typeof actorId === 'string'
        ? undefined
        : actorId;
  await audit(auditActor, 'doctor.day_reset', date);
  return publicDoctorShift(shift.toObject());
}
