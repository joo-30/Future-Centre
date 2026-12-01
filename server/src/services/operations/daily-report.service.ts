import type { DailyReportStatus, EndOfDayReport } from '@future/shared';
import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import { Appointment } from '../../models/appointment.model.js';
import { Clinic } from '../../models/clinic.model.js';
import { DailyReport } from '../../models/daily-report.model.js';
import { DeviceCourseModel } from '../../models/device-course.model.js';
import { DoctorShift } from '../../models/doctor-shift.model.js';
import { Expense } from '../../models/expense.model.js';
import { SubscriptionModel } from '../../models/subscription.model.js';
import { audit } from '../audit.service.js';

export async function generateEndOfDayReport(
  dateStr: string,
  forceRecalculate = false,
): Promise<EndOfDayReport> {
  const clinic = await Clinic.findOne({ key: 'main' }).lean();
  const timezone = clinic?.timezone || 'Africa/Cairo';

  // Check if an archived finalized report already exists in DB
  if (!forceRecalculate) {
    const existing = await DailyReport.findOne({ date: dateStr }).lean();
    if (existing && existing.status === 'final' && existing.reportData) {
      return existing.reportData;
    }
  }

  // 1. Fetch all appointments for the date
  const dayAppts = await Appointment.find({ date: dateStr })
    .select('+phone +whatsapp')
    .sort({ time: 1 })
    .lean();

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

  // 4. Fetch subscriptions started/collected on this date
  const subsToday = await SubscriptionModel.find({
    startDate: dateStr,
    status: { $nin: ['pending', 'cancelled'] },
  }).lean();
  const subscriptionsCollectedRevenue = subsToday.reduce(
    (sum, s) => sum + (typeof s.price === 'number' ? s.price : 0),
    0,
  );

  // 5. Fetch expenses/refunds for this date
  const dayExpenses = await Expense.find({ date: dateStr }).lean();
  const refundedAmount = dayExpenses
    .filter((e) => (e.title || '').includes('استرداد') || (e.notes || '').includes('استرداد'))
    .reduce((sum, e) => sum + (e.amount || 0), 0);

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
  const cancelledCount = dayAppts.filter((a) => ['cancelled', 'rejected'].includes(a.status)).length;
  const unresolvedAppts = dayAppts.filter((a) => ['pending', 'confirmed'].includes(a.status));
  const unresolvedCount = unresolvedAppts.length;

  // Realized revenue: ONLY completed visits realize revenue
  const clinicAppointmentsRevenue = completedAppts.reduce(
    (sum, a) => sum + (typeof a.price === 'number' ? a.price : 0),
    0,
  );
  const actualCollectedRevenue =
    clinicAppointmentsRevenue + deviceSessionsCollectedRevenue + subscriptionsCollectedRevenue;

  // Outstanding amount (scheduled value of unresolved + active debt)
  const outstandingUncollectedAmount = unresolvedAppts.reduce(
    (sum, a) => sum + (typeof a.price === 'number' ? a.price : 0),
    0,
  );

  // 8. Time metrics: Waiting time & Consultation duration
  let totalWaitMinutes = 0;
  let waitSamplesCount = 0;

  for (const a of completedAppts) {
    const arrTime = a.arrivedAt || (a.onlineDetails?.patientJoinedAt ? new Date(a.onlineDetails.patientJoinedAt) : null);
    const startTime = a.sessionStartedAt;
    if (arrTime && startTime) {
      const wait = Math.max(0, Math.round((new Date(startTime).getTime() - new Date(arrTime).getTime()) / (1000 * 60)));
      totalWaitMinutes += wait;
      waitSamplesCount++;
    }
  }
  const averageWaitMinutes = waitSamplesCount > 0 ? Math.round(totalWaitMinutes / waitSamplesCount) : 0;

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
    const endMs = shift.endedAt ? new Date(shift.endedAt).getTime() : Date.now();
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
  const isShiftClosed = Boolean(shift?.endedAt);
  const status: DailyReportStatus = unresolvedCount === 0 && isShiftClosed ? 'final' : 'draft';

  const report: EndOfDayReport = {
    date: dateStr,
    generatedAt: DateTime.now().setZone(timezone).toISO()!,
    status,
    clinicName: clinic?.name || 'مركز المستقبل للتغذية العلاجية والتخسيس',
    doctorName: shift?.doctorName || 'د. رنا ياسر الشوري',
    receptionistName: 'طاقم الاستقبال',
    summaryNotes: unresolvedCount > 0 ? `يوجد ${unresolvedCount} مواعيد لم يتم حسمها بعد.` : 'تم حسم ومراجعة جميع مواعيد اليوم بنجاح.',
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
      outstandingUncollectedAmount,
      refundedAmount,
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
    },
    appointmentsList: dayAppts.map((a) => ({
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
      price: a.price || 0,
      paid: a.status === 'completed',
      isNewPatient: !(
        (a.userId && returningUserIds.has(String(a.userId))) ||
        (a.phone && returningPhones.has(a.phone))
      ),
    })),
    unresolvedAppointments: unresolvedAppts.map((a) => ({
      reference: a.reference,
      patientName: a.name,
      scheduledTime: a.time,
      channel: a.channel || 'clinic',
      serviceTitle: a.serviceTitle,
      status: a.status,
    })),
  };

  return report;
}

export async function finalizeEndOfDayReport(
  dateStr: string,
  summaryNotes: string = '',
  actorId?: string | mongoose.Types.ObjectId,
): Promise<EndOfDayReport> {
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
    { upsert: true, new: true },
  );

  await audit(actorId, 'daily_report.finalize', dateStr);
  return report;
}
