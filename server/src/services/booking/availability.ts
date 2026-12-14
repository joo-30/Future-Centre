import type { Availability } from '@future/shared';
import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import { ApiError } from '../../lib/api-error.js';
import { Appointment, type AppointmentRecord } from '../../models/appointment.model.js';
import { Clinic, type ClinicRecord } from '../../models/clinic.model.js';
import { Reservation } from '../../models/reservation.model.js';
import { ServiceModel } from '../../models/service.model.js';
import {
  cells,
  dayTurnGrid,
  isTurnMode,
  minutes,
  resolveBookingPlanning,
  resolveDayLimit,
  slotPolicy,
  timeString,
} from './policy.js';
import { expirePending } from './reservations.js';

type ClinicDoc = ClinicRecord;

/**
 * Turn mode: one slot per turn. A turn is taken as soon as any booking (website, front
 * desk, or an older duration-based booking) holds any minute inside it.
 */
async function buildTurnSlots(params: {
  clinic: ClinicDoc;
  date: string;
  ignoreAppointment?: string;
  allowPast?: boolean;
  allowClosedDay?: boolean;
}) {
  const { clinic, date, ignoreAppointment, allowPast = false, allowClosedDay = false } = params;
  const { grid, pace } = dayTurnGrid(clinic, date, { allowClosedDay });
  const [locks, bookedCount] = await Promise.all([
    Reservation.find({
      provider: 'main',
      date,
      ...(ignoreAppointment
        ? { appointmentId: { $ne: new mongoose.Types.ObjectId(ignoreAppointment) } }
        : {}),
    })
      .select('minute')
      .lean(),
    Appointment.countDocuments({
      date,
      status: { $in: ['pending', 'confirmed', 'completed'] },
      ...(ignoreAppointment
        ? { _id: { $ne: new mongoose.Types.ObjectId(ignoreAppointment) } }
        : {}),
    }),
  ]);
  const taken = new Set(locks.map((l) => l.minute));
  const slots: Availability['slots'] = grid.map((turn) => {
    const time = timeString(turn.start);
    const policy = slotPolicy(clinic, date, time, turn.end - turn.start, DateTime.now(), {
      allowPast,
      allowClosedDay,
    });
    const busy = cells(turn.start, turn.end).some((m) => taken.has(m));
    return {
      time,
      endTime: timeString(turn.end),
      turnNumber: turn.turnNumber,
      available: policy.ok && !busy,
      reason: busy ? 'booked' : policy.ok ? 'available' : policy.reason,
      bookedCount: busy ? 1 : 0,
      capacity: 1,
    };
  });
  return { slots, bookedCount, pace, grid, taken };
}

async function buildUnifiedSlots(params: {
  clinic: ClinicDoc;
  serviceId: string;
  date: string;
  totalBookedMinutes: number;
  dayStartMin: number;
  dayEndMin: number;
  ignoreAppointment?: string;
  allowPast?: boolean;
  allowClosedDay?: boolean;
}) {
  const {
    clinic,
    date,
    totalBookedMinutes,
    dayStartMin,
    dayEndMin,
    ignoreAppointment,
    allowPast = false,
    allowClosedDay = false,
  } = params;

  const [locks, dayAppts] = await Promise.all([
    Reservation.find({
      provider: 'main',
      date,
      ...(ignoreAppointment
        ? { appointmentId: { $ne: new mongoose.Types.ObjectId(ignoreAppointment) } }
        : {}),
    }).lean(),
    Appointment.find({
      date,
      status: { $in: ['pending', 'confirmed', 'completed'] },
    })
      .select('_id time startMinute endMinute duration bookedDurationMinutes')
      .lean(),
  ]);

  const occupiedByMinute = new Map<number, Set<number>>();
  const apptBounds = new Map<string, { minM: number; maxM: number }>();

  for (const l of locks) {
    let set = occupiedByMinute.get(l.minute);
    if (!set) {
      set = new Set<number>();
      occupiedByMinute.set(l.minute, set);
    }
    set.add(l.slotIndex ?? 0);

    const k = String(l.appointmentId);
    const prev = apptBounds.get(k);
    if (!prev) {
      apptBounds.set(k, { minM: l.minute, maxM: l.minute + 5 });
    } else {
      if (l.minute < prev.minM) prev.minM = l.minute;
      if (l.minute + 5 > prev.maxM) prev.maxM = l.minute + 5;
    }
  }

  const slotCapacity = Math.max(1, Number(clinic.dailyLimit?.slotCapacity) || 1);
  const step = Math.max(5, Number(clinic.dailyLimit?.slotIntervalMinutes) || 30);

  const candidateSet = new Set<number>();
  for (let start = dayStartMin; start + totalBookedMinutes <= dayEndMin; start += step) {
    candidateSet.add(start);
  }
  for (const b of apptBounds.values()) {
    if (b.minM >= dayStartMin && b.minM + totalBookedMinutes <= dayEndMin) candidateSet.add(b.minM);
    if (b.maxM >= dayStartMin && b.maxM + totalBookedMinutes <= dayEndMin) candidateSet.add(b.maxM);
  }
  for (const a of dayAppts) {
    const aStart = typeof a.startMinute === 'number' ? a.startMinute : minutes(a.time);
    const aEnd =
      typeof a.endMinute === 'number'
        ? a.endMinute
        : aStart + (a.bookedDurationMinutes || a.duration || totalBookedMinutes);
    if (aStart >= dayStartMin && aStart + totalBookedMinutes <= dayEndMin) candidateSet.add(aStart);
    if (aEnd >= dayStartMin && aEnd + totalBookedMinutes <= dayEndMin) candidateSet.add(aEnd);
  }

  const sortedCandidates = Array.from(candidateSet).sort((a, b) => a - b);
  const slots: Availability['slots'] = [];

  for (const start of sortedCandidates) {
    const time = timeString(start);
    const policy = slotPolicy(clinic, date, time, totalBookedMinutes, DateTime.now(), {
      allowPast,
      allowClosedDay,
    });
    const usedIndices = new Set<number>();
    for (const m of cells(start, start + totalBookedMinutes)) {
      const set = occupiedByMinute.get(m);
      if (set) {
        for (const idx of set) usedIndices.add(idx);
      }
    }
    const busy = usedIndices.size >= slotCapacity;
    const reason: Availability['slots'][number]['reason'] = busy
      ? 'booked'
      : policy.ok
        ? 'available'
        : policy.reason;

    slots.push({
      time,
      available: policy.ok && !busy,
      reason,
      bookedCount: usedIndices.size,
      capacity: slotCapacity,
    });
  }

  const activeBookedCount = ignoreAppointment
    ? dayAppts.filter((a) => String(a._id) !== ignoreAppointment).length
    : dayAppts.length;

  return { slots, bookedCount: activeBookedCount };
}

function dailyCapacityFor(
  clinic: ClinicDoc,
  date: string,
  bookedCount: number,
): Availability['dailyCapacity'] {
  if (!clinic.dailyLimit?.enabled) return undefined;
  const limit = resolveDayLimit(clinic, date);
  return {
    limit,
    remaining: Math.max(0, limit - bookedCount),
    bookedCount,
    isFull: bookedCount >= limit,
    showToPatients: clinic.dailyLimit.showToPatients !== false,
  };
}

const closedForCapacityMessage =
  'عفواً، اكتمل الحد الأقصى للحجوزات لهذا اليوم لضمان أعلى جودة رعاية لكل مريض. يُرجى اختيار موعد في يوم آخر.';

export async function availability(
  serviceId: string,
  date: string,
  snapshotDuration?: number,
  ignoreAppointment?: string,
): Promise<Availability> {
  await expirePending();
  const [clinic, service] = await Promise.all([
    Clinic.findOne({ key: 'main' }).lean(),
    ServiceModel.findOne({ id: serviceId }).lean(),
  ]);
  if (!clinic || !service) throw new ApiError(404, 'NOT_FOUND', 'الخدمة غير متاحة.');

  const resolved = resolveBookingPlanning(service, clinic);
  const planning =
    typeof snapshotDuration === 'number' && snapshotDuration > 0
      ? {
          plannedDurationMinutes: snapshotDuration,
          safetyBufferMinutes: 0,
          totalBlockedMinutes: snapshotDuration,
          isInitialDefault: false,
        }
      : {
          plannedDurationMinutes: resolved.plannedDurationMinutes,
          safetyBufferMinutes: resolved.safetyBufferMinutes,
          totalBlockedMinutes: resolved.totalBookedMinutes,
          isInitialDefault: resolved.isInitialDefault,
        };

  const day = DateTime.fromISO(date, { zone: clinic.timezone });
  if (!day.isValid) throw new ApiError(400, 'INVALID_DATE', 'اختاري يومًا صحيحًا.');
  const today = DateTime.now().setZone(clinic.timezone).startOf('day');
  if (day < today || day > today.plus({ days: 90 }))
    throw new ApiError(400, 'INVALID_DATE', 'اختاري يومًا خلال التسعين يومًا القادمة.');
  const hours = clinic.hours.find((h) => h.weekday === day.weekday);
  const turnMode = isTurnMode(clinic);
  if (!hours?.open)
    return {
      date,
      serviceId,
      timezone: clinic.timezone,
      slots: [],
      closed: true,
      planning,
      mode: turnMode ? 'turns' : 'duration',
      message: 'المركز مغلق في هذا اليوم. اختاري يومًا آخر.',
    };

  if (turnMode) {
    const { slots, bookedCount, pace } = await buildTurnSlots({
      clinic,
      date,
      ignoreAppointment,
    });
    const dailyCapacity = dailyCapacityFor(clinic, date, bookedCount);
    if (dailyCapacity?.isFull)
      return {
        date,
        serviceId,
        timezone: clinic.timezone,
        slots: [],
        closed: true,
        planning,
        mode: 'turns',
        turnPaceMinutes: pace,
        message: clinic.dailyLimit?.closedMessage || closedForCapacityMessage,
        dailyCapacity,
      };
    return {
      date,
      serviceId,
      timezone: clinic.timezone,
      slots,
      closed: false,
      planning,
      mode: 'turns',
      turnPaceMinutes: pace,
      message: slots.some((s) => s.available)
        ? 'اختاري دورك. الوقت الظاهر تقريبي لدخولك.'
        : 'لا توجد أدوار متاحة في هذا اليوم. اختاري يومًا آخر.',
      dailyCapacity,
    };
  }

  // Optional Daily Capacity Limit (الإعداد الاختياري للحد اليومي)
  let dailyCapacityInfo: Availability['dailyCapacity'] = undefined;
  if (clinic.dailyLimit?.enabled) {
    const bookedCount = await Appointment.countDocuments({
      date,
      status: { $in: ['pending', 'confirmed', 'completed'] },
      ...(ignoreAppointment
        ? { _id: { $ne: new mongoose.Types.ObjectId(ignoreAppointment) } }
        : {}),
    });
    dailyCapacityInfo = dailyCapacityFor(clinic, date, bookedCount);
    if (dailyCapacityInfo?.isFull) {
      return {
        date,
        serviceId,
        timezone: clinic.timezone,
        slots: [],
        closed: true,
        planning,
        message: clinic.dailyLimit.closedMessage || closedForCapacityMessage,
        dailyCapacity: dailyCapacityInfo,
      };
    }
  }

  const { slots } = await buildUnifiedSlots({
    clinic,
    serviceId,
    date,
    totalBookedMinutes: planning.totalBlockedMinutes,
    dayStartMin: minutes(hours.start),
    dayEndMin: minutes(hours.end),
    ignoreAppointment,
    allowPast: false,
    allowClosedDay: false,
  });

  return {
    date,
    serviceId,
    timezone: clinic.timezone,
    slots,
    closed: false,
    planning,
    mode: 'duration',
    message: slots.some((s) => s.available)
      ? 'اختاري وقتًا متاحًا.'
      : 'لا توجد أوقات متاحة في هذا اليوم. اختاري يومًا آخر.',
    dailyCapacity: dailyCapacityInfo,
  };
}

export async function adminManualAvailability(
  serviceId: string,
  date: string,
): Promise<Availability> {
  await expirePending();
  const [clinic, service] = await Promise.all([
    Clinic.findOne({ key: 'main' }).lean(),
    ServiceModel.findOne({ id: serviceId }).lean(),
  ]);
  if (!clinic || !service) throw new ApiError(404, 'NOT_FOUND', 'الخدمة غير متاحة.');
  const day = DateTime.fromISO(date, { zone: clinic.timezone });
  if (!day.isValid) throw new ApiError(400, 'INVALID_DATE', 'اختاري يومًا صحيحًا.');

  const resolved = resolveBookingPlanning(service, clinic);
  const planning = {
    plannedDurationMinutes: resolved.plannedDurationMinutes,
    safetyBufferMinutes: resolved.safetyBufferMinutes,
    totalBlockedMinutes: resolved.totalBookedMinutes,
    isInitialDefault: resolved.isInitialDefault,
  };

  const hours = clinic.hours.find((h) => h.weekday === day.weekday);
  const closedMessage = 'اليوم عطلة أسبوعية (متاح للتسجيل الإداري عند اللزوم).';

  if (isTurnMode(clinic)) {
    const { slots, bookedCount, pace, grid } = await buildTurnSlots({
      clinic,
      date,
      allowPast: false,
      allowClosedDay: !hours?.open,
    });
    const dailyCapacity = dailyCapacityFor(clinic, date, bookedCount);
    const hasOpenGridTurn = slots.some((s) => s.available);

    if (dailyCapacity?.isFull || !hasOpenGridTurn) {
      const latestTurnDoc = await Appointment.findOne({
        date,
        status: { $in: ['pending', 'confirmed', 'completed'] },
        turnNumber: { $ne: null },
      })
        .sort({ turnNumber: -1 })
        .select('turnNumber')
        .lean();
      const nextTurnNum = Math.max(grid.length, bookedCount, latestTurnDoc?.turnNumber || 0) + 1;
      const activeHours = hours?.open ? hours : clinic.hours.find((h) => h.open);
      const anchorTime = activeHours?.end || '21:00';

      slots.push({
        time: anchorTime,
        endTime: anchorTime,
        turnNumber: nextTurnNum,
        available: true,
        reason: 'available',
        bookedCount: 0,
        capacity: 1,
        isExtraTurn: true,
      });
    }

    return {
      date,
      serviceId,
      timezone: clinic.timezone,
      slots,
      closed: !hours?.open,
      planning,
      mode: 'turns',
      turnPaceMinutes: pace,
      message: hours?.open ? 'اختر دور المريض.' : closedMessage,
      dailyCapacity,
    };
  }

  const openHours = clinic.hours.find((h) => h.open);
  const dayStartMin = hours?.open
    ? minutes(hours.start)
    : openHours
      ? minutes(openHours.start)
      : 13 * 60;
  const dayEndMin = hours?.open ? minutes(hours.end) : openHours ? minutes(openHours.end) : 20 * 60;

  const { slots, bookedCount: dailyBookedCount } = await buildUnifiedSlots({
    clinic,
    serviceId,
    date,
    totalBookedMinutes: planning.totalBlockedMinutes,
    dayStartMin,
    dayEndMin,
    allowPast: false,
    allowClosedDay: !hours?.open,
  });

  return {
    date,
    serviceId,
    timezone: clinic.timezone,
    slots,
    closed: !hours?.open,
    planning,
    mode: 'duration',
    message: hours?.open ? 'اختر وقت الموعد.' : closedMessage,
    dailyCapacity: dailyCapacityFor(clinic, date, dailyBookedCount),
  };
}

export async function appointmentAvailability(a: AppointmentRecord, date: string) {
  const result = await availability(
    a.serviceId,
    date,
    a.bookedDurationMinutes || a.duration,
    String(a._id),
  );
  if (date === a.date)
    result.slots = result.slots.map((s) =>
      s.time === a.time ? { ...s, available: false, reason: 'blocked' as const } : s,
    );
  return result;
}
