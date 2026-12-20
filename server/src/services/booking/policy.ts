import {
  buildTurnGrid,
  nextSequentialTurnNumber,
  turnPaceMinutes,
  type Availability,
  type DayHours,
  type TurnAppointmentSnapshot,
  type TurnSlot,
} from '@future/shared';
import { DateTime } from 'luxon';
import { ApiError } from '../../lib/api-error.js';
import { type ClinicRecord } from '../../models/clinic.model.js';

export const minutes = (value: string) => {
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
};

export const timeString = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const overlap = (a: number, b: number, c: number, d: number) => a < d && b > c;

export const cells = (start: number, end: number) =>
  Array.from(
    { length: Math.ceil(end / 5) - Math.floor(start / 5) },
    (_, i) => Math.floor(start / 5) * 5 + i * 5,
  );

export function resolveBookingPlanning(
  service: { duration?: number; plannedDurationMinutes?: number | null },
  clinic: Pick<ClinicRecord, 'safetyBufferMinutes'>,
): {
  plannedDurationMinutes: number;
  safetyBufferMinutes: number;
  totalBookedMinutes: number;
  isInitialDefault: boolean;
} {
  const hasExplicit =
    typeof service.plannedDurationMinutes === 'number' && service.plannedDurationMinutes > 0;
  const plannedDurationMinutes = hasExplicit
    ? service.plannedDurationMinutes!
    : Math.max(5, Number(service.duration) || 30);
  const safetyBufferMinutes = Math.max(0, Math.min(30, Number(clinic.safetyBufferMinutes) || 0));
  return {
    plannedDurationMinutes,
    safetyBufferMinutes,
    totalBookedMinutes: plannedDurationMinutes + safetyBufferMinutes,
    isInitialDefault: !hasExplicit,
  };
}

export function slotPolicy(
  clinic: ClinicRecord,
  date: string,
  time: string,
  duration: number,
  now = DateTime.now(),
  options?: { allowPast?: boolean; allowClosedDay?: boolean; allowAfterHours?: boolean },
): { ok: boolean; reason: Availability['slots'][number]['reason'] } {
  const day = DateTime.fromISO(date, { zone: clinic.timezone });
  const today = now.setZone(clinic.timezone).startOf('day');
  const start = minutes(time);
  const end = start + duration;
  if (!day.isValid || (!options?.allowPast && (day < today || day > today.plus({ days: 90 }))))
    return { ok: false, reason: 'past' };
  const instant = DateTime.fromISO(`${date}T${time}`, { zone: clinic.timezone });
  if (!instant.isValid || (!options?.allowPast && instant <= now.plus({ minutes: 15 })))
    return { ok: false, reason: 'past' };
  const hours = clinic.hours.find((h) => h.weekday === day.weekday);
  if (!hours?.open) {
    if (!options?.allowClosedDay) return { ok: false, reason: 'blocked' };
    return { ok: true, reason: 'available' };
  }
  if (!options?.allowAfterHours && (start < minutes(hours.start) || end > minutes(hours.end)))
    return { ok: false, reason: 'blocked' };
  if (
    hours.breaks.some((b) => overlap(start, end, minutes(b.start), minutes(b.end))) ||
    clinic.blocks.some(
      (b) => b.date === date && overlap(start, end, minutes(b.start), minutes(b.end)),
    )
  )
    return { ok: false, reason: 'blocked' };
  return { ok: true, reason: 'available' };
}

type LimitClinic = Pick<ClinicRecord, 'dailyLimit' | 'timezone'>;

/** Patients allowed on `date`: date override, then weekday limit, then the default. */
export function resolveDayLimit(clinic: LimitClinic, date: string): number {
  const limits = clinic.dailyLimit;
  if (!limits) return 20;
  const weekday = String(
    DateTime.fromISO(date, { zone: clinic.timezone || 'Africa/Cairo' }).weekday,
  );
  const read = (source: unknown, key: string) =>
    source instanceof Map ? source.get(key) : (source as Record<string, number> | undefined)?.[key];
  return (
    Number(read(limits.dateOverrides, date)) ||
    Number(read(limits.weekdayLimits, weekday)) ||
    Number(limits.maxPatients) ||
    20
  );
}

/**
 * Turn mode is on whenever the clinic uses a daily patient limit: the day's working
 * time is split evenly into that many turns, shared by website and front-desk bookings.
 */
export const isTurnMode = (clinic: Pick<ClinicRecord, 'dailyLimit'>) =>
  Boolean(clinic.dailyLimit?.enabled);

/**
 * The turn grid for `date`. For a closed weekday the admin may still book; then the
 * hours of the first open weekday are used, matching the manual-booking fallback.
 */
export function dayTurnGrid(
  clinic: Pick<ClinicRecord, 'dailyLimit' | 'timezone' | 'hours'>,
  date: string,
  options?: { allowClosedDay?: boolean },
): { grid: TurnSlot[]; pace: number; hours: DayHours | null } {
  const day = DateTime.fromISO(date, { zone: clinic.timezone || 'Africa/Cairo' });
  let hours = clinic.hours.find((h) => h.weekday === day.weekday) || null;
  if (!hours?.open)
    hours = options?.allowClosedDay ? clinic.hours.find((h) => h.open) || null : null;
  if (!hours) return { grid: [], pace: 0, hours: null };
  const limit = resolveDayLimit(clinic, date);
  return { grid: buildTurnGrid(hours, limit), pace: turnPaceMinutes(hours, limit), hours };
}

/**
 * The time range a booking at `minute` holds in turn mode. Website bookings must start
 * exactly on a turn; the front desk may enter any time inside a turn (a walk-in at 3:07
 * takes the 3:00 turn). A long visit also holds the following turn.
 */
export function resolveTurnRange(
  grid: TurnSlot[],
  minute: number,
  options: { exact: boolean; longVisit?: boolean },
): { turnNumber: number; start: number; end: number; span: number } | null {
  const idx = grid.findIndex((t) =>
    options.exact ? t.start === minute : minute >= t.start && minute < t.end,
  );
  if (idx === -1) return null;
  const turn = grid[idx];
  const next = grid[idx + 1];
  if (options.longVisit && next)
    return { turnNumber: turn.turnNumber, start: turn.start, end: next.end, span: 2 };
  return { turnNumber: turn.turnNumber, start: turn.start, end: turn.end, span: 1 };
}

export function clinicNowMinute(
  clinic: Pick<ClinicRecord, 'timezone'>,
  date: string,
  now: DateTime = DateTime.now(),
): number {
  const nowInZone = now.setZone(clinic.timezone || 'Africa/Cairo');
  const todayIso = nowInZone.toISODate();
  if (!todayIso || date === todayIso) return nowInZone.hour * 60 + nowInZone.minute;
  if (date > todayIso) return -1;
  return 24 * 60;
}

export interface TurnDocLike {
  _id: unknown;
  time: string;
  startMinute?: number | null;
  endMinute?: number | null;
  duration?: number | null;
  bookedDurationMinutes?: number | null;
  turnNumber?: number | null;
  status: string;
  isQueueOnly?: boolean;
}

export function toTurnSnapshots(docs: TurnDocLike[]): TurnAppointmentSnapshot[] {
  return docs.map((a) => {
    const startMinute = typeof a.startMinute === 'number' ? a.startMinute : minutes(a.time);
    const endMinute = a.isQueueOnly
      ? startMinute
      : typeof a.endMinute === 'number'
        ? a.endMinute
        : startMinute + (a.bookedDurationMinutes || a.duration || 0);
    return {
      id: String(a._id),
      startMinute,
      endMinute,
      turnNumber: a.turnNumber,
    };
  });
}

export { nextSequentialTurnNumber };

export function validateHours(hours: DayHours[]) {
  if (hours.length !== 7 || new Set(hours.map((h) => h.weekday)).size !== 7)
    throw new ApiError(400, 'INVALID_SCHEDULE', 'حددي أيام الأسبوع السبعة مرة واحدة.');
  for (const day of hours) {
    if (minutes(day.end) <= minutes(day.start))
      throw new ApiError(400, 'INVALID_SCHEDULE', 'وقت نهاية العمل يجب أن يكون بعد بدايته.');
    for (const b of day.breaks) {
      if (
        minutes(b.end) <= minutes(b.start) ||
        minutes(b.start) < minutes(day.start) ||
        minutes(b.end) > minutes(day.end)
      )
        throw new ApiError(400, 'INVALID_SCHEDULE', 'راجعي أوقات الاستراحة داخل وقت العمل.');
    }
  }
}
