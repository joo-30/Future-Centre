import {
  buildTurnGrid,
  nextSequentialTurnNumber,
  turnClock,
  turnPaceMinutes,
} from '@future/shared';
import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { connectDatabase } from '../src/database/connect.js';
import { Appointment } from '../src/models/appointment.model.js';
import { Clinic } from '../src/models/clinic.model.js';
import { DoctorShift } from '../src/models/doctor-shift.model.js';
import { Reservation } from '../src/models/reservation.model.js';
import { startDoctorShift } from '../src/services/operations/doctor-shift.service.js';
import { computeWaitingPredictions } from '../src/services/operations/waiting-prediction.service.js';
import { seed } from '../src/seed.js';

describe('turn grid (pure)', () => {
  const day = { start: '13:00', end: '21:00', breaks: [] };

  it('splits the working day evenly into the daily limit', () => {
    const grid = buildTurnGrid(day, 24);
    expect(grid).toHaveLength(24);
    expect(turnPaceMinutes(day, 24)).toBe(20);
    expect(grid.slice(0, 3).map((t) => turnClock(t.start))).toEqual(['13:00', '13:20', '13:40']);
    expect(turnClock(grid[23].start)).toBe('20:40');
    expect(turnClock(grid[23].end)).toBe('21:00');
  });

  it.each([20, 30, 35, 45])('gives %i distinct, contiguous, 5-minute aligned turns', (limit) => {
    const grid = buildTurnGrid(day, limit);
    expect(grid).toHaveLength(limit);
    grid.forEach((t, i) => {
      expect(t.turnNumber).toBe(i + 1);
      expect(t.start % 5).toBe(0);
      expect(t.end).toBeGreaterThan(t.start);
      if (i > 0) expect(t.start).toBe(grid[i - 1].end);
    });
    expect(turnClock(grid[grid.length - 1].end)).toBe('21:00');
  });

  it('skips breaks and never places a turn inside one', () => {
    const grid = buildTurnGrid(
      { start: '10:00', end: '18:00', breaks: [{ start: '14:00', end: '14:30' }] },
      15,
    );
    expect(grid).toHaveLength(15);
    expect(grid.map((t) => turnClock(t.start))).toContain('14:30');
    expect(grid.some((t) => t.start < 14 * 60 + 30 && t.end > 14 * 60)).toBe(false);
  });

  it('caps the day at one turn per 5 minutes', () => {
    const grid = buildTurnGrid({ start: '13:00', end: '14:00', breaks: [] }, 30);
    expect(grid).toHaveLength(12);
  });

  it('counts sequentially from 1 based only on active bookings and skips collisions', () => {
    expect(nextSequentialTurnNumber([])).toBe(1);
    expect(nextSequentialTurnNumber([{ turnNumber: 1 }, { turnNumber: 2 }])).toBe(3);
    // If #2 was cancelled leaving #1 and #3, next turn skips #3 -> #4 (never reuses #2).
    expect(nextSequentialTurnNumber([{ turnNumber: 1 }, { turnNumber: 3 }])).toBe(4);
    // Legacy gaps (e.g. 13, 17, 18 with 3 active appointments) -> next is 4, never 19.
    expect(
      nextSequentialTurnNumber([{ turnNumber: 13 }, { turnNumber: 17 }, { turnNumber: 18 }]),
    ).toBe(4);
  });
});

const dbName = 'future_center_turns_test_' + Date.now();
const uri = `mongodb://127.0.0.1:27027/${dbName}?replicaSet=future-center`;
const app = createApp();

// Test seed hours: 10:00–18:00 with a 14:00–14:30 break (450 working minutes).
// 15 patients → one turn every 30 minutes: 10:00 … 13:30, then 14:30 … 17:30.
const LIMIT = 15;
const nextOpenDate = () => {
  let d = DateTime.now().setZone('Africa/Cairo').plus({ days: 2 });
  while (d.weekday === 5) d = d.plus({ days: 1 });
  return d.toISODate()!;
};
const website = (time: string, phone: string, date = nextOpenDate()) =>
  request(app).post('/api/appointments').set('Idempotency-Key', crypto.randomUUID()).send({
    serviceId: 'nutrition',
    date,
    time,
    name: 'مريض أدوار',
    phone,
    whatsapp: '',
    consent: true,
  });
const manual = (body: Record<string, unknown>) =>
  request(app)
    .post('/api/admin/manual-booking')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .set('Idempotency-Key', crypto.randomUUID())
    .send({
      serviceId: 'nutrition',
      date: nextOpenDate(),
      name: 'حالة عيادة',
      consent: true,
      ...body,
    });
const decide = (reference: string, body: Record<string, unknown>) =>
  request(app)
    .post(`/api/admin/appointments/${reference}/decision`)
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send(body);
const slots = async (date = nextOpenDate()) => {
  const r = await request(app).get('/api/availability').query({ serviceId: 'nutrition', date });
  expect(r.status).toBe(200);
  return r.body as {
    mode: string;
    turnPaceMinutes: number;
    closed: boolean;
    slots: {
      time: string;
      endTime: string;
      turnNumber: number;
      available: boolean;
      reason: string;
    }[];
  };
};
const slotAt = (body: Awaited<ReturnType<typeof slots>>, time: string) =>
  body.slots.find((s) => s.time === time)!;

beforeAll(async () => {
  if (!dbName.startsWith('future_center_turns_test_')) throw new Error('Unsafe test database');
  await connectDatabase(uri);
  await seed();
});
beforeEach(async () => {
  await Promise.all([
    Appointment.deleteMany({}),
    Reservation.deleteMany({}),
    DoctorShift.deleteMany({}),
  ]);
  await Clinic.updateOne(
    { key: 'main' },
    {
      $set: {
        blocks: [],
        safetyBufferMinutes: 0,
        'dailyLimit.enabled': true,
        'dailyLimit.maxPatients': LIMIT,
        'dailyLimit.weekdayLimits': {},
        'dailyLimit.dateOverrides': {},
        'dailyLimit.slotCapacity': 1,
      },
    },
  );
});
afterAll(async () => {
  if (mongoose.connection.name !== dbName || !dbName.startsWith('future_center_turns_test_'))
    throw new Error('Refusing unexpected database cleanup');
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('turn-based scheduling (real MongoDB)', () => {
  it('offers one slot per patient from the daily limit without pre-numbering empty times', async () => {
    const body = await slots();
    expect(body.mode).toBe('turns');
    expect(body.turnPaceMinutes).toBe(30);
    expect(body.slots).toHaveLength(LIMIT);
    expect(body.slots[0]).toMatchObject({
      time: '10:00',
      endTime: '10:30',
      available: true,
    });
    expect(body.slots[0].turnNumber).toBeUndefined();
    expect(slotAt(body, '14:30').turnNumber).toBeUndefined();

    // Raising the limit for one date shortens the turns for that date only.
    const date = nextOpenDate();
    await Clinic.updateOne({ key: 'main' }, { $set: { [`dailyLimit.dateOverrides.${date}`]: 30 } });
    const busier = await slots(date);
    expect(busier.slots).toHaveLength(30);
    expect(busier.turnPaceMinutes).toBe(15);
  });

  it('books a website patient on a turn starting at #1 and rejects times that are not turn starts', async () => {
    const ok = await website('10:30', '01011110001');
    expect(ok.status).toBe(201);
    expect(ok.body.appointment.turnNumber).toBe(1);
    expect(ok.body.appointment.status).toBe('pending');

    const offGrid = await website('10:45', '01011110002');
    expect(offGrid.status).toBe(409);

    const body = await slots();
    expect(slotAt(body, '10:30')).toMatchObject({ available: false, reason: 'booked' });
    expect(slotAt(body, '11:00').available).toBe(true);
  });

  it('lets exactly one of many simultaneous website requests take the same turn', async () => {
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) => website('11:00', `0102222000${i}`)),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(5);
  });

  it('shares turns between the front desk and the website in both directions', async () => {
    const desk = await manual({ time: '11:30', phone: '01033330001' });
    expect(desk.status).toBe(201);
    expect(desk.body.appointment.turnNumber).toBe(1);
    expect((await website('11:30', '01033330002')).status).toBe(409);

    const online = await website('12:00', '01033330003');
    expect(online.status).toBe(201);
    expect(online.body.appointment.turnNumber).toBe(2);
    expect((await manual({ time: '12:00', phone: '01033330004' })).status).toBe(409);

    // An explicit front-desk override still records an extra patient on a taken turn.
    const extra = await manual({ time: '12:00', phone: '01033330005', allowOverlap: true });
    expect(extra.status).toBe(201);
    expect(extra.body.appointment.overlapOverridden).toBe(true);
    expect(extra.body.appointment.turnNumber).toBe(3);
  });

  it('places a front-desk time typed inside a turn on that whole turn', async () => {
    const walkIn = await manual({ time: '12:40', phone: '01044440001' });
    expect(walkIn.status).toBe(201);
    expect(walkIn.body.appointment.time).toBe('12:40');
    expect(walkIn.body.appointment.turnNumber).toBe(1);
    const body = await slots();
    expect(slotAt(body, '12:30')).toMatchObject({ available: false, reason: 'booked' });
  });

  it('numbers cases by registration order independently of the time slots and list filters', async () => {
    const date = nextOpenDate();
    const first = await manual({ time: '10:30', phone: '01077770001', date });
    const second = await manual({ time: '10:00', phone: '01077770002', date });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const adminGet = (url: string) => request(app).get(url).set('X-Admin-Key', config.ADMIN_API_KEY);

    const agenda = await adminGet('/api/admin/appointments').query({ date });
    expect(agenda.status).toBe(200);
    expect(agenda.body.appointments).toMatchObject([
      {
        reference: second.body.appointment.reference,
        dailyCaseNumber: 2,
        turnNumber: 2,
        time: '10:00',
      },
      {
        reference: first.body.appointment.reference,
        dailyCaseNumber: 1,
        turnNumber: 1,
        time: '10:30',
      },
    ]);

    const list = await adminGet('/api/admin/booking-list').query({
      date,
      search: second.body.appointment.reference,
    });
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(1);
    expect(list.body.appointments[0]).toMatchObject({ dailyCaseNumber: 2, turnNumber: 2 });

    const body = await slots(date);
    expect(slotAt(body, '10:30').available).toBe(false);
    expect(slotAt(body, '10:00').available).toBe(false);
  });

  it('holds two consecutive turns for a long visit and releases the second one on demand', async () => {
    const long = await manual({ time: '14:30', phone: '01055550001', longVisit: true });
    expect(long.status).toBe(201);
    expect(long.body.appointment.turnSpan).toBe(2);
    let body = await slots();
    expect(slotAt(body, '14:30').available).toBe(false);
    expect(slotAt(body, '15:00').available).toBe(false);

    const single = await decide(long.body.appointment.reference, { action: 'single_visit' });
    expect(single.status).toBe(200);
    expect(single.body.turnSpan).toBe(1);
    body = await slots();
    expect(slotAt(body, '15:00').available).toBe(true);

    // The next turn is taken: the visit cannot be stretched over it.
    expect((await website('15:00', '01055550002')).status).toBe(201);
    const blocked = await decide(long.body.appointment.reference, { action: 'long_visit' });
    expect(blocked.status).toBe(409);
    const kept = await Appointment.findOne({ reference: long.body.appointment.reference }).lean();
    expect(kept?.turnSpan).toBe(1);
  });

  it('moves a rescheduled booking onto the new turn and frees the old one', async () => {
    const booked = await manual({ time: '15:30', phone: '01066660001' });
    const moved = await decide(booked.body.appointment.reference, {
      action: 'reschedule',
      date: nextOpenDate(),
      time: '16:00',
    });
    expect(moved.status).toBe(200);
    expect(moved.body.turnNumber).toBe(1);
    const body = await slots();
    expect(slotAt(body, '15:30').available).toBe(true);
    expect(slotAt(body, '16:00').available).toBe(false);
  });

  it('closes the day for the website once the daily limit is reached', async () => {
    await Clinic.updateOne({ key: 'main' }, { $set: { 'dailyLimit.maxPatients': 2 } });
    expect((await manual({ time: '10:00', phone: '01077770001' })).status).toBe(201);
    // Two patients over 450 minutes: turns at 10:00 and 13:45.
    expect((await website('13:45', '01077770002')).status).toBe(201);
    const body = await slots();
    expect(body.closed).toBe(true);
    expect((await manual({ time: '17:30', phone: '01077770003' })).status).toBe(409);
  });

  it('orders the waiting room by booked turn, so a late patient enters next', async () => {
    const today = DateTime.now().setZone('Africa/Cairo').toISODate()!;
    const make = (time: string, phone: string) =>
      manual({ date: today, time, phone, arrivedNow: true, allowOverlap: true });
    const later = await make('11:00', '01088880001');
    const earlier = await make('10:00', '01088880002');
    expect(later.status).toBe(201);
    expect(earlier.status).toBe(201);
    const keys = [earlier.body.appointment.queueSortKey, later.body.appointment.queueSortKey];
    expect(keys[0]).toBeLessThan(keys[1]);
  });

  it('waits for the doctor before estimating, then estimates live from her arrival', async () => {
    const today = DateTime.now().setZone('Africa/Cairo').toISODate()!;
    const make = (time: string, phone: string, extra: Record<string, unknown> = {}) =>
      manual({ date: today, time, phone, allowOverlap: true, ...extra });
    const first = await make('10:00', '01099990001', { arrivedNow: true });
    const second = await make('10:30', '01099990002');
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    // Doctor not here yet: no live estimate, everyone stays on their booked time, in turn order.
    let predictions = await computeWaitingPredictions(today);
    const before = predictions.get(first.body.appointment.reference)!;
    expect(before.awaitingDoctor).toBe(true);
    expect(before.queueOrder).toBe(1);
    expect(predictions.get(second.body.appointment.reference)!.queueOrder).toBe(2);

    // "الدكتورة وصلت": the patient waiting in the lobby is now estimated from this moment.
    await startDoctorShift(today);
    predictions = await computeWaitingPredictions(today);
    const after = predictions.get(first.body.appointment.reference)!;
    expect(after.awaitingDoctor).toBeUndefined();
    expect(after.queueStage).toBe('waiting');
    expect(after.estimatedWaitMinutes).toBe(0);
  });

  it('keeps a completed visit on its turn so open turns match the remaining daily places', async () => {
    const today = DateTime.now().setZone('Africa/Cairo').toISODate()!;
    const visit = await manual({
      date: today,
      time: '10:00',
      phone: '01011112222',
      allowOverlap: true,
    });
    expect(visit.status).toBe(201);
    const reference = visit.body.appointment.reference;
    expect((await decide(reference, { action: 'complete' })).status).toBe(200);
    const saved = await Appointment.findOne({ reference }).lean();
    expect(saved?.status).toBe('completed');
    expect(await Reservation.countDocuments({ appointmentId: saved!._id })).toBeGreaterThan(0);

    // A cancelled booking still frees its turn.
    const other = await manual({ date: nextOpenDate(), time: '11:00', phone: '01011113333' });
    expect((await decide(other.body.appointment.reference, { action: 'cancel' })).status).toBe(200);
    expect(slotAt(await slots(), '11:00').available).toBe(true);
  });

  it('offers flex queueOnly dashboard overflow turns after website cap without fixed clock limits and supports 1/2-step deferral', async () => {
    const openDate = nextOpenDate();
    await Clinic.updateOne({ key: 'main' }, { $set: { 'dailyLimit.maxPatients': 2 } });

    expect((await website('10:00', '01012340001', openDate)).status).toBe(201);
    expect((await manual({ date: openDate, time: '13:45', phone: '01012340002' })).status).toBe(
      201,
    );

    // Public website sees day closed once cap (2) is reached
    const publicRes = await slots(openDate);
    expect(publicRes.closed).toBe(true);
    expect(publicRes.slots).toHaveLength(0);

    // Dashboard manual availability returns single flex queue option (#3)
    const adminRes = await request(app)
      .get('/api/admin/manual-availability')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .query({ serviceId: 'nutrition', date: openDate });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.dailyCapacity.isFull).toBe(true);
    const extraSlots = (
      adminRes.body.slots as Array<{
        time: string;
        turnNumber: number;
        isExtraTurn?: boolean;
        available: boolean;
      }>
    ).filter((s) => s.isExtraTurn);
    expect(extraSlots).toHaveLength(1);
    expect(extraSlots[0].turnNumber).toBe(3);
    expect(extraSlots[0].available).toBe(true);

    // Front desk books queue-only overflow cases #3, #4, #5 seamlessly with zero clock collision
    const q3 = await manual({
      date: openDate,
      time: extraSlots[0].time,
      phone: '01012340003',
      queueOnly: true,
    });
    expect(q3.status).toBe(201);
    expect(q3.body.appointment.turnNumber).toBe(3);
    expect(q3.body.appointment.isQueueOnly).toBe(true);

    const q4 = await manual({
      date: openDate,
      phone: '01012340004',
      queueOnly: true,
    });
    expect(q4.status).toBe(201);
    expect(q4.body.appointment.turnNumber).toBe(4);
    expect(q4.body.appointment.isQueueOnly).toBe(true);

    const q5 = await manual({
      date: openDate,
      phone: '01012340005',
      queueOnly: true,
    });
    expect(q5.status).toBe(201);
    expect(q5.body.appointment.turnNumber).toBe(5);

    // Website stays closed even after dashboard added extra cases
    const publicAfter = await slots(openDate);
    expect(publicAfter.closed).toBe(true);

    // Step-by-step deferral: defer turn 3 by 1 step -> moves after turn 4 without jumping to end (keeps queueSortKey < q5)
    const deferOne = await decide(q3.body.appointment.reference, {
      action: 'skip_queue',
      skipSteps: 1,
    });
    expect(deferOne.status).toBe(200);
    const [d3, d4, d5] = await Promise.all([
      Appointment.findOne({ reference: q3.body.appointment.reference }).lean(),
      Appointment.findOne({ reference: q4.body.appointment.reference }).lean(),
      Appointment.findOne({ reference: q5.body.appointment.reference }).lean(),
    ]);
    expect(d4!.queueOrder!).toBeLessThan(d3!.queueOrder!);
    expect(d3!.queueOrder!).toBeLessThan(d5!.queueOrder!);
  });

  it('counts sequentially from 1 on manual bookings regardless of elapsed morning hours or slot positions', async () => {
    const openDate = nextOpenDate();
    const fakeNow = DateTime.fromISO(`${openDate}T12:05`, { zone: 'Africa/Cairo' }).toJSDate();
    vi.useFakeTimers({ toFake: ['Date'], now: fakeNow });
    try {
      // Seed hours are 10:00–18:00 (30-min turns: 10:00, 10:30, 11:00, 11:30 have elapsed empty).
      const avail = await request(app)
        .get('/api/admin/manual-availability')
        .set('X-Admin-Key', config.ADMIN_API_KEY)
        .query({ serviceId: 'nutrition', date: openDate });
      expect(avail.status).toBe(200);
      expect(avail.body.nextTurnNumber).toBe(1);
      const availSlots = avail.body.slots as Array<{
        time: string;
        turnNumber?: number;
        available: boolean;
        reason: string;
      }>;
      expect(availSlots.find((s) => s.time === '10:00')?.reason).toBe('past');
      expect(availSlots.find((s) => s.time === '10:00')?.turnNumber).toBeUndefined();
      // Empty future/current slots do not carry fake pre-assigned turn numbers.
      expect(availSlots.find((s) => s.time === '12:00')).toMatchObject({
        available: true,
      });
      expect(availSlots.find((s) => s.time === '12:00')?.turnNumber).toBeUndefined();

      // 1st manual booking at 17:00 (even near end of day!) -> turn #1
      const first = await manual({ date: openDate, time: '17:00', phone: '01055510001' });
      expect(first.status).toBe(201);
      expect(first.body.appointment.turnNumber).toBe(1);

      // 2nd manual booking at 12:00 -> turn #2 (never jumps!)
      const second = await manual({ date: openDate, time: '12:00', phone: '01055510002' });
      expect(second.status).toBe(201);
      expect(second.body.appointment.turnNumber).toBe(2);

      // Walk-in overlap at 12:10 -> turn #3
      const overlap = await manual({
        date: openDate,
        time: '12:10',
        phone: '01055510003',
        allowOverlap: true,
      });
      expect(overlap.status).toBe(201);
      expect(overlap.body.appointment.turnNumber).toBe(3);

      // Queue-only booking on a non-full late day -> turn #4
      const flex = await manual({ date: openDate, phone: '01055510004', queueOnly: true });
      expect(flex.status).toBe(201);
      expect(flex.body.appointment.turnNumber).toBe(4);
    } finally {
      vi.useRealTimers();
    }
  });
});
