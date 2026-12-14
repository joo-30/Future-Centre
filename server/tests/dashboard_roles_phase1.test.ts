import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/database/connect.js';
import { Appointment } from '../src/models/appointment.model.js';
import { Audit } from '../src/models/audit.model.js';
import { DailyReport } from '../src/models/daily-report.model.js';
import { Expense } from '../src/models/expense.model.js';
import { MonthlyReportModel } from '../src/models/monthly-report.model.js';
import { User } from '../src/models/user.model.js';
import { seed } from '../src/seed.js';
import { passwordHash } from '../src/services/auth.service.js';

const dbName = 'future_center_roles_phase1_test_' + Date.now();
const uri = `mongodb://127.0.0.1:27027/${dbName}?replicaSet=future-center`;
const app = createApp();

const nowCairo = DateTime.now().setZone('Africa/Cairo');
const today = nowCairo.toISODate()!;
const yesterday = nowCairo.minus({ days: 1 }).toISODate()!;
const currentMonth = nowCairo.toFormat('yyyy-MM');

beforeAll(async () => {
  if (!dbName.startsWith('future_center_roles_phase1_test_')) {
    throw new Error('Unsafe test database');
  }
  await connectDatabase(uri);
  await seed();
});

beforeEach(async () => {
  await Promise.all([
    Appointment.deleteMany({}),
    Expense.deleteMany({}),
    DailyReport.deleteMany({}),
    MonthlyReportModel.deleteMany({}),
    Audit.deleteMany({}),
    User.deleteMany({ phone: { $in: ['+201066666601', '+201066666602', '+201066666603'] } }),
  ]);
});

afterAll(async () => {
  if (
    mongoose.connection.name !== dbName ||
    !dbName.startsWith('future_center_roles_phase1_test_')
  ) {
    throw new Error('Refusing unexpected database cleanup');
  }
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

async function createStaffAgents() {
  const pw = await passwordHash('Pass12345!');
  await User.create([
    {
      name: 'إدارة العيادة',
      phone: '+201066666601',
      role: 'receptionist',
      passwordHash: pw,
      recoveryHash: pw,
    },
    {
      name: 'د. رنا الشوري',
      phone: '+201066666602',
      role: 'doctor',
      passwordHash: pw,
      recoveryHash: pw,
    },
    {
      name: 'المدير العام',
      phone: '+201066666603',
      role: 'admin',
      passwordHash: pw,
      recoveryHash: pw,
    },
  ]);

  const receptionAgent = request.agent(app);
  await receptionAgent
    .post('/api/auth/login')
    .set('X-FC-Request', '1')
    .send({ phone: '+201066666601', password: 'Pass12345!' })
    .expect(200);

  const doctorAgent = request.agent(app);
  await doctorAgent
    .post('/api/auth/login')
    .set('X-FC-Request', '1')
    .send({ phone: '+201066666602', password: 'Pass12345!' })
    .expect(200);

  const adminAgent = request.agent(app);
  await adminAgent
    .post('/api/auth/login')
    .set('X-FC-Request', '1')
    .send({ phone: '+201066666603', password: 'Pass12345!' })
    .expect(200);

  return { receptionAgent, doctorAgent, adminAgent };
}

async function seedCompletedAppointments() {
  await Appointment.create([
    {
      reference: `FC-ROLE-TODAY-${Date.now()}`,
      name: 'مريضة اليوم',
      phone: '+201099990001',
      whatsapp: '+201099990001',
      serviceId: 'nutrition',
      serviceTitle: 'كشف واستشارة بالعيادة',
      channel: 'clinic',
      duration: 30,
      price: 500,
      date: today,
      time: '13:00',
      startMinute: 780,
      endMinute: 810,
      status: 'completed',
      idempotencyHash: `role-t-${Date.now()}`,
      payloadHash: `role-pt-${Date.now()}`,
      tokenHash: `role-tt-${Date.now()}`,
    },
    {
      reference: `FC-ROLE-YEST-${Date.now()}`,
      name: 'مريضة الأمس',
      phone: '+201099990002',
      whatsapp: '+201099990002',
      serviceId: 'nutrition',
      serviceTitle: 'كشف واستشارة بالعيادة',
      channel: 'clinic',
      duration: 30,
      price: 300,
      date: yesterday,
      time: '13:00',
      startMinute: 780,
      endMinute: 810,
      status: 'completed',
      idempotencyHash: `role-y-${Date.now()}`,
      payloadHash: `role-py-${Date.now()}`,
      tokenHash: `role-ty-${Date.now()}`,
    },
  ]);
}

describe('Two-Dashboard RBAC (Dr. Rana vs Clinic Administration - Phase 1)', () => {
  it('blocks clinic admin (receptionist) from analytics and allows doctor/admin', async () => {
    const { receptionAgent, doctorAgent, adminAgent } = await createStaffAgents();

    const recAnalytics = await receptionAgent.get('/api/admin/analytics');
    expect(recAnalytics.status).toBe(403);

    const docAnalytics = await doctorAgent.get('/api/admin/analytics');
    expect(docAnalytics.status).toBe(200);

    const admAnalytics = await adminAgent.get('/api/admin/analytics');
    expect(admAnalytics.status).toBe(200);
  });

  it('allows clinic admin to view daily report but restricts final approval to Dr. Rana', async () => {
    const { receptionAgent, doctorAgent } = await createStaffAgents();
    await seedCompletedAppointments();

    const recGet = await receptionAgent.get(`/api/admin/reports/daily?date=${today}`);
    expect(recGet.status).toBe(200);
    expect(recGet.body.date).toBe(today);

    const recFinalize = await receptionAgent
      .post('/api/admin/reports/daily/finalize')
      .set('X-FC-Request', '1')
      .send({ date: today, summaryNotes: 'محاولة اعتماد' });
    expect(recFinalize.status).toBe(403);

    const docFinalize = await doctorAgent
      .post('/api/admin/reports/daily/finalize')
      .set('X-FC-Request', '1')
      .send({ date: today, summaryNotes: 'اعتماد الدكتورة' });
    expect(docFinalize.status).toBe(200);
    expect(docFinalize.body.report.status).toBe('final');
  });

  it('restricts clinic admin expenses to today daily_drawer only and redacts monthly revenue', async () => {
    const { receptionAgent, doctorAgent } = await createStaffAgents();
    await seedCompletedAppointments();

    const [yesterdayExp, monthlyExp, todayDrawerExp] = await Expense.create([
      {
        date: yesterday,
        title: 'مصروف أمس',
        category: 'supplies',
        fundingSource: 'daily_drawer',
        amount: 40,
        createdByName: 'إدارة العيادة',
      },
      {
        date: today,
        title: 'إيجار العيادة',
        category: 'rent_utilities',
        fundingSource: 'monthly_budget',
        billingMonth: currentMonth,
        amount: 2000,
        createdByName: 'د. رنا',
      },
      {
        date: today,
        title: 'ضيافة اليوم',
        category: 'hospitality',
        fundingSource: 'daily_drawer',
        amount: 50,
        createdByName: 'إدارة العيادة',
      },
    ]);

    // 1. Balance hides monthly revenue from receptionist
    const recBalance = await receptionAgent.get(`/api/admin/expenses/balance?date=${today}`);
    expect(recBalance.status).toBe(200);
    expect(recBalance.body.dailyGrossRevenue).toBe(500);
    expect(recBalance.body.monthGrossRevenue).toBe(0);
    expect(recBalance.body.availableMonthBalance).toBe(0);
    expect(recBalance.body.monthRestricted).toBe(true);

    const docBalance = await doctorAgent.get(`/api/admin/expenses/balance?date=${today}`);
    expect(docBalance.status).toBe(200);
    expect(docBalance.body.monthGrossRevenue).toBeGreaterThanOrEqual(500);

    // Past-date balance rejected for receptionist
    const recPastBalance = await receptionAgent.get(
      `/api/admin/expenses/balance?date=${yesterday}`,
    );
    expect(recPastBalance.status).toBe(403);

    // 2. Listing expenses: today-only & daily_drawer-only for receptionist
    const recTodayList = await receptionAgent.get(
      `/api/admin/expenses?startDate=${today}&endDate=${today}`,
    );
    expect(recTodayList.status).toBe(200);
    expect(recTodayList.body.expenses).toHaveLength(1);
    expect(recTodayList.body.expenses[0].id).toBe(String(todayDrawerExp._id));

    const rec7d = await receptionAgent.get(
      `/api/admin/expenses?startDate=${yesterday}&endDate=${today}`,
    );
    expect(rec7d.status).toBe(403);

    const recMonthlySource = await receptionAgent.get(
      `/api/admin/expenses?startDate=${today}&endDate=${today}&fundingSource=monthly_budget`,
    );
    expect(recMonthlySource.status).toBe(403);

    // 3. Monthly report blocked
    const recMonthlyReport = await receptionAgent.get(
      `/api/admin/reports/monthly?month=${currentMonth}`,
    );
    expect(recMonthlyReport.status).toBe(403);

    // 4. Creating expenses: cannot create for yesterday or monthly_budget
    const recCreateYesterday = await receptionAgent
      .post('/api/admin/expenses')
      .set('X-FC-Request', '1')
      .send({
        date: yesterday,
        title: 'محاولة تاريخ سابق',
        category: 'supplies',
        fundingSource: 'daily_drawer',
        amount: 30,
        createdByName: 'إدارة العيادة',
      });
    expect(recCreateYesterday.status).toBe(403);

    const recCreateBudget = await receptionAgent
      .post('/api/admin/expenses')
      .set('X-FC-Request', '1')
      .send({
        date: today,
        title: 'محاولة ميزانية شهرية',
        category: 'rent_utilities',
        fundingSource: 'monthly_budget',
        amount: 100,
        createdByName: 'إدارة العيادة',
      });
    expect(recCreateBudget.status).toBe(403);

    // Can create today's daily_drawer expense
    const recCreateToday = await receptionAgent
      .post('/api/admin/expenses')
      .set('X-FC-Request', '1')
      .send({
        date: today,
        title: 'مناديل ومستلزمات',
        category: 'supplies',
        fundingSource: 'daily_drawer',
        amount: 75,
        createdByName: 'إدارة العيادة',
      });
    expect(recCreateToday.status).toBe(201);
    const createdId = recCreateToday.body.expense.id;

    // Cannot update/delete ANY expense (today's, yesterday's, or monthly_budget) — Dr. Rana only
    const recEditToday = await receptionAgent
      .put(`/api/admin/expenses/${createdId}`)
      .set('X-FC-Request', '1')
      .send({
        date: today,
        title: 'تعديل مرفوض',
        category: 'supplies',
        fundingSource: 'daily_drawer',
        amount: 60,
        createdByName: 'إدارة العيادة',
      });
    expect(recEditToday.status).toBe(403);

    const recDeleteToday = await receptionAgent
      .delete(`/api/admin/expenses/${createdId}`)
      .set('X-FC-Request', '1');
    expect(recDeleteToday.status).toBe(403);

    const recEditPast = await receptionAgent
      .put(`/api/admin/expenses/${yesterdayExp._id}`)
      .set('X-FC-Request', '1')
      .send({ title: 'تعديل مرفوض', category: 'supplies', amount: 10 });
    expect(recEditPast.status).toBe(403);

    const recDeleteMonthly = await receptionAgent
      .delete(`/api/admin/expenses/${monthlyExp._id}`)
      .set('X-FC-Request', '1');
    expect(recDeleteMonthly.status).toBe(403);

    // Doctor CAN update & delete the expense
    const docUpdateToday = await doctorAgent
      .put(`/api/admin/expenses/${createdId}`)
      .set('X-FC-Request', '1')
      .send({
        date: today,
        title: 'مناديل معدلة بواسطة الدكتورة',
        category: 'supplies',
        fundingSource: 'daily_drawer',
        amount: 60,
        createdByName: 'د. رنا',
      });
    expect(docUpdateToday.status).toBe(200);

    const docDeleteToday = await doctorAgent
      .delete(`/api/admin/expenses/${createdId}`)
      .set('X-FC-Request', '1');
    expect(docDeleteToday.status).toBe(200);
  });

  it('scopes clinic admin device sessions analytics to today only and blocks monthly/weekly/all', async () => {
    const { receptionAgent, doctorAgent } = await createStaffAgents();

    const pkgs = await receptionAgent.get('/api/admin/device-sessions/packages');
    expect(pkgs.status).toBe(200);

    const dsToday = await receptionAgent.get('/api/admin/device-sessions/analytics?range=today');
    expect(dsToday.status).toBe(200);

    const dsDefault = await receptionAgent.get('/api/admin/device-sessions/analytics');
    expect(dsDefault.status).toBe(200);
    expect(dsDefault.body.totalCollectedRevenue).toBe(dsDefault.body.todayCollectedRevenue);

    for (const blockedRange of ['week', 'month', 'all']) {
      const res = await receptionAgent.get(
        `/api/admin/device-sessions/analytics?range=${blockedRange}`,
      );
      expect(res.status).toBe(403);
    }

    const docMonth = await doctorAgent.get('/api/admin/device-sessions/analytics?range=month');
    expect(docMonth.status).toBe(200);
  });

  it('replaces stale staff session cookies cleanly when switching from receptionist to doctor without logout', async () => {
    await createStaffAgents();
    const browserAgent = request.agent(app);

    await browserAgent
      .post('/api/auth/login')
      .set('X-FC-Request', '1')
      .send({ phone: '+201066666601', password: 'Pass12345!' })
      .expect(200);

    const beforeAnalytics = await browserAgent.get('/api/admin/analytics');
    expect(beforeAnalytics.status).toBe(403);

    await browserAgent
      .post('/api/auth/login')
      .set('X-FC-Request', '1')
      .send({ phone: '+201066666602', password: 'Pass12345!' })
      .expect(200);

    const meRes = await browserAgent.get('/api/auth/me?context=admin');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user?.role).toBe('doctor');

    const afterAnalytics = await browserAgent.get('/api/admin/analytics');
    expect(afterAnalytics.status).toBe(200);
  });

  it('hides doctor monthly_budget / rent expenses from clinic admin across overview, daily report, expenses, and audit', async () => {
    const { receptionAgent, doctorAgent } = await createStaffAgents();
    await seedCompletedAppointments();

    const createRent = await doctorAgent
      .post('/api/admin/expenses')
      .set('X-FC-Request', '1')
      .send({
        date: today,
        title: 'إيجار العيادة الشهري',
        category: 'rent_utilities',
        fundingSource: 'monthly_budget',
        billingMonth: currentMonth,
        amount: 3500,
        createdByName: 'د. رنا الشوري',
      });
    expect(createRent.status).toBe(201);

    const recOverview = await receptionAgent.get('/api/admin/overview');
    expect(recOverview.status).toBe(200);
    expect(recOverview.body.todayBudgetExpenses).toBe(0);

    const recDaily = await receptionAgent.get(`/api/admin/reports/daily?date=${today}`);
    expect(recDaily.status).toBe(200);
    expect(recDaily.body.metrics.monthlyBudgetExpenses).toBe(0);
    expect(
      (recDaily.body.expensesList || []).some((e: { fundingSource?: string }) => e.fundingSource === 'monthly_budget'),
    ).toBe(false);

    const recAudit = await receptionAgent.get('/api/admin/audit');
    expect(recAudit.status).toBe(200);
    expect(
      (recAudit.body.events || []).some((ev: { action?: string }) => ev.action === 'expense.create'),
    ).toBe(false);
  });
});
