import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { connectDatabase } from '../src/database/connect.js';
import { DeviceCourseModel } from '../src/models/device-course.model.js';
import { seed } from '../src/seed.js';

const dbName = 'future_center_device_sessions_test_' + Date.now();
const uri = `mongodb://127.0.0.1:27027/${dbName}?replicaSet=future-center`;
const app = createApp();

beforeAll(async () => {
  await connectDatabase(uri);
  await seed();
});

afterAll(async () => {
  if (
    mongoose.connection.name !== dbName ||
    !dbName.startsWith('future_center_device_sessions_test_')
  ) {
    return;
  }
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

it('generates sequential short codes, tracks staff attribution, prevents session overflow, supports deletion, and stays isolated from clinic daily drawer', async () => {
  const today = DateTime.now().setZone('Africa/Cairo').toISODate()!;

  // 1. Baseline clinic overview (must stay untouched by device session revenue)
  const overviewBefore = await request(app)
    .get('/api/admin/overview')
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(overviewBefore.status).toBe(200);
  const clinicGrossBefore = overviewBefore.body.totalDailyRevenue;

  // 2. Create two courses and verify easy sequential short numeric codes ("1", "2")
  const c1Res = await request(app)
    .post('/api/admin/device-sessions/courses')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      patientName: 'سلمى محمد',
      patientPhone: '01011223344',
      packageId: 'german-device',
      basePrice: 2000,
      discount: 200,
      totalSessions: 2,
      startDate: today,
      initialPayment: 500,
      paymentMethod: 'cash',
      recordedByName: 'سارة - استقبال',
    });
  expect(c1Res.status).toBe(200);
  expect(c1Res.body.course.reference).toBe('1');
  expect(typeof c1Res.body.course.patientFileNumber).toBe('number');
  expect(c1Res.body.course.patientId).toBeTruthy();
  expect(c1Res.body.course.finalPrice).toBe(1800);
  expect(c1Res.body.course.paidAmount).toBe(500);
  expect(c1Res.body.course.remainingAmount).toBe(1300);
  expect(c1Res.body.course.recordedByName).toBe('سارة - استقبال');

  const c2Res = await request(app)
    .post('/api/admin/device-sessions/courses')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      patientName: 'مريم علي',
      patientPhone: '01055667788',
      packageId: 'spanish-device',
      basePrice: 1500,
      totalSessions: 3,
      startDate: today,
    });
  expect(c2Res.status).toBe(200);
  expect(c2Res.body.course.reference).toBe('2');
  expect(c2Res.body.course.patientFileNumber).toBe(c1Res.body.course.patientFileNumber + 1);

  // Creating a 2nd course for an existing patient phone reuses the exact same unified patient fileNumber
  const c1RepeatRes = await request(app)
    .post('/api/admin/device-sessions/courses')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      patientName: 'سلمى محمد',
      patientPhone: '+201011223344',
      packageId: 'spanish-device',
      basePrice: 1000,
      totalSessions: 2,
      startDate: today,
    });
  expect(c1RepeatRes.status).toBe(200);
  expect(c1RepeatRes.body.course.patientId).toBe(c1Res.body.course.patientId);
  expect(c1RepeatRes.body.course.patientFileNumber).toBe(c1Res.body.course.patientFileNumber);
  await DeviceCourseModel.deleteOne({ _id: c1RepeatRes.body.course.id });

  // Verify legacy prefixed codes (e.g. "DC-70968") automatically normalize to simple "3" without collisions
  await DeviceCourseModel.create({
    reference: 'DC-70968',
    patientName: 'محمد جمال',
    patientPhone: '+20128556954',
    packageId: 'spanish-device',
    packageTitle: 'الجهاز الإسباني',
    basePrice: 4000,
    finalPrice: 4000,
    totalSessions: 5,
    startDate: today,
  });
  const listAfterLegacy = await request(app)
    .get('/api/admin/device-sessions/courses')
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(listAfterLegacy.status).toBe(200);
  const migrated = listAfterLegacy.body.courses.find(
    (c: { patientName: string }) => c.patientName === 'محمد جمال',
  );
  expect(migrated?.reference).toBe('3');

  const courseId = c1Res.body.course.id;

  // 3. Attend session 1 and 2 with InstaPay and staff attribution
  const att1 = await request(app)
    .post(`/api/admin/device-sessions/courses/${courseId}/attend`)
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      date: today,
      paidAmount: 600,
      paymentMethod: 'instapay',
      recordedByName: 'ندى',
    });
  expect(att1.status).toBe(200);
  expect(att1.body.course.completedSessions).toBe(1);
  expect(att1.body.course.sessionsLog[0].recordedByName).toBe('ندى');

  const att2 = await request(app)
    .post(`/api/admin/device-sessions/courses/${courseId}/attend`)
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      date: today,
      paidAmount: 0,
      recordedByName: 'ندى',
    });
  expect(att2.status).toBe(200);
  expect(att2.body.course.completedSessions).toBe(2);
  expect(att2.body.course.status).toBe('completed');

  // Verify the patient's medical file history includes deviceCourses & full sessionsLog
  const historyRes = await request(app)
    .get(`/api/admin/patients/${c1Res.body.course.patientFileNumber}/history`)
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(historyRes.status).toBe(200);
  expect(Array.isArray(historyRes.body.deviceCourses)).toBe(true);
  expect(historyRes.body.deviceCourses.length).toBe(1);
  expect(historyRes.body.deviceCourses[0].sessionsLog.length).toBe(2);

  // 4. Attempting a 3rd session beyond totalSessions (2) must be rejected
  const overflowRes = await request(app)
    .post(`/api/admin/device-sessions/courses/${courseId}/attend`)
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({ date: today, paidAmount: 0 });
  expect(overflowRes.status).toBe(409);
  expect(overflowRes.body.error.code).toBe('SESSIONS_COMPLETED');

  // 5. Overpayment must be rejected
  const overpayRes = await request(app)
    .post(`/api/admin/device-sessions/courses/${courseId}/payments`)
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({ date: today, amount: 5000, method: 'cash' });
  expect(overpayRes.status).toBe(400);
  expect(overpayRes.body.error.code).toBe('OVERPAYMENT');

  // 6. Verify analytics includes byMethod breakdown (500 cash + 600 instapay = 1100)
  const analyticsRes = await request(app)
    .get('/api/admin/device-sessions/analytics')
    .query({ range: 'today' })
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(analyticsRes.status).toBe(200);
  expect(analyticsRes.body.totalCollectedRevenue).toBe(1100);
  expect(analyticsRes.body.byMethod).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ method: 'cash', amount: 500 }),
      expect.objectContaining({ method: 'instapay', amount: 600 }),
    ]),
  );

  // 7. Clinic daily overview remains strictly isolated from device session payments
  const overviewAfter = await request(app)
    .get('/api/admin/overview')
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(overviewAfter.body.totalDailyRevenue).toBe(clinicGrossBefore);

  // 8. Delete the 2nd session & 2nd payment and verify rollback
  const session2Id = att2.body.course.sessionsLog[1].id;
  const delSessionRes = await request(app)
    .delete(`/api/admin/device-sessions/courses/${courseId}/sessions/${session2Id}`)
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(delSessionRes.status).toBe(200);
  expect(delSessionRes.body.course.completedSessions).toBe(1);
  expect(delSessionRes.body.course.status).toBe('active');

  const payment2Id = delSessionRes.body.course.payments[1].id;
  const delPayRes = await request(app)
    .delete(`/api/admin/device-sessions/courses/${courseId}/payments/${payment2Id}`)
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(delPayRes.status).toBe(200);
  expect(delPayRes.body.course.paidAmount).toBe(500);
  expect(delPayRes.body.course.remainingAmount).toBe(1300);

  await DeviceCourseModel.deleteMany({});
});

it('supports adding Arabic-named devices with optional fields and attending sessions without time or preset area', async () => {
  const today = DateTime.now().setZone('Africa/Cairo').toISODate()!;

  // 1. Add two Arabic-only devices using ONLY name (all other fields omitted/optional)
  const p1Res = await request(app)
    .post('/api/admin/device-sessions/packages')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({ name: 'حقنة مونجارو' });
  expect(p1Res.status).toBe(200);
  expect(p1Res.body.package.id).not.toBe('pkg-');
  expect(p1Res.body.package.deviceType).toBe('');
  expect(p1Res.body.package.defaultPrice).toBe(0);
  expect(p1Res.body.package.defaultSessions).toBe(0);

  await new Promise((r) => setTimeout(r, 5));
  const p2Res = await request(app)
    .post('/api/admin/device-sessions/packages')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({ name: 'جهاز إضافي مخصص' });
  expect(p2Res.status).toBe(200);
  expect(p2Res.body.package.id).not.toBe(p1Res.body.package.id);

  // 2. Create a course and attend a session without time or targetArea
  const courseRes = await request(app)
    .post('/api/admin/device-sessions/courses')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      patientName: 'نورهان طارق',
      patientPhone: '01099887766',
      packageId: p1Res.body.package.id,
      basePrice: 0,
      totalSessions: 2,
      startDate: today,
    });
  expect(courseRes.status).toBe(200);

  const attendBlank = await request(app)
    .post(`/api/admin/device-sessions/courses/${courseRes.body.course.id}/attend`)
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      date: today,
      recordedByName: 'سارة',
    });
  expect(attendBlank.status).toBe(200);
  expect(attendBlank.body.course.sessionsLog[0].time).toBe('');
  expect(attendBlank.body.course.sessionsLog[0].targetArea).toBe('');

  const attendManualArea = await request(app)
    .post(`/api/admin/device-sessions/courses/${courseRes.body.course.id}/attend`)
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      date: today,
      targetArea: 'منطقة مخصصة يدوياً',
      recordedByName: 'سارة',
    });
  expect(attendManualArea.status).toBe(200);
  expect(attendManualArea.body.course.sessionsLog[1].time).toBe('');
  expect(attendManualArea.body.course.sessionsLog[1].targetArea).toBe('منطقة مخصصة يدوياً');

  await DeviceCourseModel.deleteMany({});
});
