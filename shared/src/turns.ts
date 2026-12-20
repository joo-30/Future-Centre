/**
 * Turn-based scheduling ("نظام الأدوار").
 *
 * The clinic sets how many patients it receives on a day. The working time of
 * that day (opening hours minus weekly breaks) is divided evenly into that many
 * turns. Each turn belongs to exactly one patient, whether booked on the website
 * or by the front desk, and its start is the patient's approximate arrival time.
 * Turn starts are rounded to 5 minutes so they read naturally (1:00, 1:15, 1:35…).
 */

export interface TurnHours {
  start: string;
  end: string;
  breaks?: { start: string; end: string }[];
}

export interface TurnSlot {
  turnNumber: number;
  /** Minute of day the turn starts. */
  start: number;
  /** Minute of day the turn ends (the next turn's start, or the end of its working segment). */
  end: number;
}

/** Minutes patients are asked to arrive before their approximate time. */
export const TURN_ARRIVE_EARLY_MINUTES = 20;

const toMinutes = (value: string) => {
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
};

export const turnClock = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Working segments of a day: opening hours with breaks cut out. */
export function workingSegments(hours: TurnHours): { start: number; end: number }[] {
  const dayStart = toMinutes(hours.start);
  const dayEnd = toMinutes(hours.end);
  if (!(dayEnd > dayStart)) return [];
  const breaks = (hours.breaks || [])
    .map((b) => ({
      start: Math.max(dayStart, toMinutes(b.start)),
      end: Math.min(dayEnd, toMinutes(b.end)),
    }))
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start);
  const segments: { start: number; end: number }[] = [];
  let cursor = dayStart;
  for (const b of breaks) {
    if (b.start > cursor) segments.push({ start: cursor, end: b.start });
    cursor = Math.max(cursor, b.end);
  }
  if (dayEnd > cursor) segments.push({ start: cursor, end: dayEnd });
  return segments;
}

export function workingMinutes(hours: TurnHours) {
  return workingSegments(hours).reduce((sum, s) => sum + (s.end - s.start), 0);
}

/** Average minutes between two turns for a day with `limit` patients. */
export function turnPaceMinutes(hours: TurnHours, limit: number) {
  const total = workingMinutes(hours);
  if (!total || !(limit > 0)) return 0;
  return total / limit;
}

export function buildTurnGrid(hours: TurnHours, limit: number): TurnSlot[] {
  const segments = workingSegments(hours);
  const total = segments.reduce((sum, s) => sum + (s.end - s.start), 0);
  const count = Math.floor(limit);
  if (!total || !(count > 0)) return [];

  const toClock = (offset: number) => {
    let remaining = offset;
    for (let i = 0; i < segments.length; i++) {
      const len = segments[i].end - segments[i].start;
      if (remaining < len) return { minute: segments[i].start + remaining, segment: i };
      remaining -= len;
    }
    return null;
  };

  const starts: { minute: number; segment: number }[] = [];
  for (let i = 0; i < count; i++) {
    const offset = Math.round((i * total) / count / 5) * 5;
    const at = toClock(offset);
    if (!at) continue;
    const last = starts[starts.length - 1];
    // When the day holds more turns than 5-minute steps, extra turns are dropped.
    if (last && at.minute <= last.minute) continue;
    starts.push(at);
  }

  return starts.map((s, idx) => {
    const next = starts[idx + 1];
    const end = next && next.segment === s.segment ? next.minute : segments[s.segment].end;
    return { turnNumber: idx + 1, start: s.minute, end };
  });
}

/** The turn whose time range contains `minute`, if any. */
export function turnAt(grid: TurnSlot[], minute: number) {
  return grid.find((t) => minute >= t.start && minute < t.end) || null;
}

export interface TurnAppointmentSnapshot {
  id: string;
  startMinute: number;
  endMinute: number;
  turnNumber?: number | null;
}

/**
 * Returns the next sequential turn number for a day based solely on actual active
 * bookings (starting from 1, skipping any turn number already held by an active booking).
 */
export function nextSequentialTurnNumber(
  appointments: Pick<TurnAppointmentSnapshot, 'turnNumber'>[],
): number {
  const used = new Set<number>();
  for (const a of appointments) {
    if (typeof a.turnNumber === 'number' && a.turnNumber > 0) {
      used.add(a.turnNumber);
    }
  }
  let candidate = appointments.length + 1;
  while (used.has(candidate)) candidate++;
  return candidate;
}
