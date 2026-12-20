import type { DailyReportStatus, EndOfDayReport } from '@future/shared';
import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import { Appointment } from '../../models/appointment.model.js';
import { Clinic } from '../../models/clinic.model.js';
import { DailyReport } from '../../models/daily-report.model.js';
import { DeviceCourseModel } from '../../models/device-course.model.js';
import { DoctorShift } from '../../models/doctor-shift.model.js';
import { Expense } from '../../models/expense.model.js';
import { InBody } from '../../models/inbody.model.js';
import { InBodyPayment } from '../../models/inbody-payment.model.js';
import { SubscriptionModel } from '../../models/subscription.model.js';
import { extractPhoneVariants } from '../../lib/consultation-eligibility.js';
import { audit } from '../audit.service.js';
import { getDailyZakatStatus, settleDailyZakat } from '../expenses/zakat.service.js';
import { resolvePatientFileNumbers } from '../patients/patient-file.service.js';
import {
  loadServiceCatalogPriceMap,
  resolveAppointmentDiscount,
  summarizeReportDiscounts,
} from './discount-summary.js';

async function hydrateReportFileNumbers(
  appointmentsList: EndOfDayReport['appointmentsList'],
  sourceAppts?: Array<{ reference: string; userId?: unknown; phone?: string }>,
): Promise<EndOfDayReport['appointmentsList']> {
  const sourceByRef = new Map<string, { userId?: unknown; phone?: string }>();
  for (const s of sourceAppts || []) {
    sourceByRef.set(s.reference, s);
  }

  const lookupInput = appointmentsList.map((item) => {
    const src = sourceByRef.get(item.reference);
    return {
      userId: src?.userId,
      phone: item.phone || src?.phone || '',
    };
  });
  const { byUserId, byPhone } = await resolvePatientFileNumbers(lookupInput);

  return appointmentsList.map((item) => {
    const src = sourceByRef.get(item.reference);
    let fileNumber: number | null = item.fileNumber ?? null;
    if (fileNumber === null && src?.userId) {
      fileNumber = byUserId.get(String(src.userId)) ?? null;
    }
    if (fileNumber === null) {
      for (const pv of extractPhoneVariants(item.phone || src?.phone || '')) {
        const hit = byPhone.get(pv);
        if (typeof hit === 'number') {
          fileNumber = hit;
          break;
        }
      }
    }
    return { ...item, fileNumber };
  });
}

async function summarizeDayExpenses(dateStr: string) {
  const dayExpenses = await Expense.find({ date: dateStr }).sort({ createdAt: -1 }).lean();
  const dailyDrawerExpenses = dayExpenses
    .filter((e) => e.fundingSource !== 'monthly_budget')
    .reduce((sum, e) => sum + (typeof e.amount === 'number' ? e.amount : 0), 0);
  const monthlyBudgetExpenses = dayExpenses
    .filter((e) => e.fundingSource === 'monthly_budget')
    .reduce((sum, e) => sum + (typeof e.amount === 'number' ? e.amount : 0), 0);
  const refundedAmount = dayExpenses
    .filter((e) => (e.title || '').includes('استرداد') || (e.notes || '').includes('استرداد'))
    .reduce((sum, e) => sum + (e.amount || 0), 0);
  const expensesList: NonNullable<EndOfDayReport['expensesList']> = dayExpenses.map((e) => ({
    id: String(e._id),
    title: e.title || '',
    category: e.category || 'other',
    fundingSource: e.fundingSource === 'monthly_budget' ? 'monthly_budget' : 'daily_drawer',
    amount: typeof e.amount === 'number' ? e.amount : 0,
    createdByName: e.createdByName || '',
  }));
  return { dailyDrawerExpenses, monthlyBudgetExpenses, refundedAmount, expensesList };
}

export async function generateEndOfDayReport(
  dateStr: string,
  forceRecalculate = false,
): Promise<EndOfDayReport> {
  const clinic = await Clinic.findOne({ key: 'main' }).lean();
  const timezone = clinic?.timezone || 'Africa/Cairo';
  const todayInTz = DateTime.now().setZone(timezone).toISODate()!;
  const isPastDay = dateStr < todayInTz;

  // Check if an archived finalized report already exists in DB, always hydrating live expenses link
  if (!forceRecalculate) {
    const existing = await DailyReport.findOne({ date: dateStr }).lean();
    if (existing && existing.status === 'final' && existing.reportData) {
      const archived = existing.reportData;
      const [exp, zakat, hydratedAppts] = await Promise.all([
        summarizeDayExpenses(dateStr),
        getDailyZakatStatus(dateStr),
        hydrateReportFileNumbers(archived.appointmentsList || []),
      ]);
      const netDailyDrawerRevenue = Math.max(
        0,
        (archived.metrics.clinicAppointmentsRevenue || 0) +
          (archived.metrics.subscriptionsCollectedRevenue || 0) +
          (archived.metrics.inbodyCollectedRevenue || 0) -
          exp.dailyDrawerExpenses,
      );
      return {
        ...archived,
        metrics: {
          ...archived.metrics,
          refundedAmount: exp.refundedAmount,
          dailyDrawerExpenses: exp.dailyDrawerExpenses,
          monthlyBudgetExpenses: exp.monthlyBudgetExpenses,
          netDailyDrawerRevenue,
        },
        appointmentsList: hydratedAppts,
        expensesList: exp.expensesList,
        zakat,
      };
    }
  }

  // 1. Fetch all appointments for the date + service catalog prices
  const [dayAppts, servicePriceMap] = await Promise.all([
    Appointment.find({ date: dateStr })
      .select('+phone +whatsapp')
      .sort({ time: 1 })
      .lean(),
    loadServiceCatalogPriceMap(),
  ]);

  // 2. Fetch doctor shift for the date
  const shift = await DoctorShift.findOne({ date: dateStr }).lean();

  // 3. Fetch device course payments collected on this date
  const coursesWithPaymentsToday = await DeviceCourseModel.find({
    'payments.date': dateStr,
  }).lean();

  let deviceSessionsCollectedRevenue = 0;
  for (const c of coursesWithPaymentsToday) {
    for (const p of c.payments || []) {
      if (p.date === dateStr) {
        deviceSessionsCollectedRevenue += p.amount || 0;
      }
    }
  }

  // 4. Fetch upfront subscriptions started/collected on this date
  // (`per_session` subscriptions realize revenue per completed session appointment below)
  const subsToday = await SubscriptionModel.find({
    startDate: dateStr,
    status: { $nin: ['pending', 'cancelled'] },
  }).lean();
  const upfrontSubsRevenue = subsToday
    .filter((s) => s.paymentMode !== 'per_session')
    .reduce((sum, s) => sum + (typeof s.price === 'number' ? s.price : 0), 0);

  // 5. Fetch paid InBody scans & standalone InBody collections on this date
  const [paidInbodies, standaloneInbodyPayments] = await Promise.all([
    InBody.find({
      date: dateStr,
      isPaid: true,
      feeAmount: { $gt: 0 },
    })
      .sort({ createdAt: 1 })
      .lean(),
    InBodyPayment.find({
      date: dateStr,
      amount: { $gt: 0 },
    })
      .sort({ createdAt: 1 })
      .lean(),
  ]);
  const inbodyCollectedRevenue =
    paidInbodies.reduce((sum, r) => sum + (typeof r.feeAmount === 'number' ? r.feeAmount : 0), 0) +
    standaloneInbodyPayments.reduce(
      (sum, r) => sum + (typeof r.amount === 'number' ? r.amount : 0),
      0,
    );
  const inbodyPaidCount = paidInbodies.length + standaloneInbodyPayments.length;

  // 6. Fetch expenses/refunds for this date
  const { dailyDrawerExpenses, monthlyBudgetExpenses, refundedAmount, expensesList } =
    await summarizeDayExpenses(dateStr);

  // 6. Check patient history for new vs returning

  const pastAppts = await Appointment.find({
    date: { $lt: dateStr },
    status: { $in: ['confirmed', 'completed'] },
    $or: [
      { userId: { $in: dayAppts.filter((a) => a.userId).map((a) => a.userId) } },
      { phone: { $in: dayAppts.filter((a) => a.phone).map((a) => a.phone) } },
    ],
  })
    .select('userId phone date')
    .lean();

  const returningUserIds = new Set(pastAppts.filter((p) => p.userId).map((p) => String(p.userId)));
  const returningPhones = new Set(pastAppts.filter((p) => p.phone).map((p) => p.phone));

  let newPatientsCount = 0;
  let returningPatientsCount = 0;

  for (const a of dayAppts) {
    const isReturning =
      (a.userId && returningUserIds.has(String(a.userId))) ||
      (a.phone && returningPhones.has(a.phone));
    if (isReturning) {
      returningPatientsCount++;
    } else {
      newPatientsCount++;
    }
  }

  // 7. Calculate Appointments metrics
  const totalBookings = dayAppts.length;
  const completedAppts = dayAppts.filter((a) => a.status === 'completed');
  const completedTotal = completedAppts.length;

  const clinicVisitsCompleted = completedAppts.filter((a) => a.channel !== 'online').length;
  const onlineConsultationsCompleted = completedAppts.filter((a) => a.channel === 'online').length;

  const noShowCount = dayAppts.filter((a) => a.status === 'no_show').length;
  const cancelledCount = dayAppts.filter((a) =>
    ['cancelled', 'rejected'].includes(a.status),
  ).length;
  const unresolvedAppts = dayAppts.filter((a) => ['pending', 'confirmed'].includes(a.status));
  const unresolvedCount = unresolvedAppts.length;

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

  // Realized revenue: ONLY completed visits realize revenue.
  // Subscription-linked completed visits contribute to `subscriptionsCollectedRevenue` (e.g. 70 EGP/session),
  // while standalone clinic visits contribute to `clinicAppointmentsRevenue`.
  const clinicAppointmentsRevenue = completedAppts
    .filter((a) => !a.subscriptionId)
    .reduce((sum, a) => sum + appointmentCashCollected(a), 0);
  const subscriptionSessionsCollectedRevenue = completedAppts
    .filter((a) => Boolean(a.subscriptionId))
    .reduce((sum, a) => sum + appointmentCashCollected(a), 0);
  const subscriptionsCollectedRevenue = upfrontSubsRevenue + subscriptionSessionsCollectedRevenue;
  const actualCollectedRevenue =
    clinicAppointmentsRevenue +
    deviceSessionsCollectedRevenue +
    subscriptionsCollectedRevenue +
    inbodyCollectedRevenue;
  const netDailyDrawerRevenue = Math.max(
    0,
    clinicAppointmentsRevenue +
      subscriptionsCollectedRevenue +
      inbodyCollectedRevenue -
      dailyDrawerExpenses,
  );

  // Outstanding amount (scheduled value of unresolved + active debt)
  const outstandingUncollectedAmount = unresolvedAppts.reduce(
    (sum, a) => sum + (typeof a.price === 'number' ? a.price : 0),
    0,
  );

  // 8. Time metrics: Waiting time & Consultation duration
  let totalWaitMinutes = 0;
  let waitSamplesCount = 0;

  for (const a of completedAppts) {
    const arrTime =
      a.arrivedAt ||
      (a.onlineDetails?.patientJoinedAt ? new Date(a.onlineDetails.patientJoinedAt) : null);
    const startTime = a.sessionStartedAt;
    if (arrTime && startTime) {
      const wait = Math.max(
        0,
        Math.round((new Date(startTime).getTime() - new Date(arrTime).getTime()) / (1000 * 60)),
      );
      totalWaitMinutes += wait;
      waitSamplesCount++;
    }
  }
  const averageWaitMinutes =
    waitSamplesCount > 0 ? Math.round(totalWaitMinutes / waitSamplesCount) : 0;

  const completedDurations = completedAppts
    .map((a) => a.actualDurationMinutes || a.onlineDetails?.netDurationMinutes || a.duration)
    .filter((d): d is number => typeof d === 'number' && d > 0);

  const averageConsultationDurationMinutes =
    completedDurations.length > 0
      ? Math.round(completedDurations.reduce((sum, d) => sum + d, 0) / completedDurations.length)
      : 0;

  // 9. Doctor shift time
  const shiftStartedAt = shift?.startedAt ? new Date(shift.startedAt).toISOString() : null;
  const shiftEndedAt = shift?.endedAt ? new Date(shift.endedAt).toISOString() : null;
  const doctorShiftPausedMinutes = shift?.totalPausedMinutes || 0;

  let doctorShiftTotalMinutes = 0;
  if (shift?.startedAt) {
    const startMs = new Date(shift.startedAt).getTime();
    const endMs = shift.endedAt
      ? new Date(shift.endedAt).getTime()
      : isPastDay
        ? DateTime.fromISO(dateStr, { zone: timezone }).endOf('day').toMillis()
        : Date.now();
    doctorShiftTotalMinutes = Math.max(0, Math.round((endMs - startMs) / (1000 * 60)));
  }
  const doctorShiftActiveMinutes = Math.max(0, doctorShiftTotalMinutes - doctorShiftPausedMinutes);

  // 10. Online consultation specific metrics
  const onlineCompleted = completedAppts.filter((a) => a.channel === 'online');
  const onlineCompletedCount = onlineCompleted.length;
  let onlineTotalInterruptedMinutes = 0;
  let onlineDurationsSum = 0;

  for (const o of onlineCompleted) {
    const netDur = o.onlineDetails?.netDurationMinutes || o.actualDurationMinutes || o.duration;
    onlineDurationsSum += netDur;
    onlineTotalInterruptedMinutes += o.onlineDetails?.totalInterruptedMinutes || 0;
  }
  const onlineAverageDurationMinutes =
    onlineCompletedCount > 0 ? Math.round(onlineDurationsSum / onlineCompletedCount) : 0;

  // 11. Determine report status: draft vs final
  // Past days with zero unresolved appointments are considered closed even if the shift wasn't ended manually.
  const isShiftClosed = Boolean(shift?.endedAt) || isPastDay;
  const status: DailyReportStatus = unresolvedCount === 0 && isShiftClosed ? 'final' : 'draft';
  const discountSummary = summarizeReportDiscounts({
    completedAppts,
    subscriptions: subsToday,
    servicePriceMap,
  });

  const report: EndOfDayReport = {
    date: dateStr,
    generatedAt: DateTime.now().setZone(timezone).toISO()!,
    status,
    clinicName: clinic?.name || 'مركز المستقبل للتغذية العلاجية والتخسيس',
    doctorName: shift?.doctorName || 'د. رنا ياسر الشوري',
    receptionistName: 'طاقم الاستقبال',
    summaryNotes:
      unresolvedCount > 0
        ? `يوجد ${unresolvedCount} مواعيد لم يتم حسمها بعد.`
        : 'تم حسم ومراجعة جميع مواعيد اليوم بنجاح.',
    metrics: {
      totalBookings,
      completedTotal,
      clinicVisitsCompleted,
      onlineConsultationsCompleted,
      noShowCount,
      cancelledCount,
      unresolvedCount,
      actualCollectedRevenue,
      clinicAppointmentsRevenue,
      deviceSessionsCollectedRevenue,
      subscriptionsCollectedRevenue,
      inbodyCollectedRevenue,
      inbodyPaidCount,
      outstandingUncollectedAmount,
      refundedAmount,
      dailyDrawerExpenses,
      monthlyBudgetExpenses,
      netDailyDrawerRevenue,
      newPatientsCount,
      returningPatientsCount,
      averageWaitMinutes,
      averageConsultationDurationMinutes,
      doctorShiftStartedAt: shiftStartedAt,
      doctorShiftEndedAt: shiftEndedAt,
      doctorShiftTotalMinutes,
      doctorShiftPausedMinutes,
      doctorShiftActiveMinutes,
      onlineCompletedCount,
      onlineAverageDurationMinutes,
      onlineTotalInterruptedMinutes,
      freeVisitsCount: discountSummary.freeVisitsCount,
      discountedVisitsCount: discountSummary.discountedVisitsCount,
      totalDiscountsAmount: discountSummary.totalDiscountsAmount,
    },
    appointmentsList: await hydrateReportFileNumbers(
      dayAppts.map((a) => {
        const dInfo = resolveAppointmentDiscount(a, servicePriceMap);
        return {
          reference: a.reference,
          patientName: a.name,
          phone: a.phone || '',
          channel: a.channel || 'clinic',
          serviceTitle: a.serviceTitle,
          status: a.status,
          scheduledTime: a.time,
          actualStartTime: a.sessionStartedAt ? new Date(a.sessionStartedAt).toISOString() : null,
          actualEndTime: a.sessionEndedAt ? new Date(a.sessionEndedAt).toISOString() : null,
          durationMinutes: a.actualDurationMinutes || a.onlineDetails?.netDurationMinutes || null,
          price:
            a.status === 'completed' && ((a.creditUsed || 0) > 0 || (a.creditAdded || 0) > 0)
              ? appointmentCashCollected(a)
              : dInfo.paidPrice,
          originalPrice: dInfo.originalPrice,
          discountAmount: dInfo.discountAmount,
          isSubscriptionCovered: dInfo.isSubscriptionCovered,
          subscriptionSessionNumber:
            typeof a.subscriptionSessionNumber === 'number' ? a.subscriptionSessionNumber : null,
          paid: a.status === 'completed',
          isNewPatient: !(
            (a.userId && returningUserIds.has(String(a.userId))) ||
            (a.phone && returningPhones.has(a.phone))
          ),
        };
      }),
      dayAppts,
    ),
    discountsList: discountSummary.discountsList,
    inbodyList: paidInbodies.map((r) => ({
      id: String(r._id),
      patientName: r.patientName || 'مريض',
      patientPhone: r.patientPhone || '',
      weight: r.weight,
      feeAmount: typeof r.feeAmount === 'number' ? r.feeAmount : 0,
      recordedByName: r.recordedByName || undefined,
    })),
    inbodyCollectionsList: standaloneInbodyPayments.map((r) => ({
      id: String(r._id),
      date: r.date,
      amount: typeof r.amount === 'number' ? r.amount : 0,
      patientName: r.patientName || '',
      notes: r.notes || '',
      recordedByName: r.recordedByName || '',
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    })),
    unresolvedAppointments: unresolvedAppts.map((a) => ({
      reference: a.reference,
      patientName: a.name,
      scheduledTime: a.time,
      channel: a.channel || 'clinic',
      serviceTitle: a.serviceTitle,
      status: a.status,
    })),
    expensesList,
    zakat: await getDailyZakatStatus(dateStr),
  };

  return report;
}

export async function finalizeEndOfDayReport(
  dateStr: string,
  summaryNotes: string = '',
  actorId?: string | mongoose.Types.ObjectId,
  options?: { settleZakat?: boolean; createdByName?: string },
): Promise<EndOfDayReport> {
  if (options?.settleZakat) {
    const zakatStatus = await getDailyZakatStatus(dateStr);
    if (zakatStatus.enabled && zakatStatus.remainingAmount > 0 && zakatStatus.completedCases > 0) {
      await settleDailyZakat({
        date: dateStr,
        actorId,
        createdByName: options.createdByName,
      });
    }
  }

  const report = await generateEndOfDayReport(dateStr, true);
  report.status = 'final';
  if (summaryNotes.trim()) {
    report.summaryNotes = summaryNotes.trim();
  }

  await DailyReport.findOneAndUpdate(
    { date: dateStr },
    {
      $set: {
        date: dateStr,
        status: 'final',
        clinicName: report.clinicName,
        doctorName: report.doctorName,
        receptionistName: report.receptionistName,
        summaryNotes: report.summaryNotes,
        finalizedBy: actorId || null,
        finalizedAt: new Date(),
        reportData: report,
      },
    },
    { upsert: true, returnDocument: 'after' },
  );

  await audit(actorId, 'daily_report.finalize', dateStr);
  return report;
}
