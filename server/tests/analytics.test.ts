import { randomUUID } from 'node:crypto';
import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { connectDatabase } from '../src/database/connect.js';
import { Appointment } from '../src/models/appointment.model.js';
import { ArticleModel } from '../src/models/article.model.js';
import { Clinic } from '../src/models/clinic.model.js';
import { Expense } from '../src/models/expense.model.js';
import { ServiceModel } from '../src/models/service.model.js';
import { SubscriptionModel } from '../src/models/subscription.model.js';
import { seed } from '../src/seed.js';

const dbName = 'future_center_analytics_test_' + Date.now();
const uri = `mongodb://127.0.0.1:27027/${dbName}?replicaSet=future-center`;
const app = createApp();

beforeAll(async () => {
  await connectDatabase(uri);
  await seed();
});

afterAll(async () => {
  if (mongoose.connection.name !== dbName || !dbName.startsWith('future_center_analytics_test_'))
    return;
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

it('reports Cairo-local requests, completed visits per service and net weekly scheduled time', async () => {
  const date = '2026-11-19';
  const hours = Array.from({ length: 7 }, (_, index) => ({
    weekday: index + 1,
    open: index === 3,
    start: '13:00',
    end: '20:00',
    breaks: index === 3 ? [{ start: '15:00', end: '15:45' }] : [],
  }));
  await Clinic.updateOne(
    { key: 'main' },
    {
      $set: {
        hours,
        blocks: [
          { date, start: '15:30', end: '16:00', reason: 'إغلاق' },
          { date, start: '19:30', end: '21:00', reason: 'إغلاق' },
        ],
      },
    },
  );
  await Appointment.insertMany(
    [
      {
        serviceId: 'nutrition',
        serviceTitle: 'تغذية',
        status: 'completed',
        duration: 45,
        createdAt: new Date('2026-11-18T22:10:00Z'),
      },
      {
        serviceId: 'women',
        serviceTitle: 'تغذية المرأة',
        status: 'completed',
        duration: 30,
        createdAt: new Date('2026-11-18T21:50:00Z'),
      },
      {
        serviceId: 'women',
        serviceTitle: 'تغذية المرأة',
        status: 'no_show',
        duration: 90,
        createdAt: new Date('2026-11-19T12:00:00Z'),
      },
    ].map((appointment) => ({
      date,
      reference: randomUUID(),
      idempotencyHash: randomUUID(),
      payloadHash: randomUUID(),
      tokenHash: randomUUID(),
      ...appointment,
    })),
  );
  await SubscriptionModel.insertMany([
    { reference: randomUUID(), startDate: date, endDate: '2026-12-19', status: 'completed' },
    { reference: randomUUID(), startDate: date, endDate: '2026-12-19', status: 'cancelled' },
  ]);

  expect((await request(app).get('/api/admin/analytics')).status).toBe(401);
  const result = await request(app)
    .get('/api/admin/analytics')
    .query({ date })
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(result.status).toBe(200);
  expect(result.body).toMatchObject({
    date,
    weekStart: '2026-11-14',
    weekEnd: '2026-11-20',
    day: { received: 2, booked: 3, completed: 2, noShow: 1 },
    week: { received: 3, subscriptionsStarted: 1 },
  });
  expect(result.body.day.services).toEqual([
    { id: 'women', title: 'تغذية المرأة', booked: 2, completed: 1 },
    { id: 'nutrition', title: 'تغذية', booked: 1, completed: 1 },
  ]);
  expect(result.body.week.days).toContainEqual({
    date,
    scheduledMinutes: 330,
    turnCapacity: 0,
    completed: 2,
    visitMinutes: 75,
    booked: 3,
  });
});

it('preserves existing clinic hours, edited services and deleted articles on startup', async () => {
  const current = await Clinic.findOne({ key: 'main' }).lean();
  await ServiceModel.updateOne({ id: 'nutrition' }, { $set: { price: 777 } });
  await ArticleModel.deleteOne({ slug: 'meal-planning' });
  await seed();
  const clinic = await Clinic.findOne({ key: 'main' }).lean();
  expect(clinic?.hours).toEqual(current?.hours);
  expect(clinic?.blocks).toEqual(current?.blocks);
  expect((await ServiceModel.findOne({ id: 'nutrition' }).lean())?.price).toBe(777);
  expect(await ArticleModel.exists({ slug: 'meal-planning' })).toBeNull();
});

it('enforces sequential lifecycle: booking -> confirm -> attendance with paid amount -> analytics realized revenue', async () => {
  const clinic = await Clinic.findOne({ key: 'main' }).lean();
  const cairoNow = DateTime.now().setZone(clinic?.timezone || 'Africa/Cairo');
  // Use today at 23:59 so both future-time approve and same-day complete succeed reliably
  const date = cairoNow.toISODate()!;
  const futureTime = '23:59';
  const ref = 'TEST-' + randomUUID().slice(0, 6);

  // 1. Initial appointment creation (pending, price 200 EGP)
  const appt = await Appointment.create({
    reference: ref,
    serviceId: 'nutrition',
    serviceTitle: 'تغذية علاجية',
    duration: 30,
    price: 200,
    name: 'مريض تجريبي',
    phone: '01012345678',
    whatsapp: '01012345678',
    date,
    time: futureTime,
    startMinute: 840,
    endMinute: 870,
    status: 'pending',
    idempotencyHash: randomUUID(),
    payloadHash: randomUUID(),
    tokenHash: randomUUID(),
    history: [{ status: 'pending', at: new Date(), message: 'حجز جديد', actor: 'guest' }],
  });

  // Verify: Cannot mark completed while still pending!
  const earlyCompleteRes = await request(app)
    .post(`/api/admin/appointments/${ref}/decision`)
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({ action: 'complete' });
  expect(earlyCompleteRes.status).toBe(409);
  expect(earlyCompleteRes.body.error.code).toBe('INVALID_STATE');

  // Verify analytics: realize revenue does NOT count pending
  const resPending = await request(app)
    .get('/api/admin/analytics')
    .query({ date, range: 'today' })
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(resPending.status).toBe(200);
  const initialRevenue = resPending.body.period.revenue;

  // 2. Admin approves (confirmed)
  const approveRes = await request(app)
    .post(`/api/admin/appointments/${ref}/decision`)
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({ action: 'approve' });
  expect(approveRes.status).toBe(200);
  expect(approveRes.body.status).toBe('confirmed');

  // Verify analytics: confirmed appointment goes to expected revenue, NOT realized revenue!
  const resConfirmed = await request(app)
    .get('/api/admin/analytics')
    .query({ date, range: 'today' })
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(resConfirmed.body.period.revenue).toBe(initialRevenue);
  expect(resConfirmed.body.period.expectedRevenue).toBeGreaterThanOrEqual(200);

  // 3. Patient attends at clinic: Admin registers attendance and specifies paid amount (e.g. 180 EGP with discount)
  const completeRes = await request(app)
    .post(`/api/admin/appointments/${ref}/decision`)
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({ action: 'complete', price: 180 });
  expect(completeRes.status).toBe(200);
  expect(completeRes.body.status).toBe('completed');
  expect(completeRes.body.price).toBe(180);

  // 4. Verify analytics: realized revenue now includes the paid 180 EGP!
  const resCompleted = await request(app)
    .get('/api/admin/analytics')
    .query({ date, range: 'today' })
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(resCompleted.body.period.revenue).toBe(initialRevenue + 180);
  expect(resCompleted.body.day.completed).toBeGreaterThanOrEqual(1);

  // Clean up
  await Appointment.deleteOne({ reference: ref });
});

it('enforces drawer balance protection, supports monthly_budget (rent/bills), and aggregates multi-period expenses ledger', async () => {
  const clinic = await Clinic.findOne({ key: 'main' }).lean();
  const cairoNow = DateTime.now().setZone(clinic?.timezone || 'Africa/Cairo');
  const today = cairoNow.toISODate()!;
  const emptyDay = '2026-02-05';
  const ref = 'EXP-TEST-' + randomUUID().slice(0, 6);

  // 1. Attempting to deduct from daily_drawer on an empty day (0 revenue) must be rejected (no -50!)
  const emptyDrawerAttempt = await request(app)
    .post('/api/admin/expenses')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      date: emptyDay,
      title: 'مصروف بدون رصيد',
      category: 'supplies',
      fundingSource: 'daily_drawer',
      amount: 50,
    });
  expect(emptyDrawerAttempt.status).toBe(400);
  expect(emptyDrawerAttempt.body.error.code).toBe('NO_DAILY_REVENUE');

  // 2. Monthly budget expense (e.g. rent/utilities) CAN be recorded even if daily drawer is 0
  //    and must NOT make today's/emptyDay netRevenue negative.
  const rentRes = await request(app)
    .post('/api/admin/expenses')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      date: emptyDay,
      title: 'إيجار العيادة',
      category: 'rent_utilities',
      billingMonth: '2026-10',
      amount: 3000,
    });
  expect(rentRes.status).toBe(201);
  expect(rentRes.body.expense.fundingSource).toBe('monthly_budget');
  expect(rentRes.body.expense.category).toBe('rent_utilities');
  expect(rentRes.body.expense.billingMonth).toBe('2026-10');

  const rentByMonthRes = await request(app)
    .get('/api/admin/expenses')
    .query({ startDate: '2026-01-01', endDate: '2026-12-31', billingMonth: '2026-10' })
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(rentByMonthRes.status).toBe(200);
  expect(
    rentByMonthRes.body.expenses.some(
      (e: { billingMonth?: string }) => e.billingMonth === '2026-10',
    ),
  ).toBe(true);

  const emptyDayAnalytics = await request(app)
    .get('/api/admin/analytics')
    .query({ date: emptyDay, range: 'today' })
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(emptyDayAnalytics.status).toBe(200);
  expect(emptyDayAnalytics.body.period.netRevenue).toBe(0);
  expect(emptyDayAnalytics.body.period.budgetExpenses).toBe(3000);
  await Expense.deleteOne({ _id: rentRes.body.expense.id });

  // 3. Seed completed visit (500 EGP) for today so daily_drawer has positive funds
  await Appointment.create({
    reference: ref,
    serviceId: 'nutrition',
    serviceTitle: 'تغذية علاجية',
    duration: 30,
    price: 500,
    name: 'مريض مصروفات',
    phone: '01099887766',
    whatsapp: '01099887766',
    date: today,
    time: '14:00',
    startMinute: 840,
    endMinute: 870,
    status: 'completed',
    idempotencyHash: randomUUID(),
    payloadHash: randomUUID(),
    tokenHash: randomUUID(),
    history: [{ status: 'completed', at: new Date(), message: 'مكتمل', actor: 'admin' }],
  });

  const baseOverviewRes = await request(app)
    .get('/api/admin/overview')
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(baseOverviewRes.status).toBe(200);
  const baseGrossToday = baseOverviewRes.body.totalDailyRevenue;
  const baseDrawerExpToday = baseOverviewRes.body.todayDrawerExpenses ?? 0;

  const balRes = await request(app)
    .get('/api/admin/expenses/balance')
    .query({ date: today })
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(balRes.status).toBe(200);
  expect(balRes.body.availableDailyDrawer).toBe(baseGrossToday - baseDrawerExpToday);

  // Exceeding availableDailyDrawer from daily_drawer must fail
  const overDrawerRes = await request(app)
    .post('/api/admin/expenses')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      date: today,
      title: 'مبلغ أكبر من الدرج',
      category: 'supplies',
      fundingSource: 'daily_drawer',
      amount: balRes.body.availableDailyDrawer + 100,
    });
  expect(overDrawerRes.status).toBe(400);
  expect(overDrawerRes.body.error.code).toBe('INSUFFICIENT_DRAWER_FUNDS');

  // 4. Create valid drawer expenses (85 + 115 = 200) and verify ledger, overview, analytics & deletion
  const exp1Res = await request(app)
    .post('/api/admin/expenses')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      date: today,
      title: 'قهوة وشاي للضيافة',
      category: 'hospitality',
      fundingSource: 'daily_drawer',
      createdByName: 'سارة - شفت صباحي',
      amount: 85,
    });
  expect(exp1Res.status).toBe(201);
  expect(exp1Res.body.expense.createdByName).toBe('سارة - شفت صباحي');

  const staffFilterRes = await request(app)
    .get('/api/admin/expenses')
    .query({ startDate: today, endDate: today, createdByName: 'سارة - شفت صباحي' })
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(staffFilterRes.status).toBe(200);
  expect(
    staffFilterRes.body.expenses.some(
      (e: { createdByName?: string }) => e.createdByName === 'سارة - شفت صباحي',
    ),
  ).toBe(true);

  const exp2Res = await request(app)
    .post('/api/admin/expenses')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      date: today,
      title: 'مناديل ومستلزمات تعقيم',
      category: 'supplies',
      fundingSource: 'daily_drawer',
      amount: 115,
    });
  expect(exp2Res.status).toBe(201);

  const expId1 = exp1Res.body.expense.id;
  const expId2 = exp2Res.body.expense.id;

  const listRes = await request(app)
    .get('/api/admin/expenses')
    .query({ startDate: today, endDate: today, fundingSource: 'daily_drawer' })
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(listRes.status).toBe(200);
  expect(listRes.body.totalAmount).toBe(baseDrawerExpToday + 200);
  expect(listRes.body.summary.drawerAmount).toBe(baseDrawerExpToday + 200);

  const overviewAfter = await request(app)
    .get('/api/admin/overview')
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(overviewAfter.body.totalDailyRevenue).toBe(baseGrossToday);
  expect(overviewAfter.body.todayDrawerExpenses).toBe(baseDrawerExpToday + 200);
  expect(overviewAfter.body.todayNetRevenue).toBe(baseGrossToday - (baseDrawerExpToday + 200));

  const analyticsAfter = await request(app)
    .get('/api/admin/analytics')
    .query({ date: today, range: 'today' })
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(analyticsAfter.body.period.revenue).toBe(baseGrossToday);
  expect(analyticsAfter.body.period.drawerExpenses).toBe(baseDrawerExpToday + 200);
  expect(analyticsAfter.body.period.netRevenue).toBe(baseGrossToday - (baseDrawerExpToday + 200));

  // Verify PUT /admin/expenses/:id updates fields & protects drawer limit accurately
  const overEditRes = await request(app)
    .put(`/api/admin/expenses/${expId1}`)
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      date: today,
      title: 'تعديل مبالغ فيه',
      category: 'hospitality',
      fundingSource: 'daily_drawer',
      amount: balRes.body.availableDailyDrawer + 50,
    });
  expect(overEditRes.status).toBe(400);
  expect(overEditRes.body.error.code).toBe('INSUFFICIENT_DRAWER_FUNDS');

  const editRes = await request(app)
    .put(`/api/admin/expenses/${expId1}`)
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      date: today,
      title: 'قهوة وشاي ومياه معدنية',
      category: 'hospitality',
      fundingSource: 'daily_drawer',
      createdByName: 'ندى - استقبال',
      amount: 100,
    });
  expect(editRes.status).toBe(200);
  expect(editRes.body.expense.title).toBe('قهوة وشاي ومياه معدنية');
  expect(editRes.body.expense.amount).toBe(100);
  expect(editRes.body.expense.createdByName).toBe('ندى - استقبال');

  const delRes = await request(app)
    .delete(`/api/admin/expenses/${expId1}`)
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(delRes.status).toBe(200);

  const overviewAfterDelete = await request(app)
    .get('/api/admin/overview')
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(overviewAfterDelete.body.todayDrawerExpenses).toBe(baseDrawerExpToday + 115);
  expect(overviewAfterDelete.body.todayNetRevenue).toBe(
    baseGrossToday - (baseDrawerExpToday + 115),
  );

  // Verify monthly_budget expense on today does NOT reduce single-day drawer net in /expenses,
  // while multi-day (e.g. 30-day / monthly) ledger view DOES include monthly_budget in net deduction.
  const budgetExpRes = await request(app)
    .post('/api/admin/expenses')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({
      date: today,
      title: 'تعقيم شهري',
      category: 'supplies',
      fundingSource: 'monthly_budget',
      amount: 300,
    });
  expect(budgetExpRes.status).toBe(201);

  const singleDayLedgerRes = await request(app)
    .get('/api/admin/expenses')
    .query({ startDate: today, endDate: today })
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(singleDayLedgerRes.status).toBe(200);
  expect(singleDayLedgerRes.body.summary.drawerAmount).toBe(baseDrawerExpToday + 115);
  expect(singleDayLedgerRes.body.summary.budgetAmount).toBe(300);
  expect(singleDayLedgerRes.body.summary.periodNetRevenue).toBe(
    Math.max(0, baseGrossToday - (baseDrawerExpToday + 115)),
  );

  const prevDay = cairoNow.minus({ days: 1 }).toISODate()!;
  const multiDayLedgerRes = await request(app)
    .get('/api/admin/expenses')
    .query({ startDate: prevDay, endDate: today })
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(multiDayLedgerRes.status).toBe(200);
  expect(multiDayLedgerRes.body.summary.budgetAmount).toBeGreaterThanOrEqual(300);
  expect(multiDayLedgerRes.body.summary.periodNetRevenue).toBe(
    Math.max(
      0,
      multiDayLedgerRes.body.summary.periodGrossRevenue -
        multiDayLedgerRes.body.summary.totalAmount,
    ),
  );

  const dailyReportRes = await request(app)
    .get('/api/admin/reports/daily')
    .query({ date: today, force: 'true' })
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(dailyReportRes.status).toBe(200);
  expect(dailyReportRes.body.metrics.dailyDrawerExpenses).toBe(baseDrawerExpToday + 115);
  expect(dailyReportRes.body.metrics.monthlyBudgetExpenses).toBe(300);
  expect(dailyReportRes.body.metrics.netDailyDrawerRevenue).toBe(
    Math.max(0, baseGrossToday - (baseDrawerExpToday + 115)),
  );
  expect(
    dailyReportRes.body.expensesList.some(
      (e: { title: string; fundingSource: string; amount: number }) =>
        e.title === 'تعقيم شهري' && e.fundingSource === 'monthly_budget' && e.amount === 300,
    ),
  ).toBe(true);

  await Expense.deleteOne({ _id: budgetExpRes.body.expense.id });
  await Expense.deleteOne({ _id: expId2 });
  await Appointment.deleteOne({ reference: ref });
});

it('persists, edits, and deletes curated staffNames list via clinic settings API', async () => {
  const initialRes = await request(app)
    .get('/api/admin/staff-names')
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(initialRes.status).toBe(200);
  expect(Array.isArray(initialRes.body.staffNames)).toBe(true);

  const saveRes = await request(app)
    .put('/api/admin/staff-names')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({ staffNames: ['سارة', 'ندى', 'سارة'] });
  expect(saveRes.status).toBe(200);
  expect(saveRes.body.staffNames).toEqual(['سارة', 'ندى']);

  const readBack = await request(app)
    .get('/api/admin/staff-names')
    .set('X-Admin-Key', config.ADMIN_API_KEY);
  expect(readBack.body.staffNames).toEqual(['سارة', 'ندى']);

  const updateRes = await request(app)
    .put('/api/admin/staff-names')
    .set('X-Admin-Key', config.ADMIN_API_KEY)
    .send({ staffNames: ['سارة أحمد'] });
  expect(updateRes.status).toBe(200);
  expect(updateRes.body.staffNames).toEqual(['سارة أحمد']);
});
