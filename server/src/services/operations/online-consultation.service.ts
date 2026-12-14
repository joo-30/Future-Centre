import type {
  ConsultationChannel,
  OnlineChannelType,
  OnlineConsultationDetails,
  OnlineInterruption,
  OnlineInterruptionReason,
} from '@future/shared';
import { onlineInterruptionLabels } from '@future/shared';
import mongoose from 'mongoose';
import { ApiError } from '../../lib/api-error.js';
import { Appointment, type AppointmentRecord } from '../../models/appointment.model.js';
import { audit } from '../audit.service.js';

function ensureOnlineDetails(
  appt: AppointmentRecord,
  channelType: OnlineChannelType = 'whatsapp',
): OnlineConsultationDetails {
  if (appt.onlineDetails) {
    return { ...appt.onlineDetails };
  }
  return {
    channelType: channelType || 'whatsapp',
    patientJoinedAt: null,
    sessionStartedAt: null,
    sessionEndedAt: null,
    isInterrupted: false,
    currentInterruptionStartedAt: null,
    currentInterruptionReason: null,
    currentInterruptionNotes: '',
    interruptions: [],
    totalInterruptedMinutes: 0,
    netDurationMinutes: null,
    totalElapsedMinutes: null,
    status: 'booked',
    notes: '',
  };
}

export async function setAppointmentChannel(
  reference: string,
  channel: ConsultationChannel,
  channelType: OnlineChannelType = 'whatsapp',
  actorId?: string | mongoose.Types.ObjectId,
): Promise<AppointmentRecord> {
  const appt = await Appointment.findOne({ reference: reference.toUpperCase() });
  if (!appt) throw new ApiError(404, 'NOT_FOUND', 'الحجز غير موجود.');

  appt.channel = channel;
  if (channel === 'online') {
    appt.onlineDetails = ensureOnlineDetails(appt, channelType);
    appt.onlineDetails.channelType = channelType;
    appt.markModified('onlineDetails');
  }
  await appt.save();
  await audit(actorId, 'appointment.set_channel', `${reference}:${channel}:${channelType}`);
  return appt;
}

export async function recordOnlinePatientJoin(
  reference: string,
  joinedAt: Date = new Date(),
  actorId?: string | mongoose.Types.ObjectId,
): Promise<AppointmentRecord> {
  const appt = await Appointment.findOne({ reference: reference.toUpperCase() });
  if (!appt) throw new ApiError(404, 'NOT_FOUND', 'الحجز غير موجود.');

  appt.channel = 'online';
  const online = ensureOnlineDetails(appt);
  online.patientJoinedAt = joinedAt.toISOString();
  online.status = online.sessionStartedAt ? 'in_session' : 'waiting';
  appt.onlineDetails = online;
  if (!appt.arrivedAt) {
    appt.arrivedAt = joinedAt;
  }

  appt.history.push({
    status: appt.status,
    at: joinedAt,
    message: 'المريض جاهز في انتظار الاستشارة الأونلاين',
    actor: 'system',
  });

  appt.markModified('onlineDetails');
  await appt.save();
  await audit(actorId, 'online_consultation.patient_join', reference);
  return appt;
}

export async function startOnlineConsultation(
  reference: string,
  startedAt: Date = new Date(),
  actorId?: string | mongoose.Types.ObjectId,
): Promise<AppointmentRecord> {
  const appt = await Appointment.findOne({ reference: reference.toUpperCase() });
  if (!appt) throw new ApiError(404, 'NOT_FOUND', 'الحجز غير موجود.');

  appt.channel = 'online';
  const online = ensureOnlineDetails(appt);

  online.sessionStartedAt = startedAt.toISOString();
  online.status = 'in_session';
  online.isInterrupted = false;
  appt.sessionStartedAt = startedAt;
  appt.onlineDetails = online;

  appt.history.push({
    status: 'confirmed',
    at: startedAt,
    message: 'بدأت الاستشارة الأونلاين فعلياً مع الطبيبة',
    actor: 'doctor',
  });

  appt.markModified('onlineDetails');
  await appt.save();
  await audit(actorId, 'online_consultation.start', reference);
  return appt;
}

export async function interruptOnlineConsultation(
  reference: string,
  reason: OnlineInterruptionReason,
  notes: string = '',
  interruptedAt: Date = new Date(),
  actorId?: string | mongoose.Types.ObjectId,
): Promise<AppointmentRecord> {
  const appt = await Appointment.findOne({ reference: reference.toUpperCase() });
  if (!appt) throw new ApiError(404, 'NOT_FOUND', 'الحجز غير موجود.');

  appt.channel = 'online';
  const online = ensureOnlineDetails(appt);

  if (!online.sessionStartedAt && !appt.sessionStartedAt) {
    throw new ApiError(400, 'NOT_STARTED', 'لا يمكن تسجيل انقطاع قبل بدء الاستشارة فعلياً.');
  }
  if (!online.sessionStartedAt && appt.sessionStartedAt) {
    online.sessionStartedAt = appt.sessionStartedAt.toISOString();
  }

  online.isInterrupted = true;
  online.currentInterruptionStartedAt = interruptedAt.toISOString();
  online.currentInterruptionReason = reason;
  online.currentInterruptionNotes = notes.trim();
  online.status = 'interrupted';
  appt.onlineDetails = online;

  const reasonLabel = onlineInterruptionLabels[reason] || reason;
  appt.history.push({
    status: appt.status,
    at: interruptedAt,
    message: `انقطاع مؤقت في الاستشارة الأونلاين: ${reasonLabel}${notes ? ` (${notes})` : ''}`,
    actor: 'doctor',
  });

  appt.markModified('onlineDetails');
  await appt.save();
  await audit(actorId, 'online_consultation.interrupt', `${reference}:${reason}`);
  return appt;
}

export async function resumeOnlineConsultation(
  reference: string,
  resumedAt: Date = new Date(),
  actorId?: string | mongoose.Types.ObjectId,
): Promise<AppointmentRecord> {
  const appt = await Appointment.findOne({ reference: reference.toUpperCase() });
  if (!appt) throw new ApiError(404, 'NOT_FOUND', 'الحجز غير موجود.');

  const online = ensureOnlineDetails(appt);
  if (!online.isInterrupted || !online.currentInterruptionStartedAt) {
    throw new ApiError(400, 'NOT_INTERRUPTED', 'الاستشارة ليست في حالة انقطاع مؤقت.');
  }

  const startMs = new Date(online.currentInterruptionStartedAt).getTime();
  const resumedMs = resumedAt.getTime();
  const durationMinutes = Math.max(1, Math.round((resumedMs - startMs) / (1000 * 60)));

  const entry: OnlineInterruption = {
    id: new mongoose.Types.ObjectId().toString(),
    startedAt: online.currentInterruptionStartedAt,
    endedAt: resumedAt.toISOString(),
    durationMinutes,
    reason: online.currentInterruptionReason || 'other',
    notes: online.currentInterruptionNotes || '',
  };

  online.interruptions.push(entry);
  online.totalInterruptedMinutes = (online.totalInterruptedMinutes || 0) + durationMinutes;
  online.isInterrupted = false;
  online.currentInterruptionStartedAt = null;
  online.currentInterruptionReason = null;
  online.currentInterruptionNotes = '';
  online.status = 'resumed';
  appt.onlineDetails = online;

  appt.history.push({
    status: appt.status,
    at: resumedAt,
    message: `تم استئناف الاستشارة الأونلاين بعد انقطاع دام ${durationMinutes} دقيقة`,
    actor: 'doctor',
  });

  appt.markModified('onlineDetails');
  await appt.save();
  await audit(actorId, 'online_consultation.resume', `${reference}:${durationMinutes}min`);
  return appt;
}

export async function completeOnlineConsultation(
  reference: string,
  endedAt: Date = new Date(),
  notes: string = '',
  actorId?: string | mongoose.Types.ObjectId,
): Promise<AppointmentRecord> {
  const appt = await Appointment.findOne({ reference: reference.toUpperCase() });
  if (!appt) throw new ApiError(404, 'NOT_FOUND', 'الحجز غير موجود.');

  const online = ensureOnlineDetails(appt);
  if (!online.sessionStartedAt && !appt.sessionStartedAt) {
    throw new ApiError(400, 'NOT_STARTED', 'لا يمكن إتمام الاستشارة دون أن تكون قد بدأت فعلياً.');
  }

  // If currently interrupted, auto-close the active interruption
  if (online.isInterrupted && online.currentInterruptionStartedAt) {
    const startMs = new Date(online.currentInterruptionStartedAt).getTime();
    const durationMinutes = Math.max(1, Math.round((endedAt.getTime() - startMs) / (1000 * 60)));
    online.interruptions.push({
      id: new mongoose.Types.ObjectId().toString(),
      startedAt: online.currentInterruptionStartedAt,
      endedAt: endedAt.toISOString(),
      durationMinutes,
      reason: online.currentInterruptionReason || 'other',
      notes: online.currentInterruptionNotes || '',
    });
    online.totalInterruptedMinutes = (online.totalInterruptedMinutes || 0) + durationMinutes;
    online.isInterrupted = false;
  }

  const startIso = online.sessionStartedAt || appt.sessionStartedAt!.toISOString();
  const startMs = new Date(startIso).getTime();
  const endMs = endedAt.getTime();
  const totalElapsedMinutes = Math.max(1, Math.round((endMs - startMs) / (1000 * 60)));
  const netDurationMinutes = Math.max(
    1,
    totalElapsedMinutes - (online.totalInterruptedMinutes || 0),
  );

  online.sessionEndedAt = endedAt.toISOString();
  online.totalElapsedMinutes = totalElapsedMinutes;
  online.netDurationMinutes = netDurationMinutes;
  online.status = 'completed';
  if (notes.trim()) online.notes = notes.trim();

  appt.onlineDetails = online;
  appt.sessionEndedAt = endedAt;
  appt.actualDurationMinutes = netDurationMinutes;
  appt.status = 'completed';

  appt.history.push({
    status: 'completed',
    at: endedAt,
    message: `اكتملت الاستشارة الأونلاين (المدة الفعلية: ${netDurationMinutes} دقيقة، إجمالي الانقطاعات: ${online.totalInterruptedMinutes} دقيقة)${notes ? ` — ${notes}` : ''}`,
    actor: 'doctor',
  });

  appt.markModified('onlineDetails');
  await appt.save();
  await audit(
    actorId,
    'online_consultation.complete',
    `${reference}:net=${netDurationMinutes}min:total=${totalElapsedMinutes}min`,
  );
  return appt;
}
