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
import { DeviceCourseModel } from '../src/models/device-course.model.js';
import { DoctorShift } from '../src/models/doctor-shift.model.js';
import { Expense } from '../src/models/expense.model.js';
import { MonthlyReportModel } from '../src/models/monthly-report.model.js';
import { SubscriptionModel } from '../src/models/subscription.model.js';
import { User } from '../src/models/user.model.js';
import { passwordHash } from '../src/services/auth.service.js';
import { seed } from '../src/seed.js';

const dbName = 'future_center_monthly_report_test_' + Date.now();
const uri = `mongodb://127.0.0.1:27027/${dbName}?replicaSet=future-center`;
const app = createApp();

const nowCairo = DateTime.now().setZone('Africa/Cairo');
const targetMonth = nowCairo.toFormat('yyyy-MM');
const prevMonth = nowCairo.minus({ months: 1 }).toFormat('yyyy-MM');
const day1 = `${targetMonth}-05`;
const day2 = `${targetMonth}-12`;
const prevDay = `${prevMonth}-15`;

beforeAll(async () => {
  if (!dbName.startsWith('future_center_monthly_report_test_')) {
    throw new Error('Unsafe test database');
  }
  await connectDatabase(uri);
  await seed();
});

beforeEach(async () => {
  await Promise.all([
    Appointment.deleteMany({}),
    Expense.deleteMany({}),
    DeviceCourseModel.deleteMany({}),
    SubscriptionModel.deleteMany({}),
    DoctorShift.deleteMany({}),
    MonthlyReportModel.deleteMany({}),
    Audit.deleteMany({}),
    User.deleteMany({ phone: { $in: ['+201055555551', '+201055555552'] } }),
  ]);
  await Clinic.updateOne({ key: 'main' }, { $set: { zakatEnabled: true, zakatPerCase: 5 } });
});

afterAll(async () => {
  if (
    mongoose.connection.name !== dbName ||
    !dbName.startsWith('future_center_monthly_report_test_')
  ) {
    throw new Error('Refusing unexpected database cleanup');
  }
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('Monthly Report API & Calculations', () => {
  it('computes gross revenue, expenses, net income, unique/new/returning patients, and MoM deltas', async () => {
    // Returning patient visited in previous month
    await Appointment.create({
      reference: 'FC-PREV-1',
      name: 'سارة أحمد',
      phone: '+201011110001',
      whatsapp: '+201011110001',
      serviceId: 'nutrition',
      serviceTitle: 'كشف تغذية علاجية',
      channel: 'clinic',
      duration: 30,
      price: 300,
      date: prevDay,
      time: '12:00',
      startMinute: 720,
      endMinute: 750,
      status: 'completed',
      idempotencyHash: 'prev-1',
      payloadHash: 'prev-p-1',
      tokenHash: 'prev-t-1',
    });

    // Target month: 2 visits for returning patient + 1 new patient + 1 online no-show + 1 pending
    await Appointment.create([
      {
        reference: 'FC-CUR-1',
        name: 'سارة أحمد',
        phone: '+201011110001',
        whatsapp: '+201011110001',
        serviceId: 'followup',
        serviceTitle: 'متابعة أسبوعية',
        channel: 'clinic',
        duration: 20,
        price: 150,
        date: day1,
        time: '13:00',
        startMinute: 780,
        endMinute: 800,
        status: 'completed',
        idempotencyHash: 'cur-1',
        payloadHash: 'cur-p-1',
        tokenHash: 'cur-t-1',
      },
      {
        reference: 'FC-CUR-2',
        name: 'سارة أحمد',
        phone: '+201011110001',
        whatsapp: '+201011110001',
        serviceId: 'followup',
        serviceTitle: 'متابعة أسبوعية',
        channel: 'online',
        duration: 20,
        price: 150,
        date: day2,
        time: '14:00',
        startMinute: 840,
        endMinute: 860,
        status: 'completed',
        idempotencyHash: 'cur-2',
        payloadHash: 'cur-p-2',
        tokenHash: 'cur-t-2',
      },
      {
        reference: 'FC-CUR-3',
        name: 'منى محمود',
        phone: '+201022220002',
        whatsapp: '+201022220002',
        serviceId: 'nutrition',
        serviceTitle: 'كشف تغذية علاجية',
        channel: 'clinic',
        duration: 30,
        price: 300,
        date: day1,
        time: '15:00',
        startMinute: 900,
        endMinute: 930,
        status: 'completed',
        idempotencyHash: 'cur-3',
        payloadHash: 'cur-p-3',
        tokenHash: 'cur-t-3',
      },
      {
        reference: 'FC-CUR-4',
        name: 'نور علي',
        phone: '+201033330003',
        whatsapp: '+201033330003',
        serviceId: 'nutrition',
        serviceTitle: 'كشف تغذية علاجية',
        channel: 'clinic',
        duration: 30,
        price: 300,
        date: day2,
        time: '16:00',
        startMinute: 960,
        endMinute: 990,
        status: 'no_show',
        idempotencyHash: 'cur-4',
        payloadHash: 'cur-p-4',
        tokenHash: 'cur-t-4',
      },
      {
        reference: 'FC-CUR-5',
        name: 'هدى حسن',
        phone: '+201044440004',
        whatsapp: '+201044440004',
        serviceId: 'nutrition',
        serviceTitle: 'كشف تغذية علاجية',
        channel: 'clinic',
        duration: 30,
        price: 250,
        date: day2,
        time: '17:00',
        startMinute: 1020,
        endMinute: 1050,
        status: 'confirmed',
        idempotencyHash: 'cur-5',
        payloadHash: 'cur-p-5',
        tokenHash: 'cur-t-5',
      },
    ]);

    // Subscription started in target month (1000 EGP)
    await SubscriptionModel.create({
      reference: 'SUB-M-1',
      name: 'منى محمود',
      phone: '+201022220002',
      programId: 'monthly-vip',
      programTitle: 'برنامج المتابعة الشهري',
      price: 1000,
      sessionsTotal: 4,
      sessionsUsed: 1,
      startDate: day1,
      endDate: `${targetMonth}-28`,
      status: 'active',
    });

    // Device course with 1 payment in target month (800 EGP) and 400 remaining
    await DeviceCourseModel.create({
      reference: 'DEV-M-1',
      patientName: 'سارة أحمد',
      patientPhone: '+201011110001',
      packageId: 'cavitation-6',
      packageTitle: 'باقة تفتيت 6 جلسات',
      deviceType: 'Cavitation',
      basePrice: 1200,
      discount: 0,
      finalPrice: 1200,
      paidAmount: 800,
      remainingAmount: 400,
      totalSessions: 6,
      completedSessions: 1,
      status: 'active',
      paymentStatus: 'partially_paid',
      startDate: day1,
      payments: [
        {
          date: day1,
          amount: 800,
          method: 'instapay',
          sessionNumber: 1,
        },
      ],
      sessionsLog: [
        {
          sessionNumber: 1,
          date: day1,
          paidAmount: 800,
        },
      ],
    });

    // Expenses: 100 drawer + 500 monthly budget (rent) + 15 zakat (drawer)
    await Expense.create([
      {
        date: day1,
        title: 'ضيافة ومستلزمات',
        category: 'hospitality',
        fundingSource: 'daily_drawer',
        amount: 100,
      },
      {
        date: day2,
        title: 'إيجار العيادة',
        category: 'rent_utilities',
        fundingSource: 'monthly_budget',
        billingMonth: targetMonth,
        amount: 500,
      },
      {
        date: day1,
        title: 'زكاة حالات اليوم',
        category: 'zakat',
        fundingSource: 'daily_drawer',
        amount: 15,
      },
    ]);

    const res = await request(app)
      .get(`/api/admin/reports/monthly?month=${targetMonth}`)
      .set('X-Admin-Key', config.ADMIN_API_KEY);

    expect(res.status).toBe(200);
    const report = res.body;

    // Revenue: 150 + 150 + 300 = 600 (appts) + 1000 (subs) + 800 (devices) = 2400
    expect(report.metrics.clinicAppointmentsRevenue).toBe(600);
    expect(report.metrics.subscriptionsCollectedRevenue).toBe(1000);
    expect(report.metrics.deviceSessionsCollectedRevenue).toBe(800);
    expect(report.metrics.grossRevenue).toBe(2400);

    // Expenses: 115 drawer + 500 budget = 615 -> Net: 2400 - 615 = 1785
    expect(report.metrics.dailyDrawerExpenses).toBe(115);
    expect(report.metrics.monthlyBudgetExpenses).toBe(500);
    expect(report.metrics.totalExpenses).toBe(615);
    expect(report.metrics.netClinicIncome).toBe(1785);

    // Zakat: 3 completed cases * 5 = 15 expected, 15 recorded, 0 remaining
    expect(report.metrics.zakatExpectedAmount).toBe(15);
    expect(report.metrics.zakatRecordedAmount).toBe(15);
    expect(report.metrics.zakatRemainingAmount).toBe(0);

    // Outstanding: 250 confirmed appointment + 400 device debt
    expect(report.metrics.outstandingAppointmentsAmount).toBe(250);
    expect(report.metrics.outstandingDeviceDebtAmount).toBe(400);

    // Patients: 3 completed visits (2 clinic, 1 online), 2 unique patients (1 returning, 1 new)
    expect(report.metrics.totalBookings).toBe(5);
    expect(report.metrics.completedTotal).toBe(3);
    expect(report.metrics.clinicVisitsCompleted).toBe(2);
    expect(report.metrics.onlineConsultationsCompleted).toBe(1);
    expect(report.metrics.noShowCount).toBe(1);
    expect(report.metrics.unresolvedCount).toBe(1);
    expect(report.metrics.uniquePatientsCount).toBe(2);
    expect(report.metrics.returningPatientsCount).toBe(1);
    expect(report.metrics.newPatientsCount).toBe(1);

    // Previous month comparison
    expect(report.previousMonth.grossRevenue).toBe(300);
    expect(report.previousMonth.netClinicIncome).toBe(300);
    expect(report.previousMonth.revenueDeltaPercent).toBe(700);

    // Payment methods & daily breakdown
    expect(report.paymentMethodsBreakdown[0]).toMatchObject({ method: 'instapay', amount: 800 });
    expect(report.dailyBreakdown.length).toBe(2);
  });

  it('blocks receptionist from monthly report and allows doctor + finalizing', async () => {
    const pw = await passwordHash('Pass12345!');
    await User.create([
      {
        name: 'سلمى الاستقبال',
        phone: '+201055555551',
        role: 'receptionist',
        passwordHash: pw,
        recoveryHash: pw,
      },
      {
        name: 'د. رنا الشوري',
        phone: '+201055555552',
        role: 'doctor',
        passwordHash: pw,
        recoveryHash: pw,
      },
    ]);

    const recAgent = request.agent(app);
    await recAgent
      .post('/api/auth/login')
      .set('X-FC-Request', '1')
      .send({ phone: '+201055555551', password: 'Pass12345!' })
      .expect(200);

    const recRes = await recAgent.get(`/api/admin/reports/monthly?month=${targetMonth}`);
    expect(recRes.status).toBe(403);

    const recFinalize = await recAgent
      .post('/api/admin/reports/monthly/finalize')
      .set('X-FC-Request', '1')
      .send({ month: targetMonth, summaryNotes: 'غير مصرح' });
    expect(recFinalize.status).toBe(403);

    const docAgent = request.agent(app);
    await docAgent
      .post('/api/auth/login')
      .set('X-FC-Request', '1')
      .send({ phone: '+201055555552', password: 'Pass12345!' })
      .expect(200);

    const docGet = await docAgent.get(`/api/admin/reports/monthly?month=${targetMonth}`);
    expect(docGet.status).toBe(200);

    const docFinalize = await docAgent
      .post('/api/admin/reports/monthly/finalize')
      .set('X-FC-Request', '1')
      .send({ month: targetMonth, summaryNotes: 'تمت مراجعة واعتماد الشهر بنجاح.' });
    expect(docFinalize.status).toBe(200);
    expect(docFinalize.body.report.status).toBe('final');
    expect(docFinalize.body.report.summaryNotes).toBe('تمت مراجعة واعتماد الشهر بنجاح.');
  });

  it('tracks free (0 EGP) and discounted visits in both Daily and Monthly reports without flagging subscription sessions', async () => {
    const sub = await SubscriptionModel.create({
      reference: 'SUB-DISC-1',
      name: 'مشتركة باقة',
      phone: '+201077770001',
      programId: 'monthly',
      programTitle: 'برنامج متابعة شهرية بالعيادة',
      price: 280,
      sessionsTotal: 4,
      sessionsUsed: 1,
      startDate: day1,
      endDate: day2,
      status: 'active',
    });

    await Appointment.create([
      {
        reference: 'EOD-FREE-1',
        idempotencyHash: 'h-free-1',
        payloadHash: 'p-free-1',
        tokenHash: 't-free-1',
        serviceId: 'nutrition',
        serviceTitle: 'كشف واستشارة بالعيادة',
        duration: 45,
        price: 0,
        name: 'حالة مجانية',
        phone: '+201077770002',
        date: day1,
        time: '13:00',
        startMinute: 780,
        endMinute: 825,
        status: 'completed',
        recordedByName: 'سارة',
      },
      {
        reference: 'EOD-DISC-2',
        idempotencyHash: 'h-disc-2',
        payloadHash: 'p-disc-2',
        tokenHash: 't-disc-2',
        serviceId: 'followup',
        serviceTitle: 'إعادة كشف واستشارة متابعة بالعيادة',
        duration: 30,
        price: 35,
        name: 'حالة بخصم',
        phone: '+201077770003',
        date: day1,
        time: '14:00',
        startMinute: 840,
        endMinute: 870,
        status: 'completed',
        recordedByName: 'نور',
      },
      {
        reference: 'EOD-SUB-3',
        idempotencyHash: 'h-sub-3',
        payloadHash: 'p-sub-3',
        tokenHash: 't-sub-3',
        serviceId: 'followup',
        serviceTitle: 'إعادة كشف واستشارة متابعة بالعيادة',
        duration: 30,
        price: 0,
        subscriptionId: sub._id,
        subscriptionTitle: sub.programTitle,
        subscriptionSessionNumber: 1,
        name: 'مشتركة باقة',
        phone: '+201077770001',
        date: day1,
        time: '15:00',
        startMinute: 900,
        endMinute: 930,
        status: 'completed',
      },
    ]);

    const dailyRes = await request(app)
      .get(`/api/admin/reports/daily?date=${day1}`)
      .set('X-Admin-Key', config.ADMIN_API_KEY);
    expect(dailyRes.status).toBe(200);
    expect(dailyRes.body.metrics.freeVisitsCount).toBe(1);
    expect(dailyRes.body.metrics.discountedVisitsCount).toBe(1);
    expect(dailyRes.body.metrics.totalDiscountsAmount).toBe(235);
    expect(dailyRes.body.discountsList).toHaveLength(2);
    expect(dailyRes.body.discountsList.map((d: { reference: string }) => d.reference)).not.toContain(
      'EOD-SUB-3',
    );
    const subRow = dailyRes.body.appointmentsList.find(
      (a: { reference: string }) => a.reference === 'EOD-SUB-3',
    );
    expect(subRow?.isSubscriptionCovered).toBe(true);
    expect(subRow?.discountAmount).toBe(0);

    const monthlyRes = await request(app)
      .get(`/api/admin/reports/monthly?month=${targetMonth}&refresh=1`)
      .set('X-Admin-Key', config.ADMIN_API_KEY);
    expect(monthlyRes.status).toBe(200);
    expect(monthlyRes.body.metrics.freeVisitsCount).toBe(1);
    expect(monthlyRes.body.metrics.discountedVisitsCount).toBe(1);
    expect(monthlyRes.body.metrics.totalDiscountsAmount).toBe(235);
    expect(monthlyRes.body.discountsList).toHaveLength(2);
  });
});
