import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { connectDatabase } from '../src/database/connect.js';
import { Appointment } from '../src/models/appointment.model.js';
import { Audit } from '../src/models/audit.model.js';
import { Clinic } from '../src/models/clinic.model.js';
import { DailyReport } from '../src/models/daily-report.model.js';
import { Expense } from '../src/models/expense.model.js';
import { seed } from '../src/seed.js';

const dbName = 'future_center_zakat_test_' + Date.now();
const uri = `mongodb://127.0.0.1:27027/${dbName}?replicaSet=future-center`;
const app = createApp();
const testDate = DateTime.now().setZone('Africa/Cairo').toISODate()!;

beforeAll(async () => {
  if (!dbName.startsWith('future_center_zakat_test_')) throw new Error('Unsafe test database');
  await connectDatabase(uri);
  await seed();
});

beforeEach(async () => {
  await Promise.all([
    Appointment.deleteMany({}),
    Expense.deleteMany({}),
    DailyReport.deleteMany({}),
    Audit.deleteMany({}),
  ]);
  await Clinic.updateOne({ key: 'main' }, { $set: { zakatEnabled: true, zakatPerCase: 5 } });
});

afterAll(async () => {
  if (mongoose.connection.name !== dbName || !dbName.startsWith('future_center_zakat_test_')) {
    throw new Error('Refusing unexpected database cleanup');
  }
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

async function createCompletedAppt(idx: number, channel: 'clinic' | 'online' = 'clinic') {
  return Appointment.create({
    reference: `FC-ZAKAT-${idx}-${Date.now()}`,
    name: `مريضة اختبار ${idx}`,
    phone: `+2010000000${idx}1`,
    whatsapp: `+2010000000${idx}1`,
    serviceId: 'nutrition',
    serviceTitle: 'كشف واستشارة بالعيادة',
    channel,
    duration: 30,
    price: 200,
    date: testDate,
    time: `1${idx}:00`,
    startMinute: 600 + idx * 30,
    endMinute: 630 + idx * 30,
    status: 'completed',
    idempotencyHash: `z-h-${idx}-${Date.now()}`,
    payloadHash: `z-p-${idx}-${Date.now()}`,
    tokenHash: `z-t-${idx}-${Date.now()}`,
  });
}

describe('Daily Zakat Deduction Feature', () => {
  it('computes 5 EGP per completed case regardless of booking channel, settles idempotently, and tops up cleanly', async () => {
    // 0 completed cases initially
    const emptyRes = await request(app)
      .get(`/api/admin/expenses/zakat?date=${testDate}`)
      .set('X-Admin-Key', config.ADMIN_API_KEY);
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.completedCases).toBe(0);
    expect(emptyRes.body.expectedAmount).toBe(0);

    const failEmpty = await request(app)
      .post('/api/admin/expenses/zakat/settle')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: testDate });
    expect(failEmpty.status).toBe(400);

    // 5 completed cases (4 clinic + 1 online-booked clinic visit)
    await Promise.all([
      createCompletedAppt(1, 'clinic'),
      createCompletedAppt(2, 'clinic'),
      createCompletedAppt(3, 'clinic'),
      createCompletedAppt(4, 'clinic'),
      createCompletedAppt(5, 'online'),
    ]);

    const statusBefore = await request(app)
      .get(`/api/admin/expenses/zakat?date=${testDate}`)
      .set('X-Admin-Key', config.ADMIN_API_KEY);
    expect(statusBefore.status).toBe(200);
    expect(statusBefore.body.completedCases).toBe(5);
    expect(statusBefore.body.ratePerCase).toBe(5);
    expect(statusBefore.body.expectedAmount).toBe(25);
    expect(statusBefore.body.remainingAmount).toBe(25);
    expect(statusBefore.body.isSettled).toBe(false);

    // First settle: creates 1 row of 25 EGP from daily_drawer
    const settle1 = await request(app)
      .post('/api/admin/expenses/zakat/settle')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: testDate, createdByName: 'سارة' });
    expect(settle1.status).toBe(200);
    expect(settle1.body.alreadySettled).toBe(false);
    expect(settle1.body.status.isSettled).toBe(true);
    expect(settle1.body.status.recordedAmount).toBe(25);
    expect(settle1.body.expense.category).toBe('zakat');
    expect(settle1.body.expense.fundingSource).toBe('daily_drawer');
    expect(settle1.body.expense.amount).toBe(25);

    // Second settle: idempotent, no duplicate expense created
    const settle2 = await request(app)
      .post('/api/admin/expenses/zakat/settle')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: testDate });
    expect(settle2.status).toBe(200);
    expect(settle2.body.alreadySettled).toBe(true);
    expect(await Expense.countDocuments({ date: testDate, category: 'zakat' })).toBe(1);

    // 6th case completes later in the same day -> top-up updates the same single row to 30 EGP
    await createCompletedAppt(6, 'clinic');
    const settle3 = await request(app)
      .post('/api/admin/expenses/zakat/settle')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: testDate });
    expect(settle3.status).toBe(200);
    expect(settle3.body.alreadySettled).toBe(false);
    expect(settle3.body.status.completedCases).toBe(6);
    expect(settle3.body.status.recordedAmount).toBe(30);
    expect(settle3.body.status.isSettled).toBe(true);
    expect(await Expense.countDocuments({ date: testDate, category: 'zakat' })).toBe(1);

    // Verify daily drawer balance deducted 30 EGP out of 1200 EGP
    const bal = await request(app)
      .get(`/api/admin/expenses/balance?date=${testDate}`)
      .set('X-Admin-Key', config.ADMIN_API_KEY);
    expect(bal.status).toBe(200);
    expect(bal.body.dailyGrossRevenue).toBe(1200);
    expect(bal.body.dailyDrawerExpenses).toBe(30);
    expect(bal.body.availableDailyDrawer).toBe(1170);
  });

  it('supports custom zakatPerCase setting and auto-settles when finalizing End-of-Day report', async () => {
    const settingsRes = await request(app)
      .get('/api/admin/settings')
      .set('X-Admin-Key', config.ADMIN_API_KEY);
    expect(settingsRes.status).toBe(200);

    const updateRes = await request(app)
      .put('/api/admin/settings')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ ...settingsRes.body, zakatEnabled: true, zakatPerCase: 10 });
    expect(updateRes.status).toBe(200);

    await Promise.all([createCompletedAppt(1, 'clinic'), createCompletedAppt(2, 'clinic')]);

    const finalizeRes = await request(app)
      .post('/api/admin/reports/daily/finalize')
      .set('X-Admin-Key', config.ADMIN_API_KEY)
      .send({ date: testDate, settleZakat: true });
    expect(finalizeRes.status).toBe(200);
    expect(finalizeRes.body.report.status).toBe('final');
    expect(finalizeRes.body.report.zakat.isSettled).toBe(true);
    expect(finalizeRes.body.report.zakat.recordedAmount).toBe(20);
    expect(finalizeRes.body.report.metrics.dailyDrawerExpenses).toBe(20);
    expect(finalizeRes.body.report.metrics.netDailyDrawerRevenue).toBe(380);
  });
});
