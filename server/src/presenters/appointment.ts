import type { AppointmentPublic, ClinicQueueStage } from '@future/shared';
import { DateTime } from 'luxon';
import { type AppointmentRecord } from '../models/appointment.model.js';
import { generateSignedQrToken } from '../services/qr.service.js';

/**
 * Present patients enter by their booked turn: a patient who arrives late goes in right
 * after whoever is inside, ahead of later turns. A manual reorder (queueOrder) wins.
 */
export function waitingQueueKey(
  a: Pick<AppointmentRecord, 'queueOrder' | 'date' | 'time' | 'turnNumber'>,
) {
  if (typeof a.queueOrder === 'number') return a.queueOrder;
  const scheduled = DateTime.fromISO(`${a.date}T${a.time}`, { zone: 'Africa/Cairo' });
  const base = scheduled.isValid ? scheduled.toMillis() : Number.MAX_SAFE_INTEGER;
  return typeof a.turnNumber === 'number' && a.turnNumber > 0 ? base + a.turnNumber : base;
}

function resolveQueueStage(a: AppointmentRecord): ClinicQueueStage {
  if (a.status === 'completed' || a.sessionEndedAt) return 'completed';
  if (a.sessionStartedAt && a.status === 'confirmed') return 'in_session';
  if (a.arrivedAt && a.status === 'confirmed') return 'waiting';
  return 'booked';
}

export function publicAppointment(appointment: AppointmentRecord): AppointmentPublic {
  return {
    reference: appointment.reference,
    serviceId: appointment.serviceId,
    serviceTitle: appointment.serviceTitle,
    date: appointment.date,
    time: appointment.time,
    duration: appointment.duration,
    plannedDurationMinutes:
      typeof appointment.plannedDurationMinutes === 'number'
        ? appointment.plannedDurationMinutes
        : appointment.duration,
    safetyBufferMinutes:
      typeof appointment.safetyBufferMinutes === 'number' ? appointment.safetyBufferMinutes : 0,
    bookedDurationMinutes:
      typeof appointment.bookedDurationMinutes === 'number'
        ? appointment.bookedDurationMinutes
        : appointment.duration,
    bookingSource:
      appointment.bookingSource ||
      (appointment.history?.[0]?.actor === 'admin' ? 'admin' : 'website'),
    overlapOverridden: Boolean(appointment.overlapOverridden),
    turnNumber: typeof appointment.turnNumber === 'number' ? appointment.turnNumber : null,
    turnSpan: typeof appointment.turnSpan === 'number' ? appointment.turnSpan : 1,
    isQueueOnly: Boolean(appointment.isQueueOnly),
    status: appointment.status,
    firstName: appointment.name.split(/\s+/)[0],
    phoneMasked: appointment.phone
      ? `${appointment.phone.slice(0, 5)} •••• ${appointment.phone.slice(-4)}`
      : '',
    price: appointment.price,
    holdUntil: appointment.holdUntil?.toISOString() ?? null,
    queueStage: resolveQueueStage(appointment),
    arrivedAt: appointment.arrivedAt ? new Date(appointment.arrivedAt).toISOString() : null,
    sessionStartedAt: appointment.sessionStartedAt
      ? new Date(appointment.sessionStartedAt).toISOString()
      : null,
    sessionEndedAt: appointment.sessionEndedAt
      ? new Date(appointment.sessionEndedAt).toISOString()
      : null,
    actualDurationMinutes:
      typeof appointment.actualDurationMinutes === 'number'
        ? appointment.actualDurationMinutes
        : null,
    queueOrder: typeof appointment.queueOrder === 'number' ? appointment.queueOrder : null,
    queueSortKey: waitingQueueKey(appointment),
    history: (appointment.history || []).map((h) => ({
      status: h.status,
      at: new Date(h.at).toISOString(),
      message: h.message,
    })),
    reschedule: appointment.reschedule
      ? {
          ...appointment.reschedule,
          requestedAt: new Date(appointment.reschedule.requestedAt).toISOString(),
        }
      : null,
    canCancel:
      ['pending', 'confirmed'].includes(appointment.status) &&
      DateTime.fromISO(`${appointment.date}T${appointment.time}`, { zone: 'Africa/Cairo' }) >
        DateTime.now(),
    canReschedule:
      ['pending', 'confirmed'].includes(appointment.status) &&
      DateTime.fromISO(`${appointment.date}T${appointment.time}`, { zone: 'Africa/Cairo' }) >
        DateTime.now(),
    qrToken: generateSignedQrToken(appointment.reference, appointment.date, appointment.time),
    driftAnalysis: appointment.driftAnalysis || undefined,
    channel: appointment.channel || 'clinic',
    onlineDetails: appointment.onlineDetails || null,
    age: typeof appointment.age === 'number' ? appointment.age : null,
    ...(appointment.recordedByName ? { recordedByName: appointment.recordedByName } : {}),
    subscriptionId: appointment.subscriptionId ? String(appointment.subscriptionId) : null,
    subscriptionSessionNumber:
      typeof appointment.subscriptionSessionNumber === 'number'
        ? appointment.subscriptionSessionNumber
        : null,
    ...(appointment.subscriptionTitle ? { subscriptionTitle: appointment.subscriptionTitle } : {}),
  };
}
