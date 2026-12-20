import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { connectDatabase } from '../src/database/connect.js';
import { Appointment } from '../src/models/appointment.model.js';
import { Clinic } from '../src/models/clinic.model.js';
import { Interest } from '../src/models/interest.model.js';
import { Reservation } from '../src/models/reservation.model.js';
import { User } from '../src/models/user.model.js';
import { createUser } from '../src/services/auth.service.js';
import { seed } from '../src/seed.js';
const dbName = 'future_center_test_' + Date.now();
const uri = `mongodb://127.0.0.1:27027/${dbName}?replicaSet=future-center`;
const app = createApp();
const nextOpenDate = () => {
  let d = DateTime.now().setZone('Africa/Cairo').plus({ days: 2 });
  while (d.weekday === 5) d = d.plus({ days: 1 });
  return d.toISODate()!;
};
const data = (extra: Record<string, unknown> = {}) => ({
  serviceId: 'nutrition',
  date: nextOpenDate(),
  time: '10:00',
  name: 'عميلة اختبار',
  phone: '01000000001',
  whatsapp: '',
  consent: true,
  ...extra,
});
const book = (body = data(), key = crypto.randomUUID()) =>
  request(app).post('/api/appointments').set('Idempotency-Key', key).send(body);
const admin = (reference: string, body: Record<string, unknown>) =>
  request(app)
    .post(`/api/admin/appointments/${reference}/decision`)
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send(body);
beforeAll(async () => {
  if (!dbName.startsWith('future_center_test_')) throw new Error('Unsafe test database');
  await connectDatabase(uri);
  await seed();
});
beforeEach(async () => {
  await Promise.all([
    Appointment.deleteMany({}),
    Reservation.deleteMany({}),
    Interest.deleteMany({}),
  ]);
  await Clinic.updateOne(
    { key: 'main' },
    {
      $set: {
        blocks: [],
        safetyBufferMinutes: 0,
        'dailyLimit.enabled': false,
        'dailyLimit.slotCapacity': 1,
        'dailyLimit.slotIntervalMinutes': 30,
        'dailyLimit.maxPatients': 12,
      },
    },
  );
});
afterAll(async () => {
  if (mongoose.connection.name !== dbName || !dbName.startsWith('future_center_test_'))
    throw new Error('Refusing unexpected database cleanup');
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
describe('real MongoDB booking transactions', () => {
  it('saves a guest booking, normalizes Arabic digits, and only returns masked contact data', async () => {
    const r = await book(data({ phone: '٠١٠٠٠٠٠٠٠٠١' }));
    expect(r.status).toBe(201);
    expect(r.body.appointment.status).toBe('pending');
    expect(r.body.trackingToken).toHaveLength(43);
    expect(r.body.appointment.phone).toBeUndefined();
    expect(r.body.appointment.phoneMasked).not.toContain('00000001');
    const saved = await Appointment.findOne({ reference: r.body.appointment.reference }).select(
      '+phone',
    );
    expect(saved?.phone).toBe('+201000000001');
    const track = await request(app)
      .get('/api/appointments/track')
      .set('Authorization', 'Bearer ' + r.body.trackingToken);
    expect(track.status).toBe(200);
    expect(track.body.reference).toBe(r.body.appointment.reference);
    expect(track.body.tokenHash).toBeUndefined();
  });
  it('allows exactly one of eight simultaneous bookings for the same period', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => book()));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(7);
    expect(await Appointment.countDocuments()).toBe(1);
    expect(await Reservation.countDocuments()).toBe(9);
  });
  it('replays concurrent retries without duplicate bookings and rejects a changed payload', async () => {
    const key = crypto.randomUUID();
    const [r1, r2] = await Promise.all([book(data(), key), book(data(), key)]);
    expect([r1.status, r2.status].sort()).toEqual([200, 201]);
    expect(r1.body.trackingToken).toBe(r2.body.trackingToken);
    expect(await Appointment.countDocuments()).toBe(1);
    const changed = await book(data({ name: 'اسم مختلف' }), key);
    expect(changed.status).toBe(409);
    expect(changed.body.error.code).toBe('IDEMPOTENCY_MISMATCH');
  });
  it('blocks partially overlapping appointments with different service durations', async () => {
    expect((await book(data({ serviceId: 'women', phone: '01000000001' }))).status).toBe(201);
    const conflict = await book(data({ time: '10:30', phone: '01000000002' }));
    expect(conflict.status).toBe(409);
    expect((await book(data({ time: '10:45', phone: '01000000003' }))).status).toBe(201);
    const slots = await request(app)
      .get('/api/availability')
      .query({ serviceId: 'nutrition', date: nextOpenDate() });
    expect(slots.body.slots.find((s: { time: string }) => s.time === '10:00').reason).toBe(
      'booked',
    );
  });
  it('does not book breaks, past days, closed days or times beyond opening hours', async () => {
    expect((await book(data({ time: '14:00' }))).status).toBe(409);
    expect((await book(data({ time: '18:00' }))).status).toBe(409);
    expect((await book(data({ date: '2020-01-01' }))).status).toBe(409);
    let friday = DateTime.now().setZone('Africa/Cairo').plus({ days: 1 });
    while (friday.weekday !== 5) friday = friday.plus({ days: 1 });
    expect((await book(data({ date: friday.toISODate() }))).status).toBe(409);
  });
  it('releases reservations when the owner cancels, preserving the appointment history', async () => {
    const r = await book();
    const cancel = await request(app)
      .post('/api/appointments/cancel')
      .set('Authorization', 'Bearer ' + r.body.trackingToken);
    expect(cancel.status).toBe(200);
    expect(cancel.body.status).toBe('cancelled');
    expect(cancel.body.history).toHaveLength(2);
    expect(await Reservation.countDocuments()).toBe(0);
    expect((await book()).status).toBe(201);
  });
  it('expires pending holds before returning availability', async () => {
    const r = await book();
    await Appointment.updateOne(
      { reference: r.body.appointment.reference },
      { $set: { holdUntil: new Date(Date.now() - 10000) } },
    );
    const slots = await request(app)
      .get('/api/availability')
      .query({ serviceId: 'nutrition', date: nextOpenDate() });
    expect(slots.body.slots.find((s: { time: string }) => s.time === '10:00').available).toBe(true);
    const a = await Appointment.findOne({ reference: r.body.appointment.reference });
    expect(a?.status).toBe('expired');
    expect(await Reservation.countDocuments()).toBe(0);
  });
  it('preserves the original appointment if a proposed replacement is taken before approval', async () => {
    const a = await book(data({ phone: '01000000004' }));
    const b = await book(data({ time: '10:45', phone: '01000000005' }));
    await admin(a.body.appointment.reference, { action: 'approve' });
    const proposed = await request(app)
      .post('/api/appointments/reschedule')
      .set('Authorization', 'Bearer ' + a.body.trackingToken)
      .send({ date: nextOpenDate(), time: '11:30' });
    expect(proposed.status).toBe(200);
    expect(proposed.body.time).toBe('10:00');
    expect(proposed.body.reschedule.time).toBe('11:30');
    expect(
      (
        await admin(b.body.appointment.reference, {
          action: 'reschedule',
          date: nextOpenDate(),
          time: '11:30',
        })
      ).status,
    ).toBe(200);
    const failed = await admin(a.body.appointment.reference, { action: 'reschedule' });
    expect(failed.status).toBe(409);
    const original = await Appointment.findOne({ reference: a.body.appointment.reference });
    expect(original?.time).toBe('10:00');
    expect(original?.status).toBe('confirmed');
    expect(await Reservation.countDocuments({ appointmentId: original?._id })).toBe(9);
  });
  it('updates approval/rejection explicitly, rejects early completion and protects administrative routes', async () => {
    const r = await book(data({ phone: '01000000006' }));
    expect((await request(app).get('/api/admin/appointments')).status).toBe(401);
    expect((await admin(r.body.appointment.reference, { action: 'approve' })).body.status).toBe(
      'confirmed',
    );
    expect((await admin(r.body.appointment.reference, { action: 'complete' })).status).toBe(409);
    const second = await book(data({ time: '12:15', phone: '01000000007' }));
    expect(
      (
        await admin(second.body.appointment.reference, {
          action: 'reject',
          reason: 'اختاري وقتًا آخر.',
        })
      ).body.status,
    ).toBe('rejected');
    expect(await Reservation.countDocuments()).toBe(9);
  });
  it('requires private tracking tokens and validates contact and consent', async () => {
    expect((await request(app).get('/api/appointments/track')).status).toBe(404);
    expect(
      (
        await request(app)
          .get('/api/appointments/track')
          .set('Authorization', 'Bearer ' + crypto.randomBytes(32).toString('base64url'))
      ).status,
    ).toBe(404);
    expect((await book(data({ phone: '123' }))).status).toBe(400);
    expect((await book(data({ consent: false }))).status).toBe(400);
    expect(await Appointment.countDocuments()).toBe(0);
  });
  it('applies administrative schedule blocks to both availability and new requests', async () => {
    const s = await request(app)
      .get('/api/admin/schedule')
      .set('X-Admin-Key', config.ADMIN_API_KEY);
    const update = await request(app)
      .put('/api/admin/schedule')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({
        ...s.body,
        blocks: [{ date: nextOpenDate(), start: '10:00', end: '11:00', reason: 'فترة غير متاحة' }],
      });
    expect(update.status).toBe(200);
    expect((await book()).status).toBe(409);
    const slots = await request(app)
      .get('/api/availability')
      .query({ serviceId: 'nutrition', date: nextOpenDate() });
    expect(slots.body.slots.find((s: { time: string }) => s.time === '10:00').reason).toBe(
      'blocked',
    );
  });
  it('persists a program-interest request without activating a subscription or taking payment', async () => {
    const r = await request(app)
      .post('/api/interests')
      .send({ programId: 'monthly', name: 'عميلة اختبار', phone: '01000000001', consent: true });
    expect(r.status).toBe(201);
    expect(r.body.reference).toMatch(/^FC-S/);
    expect(await Interest.countDocuments({ status: 'new' })).toBe(1);
    expect(await Appointment.countDocuments()).toBe(0);
  });
  it('auto-confirms manual bookings and links existing patient accounts by phone or userId', async () => {
    await User.deleteMany({ phone: '+201000000099' });
    const createdPatient = await createUser('مريضة سابقة', '+201000000099', '123456', 'patient');

    const manualRes = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'nutrition',
        date: nextOpenDate(),
        time: '10:00',
        name: 'مريضة سابقة',
        phone: '01000000099',
        consent: true,
      });

    expect(manualRes.status).toBe(201);
    expect(manualRes.body.appointment.status).toBe('confirmed');
    expect(manualRes.body.appointment.holdUntil).toBeNull();

    const saved = await Appointment.findOne({
      reference: manualRes.body.appointment.reference,
    }).lean();
    expect(saved?.status).toBe('confirmed');
    expect(saved?.holdUntil).toBeNull();
    expect(String(saved?.userId)).toBe(String(createdPatient.user._id));
    expect(saved?.history[0]?.actor).toBe('admin');

    await User.deleteMany({ _id: createdPatient.user._id });
  });
  it('supports configurable online slotCapacity and 30m intervals without breaking exclusivity', async () => {
    await Clinic.updateOne(
      { key: 'main' },
      {
        $set: {
          'dailyLimit.slotCapacity': 3,
          'dailyLimit.slotIntervalMinutes': 30,
          'dailyLimit.maxPatients': 45,
        },
      },
    );

    const openDate = nextOpenDate();
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        book(data({ date: openDate, time: '10:30', phone: `0107777000${idx}` })),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 409)).toHaveLength(2);

    const avail = await request(app)
      .get('/api/availability')
      .query({ serviceId: 'nutrition', date: openDate });
    const slot1030 = avail.body.slots.find((s: { time: string }) => s.time === '10:30');
    expect(slot1030).toBeDefined();
    expect(slot1030.available).toBe(false);
    expect(slot1030.bookedCount).toBe(3);
    expect(slot1030.capacity).toBe(3);

    await Clinic.updateOne(
      { key: 'main' },
      {
        $set: {
          'dailyLimit.slotCapacity': 1,
          'dailyLimit.slotIntervalMinutes': 45,
          'dailyLimit.maxPatients': 12,
        },
      },
    );
  });
  it('blocks accidental overlapping manual bookings by default and allows explicit override + session lifecycle', async () => {
    const todayCairo = DateTime.now().setZone('Africa/Cairo').toISODate()!;
    await Clinic.updateOne({ key: 'main' }, { $set: { 'dailyLimit.maxPatients': 45 } });

    const m1 = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'nutrition',
        date: todayCairo,
        time: '13:00',
        name: 'حالة أولى',
        phone: '01088880001',
        consent: true,
      });
    expect(m1.status).toBe(201);
    expect(m1.body.appointment.queueStage).toBe('booked');
    expect(m1.body.appointment.bookingSource).toBe('admin');

    // Second manual booking at the exact same time WITHOUT allowOverlap must be rejected (409)
    const mConflict = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'nutrition',
        date: todayCairo,
        time: '13:00',
        name: 'حالة متداخلة بدون تجاوز',
        phone: '01088880009',
        consent: true,
      });
    expect(mConflict.status).toBe(409);
    expect(mConflict.body.error.code).toBe('SLOT_UNAVAILABLE');

    // Second manual booking WITH explicit allowOverlap: true succeeds cleanly
    const m2 = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'nutrition',
        date: todayCairo,
        time: '13:00',
        name: 'حالة ثانية فورية',
        phone: '01088880002',
        consent: true,
        arrivedNow: true,
        allowOverlap: true,
      });
    expect(m2.status).toBe(201);
    expect(m2.body.appointment.queueStage).toBe('waiting');
    expect(m2.body.appointment.arrivedAt).toBeTruthy();
    expect(m2.body.appointment.overlapOverridden).toBe(true);

    const ref1 = m1.body.appointment.reference;
    const checkInRes = await admin(ref1, { action: 'check_in' });
    expect(checkInRes.status).toBe(200);
    expect(checkInRes.body.queueStage).toBe('waiting');
    expect(checkInRes.body.arrivedAt).toBeTruthy();

    const undoRes = await admin(ref1, { action: 'undo_check_in' });
    expect(undoRes.status).toBe(200);
    expect(undoRes.body.queueStage).toBe('booked');
    expect(undoRes.body.arrivedAt).toBeNull();

    // Opening the day + marking doctor arrival is required before starting a session
    const blockedStartRes = await admin(ref1, { action: 'start_session' });
    expect(blockedStartRes.status).toBe(409);

    const startShiftRes = await request(app)
      .post('/api/admin/operations/doctor-shift/start')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: todayCairo });
    expect(startShiftRes.status).toBe(200);

    const startRes = await admin(ref1, { action: 'start_session' });
    expect(startRes.status).toBe(200);
    expect(startRes.body.queueStage).toBe('in_session');
    expect(startRes.body.sessionStartedAt).toBeTruthy();

    // Test undo_start_session returns patient to waiting lobby
    const undoStartRes = await admin(ref1, { action: 'undo_start_session' });
    expect(undoStartRes.status).toBe(200);
    expect(undoStartRes.body.queueStage).toBe('waiting');
    expect(undoStartRes.body.sessionStartedAt).toBeNull();

    // Test manual waiting lobby reordering
    const ref2 = m2.body.appointment.reference;
    const reorderRes = await request(app)
      .post('/api/admin/appointments/reorder-queue')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ orderedReferences: [ref2, ref1] });
    expect(reorderRes.status).toBe(200);
    const [reordered2, reordered1] = await Promise.all([
      Appointment.findOne({ reference: ref2 }).lean(),
      Appointment.findOne({ reference: ref1 }).lean(),
    ]);
    expect(reordered2?.queueOrder).toBeDefined();
    expect(reordered1?.queueOrder).toBeDefined();
    expect(reordered2!.queueOrder!).toBeLessThan(reordered1!.queueOrder!);

    // Start again and complete
    await admin(ref1, { action: 'start_session' });
    const completeRes = await admin(ref1, { action: 'complete' });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.status).toBe('completed');
    expect(completeRes.body.queueStage).toBe('completed');
    expect(completeRes.body.sessionEndedAt).toBeTruthy();
    expect(completeRes.body.actualDurationMinutes).toBeGreaterThanOrEqual(1);
  });

  it('allows followup when no prior visit is recorded, enforces 30-day window once visited, and locks >30d', async () => {
    const todayCairo = DateTime.now().setZone('Africa/Cairo').toISODate()!;
    const oldPrimaryDate = DateTime.fromISO(todayCairo).minus({ days: 120 }).toISODate()!;
    const recentFollowupDate = DateTime.fromISO(todayCairo).minus({ days: 3 }).toISODate()!;
    const expiredLastDate = DateTime.fromISO(todayCairo).minus({ days: 31 }).toISODate()!;
    const targetOpenDate = nextOpenDate();
    await Clinic.updateOne({ key: 'main' }, { $set: { 'dailyLimit.maxPatients': 45 } });

    // 0. Patient with NO prior recorded visit in the system is allowed to book followup (clinic onboarding rule)
    const legacyPreSystemElig = await request(app)
      .get('/api/admin/appointments/check-eligibility')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .query({ phone: '01018947711' });
    expect(legacyPreSystemElig.status).toBe(200);
    expect(legacyPreSystemElig.body.isConsultationValid).toBe(true);

    const legacyFollowupRes = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'followup',
        date: targetOpenDate,
        time: '12:00',
        name: 'مريضة متابعة سابقة',
        phone: '01018947711',
        consent: true,
      });
    expect(legacyFollowupRes.status).toBe(201);

    // 1. Patient with latest appointment 31 days ago (> 30 days) must be rejected for followup
    const expiredVisitRes = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'nutrition',
        date: todayCairo,
        time: '13:00',
        name: 'سلمى منتهية',
        phone: '01018948855',
        consent: true,
      });
    expect(expiredVisitRes.status).toBe(201);
    await Appointment.updateOne(
      { reference: expiredVisitRes.body.appointment.reference },
      { $set: { date: expiredLastDate, status: 'completed' } },
    );

    const expiredElig = await request(app)
      .get('/api/admin/appointments/check-eligibility')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .query({ phone: '01018948855' });
    expect(expiredElig.status).toBe(200);
    expect(expiredElig.body.isConsultationValid).toBe(false);
    expect(expiredElig.body.suggestedServiceId).toBe('nutrition');

    const deniedExpired = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'followup',
        date: targetOpenDate,
        time: '13:00',
        name: 'سلمى منتهية',
        phone: '01018948855',
        consent: true,
      });
    expect(deniedExpired.status).toBe(400);
    expect(deniedExpired.body.error.code).toBe('FOLLOWUP_EXPIRED');

    // 2. Patient whose latest appointment was a follow-up 3 days ago (even if primary was 120d ago)
    // stays eligible within 30 days of that latest visit, and expires >30 days after it
    const oldPrimaryRes = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'nutrition',
        date: todayCairo,
        time: '11:00',
        name: 'رنا اختبار',
        phone: '01018948899',
        consent: true,
      });
    expect(oldPrimaryRes.status).toBe(201);

    const recentFollowupRes = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'followup',
        date: todayCairo,
        time: '15:00',
        name: 'رنا اختبار',
        phone: '01018948899',
        consent: true,
      });
    expect(recentFollowupRes.status).toBe(201);

    await Appointment.updateOne(
      { reference: oldPrimaryRes.body.appointment.reference },
      { $set: { date: oldPrimaryDate, status: 'completed' } },
    );
    await Appointment.updateOne(
      { reference: recentFollowupRes.body.appointment.reference },
      { $set: { date: recentFollowupDate, status: 'completed' } },
    );

    const elig = await request(app)
      .get('/api/admin/appointments/check-eligibility')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .query({ phone: '01018948899' });
    expect(elig.status).toBe(200);
    expect(elig.body.isConsultationValid).toBe(true);
    expect(elig.body.suggestedServiceId).toBe('followup');

    // Booking on day +32 after recentFollowupDate (> 30 days) must be rejected
    let beyond30FromRecent = DateTime.fromISO(recentFollowupDate).plus({ days: 32 });
    while (beyond30FromRecent.weekday === 5)
      beyond30FromRecent = beyond30FromRecent.plus({ days: 1 });
    const deniedBeyond30 = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'followup',
        date: beyond30FromRecent.toISODate()!,
        time: '15:00',
        name: 'رنا اختبار',
        phone: '01018948899',
        consent: true,
      });
    expect(deniedBeyond30.status).toBe(400);
    expect(deniedBeyond30.body.error.code).toBe('FOLLOWUP_EXPIRED');

    // Booking within 30 days of recentFollowupDate (e.g. targetOpenDate) MUST succeed
    const allowedWithin30 = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'followup',
        date: targetOpenDate,
        time: '11:00',
        name: 'رنا اختبار',
        phone: '01018948899',
        consent: true,
      });
    expect(allowedWithin30.status).toBe(201);

    // An upcoming primary visit (+2 days ahead, e.g. Dec 1) must NOT show expired on today's check-eligibility
    const futurePrimaryDate = DateTime.fromISO(todayCairo).plus({ days: 2 }).toISODate()!;
    const futurePatientRes = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'monthly',
        date: futurePrimaryDate,
        time: '15:00',
        name: 'مريض موعد قادم',
        phone: '01018948822',
        consent: true,
      });
    expect(futurePatientRes.status).toBe(201);

    const upcomingElig = await request(app)
      .get('/api/admin/appointments/check-eligibility')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .query({ phone: '01018948822', date: todayCairo });
    expect(upcomingElig.status).toBe(200);
    expect(upcomingElig.body.isConsultationValid).toBe(true);
    expect(upcomingElig.body.isUpcomingPrimary).toBe(true);
    expect(upcomingElig.body.suggestedServiceId).toBe('followup');
    expect(upcomingElig.body.history[0].humanRelative).toBe('بعد يومين');

    // Booking follow-up +10 days after upcoming primary works, while +35 days after upcoming primary is denied
    let tenDaysAfter = DateTime.fromISO(futurePrimaryDate).plus({ days: 10 });
    while (tenDaysAfter.weekday === 5) tenDaysAfter = tenDaysAfter.plus({ days: 1 });
    const okFutureFollowup = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'followup',
        date: tenDaysAfter.toISODate()!,
        time: '15:00',
        name: 'مريض موعد قادم',
        phone: '01018948822',
        consent: true,
      });
    expect(okFutureFollowup.status).toBe(201);
  });

  it('unifies website & admin scheduling, computes next slot from planned duration + buffer, locks existing confirmed snapshots, and reopens on cancel', async () => {
    const openDate = nextOpenDate();
    await Clinic.updateOne({ key: 'main' }, { $set: { safetyBufferMinutes: 0 } });

    // 1. Website patient books at 15:00 (3:00 PM) with nutrition (45m initial default)
    const webRes = await book(
      data({ date: openDate, time: '15:00', name: 'يوسف اختبار', phone: '01099911122' }),
    );
    expect(webRes.status).toBe(201);
    expect(webRes.body.appointment.bookingSource).toBe('website');
    expect(webRes.body.appointment.channel).toBe('clinic');
    expect(webRes.body.appointment.bookedDurationMinutes).toBe(45);

    // 2. Both website availability and admin manual availability show 15:00 as booked and 15:45 as available
    const [webAvail, manualAvail] = await Promise.all([
      request(app).get('/api/availability').query({ serviceId: 'nutrition', date: openDate }),
      request(app)
        .get('/api/admin/manual-availability')
        .set('X-Admin-Key', config.ADMIN_API_KEY)
        .query({ serviceId: 'nutrition', date: openDate }),
    ]);
    expect(webAvail.body.slots.find((s: { time: string }) => s.time === '15:00')?.available).toBe(
      false,
    );
    expect(
      manualAvail.body.slots.find((s: { time: string }) => s.time === '15:00')?.available,
    ).toBe(false);
    expect(webAvail.body.slots.find((s: { time: string }) => s.time === '15:45')?.available).toBe(
      true,
    );
    expect(
      manualAvail.body.slots.find((s: { time: string }) => s.time === '15:45')?.available,
    ).toBe(true);

    // 3. Updating safetyBufferMinutes to 5m affects new availability (next after 15:00 stays 15:45 for that existing 45m booking,
    // while a new 16:00 booking reserves 50m -> next becomes 16:50) without modifying Yusuf's locked snapshot
    const updRes = await request(app)
      .put('/api/admin/scheduling/durations')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({
        safetyBufferMinutes: 5,
        services: [{ serviceId: 'nutrition', plannedDurationMinutes: 45 }],
      });
    expect(updRes.status).toBe(200);

    const existingAfterUpdate = await Appointment.findOne({
      reference: webRes.body.appointment.reference,
    }).lean();
    expect(existingAfterUpdate?.bookedDurationMinutes).toBe(45);

    const manualAt16 = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'nutrition',
        date: openDate,
        time: '16:00',
        name: 'حجز إداري تالي',
        phone: '01099911133',
        consent: true,
      });
    expect(manualAt16.status).toBe(201);
    expect(manualAt16.body.appointment.bookingSource).toBe('admin');
    expect(manualAt16.body.appointment.bookedDurationMinutes).toBe(50);

    const afterBufferAvail = await request(app)
      .get('/api/availability')
      .query({ serviceId: 'nutrition', date: openDate });
    expect(
      afterBufferAvail.body.slots.find((s: { time: string }) => s.time === '16:30')?.available,
    ).toBe(false);
    expect(
      afterBufferAvail.body.slots.find((s: { time: string }) => s.time === '16:50')?.available,
    ).toBe(true);
    const conflict1645 = await book(
      data({ date: openDate, time: '16:45', name: 'متداخل 16:45', phone: '01099911144' }),
    );
    expect(conflict1645.status).toBe(409);

    // 4. Cancel Yusuf's 15:00 booking -> 15:00 becomes available again on both website & admin
    const cancelRes = await request(app)
      .post('/api/appointments/cancel')
      .set('Authorization', 'Bearer ' + webRes.body.trackingToken);
    expect(cancelRes.status).toBe(200);

    const reopenedManual = await request(app)
      .get('/api/admin/manual-availability')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .query({ serviceId: 'nutrition', date: openDate });
    expect(
      reopenedManual.body.slots.find((s: { time: string }) => s.time === '15:00')?.available,
    ).toBe(true);

    // Reset safetyBufferMinutes & plannedDurationMinutes to clean defaults
    await request(app)
      .put('/api/admin/scheduling/durations')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({
        safetyBufferMinutes: 0,
        services: [{ serviceId: 'nutrition', plannedDurationMinutes: null }],
      });
  });

  it('switches appointment visit type via change_service (nutrition <-> followup <-> monthly) and syncs price & subscription', async () => {
    const manualRes = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'nutrition',
        date: nextOpenDate(),
        time: '11:00',
        name: 'حالة تصحيح الزيارة',
        phone: '01012349876',
        consent: true,
        recordedByName: 'سارة',
      });
    expect(manualRes.status).toBe(201);
    const ref = manualRes.body.appointment.reference as string;
    expect(manualRes.body.appointment.serviceId).toBe('nutrition');

    const toFollowup = await admin(ref, { action: 'change_service', serviceId: 'followup' });
    expect(toFollowup.status).toBe(200);
    expect(toFollowup.body.serviceId).toBe('followup');
    expect(toFollowup.body.price).toBe(70);

    const toMonthly = await admin(ref, { action: 'change_service', serviceId: 'monthly' });
    expect(toMonthly.status).toBe(200);
    expect(toMonthly.body.serviceId).toBe('monthly');
    expect(toMonthly.body.subscriptionId).toBeTruthy();

    const backToFollowup = await admin(ref, {
      action: 'change_service',
      serviceId: 'followup',
      price: 70,
    });
    expect(backToFollowup.status).toBe(200);
    expect(backToFollowup.body.serviceId).toBe('followup');
    expect(backToFollowup.body.price).toBe(70);
    expect(backToFollowup.body.subscriptionId).toBeNull();
  });

  it('persists discounted and free (0 EGP) prices on manual clinic bookings', async () => {
    const freeConsult = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'nutrition',
        date: nextOpenDate(),
        time: '12:00',
        name: 'كشف مجاني',
        phone: '01012349901',
        price: 0,
        consent: true,
        recordedByName: 'سارة',
      });
    expect(freeConsult.status).toBe(201);
    expect(freeConsult.body.appointment.price).toBe(0);

    const discountedFollowup = await request(app)
      .post('/api/admin/manual-booking')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'followup',
        date: nextOpenDate(),
        time: '13:00',
        name: 'إعادة بخصم',
        phone: '01012349902',
        price: 35,
        consent: true,
        recordedByName: 'سارة',
      });
    expect(discountedFollowup.status).toBe(201);
    expect(discountedFollowup.body.appointment.price).toBe(35);
  });
});
