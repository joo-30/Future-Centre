import type { ExpenseCategory, MonthlyReport, MonthlyReportStatus } from '@future/shared';
import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import { extractPhoneVariants } from '../../lib/consultation-eligibility.js';
import { Appointment } from '../../models/appointment.model.js';
import { Clinic } from '../../models/clinic.model.js';
import { DailyReport } from '../../models/daily-report.model.js';
import { DeviceCourseModel } from '../../models/device-course.model.js';
import { DoctorShift } from '../../models/doctor-shift.model.js';
import { Expense } from '../../models/expense.model.js';
import { InBody } from '../../models/inbody.model.js';
import { InBodyPayment } from '../../models/inbody-payment.model.js';
import { MonthlyReportModel } from '../../models/monthly-report.model.js';
import { SubscriptionModel } from '../../models/subscription.model.js';
import { audit } from '../audit.service.js';
import { loadServiceCatalogPriceMap, summarizeReportDiscounts } from './discount-summary.js';

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

type PaymentMethodKey = 'cash' | 'vodafone_cash' | 'card' | 'instapay' | 'other';

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatArabicMonthLabel(monthStr: string): string {
  const [yearStr, monStr] = monthStr.split('-');
  const monIndex = Number(monStr) - 1;
  const monthName = ARABIC_MONTHS[monIndex] || monStr;
  return `${monthName} ${yearStr}`;
}

function computeDeltaPercent(current: number, previous: number): number | null {
  if (previous === 0) {
    return current === 0 ? 0 : null;
  }
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

function buildPatientKey(appt: { userId?: unknown; phone?: string; reference: string }): string {
  if (appt.userId) return `u:${String(appt.userId)}`;
  if (appt.phone) {
    const variants = extractPhoneVariants(appt.phone);
    return `p:${variants[0] || appt.phone}`;
  }
  return `r:${appt.reference}`;
}

function appointmentCashCollected(a: {
  price?: number | null;
  creditUsed?: number | null;
  creditAdded?: number | null;
}): number {
  const base = typeof a.price === 'number' ? a.price : 0;
  const used = typeof a.creditUsed === 'number' ? a.creditUsed : 0;
  const added = typeof a.creditAdded === 'number' ? a.creditAdded : 0;
  return Math.max(0, base - used) + added;
}

async function computePeriodHeadline(startDate: string, endDate: string) {
  const [appts, deviceCourses, subs, inbodies, standaloneInbodies, expenses] = await Promise.all([
    Appointment.find({ date: { $gte: startDate, $lte: endDate } })
      .select('userId phone reference status price creditUsed creditAdded')
      .lean(),
    DeviceCourseModel.find({ 'payments.date': { $gte: startDate, $lte: endDate } })
      .select('payments')
      .lean(),
    SubscriptionModel.find({
      startDate: { $gte: startDate, $lte: endDate },
      status: { $nin: ['pending', 'cancelled'] },
      paymentMode: { $ne: 'per_session' },
    })
      .select('price')
      .lean(),
    InBody.find({
      date: { $gte: startDate, $lte: endDate },
      isPaid: true,
      feeAmount: { $gt: 0 },
    })
      .select('feeAmount')
      .lean(),
    InBodyPayment.find({
      date: { $gte: startDate, $lte: endDate },
      amount: { $gt: 0 },
    })
      .select('amount')
      .lean(),
    Expense.find({ date: { $gte: startDate, $lte: endDate } })
      .select('amount')
      .lean(),
  ]);

  const completed = appts.filter((a) => a.status === 'completed');
  const apptRev = completed.reduce((s, a) => s + appointmentCashCollected(a), 0);

  let deviceRev = 0;
  for (const c of deviceCourses) {
    for (const p of c.payments || []) {
      if (p.date >= startDate && p.date <= endDate) {
        deviceRev += p.amount || 0;
      }
    }
  }

  const subRev = subs.reduce((s, sub) => s + (typeof sub.price === 'number' ? sub.price : 0), 0);
  const inbodyRev =
    inbodies.reduce((s, r) => s + (typeof r.feeAmount === 'number' ? r.feeAmount : 0), 0) +
    standaloneInbodies.reduce((s, r) => s + (typeof r.amount === 'number' ? r.amount : 0), 0);
  const grossRevenue = roundMoney(apptRev + deviceRev + subRev + inbodyRev);
  const totalExpenses = roundMoney(
    expenses.reduce((s, e) => s + (typeof e.amount === 'number' ? e.amount : 0), 0),
  );
  const netClinicIncome = roundMoney(grossRevenue - totalExpenses);

  const uniqueSet = new Set<string>();
  for (const a of completed) {
    uniqueSet.add(buildPatientKey(a));
  }

  return {
    grossRevenue,
    totalExpenses,
    netClinicIncome,
    completedTotal: completed.length,
    uniquePatientsCount: uniqueSet.size,
  };
}

export async function generateMonthlyReport(
  monthStr: string,
  forceRecalculate = false,
): Promise<MonthlyReport> {
  const clinic = await Clinic.findOne({ key: 'main' }).lean();
  const timezone = clinic?.timezone || 'Africa/Cairo';

  const dt = DateTime.fromFormat(monthStr, 'yyyy-MM', { zone: timezone });
  const startDate = dt.startOf('month').toISODate()!;
  const endDate = dt.endOf('month').toISODate()!;
  const currentMonthInTz = DateTime.now().setZone(timezone).toFormat('yyyy-MM');

  if (!forceRecalculate) {
    const archived = await MonthlyReportModel.findOne({ month: monthStr }).lean();
    if (archived && archived.status === 'final' && archived.reportData) {
      return archived.reportData;
    }
  }

  const prevDt = dt.minus({ months: 1 });
  const prevMonth = prevDt.toFormat('yyyy-MM');
  const prevStartDate = prevDt.startOf('month').toISODate()!;
  const prevEndDate = prevDt.endOf('month').toISODate()!;

  const [
    monthAppts,
    monthExpenses,
    coursesWithActivity,
    subsStarted,
    paidInbodies,
    standaloneInbodyPayments,
    shifts,
    dailyReports,
    prevHeadline,
    servicePriceMap,
  ] = await Promise.all([
    Appointment.find({ date: { $gte: startDate, $lte: endDate } })
      .select('+phone +whatsapp')
      .sort({ date: 1, time: 1 })
      .lean(),
    Expense.find({ date: { $gte: startDate, $lte: endDate } })
      .sort({ date: -1, createdAt: -1 })
      .lean(),
    DeviceCourseModel.find({
      $or: [
        { startDate: { $gte: startDate, $lte: endDate } },
        { 'payments.date': { $gte: startDate, $lte: endDate } },
        { 'sessionsLog.date': { $gte: startDate, $lte: endDate } },
        { status: 'active', remainingAmount: { $gt: 0 } },
      ],
    }).lean(),
    SubscriptionModel.find({
      startDate: { $gte: startDate, $lte: endDate },
      status: { $nin: ['pending', 'cancelled'] },
    }).lean(),
    InBody.find({
      date: { $gte: startDate, $lte: endDate },
      isPaid: true,
      feeAmount: { $gt: 0 },
    })
      .select('date feeAmount')
      .lean(),
    InBodyPayment.find({
      date: { $gte: startDate, $lte: endDate },
      amount: { $gt: 0 },
    })
      .select('date amount')
      .lean(),
    DoctorShift.find({ date: { $gte: startDate, $lte: endDate } }).lean(),
    DailyReport.find({ date: { $gte: startDate, $lte: endDate } })
      .select('date status -_id')
      .lean(),
    computePeriodHeadline(prevStartDate, prevEndDate),
    loadServiceCatalogPriceMap(),
  ]);

  // 1. Appointments & Patient Counts
  const totalBookings = monthAppts.length;
  const completedAppts = monthAppts.filter((a) => a.status === 'completed');
  const completedTotal = completedAppts.length;
  const clinicVisitsCompleted = completedAppts.filter((a) => a.channel !== 'online').length;
  const onlineConsultationsCompleted = completedAppts.filter((a) => a.channel === 'online').length;
  const noShowCount = monthAppts.filter((a) => a.status === 'no_show').length;
  const cancelledCount = monthAppts.filter((a) =>
    ['cancelled', 'rejected', 'expired'].includes(a.status),
  ).length;
  const unresolvedAppts = monthAppts.filter((a) => ['pending', 'confirmed'].includes(a.status));
  const unresolvedCount = unresolvedAppts.length;

  // Unique patients & New vs Returning (based on prior confirmed/completed visits before startDate)
  const patientKeysSource = completedAppts.length > 0 ? completedAppts : monthAppts;
  const uniquePatientsMap = new Map<string, { userId?: unknown; phoneVariants: string[] }>();

  const userIdsForLookup: unknown[] = [];
  const phoneVariantsForLookup = new Set<string>();

  for (const a of patientKeysSource) {
    const key = buildPatientKey(a);
    if (!uniquePatientsMap.has(key)) {
      const variants = a.phone ? extractPhoneVariants(a.phone) : [];
      uniquePatientsMap.set(key, { userId: a.userId, phoneVariants: variants });
      if (a.userId) userIdsForLookup.push(a.userId);
      for (const v of variants) phoneVariantsForLookup.add(v);
    }
  }

  const priorOrConditions: Array<Record<string, unknown>> = [];
  if (userIdsForLookup.length > 0) {
    priorOrConditions.push({ userId: { $in: userIdsForLookup } });
  }
  if (phoneVariantsForLookup.size > 0) {
    priorOrConditions.push({ phone: { $in: [...phoneVariantsForLookup] } });
  }

  const priorAppts =
    priorOrConditions.length > 0
      ? await Appointment.find({
          date: { $lt: startDate },
          status: { $in: ['confirmed', 'completed'] },
          $or: priorOrConditions,
        })
          .select('userId phone -_id')
          .lean()
      : [];

  const priorUserIds = new Set(priorAppts.filter((p) => p.userId).map((p) => String(p.userId)));
  const priorPhones = new Set<string>();
  for (const p of priorAppts) {
    if (p.phone) {
      for (const v of extractPhoneVariants(p.phone)) priorPhones.add(v);
    }
  }

  let newPatientsCount = 0;
  let returningPatientsCount = 0;
  for (const p of uniquePatientsMap.values()) {
    const isReturning =
      (p.userId && priorUserIds.has(String(p.userId))) ||
      p.phoneVariants.some((v) => priorPhones.has(v));
    if (isReturning) returningPatientsCount++;
    else newPatientsCount++;
  }
  const uniquePatientsCount = completedAppts.length > 0 ? uniquePatientsMap.size : 0;

  // 2. Revenues
  const clinicAppointmentsRevenue = roundMoney(
    completedAppts
      .filter((a) => !a.subscriptionId)
      .reduce((sum, a) => sum + appointmentCashCollected(a), 0),
  );
  const subscriptionApptsRevenue = roundMoney(
    completedAppts
      .filter((a) => Boolean(a.subscriptionId))
      .reduce((sum, a) => sum + appointmentCashCollected(a), 0),
  );
  const outstandingAppointmentsAmount = roundMoney(
    unresolvedAppts.reduce((sum, a) => sum + (typeof a.price === 'number' ? a.price : 0), 0),
  );

  const subscriptionsStartedCount = subsStarted.length;
  const upfrontSubsRevenue = roundMoney(
    subsStarted
      .filter((s) => s.paymentMode !== 'per_session')
      .reduce((sum, s) => sum + (typeof s.price === 'number' ? s.price : 0), 0),
  );
  const subscriptionsCollectedRevenue = roundMoney(upfrontSubsRevenue + subscriptionApptsRevenue);

  let deviceSessionsCollectedRevenue = 0;
  let deviceCoursesStartedCount = 0;
  let deviceSessionsAttendedCount = 0;
  let outstandingDeviceDebtAmount = 0;

  const devicePkgMap = new Map<
    string,
    {
      packageId: string;
      title: string;
      coursesCount: number;
      sessionsAttended: number;
      collectedRevenue: number;
    }
  >();
  const paymentMethodMap = new Map<PaymentMethodKey, { count: number; amount: number }>();

  const dailyDeviceRevMap = new Map<string, number>();

  for (const c of coursesWithActivity) {
    const pkgKey = c.packageId || c.packageTitle || 'other';
    const pkgEntry = devicePkgMap.get(pkgKey) ?? {
      packageId: pkgKey,
      title: c.packageTitle || 'باقة أجهزة',
      coursesCount: 0,
      sessionsAttended: 0,
      collectedRevenue: 0,
    };

    const startedInMonth = c.startDate >= startDate && c.startDate <= endDate;
    if (startedInMonth) {
      deviceCoursesStartedCount++;
      pkgEntry.coursesCount++;
    }
    if (c.status === 'active' && typeof c.remainingAmount === 'number' && c.remainingAmount > 0) {
      outstandingDeviceDebtAmount += c.remainingAmount;
    }

    for (const s of c.sessionsLog || []) {
      if (s.date >= startDate && s.date <= endDate) {
        deviceSessionsAttendedCount++;
        pkgEntry.sessionsAttended++;
      }
    }

    for (const p of c.payments || []) {
      if (p.date >= startDate && p.date <= endDate) {
        const amt = typeof p.amount === 'number' ? p.amount : 0;
        deviceSessionsCollectedRevenue += amt;
        pkgEntry.collectedRevenue += amt;

        const method = (p.method || 'cash') as PaymentMethodKey;
        const pm = paymentMethodMap.get(method) ?? { count: 0, amount: 0 };
        pm.count++;
        pm.amount = roundMoney(pm.amount + amt);
        paymentMethodMap.set(method, pm);

        dailyDeviceRevMap.set(p.date, roundMoney((dailyDeviceRevMap.get(p.date) || 0) + amt));
      }
    }

    if (
      pkgEntry.coursesCount > 0 ||
      pkgEntry.sessionsAttended > 0 ||
      pkgEntry.collectedRevenue > 0
    ) {
      pkgEntry.collectedRevenue = roundMoney(pkgEntry.collectedRevenue);
      devicePkgMap.set(pkgKey, pkgEntry);
    }
  }

  deviceSessionsCollectedRevenue = roundMoney(deviceSessionsCollectedRevenue);
  outstandingDeviceDebtAmount = roundMoney(outstandingDeviceDebtAmount);

  const inbodyPaidCount = paidInbodies.length + standaloneInbodyPayments.length;
  const inbodyCollectedRevenue = roundMoney(
    paidInbodies.reduce((sum, r) => sum + (typeof r.feeAmount === 'number' ? r.feeAmount : 0), 0) +
      standaloneInbodyPayments.reduce(
        (sum, r) => sum + (typeof r.amount === 'number' ? r.amount : 0),
        0,
      ),
  );

  const grossRevenue = roundMoney(
    clinicAppointmentsRevenue +
      deviceSessionsCollectedRevenue +
      subscriptionsCollectedRevenue +
      inbodyCollectedRevenue,
  );

  // 3. Expenses & Zakat
  let dailyDrawerExpenses = 0;
  let monthlyBudgetExpenses = 0;
  let refundedAmount = 0;
  let zakatRecordedAmount = 0;

  const expenseCategoryMap = new Map<
    ExpenseCategory,
    { amount: number; count: number; drawerAmount: number; budgetAmount: number }
  >();
  const monthlyBudgetItems: MonthlyReport['monthlyBudgetItems'] = [];
  const dailyDrawerExpMap = new Map<string, number>();
  const dailyBudgetExpMap = new Map<string, number>();

  for (const e of monthExpenses) {
    const amt = typeof e.amount === 'number' ? e.amount : 0;
    const isBudget = e.fundingSource === 'monthly_budget';
    if (isBudget) {
      monthlyBudgetExpenses += amt;
      dailyBudgetExpMap.set(e.date, roundMoney((dailyBudgetExpMap.get(e.date) || 0) + amt));
      monthlyBudgetItems.push({
        id: String(e._id),
        date: e.date,
        title: e.title || '',
        category: e.category || 'other',
        billingMonth: e.billingMonth || undefined,
        amount: amt,
        createdByName: e.createdByName || '',
      });
    } else {
      dailyDrawerExpenses += amt;
      dailyDrawerExpMap.set(e.date, roundMoney((dailyDrawerExpMap.get(e.date) || 0) + amt));
    }

    if ((e.title || '').includes('استرداد') || (e.notes || '').includes('استرداد')) {
      refundedAmount += amt;
    }
    if (e.category === 'zakat') {
      zakatRecordedAmount += amt;
    }

    const cat = (e.category || 'other') as ExpenseCategory;
    const catEntry = expenseCategoryMap.get(cat) ?? {
      amount: 0,
      count: 0,
      drawerAmount: 0,
      budgetAmount: 0,
    };
    catEntry.amount = roundMoney(catEntry.amount + amt);
    catEntry.count += 1;
    if (isBudget) catEntry.budgetAmount = roundMoney(catEntry.budgetAmount + amt);
    else catEntry.drawerAmount = roundMoney(catEntry.drawerAmount + amt);
    expenseCategoryMap.set(cat, catEntry);
  }

  dailyDrawerExpenses = roundMoney(dailyDrawerExpenses);
  monthlyBudgetExpenses = roundMoney(monthlyBudgetExpenses);
  refundedAmount = roundMoney(refundedAmount);
  zakatRecordedAmount = roundMoney(zakatRecordedAmount);
  const totalExpenses = roundMoney(dailyDrawerExpenses + monthlyBudgetExpenses);

  const zakatEnabled = clinic?.zakatEnabled !== false;
  const zakatRate = typeof clinic?.zakatPerCase === 'number' ? Math.max(0, clinic.zakatPerCase) : 5;
  const zakatExpectedAmount = zakatEnabled ? roundMoney(completedTotal * zakatRate) : 0;
  const zakatRemainingAmount = zakatEnabled
    ? Math.max(0, roundMoney(zakatExpectedAmount - zakatRecordedAmount))
    : 0;

  const netClinicIncome = roundMoney(grossRevenue - totalExpenses);
  const profitMarginPercent =
    grossRevenue > 0 ? Math.round((netClinicIncome / grossRevenue) * 1000) / 10 : 0;

  // 4. Service & Subscription Breakdowns
  const serviceMap = new Map<
    string,
    {
      serviceId: string;
      title: string;
      bookingsCount: number;
      completedCount: number;
      revenue: number;
    }
  >();
  for (const a of monthAppts) {
    const title = (a.serviceTitle || '').trim();
    const key = title || a.serviceId || 'other';
    const entry = serviceMap.get(key) ?? {
      serviceId: a.serviceId || key,
      title: title || 'خدمة عيادة',
      bookingsCount: 0,
      completedCount: 0,
      revenue: 0,
    };
    entry.bookingsCount++;
    if (a.status === 'completed') {
      entry.completedCount++;
      if (!a.subscriptionId) {
        entry.revenue = roundMoney(entry.revenue + (typeof a.price === 'number' ? a.price : 0));
      }
    }
    serviceMap.set(key, entry);
  }
  const servicesBreakdown = [...serviceMap.values()]
    .map((s) => ({
      ...s,
      sharePercent:
        clinicAppointmentsRevenue > 0
          ? Math.round((s.revenue / clinicAppointmentsRevenue) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue || b.bookingsCount - a.bookingsCount);

  const subProgramMap = new Map<
    string,
    { programId: string; title: string; count: number; revenue: number }
  >();
  for (const s of subsStarted) {
    const key = s.programId || s.programTitle || 'sub';
    const entry = subProgramMap.get(key) ?? {
      programId: key,
      title: s.programTitle || 'برنامج متابعة',
      count: 0,
      revenue: 0,
    };
    entry.count++;
    if (s.paymentMode !== 'per_session') {
      entry.revenue = roundMoney(entry.revenue + (typeof s.price === 'number' ? s.price : 0));
    }
    subProgramMap.set(key, entry);
  }
  const subApptsWithPrice = completedAppts.filter(
    (a) => Boolean(a.subscriptionId) && typeof a.price === 'number' && a.price > 0,
  );
  if (subApptsWithPrice.length > 0) {
    const subIds = Array.from(
      new Set(subApptsWithPrice.map((a) => String(a.subscriptionId)).filter(Boolean)),
    );
    const linkedSubs = await SubscriptionModel.find({ _id: { $in: subIds } })
      .select('programId programTitle')
      .lean();
    const linkedSubMeta = new Map(linkedSubs.map((s) => [String(s._id), s]));
    for (const a of subApptsWithPrice) {
      const meta = a.subscriptionId ? linkedSubMeta.get(String(a.subscriptionId)) : undefined;
      const key = meta?.programId || 'monthly';
      const title = meta?.programTitle || a.subscriptionTitle || 'برنامج متابعة شهرية بالعيادة';
      const entry = subProgramMap.get(key) ?? {
        programId: key,
        title,
        count: 0,
        revenue: 0,
      };
      entry.revenue = roundMoney(entry.revenue + (a.price || 0));
      subProgramMap.set(key, entry);
    }
  }

  // 5. Operations & Shift metrics
  let totalWaitMinutes = 0;
  let waitSamples = 0;
  const durationSamples: number[] = [];

  for (const a of completedAppts) {
    const arrTime =
      a.arrivedAt ||
      (a.onlineDetails?.patientJoinedAt ? new Date(a.onlineDetails.patientJoinedAt) : null);
    if (arrTime && a.sessionStartedAt) {
      const wait = Math.max(
        0,
        Math.round((new Date(a.sessionStartedAt).getTime() - new Date(arrTime).getTime()) / 60000),
      );
      totalWaitMinutes += wait;
      waitSamples++;
    }
    const dur = a.actualDurationMinutes || a.onlineDetails?.netDurationMinutes || a.duration;
    if (typeof dur === 'number' && dur > 0) durationSamples.push(dur);
  }

  const averageWaitMinutes = waitSamples > 0 ? Math.round(totalWaitMinutes / waitSamples) : 0;
  const averageConsultationDurationMinutes =
    durationSamples.length > 0
      ? Math.round(durationSamples.reduce((s, d) => s + d, 0) / durationSamples.length)
      : 0;

  let totalDoctorShiftPausedMinutes = 0;
  let totalDoctorShiftActiveMinutes = 0;
  const shiftDates = new Set<string>();
  const todayInTz = DateTime.now().setZone(timezone).toISODate()!;

  for (const shift of shifts) {
    shiftDates.add(shift.date);
    const paused = shift.totalPausedMinutes || 0;
    totalDoctorShiftPausedMinutes += paused;
    if (shift.startedAt) {
      const startMs = new Date(shift.startedAt).getTime();
      const endMs = shift.endedAt
        ? new Date(shift.endedAt).getTime()
        : shift.date < todayInTz
          ? DateTime.fromISO(shift.date, { zone: timezone }).endOf('day').toMillis()
          : Date.now();
      const totalMin = Math.max(0, Math.round((endMs - startMs) / 60000));
      totalDoctorShiftActiveMinutes += Math.max(0, totalMin - paused);
    }
  }

  // 6. Daily Breakdown Rows (only days with any activity in the month)
  const reportStatusByDate = new Map<string, 'final' | 'draft'>();
  for (const r of dailyReports) {
    reportStatusByDate.set(r.date, r.status);
  }

  const dayBucketMap = new Map<string, MonthlyReport['dailyBreakdown'][number]>();

  const ensureDay = (d: string) => {
    let row = dayBucketMap.get(d);
    if (!row) {
      row = {
        date: d,
        completedCount: 0,
        clinicCount: 0,
        onlineCount: 0,
        appointmentsRevenue: 0,
        deviceRevenue: 0,
        subscriptionsRevenue: 0,
        inbodyRevenue: 0,
        grossRevenue: 0,
        drawerExpenses: 0,
        budgetExpenses: 0,
        netRevenue: 0,
        reportStatus: reportStatusByDate.get(d) || 'none',
      };
      dayBucketMap.set(d, row);
    }
    return row;
  };

  for (const a of completedAppts) {
    const row = ensureDay(a.date);
    row.completedCount++;
    if (a.channel === 'online') row.onlineCount++;
    else row.clinicCount++;
    const amt = appointmentCashCollected(a);
    if (a.subscriptionId) {
      row.subscriptionsRevenue = roundMoney(row.subscriptionsRevenue + amt);
    } else {
      row.appointmentsRevenue = roundMoney(row.appointmentsRevenue + amt);
    }
  }

  for (const [d, rev] of dailyDeviceRevMap.entries()) {
    const row = ensureDay(d);
    row.deviceRevenue = roundMoney(row.deviceRevenue + rev);
  }

  for (const s of subsStarted) {
    if (s.paymentMode === 'per_session') continue;
    const row = ensureDay(s.startDate);
    row.subscriptionsRevenue = roundMoney(
      row.subscriptionsRevenue + (typeof s.price === 'number' ? s.price : 0),
    );
  }

  for (const r of paidInbodies) {
    const row = ensureDay(r.date);
    row.inbodyRevenue = roundMoney(
      (row.inbodyRevenue || 0) + (typeof r.feeAmount === 'number' ? r.feeAmount : 0),
    );
  }

  for (const r of standaloneInbodyPayments) {
    const row = ensureDay(r.date);
    row.inbodyRevenue = roundMoney(
      (row.inbodyRevenue || 0) + (typeof r.amount === 'number' ? r.amount : 0),
    );
  }

  for (const [d, exp] of dailyDrawerExpMap.entries()) {
    const row = ensureDay(d);
    row.drawerExpenses = roundMoney(row.drawerExpenses + exp);
  }

  for (const [d, exp] of dailyBudgetExpMap.entries()) {
    const row = ensureDay(d);
    row.budgetExpenses = roundMoney(row.budgetExpenses + exp);
  }

  for (const d of shiftDates) {
    ensureDay(d);
  }

  const dailyBreakdown = [...dayBucketMap.values()]
    .map((row) => {
      const gross = roundMoney(
        row.appointmentsRevenue +
          row.deviceRevenue +
          row.subscriptionsRevenue +
          (row.inbodyRevenue || 0),
      );
      const net = roundMoney(gross - row.drawerExpenses - row.budgetExpenses);
      return { ...row, grossRevenue: gross, netRevenue: net };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const activeWorkDaysSet = new Set<string>([...completedAppts.map((a) => a.date), ...shiftDates]);

  const status: MonthlyReportStatus =
    monthStr < currentMonthInTz && unresolvedCount === 0 ? 'final' : 'draft';
  const discountSummary = summarizeReportDiscounts({
    completedAppts,
    subscriptions: subsStarted,
    servicePriceMap,
  });

  const existingRecord = await MonthlyReportModel.findOne({ month: monthStr })
    .select('summaryNotes finalizedAt finalizedByName status')
    .lean();

  const report: MonthlyReport = {
    month: monthStr,
    monthLabel: formatArabicMonthLabel(monthStr),
    startDate,
    endDate,
    generatedAt: DateTime.now().setZone(timezone).toISO()!,
    status: existingRecord?.status === 'final' ? 'final' : status,
    finalizedAt: existingRecord?.finalizedAt
      ? new Date(existingRecord.finalizedAt).toISOString()
      : null,
    finalizedByName: existingRecord?.finalizedByName || undefined,
    clinicName: clinic?.name || 'مركز المستقبل للتغذية العلاجية والتخسيس',
    doctorName: shifts[0]?.doctorName || 'د. رنا ياسر الشوري',
    summaryNotes:
      existingRecord?.summaryNotes ||
      (unresolvedCount > 0
        ? `يوجد ${unresolvedCount} موعد لم يُحسم بعد خلال الشهر.`
        : 'ملخص شهري مكتمل لإيرادات ومصروفات وحالات العيادة.'),
    metrics: {
      grossRevenue,
      clinicAppointmentsRevenue,
      deviceSessionsCollectedRevenue,
      subscriptionsCollectedRevenue,
      inbodyCollectedRevenue,
      inbodyPaidCount,
      totalExpenses,
      dailyDrawerExpenses,
      monthlyBudgetExpenses,
      refundedAmount,
      zakatExpectedAmount,
      zakatRecordedAmount,
      zakatRemainingAmount,
      netClinicIncome,
      profitMarginPercent,
      outstandingAppointmentsAmount,
      outstandingDeviceDebtAmount,
      totalBookings,
      completedTotal,
      clinicVisitsCompleted,
      onlineConsultationsCompleted,
      noShowCount,
      cancelledCount,
      unresolvedCount,
      uniquePatientsCount,
      newPatientsCount,
      returningPatientsCount,
      subscriptionsStartedCount,
      deviceCoursesStartedCount,
      deviceSessionsAttendedCount,
      workingDaysCount: activeWorkDaysSet.size,
      averageWaitMinutes,
      averageConsultationDurationMinutes,
      totalDoctorShiftActiveMinutes,
      totalDoctorShiftPausedMinutes,
      freeVisitsCount: discountSummary.freeVisitsCount,
      discountedVisitsCount: discountSummary.discountedVisitsCount,
      totalDiscountsAmount: discountSummary.totalDiscountsAmount,
    },
    previousMonth: {
      month: prevMonth,
      monthLabel: formatArabicMonthLabel(prevMonth),
      ...prevHeadline,
      revenueDeltaPercent: computeDeltaPercent(grossRevenue, prevHeadline.grossRevenue),
      netIncomeDeltaPercent: computeDeltaPercent(netClinicIncome, prevHeadline.netClinicIncome),
      patientsDeltaPercent: computeDeltaPercent(
        uniquePatientsCount,
        prevHeadline.uniquePatientsCount,
      ),
    },
    servicesBreakdown,
    subscriptionsBreakdown: [...subProgramMap.values()].sort((a, b) => b.revenue - a.revenue),
    devicePackagesBreakdown: [...devicePkgMap.values()].sort(
      (a, b) => b.collectedRevenue - a.collectedRevenue,
    ),
    paymentMethodsBreakdown: [...paymentMethodMap.entries()]
      .map(([method, stats]) => ({ method, ...stats }))
      .sort((a, b) => b.amount - a.amount),
    expensesByCategory: [...expenseCategoryMap.entries()]
      .map(([category, stats]) => ({ category, ...stats }))
      .sort((a, b) => b.amount - a.amount),
    monthlyBudgetItems,
    discountsList: discountSummary.discountsList,
    dailyBreakdown,
  };

  return report;
}

export async function finalizeMonthlyReport(
  monthStr: string,
  summaryNotes = '',
  actorId?: string | mongoose.Types.ObjectId,
  actorName?: string,
): Promise<MonthlyReport> {
  const report = await generateMonthlyReport(monthStr, true);
  const now = new Date();
  report.status = 'final';
  report.finalizedAt = now.toISOString();
  report.finalizedByName = actorName || report.doctorName;
  if (summaryNotes.trim()) {
    report.summaryNotes = summaryNotes.trim();
  }

  await MonthlyReportModel.findOneAndUpdate(
    { month: monthStr },
    {
      $set: {
        month: monthStr,
        status: 'final',
        clinicName: report.clinicName,
        doctorName: report.doctorName,
        summaryNotes: report.summaryNotes,
        finalizedBy: actorId || null,
        finalizedByName: report.finalizedByName,
        finalizedAt: now,
        reportData: report,
      },
    },
    { upsert: true, returnDocument: 'after' },
  );

  await audit(actorId, 'monthly_report.finalize', monthStr);
  return report;
}
