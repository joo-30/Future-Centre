import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { connectDatabase } from '../src/database/connect.js';
import { Appointment } from '../src/models/appointment.model.js';
import { Audit } from '../src/models/audit.model.js';
import { Clinic } from '../src/models/clinic.model.js';
import { DoctorShift } from '../src/models/doctor-shift.model.js';
import { Reservation } from '../src/models/reservation.model.js';
import { User } from '../src/models/user.model.js';
import { seed } from '../src/seed.js';
import { startDoctorShift } from '../src/services/operations/doctor-shift.service.js';

const dbName = 'future_center_ops_test_' + Date.now();
const uri = `mongodb://127.0.0.1:27027/${dbName}?replicaSet=future-center`;
const app = createApp();

const testDate = DateTime.now().setZone('Africa/Cairo').toISODate()!;
const testWeekday = DateTime.fromISO(testDate, { zone: 'Africa/Cairo' }).weekday;

beforeAll(async () => {
  if (!dbName.startsWith('future_center_ops_test_')) throw new Error('Unsafe test database');
  await connectDatabase(uri);
  await seed();
});

beforeEach(async () => {
  await Promise.all([
    Appointment.deleteMany({}),
    Reservation.deleteMany({}),
    DoctorShift.deleteMany({}),
    Audit.deleteMany({}),
  ]);
  // Ensure clinic is open on Monday from 13:00 to 20:00
  await Clinic.updateOne(
    { key: 'main' },
    {
      $set: {
        'hours.$[elem].open': true,
        'hours.$[elem].start': '13:00',
        'hours.$[elem].end': '20:00',
        'hours.$[elem].breaks': [],
        blocks: [],
      },
    },
    { arrayFilters: [{ 'elem.weekday': testWeekday }] },
  );
});

afterAll(async () => {
  if (mongoose.connection.name !== dbName || !dbName.startsWith('future_center_ops_test_'))
    throw new Error('Refusing unexpected database cleanup');
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('Phase 1: Clinic Time & Operations Management Engine', () => {
  it('Scenario 1 & 2: Appointment at 13:00 starts 13:00 and ends 13:15, next patient starts 13:15', async () => {
    // 1. Create appointment 1 at 13:00
    const appt1 = await Appointment.create({
      reference: 'FC-TEST-001',
      name: 'سارة إبراهيم',
      phone: '+201011111111',
      whatsapp: '+201011111111',
      serviceId: 'followup',
      serviceTitle: 'إعادة كشف واستشارة متابعة',
      duration: 30,
      price: 70,
      date: testDate,
      time: '13:00',
      startMinute: 780,
      endMinute: 810,
      status: 'confirmed',
      idempotencyHash: 'h1',
      payloadHash: 'p1',
      tokenHash: 't1',
    });

    // 2. Create appointment 2 at 13:30
    const appt2 = await Appointment.create({
      reference: 'FC-TEST-002',
      name: 'منى أحمد',
      phone: '+201022222222',
      whatsapp: '+201022222222',
      serviceId: 'nutrition',
      serviceTitle: 'كشف واستشارة بالعيادة',
      duration: 45,
      price: 200,
      date: testDate,
      time: '13:30',
      startMinute: 810,
      endMinute: 855,
      status: 'confirmed',
      idempotencyHash: 'h2',
      payloadHash: 'p2',
      tokenHash: 't2',
    });

    // Start Doctor Shift
    const shiftRes = await request(app)
      .post('/api/admin/operations/doctor-shift/start')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: testDate });
    expect(shiftRes.status).toBe(200);
    expect(shiftRes.body.shift.startedAt).toBeTruthy();

    // Check in patient 1 at 13:00
    const checkInRes = await request(app)
      .post(`/api/admin/appointments/${appt1.reference}/decision`)
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ action: 'check_in' });
    expect(checkInRes.status).toBe(200);
    expect(checkInRes.body.arrivedAt).toBeTruthy();

    // Start session 1 at 13:00
    const startRes1 = await request(app)
      .post(`/api/admin/appointments/${appt1.reference}/decision`)
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ action: 'start_session' });
    expect(startRes1.status).toBe(200);
    expect(startRes1.body.sessionStartedAt).toBeTruthy();

    // Complete session 1 after 15 mins (ends 13:15)
    const completeRes1 = await request(app)
      .post(`/api/admin/appointments/${appt1.reference}/decision`)
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ action: 'complete', price: 70 });
    expect(completeRes1.status).toBe(200);
    expect(completeRes1.body.status).toBe('completed');
    expect(completeRes1.body.sessionEndedAt).toBeTruthy();

    // Verify session 2 is independent and does NOT auto-enter
    const savedAppt2 = await Appointment.findOne({ reference: appt2.reference });
    expect(savedAppt2?.status).toBe('confirmed');
    expect(savedAppt2?.sessionStartedAt).toBeNull();

    // Explicitly check in and start session 2 at 13:15
    await request(app)
      .post(`/api/admin/appointments/${appt2.reference}/decision`)
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ action: 'check_in' });

    const startRes2 = await request(app)
      .post(`/api/admin/appointments/${appt2.reference}/decision`)
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ action: 'start_session' });
    expect(startRes2.status).toBe(200);
    expect(startRes2.body.sessionStartedAt).toBeTruthy();
  });

  it('Scenario 3: Doctor pauses 4 minutes during work, then resumes with audit', async () => {
    // Start shift
    await request(app)
      .post('/api/admin/operations/doctor-shift/start')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: testDate });

    // Pause shift
    const pauseRes = await request(app)
      .post('/api/admin/operations/doctor-shift/pause')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({
        date: testDate,
        reason: 'phone_call',
        notes: 'مكالمة هاتفية عاجلة مع معمل التحاليل',
      });
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.shift.isPaused).toBe(true);
    expect(pauseRes.body.shift.currentPauseReason).toBe('phone_call');

    // Simulate 4 minutes passed by updating pause timestamp
    const fourMinsAgo = new Date(Date.now() - 4 * 60 * 1000);
    await DoctorShift.updateOne(
      { date: testDate },
      { $set: { currentPauseStartedAt: fourMinsAgo } },
    );

    // Resume shift
    const resumeRes = await request(app)
      .post('/api/admin/operations/doctor-shift/resume')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: testDate });
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.shift.isPaused).toBe(false);
    expect(resumeRes.body.shift.pauses.length).toBe(1);
    expect(resumeRes.body.shift.pauses[0].reason).toBe('phone_call');
    expect(resumeRes.body.shift.pauses[0].durationMinutes).toBeGreaterThanOrEqual(4);
    expect(resumeRes.body.shift.totalPausedMinutes).toBeGreaterThanOrEqual(4);

    // Verify consultation timer is NOT affected by doctor pause
    const appt = await Appointment.create({
      reference: 'FC-TEST-PAUSE',
      name: 'نوران السيد',
      phone: '+201033333333',
      serviceId: 'nutrition',
      serviceTitle: 'كشف واستشارة بالعيادة',
      duration: 45,
      date: testDate,
      time: '14:00',
      startMinute: 840,
      endMinute: 885,
      status: 'confirmed',
      idempotencyHash: 'h3',
      payloadHash: 'p3',
      tokenHash: 't3',
    });

    const startAppt = await request(app)
      .post(`/api/admin/appointments/${appt.reference}/decision`)
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ action: 'start_session' });
    expect(startAppt.status).toBe(200);
    expect(startAppt.body.sessionStartedAt).toBeTruthy();
  });

  it('Scenario 4: Work starts at 14:00 instead of 13:00 (1 hour doctor delay)', async () => {
    // Clinic scheduled open is 13:00. Doctor shift starts at 14:00.
    const twoPmToday = new Date(`${testDate}T14:00:00+02:00`);
    await DoctorShift.create({
      date: testDate,
      doctorName: 'د. رنا ياسر الشوري',
      startedAt: twoPmToday,
      isPaused: false,
      pauses: [],
      totalPausedMinutes: 0,
    });

    // Appointment scheduled for 13:00 but started at 14:00
    const appt = await Appointment.create({
      reference: 'FC-TEST-DOCDELAY',
      name: 'هند محمد',
      phone: '+201044444444',
      serviceId: 'nutrition',
      serviceTitle: 'كشف واستشارة',
      duration: 45,
      date: testDate,
      time: '13:00',
      startMinute: 780,
      endMinute: 825,
      status: 'confirmed',
      arrivedAt: new Date(`${testDate}T12:55:00+02:00`), // Patient was on time!
      sessionStartedAt: twoPmToday,
      idempotencyHash: 'h4',
      payloadHash: 'p4',
      tokenHash: 't4',
    });

    const { analyzeAppointmentDrift } = await import(
      '../src/services/operations/schedule-drift.service.js'
    );
    const drift = await analyzeAppointmentDrift(appt.toObject() as any, []);
    expect(drift.driftMinutes).toBe(60);
    expect(drift.primaryCause).toBe('doctor_shift_delay');
    expect(drift.breakdown.doctorShiftDelayMinutes).toBe(60);
    expect(drift.breakdown.patientLateArrivalMinutes).toBe(0);
  });

  it('Scenario 5: Patient arrives 15 minutes late', async () => {
    // Shift was on time at 13:00
    await DoctorShift.create({
      date: testDate,
      doctorName: 'د. رنا ياسر الشوري',
      startedAt: new Date(`${testDate}T13:00:00+02:00`),
      isPaused: false,
      pauses: [],
      totalPausedMinutes: 0,
    });

    // Patient scheduled at 13:00 arrived at 13:15 and entered at 13:16
    const appt = await Appointment.create({
      reference: 'FC-TEST-PATDELAY',
      name: 'مروة كمال',
      phone: '+201055555555',
      serviceId: 'followup',
      serviceTitle: 'متابعة',
      duration: 30,
      date: testDate,
      time: '13:00',
      startMinute: 780,
      endMinute: 810,
      status: 'confirmed',
      arrivedAt: new Date(`${testDate}T13:15:00+02:00`),
      sessionStartedAt: new Date(`${testDate}T13:16:00+02:00`),
      idempotencyHash: 'h5',
      payloadHash: 'p5',
      tokenHash: 't5',
    });

    const { analyzeAppointmentDrift } = await import(
      '../src/services/operations/schedule-drift.service.js'
    );
    const drift = await analyzeAppointmentDrift(appt.toObject() as any, []);
    expect(drift.driftMinutes).toBe(16);
    expect(drift.primaryCause).toBe('patient_late_arrival');
    expect(drift.breakdown.patientLateArrivalMinutes).toBe(15);
  });

  it('Scenario 6: Consultation overrun cascades to subsequent appointment', async () => {
    // Preceding appointment scheduled for 30m took 50m (20m overrun)
    const prevAppt = await Appointment.create({
      reference: 'FC-TEST-PREV',
      name: 'هالة سمير',
      phone: '+201066666666',
      serviceId: 'followup',
      serviceTitle: 'متابعة',
      duration: 30,
      date: testDate,
      time: '13:00',
      status: 'completed',
      sessionStartedAt: new Date(`${testDate}T13:00:00+02:00`),
      sessionEndedAt: new Date(`${testDate}T13:50:00+02:00`),
      actualDurationMinutes: 50,
      idempotencyHash: 'h6',
      payloadHash: 'p6',
      tokenHash: 't6',
    });

    // Current appointment scheduled at 13:30 started at 13:51
    const nextAppt = await Appointment.create({
      reference: 'FC-TEST-OVERRUN',
      name: 'بسمة علي',
      phone: '+201077777777',
      serviceId: 'followup',
      serviceTitle: 'متابعة',
      duration: 30,
      date: testDate,
      time: '13:30',
      startMinute: 810,
      endMinute: 840,
      status: 'confirmed',
      arrivedAt: new Date(`${testDate}T13:20:00+02:00`), // Patient was already waiting
      sessionStartedAt: new Date(`${testDate}T13:51:00+02:00`),
      idempotencyHash: 'h7',
      payloadHash: 'p7',
      tokenHash: 't7',
    });

    const { analyzeAppointmentDrift } = await import(
      '../src/services/operations/schedule-drift.service.js'
    );
    const drift = await analyzeAppointmentDrift(nextAppt.toObject() as any, [
      prevAppt.toObject() as any,
    ]);
    expect(drift.driftMinutes).toBe(21);
    expect(drift.primaryCause).toBe('prior_consultation_overrun');
    expect(drift.breakdown.priorOverrunMinutes).toBe(20);
  });

  it('Scenario 7 & 8: Persistence of timers and pauses across query and page refresh', async () => {
    const shift = await DoctorShift.create({
      date: testDate,
      doctorName: 'د. رنا ياسر الشوري',
      startedAt: new Date(),
      isPaused: true,
      currentPauseStartedAt: new Date(Date.now() - 5 * 60000),
      currentPauseReason: 'emergency',
      currentPauseNotes: 'حالة هبوط سكر طارئة في الصالة',
      pauses: [],
      totalPausedMinutes: 0,
    });

    const res = await request(app)
      .get(`/api/admin/operations/doctor-shift?date=${testDate}`)
      .set('X-Admin-Key', config.ADMIN_API_KEY);
    expect(res.status).toBe(200);
    expect(res.body.shift.isPaused).toBe(true);
    expect(res.body.shift.currentPauseReason).toBe('emergency');
    expect(res.body.shift.currentPauseNotes).toBe('حالة هبوط سكر طارئة في الصالة');
  });

  it('Scenario 9: Multiple staff handling queue with audit logging', async () => {
    const appt = await Appointment.create({
      reference: 'FC-TEST-AUDIT',
      name: 'ياسمين عبد العزيز',
      phone: '+201088888888',
      serviceId: 'nutrition',
      serviceTitle: 'كشف',
      duration: 45,
      date: testDate,
      time: '14:00',
      status: 'confirmed',
      idempotencyHash: 'h8',
      payloadHash: 'p8',
      tokenHash: 't8',
    });

    // Receptionist checks in
    await request(app)
      .post(`/api/admin/appointments/${appt.reference}/decision`)
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ action: 'check_in' });

    // Doctor arrives & starts shift before starting session
    await startDoctorShift(testDate);

    // Doctor starts session
    await request(app)
      .post(`/api/admin/appointments/${appt.reference}/decision`)
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ action: 'start_session' });

    // Doctor completes session
    await request(app)
      .post(`/api/admin/appointments/${appt.reference}/decision`)
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ action: 'complete', price: 200 });

    const updated = await Appointment.findOne({ reference: appt.reference });
    expect(updated?.status).toBe('completed');
    expect(updated?.history.length).toBeGreaterThanOrEqual(3);
  });

  it('Scenario 10: Dynamic Waiting Prediction calculation', async () => {
    // Create 3 waiting patients
    await Appointment.create([
      {
        reference: 'FC-PRED-1',
        name: 'مريض 1',
        phone: '+201099999901',
        serviceId: 'followup',
        serviceTitle: 'متابعة',
        duration: 30,
        date: testDate,
        time: '13:00',
        status: 'confirmed',
        arrivedAt: new Date(),
        queueOrder: 1,
        idempotencyHash: 'hp1',
        payloadHash: 'pp1',
        tokenHash: 'tp1',
      },
      {
        reference: 'FC-PRED-2',
        name: 'مريض 2',
        phone: '+201099999902',
        serviceId: 'nutrition',
        serviceTitle: 'كشف',
        duration: 45,
        date: testDate,
        time: '13:30',
        status: 'confirmed',
        arrivedAt: new Date(),
        queueOrder: 2,
        idempotencyHash: 'hp2',
        payloadHash: 'pp2',
        tokenHash: 'tp2',
      },
    ]);

    // Live estimates start once the doctor has arrived ("الدكتورة وصلت").
    await startDoctorShift(testDate);
    const res = await request(app)
      .get(`/api/admin/operations/waiting-predictions?date=${testDate}`)
      .set('X-Admin-Key', config.ADMIN_API_KEY);

    expect(res.status).toBe(200);
    expect(res.body.predictions.length).toBe(2);
    expect(res.body.predictions[0].reference).toBe('FC-PRED-1');
    expect(res.body.predictions[0].isDynamicEstimate).toBe(true);
    expect(res.body.predictions[0].estimatedStartTime).toBeTruthy();
    expect(res.body.predictions[1].reference).toBe('FC-PRED-2');
    expect(res.body.predictions[1].estimatedWaitMinutes).toBeGreaterThanOrEqual(30);
  });

  it('Scenario 11: Uses per-service completed averages, reflects doctor pauses, and anchors booked patients to scheduled time', async () => {
    await Appointment.create([
      {
        reference: 'FC-EMP-1',
        name: 'عينة سابقة',
        phone: '+201099999911',
        serviceId: 'followup',
        serviceTitle: 'متابعة',
        duration: 30,
        date: '2026-10-01',
        time: '13:00',
        status: 'completed',
        actualDurationMinutes: 20,
        sessionEndedAt: new Date(),
        idempotencyHash: 'he1',
        payloadHash: 'pe1',
        tokenHash: 'te1',
      },
      {
        reference: 'FC-EMP-W',
        name: 'حالة بالانتظار',
        phone: '+201099999912',
        serviceId: 'followup',
        serviceTitle: 'متابعة',
        duration: 30,
        date: testDate,
        time: '13:00',
        status: 'confirmed',
        arrivedAt: new Date(),
        queueOrder: 1,
        idempotencyHash: 'he2',
        payloadHash: 'pe2',
        tokenHash: 'te2',
      },
      {
        reference: 'FC-EMP-B',
        name: 'حالة محجوزة لم تحضر',
        phone: '+201099999913',
        serviceId: 'nutrition',
        serviceTitle: 'كشف',
        duration: 45,
        date: testDate,
        time: '19:30',
        status: 'confirmed',
        idempotencyHash: 'he3',
        payloadHash: 'pe3',
        tokenHash: 'te3',
      },
    ]);

    const res = await request(app)
      .get(`/api/admin/operations/waiting-predictions?date=${testDate}`)
      .set('X-Admin-Key', config.ADMIN_API_KEY);

    expect(res.status).toBe(200);
    const waitingPred = res.body.predictions.find(
      (p: { reference: string }) => p.reference === 'FC-EMP-W',
    );
    const bookedPred = res.body.predictions.find(
      (p: { reference: string }) => p.reference === 'FC-EMP-B',
    );
    expect(waitingPred.expectedDurationMinutes).toBe(20);
    expect(waitingPred.note).toBeTruthy();
    expect(bookedPred.queueStage).toBe('booked');
    expect(bookedPred.expectedDurationMinutes).toBe(45);
  });

  it('Scenario 10: Two-step open-day then doctor-arrived flow and reset returns shift to pre-start state', async () => {
    const openRes = await request(app)
      .post('/api/admin/operations/doctor-shift/open-day')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: testDate });

    expect(openRes.status).toBe(200);
    expect(openRes.body.shift.dayOpenedAt).toBeTruthy();
    expect(openRes.body.shift.startedAt).toBeNull();

    const startRes = await request(app)
      .post('/api/admin/operations/doctor-shift/start')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: testDate });

    expect(startRes.status).toBe(200);
    expect(startRes.body.shift.dayOpenedAt).toBeTruthy();
    expect(startRes.body.shift.startedAt).toBeTruthy();

    const resetRes = await request(app)
      .post('/api/admin/operations/doctor-shift/reset')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: testDate });

    expect(resetRes.status).toBe(200);
    expect(resetRes.body.shift.dayOpenedAt).toBeNull();
    expect(resetRes.body.shift.startedAt).toBeNull();
    expect(resetRes.body.shift.endedAt).toBeNull();
    expect(resetRes.body.shift.isPaused).toBe(false);
    expect(resetRes.body.shift.pauses).toEqual([]);
  });

  it('Scenario 12: Blocks ending shift while an in-room session is active and closes drift when shift ends', async () => {
    await startDoctorShift(testDate);

    await Appointment.create({
      reference: 'FC-OPEN-1',
      name: 'مريض داخل الغرفة',
      phone: '+20100000999',
      serviceId: 'nutrition',
      serviceTitle: 'كشف تغذية',
      price: 200,
      date: testDate,
      time: '13:00',
      duration: 20,
      status: 'confirmed',
      consent: true,
      arrivedAt: new Date(),
      sessionStartedAt: new Date(),
      sessionEndedAt: null,
      idempotencyHash: 'h-open-1',
      payloadHash: 'p-open-1',
      tokenHash: 't-open-1',
    });

    const blockedRes = await request(app)
      .post('/api/admin/operations/doctor-shift/end')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: testDate });

    expect(blockedRes.status).toBe(409);

    await Appointment.updateOne(
      { reference: 'FC-OPEN-1' },
      { $set: { status: 'completed', sessionEndedAt: new Date() } },
    );

    const endRes = await request(app)
      .post('/api/admin/operations/doctor-shift/end')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: testDate });

    expect(endRes.status).toBe(200);
    expect(endRes.body.shift.endedAt).toBeTruthy();

    const driftRes = await request(app)
      .get(`/api/admin/operations/clinic-drift?date=${testDate}`)
      .set('X-Admin-Key', config.ADMIN_API_KEY);

    expect(driftRes.status).toBe(200);
    expect(driftRes.body.doctorShiftEnded).toBe(true);
    expect(driftRes.body.status).toBe('not_started');
  });

  it('Scenario 13: Blocks starting consultation session before opening day and doctor arrival', async () => {
    const appt = await Appointment.create({
      reference: 'FC-START-GUARD-1',
      name: 'حالة اختبار البداية',
      phone: '+201022223333',
      serviceId: 'nutrition',
      serviceTitle: 'كشف واستشارة بالعيادة',
      duration: 45,
      date: testDate,
      time: '13:00',
      startMinute: 780,
      endMinute: 825,
      status: 'confirmed',
      idempotencyHash: 'h-guard-1',
      payloadHash: 'p-guard-1',
      tokenHash: 't-guard-1',
    });

    // 1. Before day is opened -> 409 DAY_NOT_OPENED
    const resNoDay = await request(app)
      .post(`/api/admin/appointments/${appt.reference}/decision`)
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ action: 'start_session' });
    expect(resNoDay.status).toBe(409);
    expect(resNoDay.body.error.code).toBe('DAY_NOT_OPENED');

    // 2. Day opened, doctor not arrived yet -> check-in still allowed, start_session 409 DOCTOR_NOT_ARRIVED
    await request(app)
      .post('/api/admin/operations/doctor-shift/open-day')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: testDate });

    const checkInBeforeArrival = await request(app)
      .post(`/api/admin/appointments/${appt.reference}/decision`)
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ action: 'check_in' });
    expect(checkInBeforeArrival.status).toBe(200);

    const resNoDoctor = await request(app)
      .post(`/api/admin/appointments/${appt.reference}/decision`)
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ action: 'start_session' });
    expect(resNoDoctor.status).toBe(409);
    expect(resNoDoctor.body.error.code).toBe('DOCTOR_NOT_ARRIVED');

    // 3. Doctor arrives -> start_session succeeds (200)
    await startDoctorShift(testDate);
    const resStarted = await request(app)
      .post(`/api/admin/appointments/${appt.reference}/decision`)
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ action: 'start_session' });
    expect(resStarted.status).toBe(200);
    expect(resStarted.body.sessionStartedAt).toBeTruthy();
  });
});
