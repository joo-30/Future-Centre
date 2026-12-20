import { dateSchema, type ClinicAnalytics } from '@future/shared';
import { Router } from 'express';
import { DateTime } from 'luxon';
import { ApiError } from '../../lib/api-error.js';
import { requireDirectorAccess } from '../../middleware/admin-access.js';
import { Appointment } from '../../models/appointment.model.js';
import { Clinic, type ClinicRecord } from '../../models/clinic.model.js';
import { Expense } from '../../models/expense.model.js';
import { InBody } from '../../models/inbody.model.js';
import { SubscriptionModel } from '../../models/subscription.model.js';
import { dayTurnGrid, isTurnMode, minutes } from '../../services/booking/policy.js';

export const router = Router();

/** Turn mode: bookable turns on a working day (the day's patient limit split over its hours). */
function turnCapacity(clinic: ClinicRecord, date: DateTime, iso: string) {
  if (!isTurnMode(clinic)) return 0;
  const hours = clinic.hours.find((day) => day.weekday === date.weekday);
  if (!hours?.open) return 0;
  return dayTurnGrid(clinic, iso).grid.length;
}

function scheduledMinutes(clinic: ClinicRecord, date: DateTime, iso: string) {
  const hours = clinic.hours.find((day) => day.weekday === date.weekday);
  if (!hours?.open) return 0;
  const start = minutes(hours.start);
  const end = minutes(hours.end);
  const closures = [...hours.breaks, ...clinic.blocks.filter((block) => block.date === iso)]
    .map((block) => ({
      start: Math.max(start, minutes(block.start)),
      end: Math.min(end, minutes(block.end)),
    }))
    .filter((block) => block.start < block.end)
    .sort((a, b) => a.start - b.start);
  let available = end - start;
  let cursor = start;
  for (const block of closures) {
    available -= Math.max(0, block.end - Math.max(cursor, block.start));
    cursor = Math.max(cursor, block.end);
  }
  return Math.max(0, available);
}

router.get('/analytics', requireDirectorAccess, async (req, res) => {
  const clinic = await Clinic.findOne({ key: 'main' }).lean();
  if (!clinic) throw new ApiError(404, 'CLINIC_NOT_FOUND', 'إعدادات العيادة غير متاحة.');

  const today = DateTime.now().setZone(clinic.timezone).startOf('day');
  const chosen =
    req.query.date === undefined
      ? today
      : DateTime.fromISO(dateSchema.parse(req.query.date), { zone: clinic.timezone });
  const date = chosen.toISODate();
  if (!date) throw new ApiError(400, 'INVALID_DATE', 'اختاري يومًا صحيحًا.');

  const rangeRaw = req.query.range;
  const rangeType: 'today' | 'week' | 'month' =
    rangeRaw === 'today' || rangeRaw === 'month' ? rangeRaw : 'week';

  // Week boundaries (backward compatibility)
  const weekStartDT = chosen.minus({ days: (chosen.weekday + 1) % 7 });
  const weekEndDT = weekStartDT.plus({ days: 6 });
  const weekStart = weekStartDT.toISODate()!;
  const weekEnd = weekEndDT.toISODate()!;

  // Period boundaries according to requested range
  let periodStartDT = weekStartDT;
  let periodEndDT = weekEndDT;
  if (rangeType === 'today') {
    periodStartDT = chosen;
    periodEndDT = chosen;
  } else if (rangeType === 'month') {
    periodStartDT = chosen.startOf('month');
    periodEndDT = chosen.endOf('month');
  }
  const periodStart = periodStartDT.toISODate()!;
  const periodEnd = periodEndDT.toISODate()!;

  const queryMin = weekStart < periodStart ? weekStart : periodStart;
  const queryMax = weekEnd > periodEnd ? weekEnd : periodEnd;

  const receivedDuring = (first: DateTime, last: DateTime) =>
    Appointment.countDocuments({
      createdAt: { $gte: first.toJSDate(), $lt: last.plus({ days: 1 }).toJSDate() },
    });

  const [
    appointments,
    subscriptions,
    paidInbodies,
    expenses,
    receivedDay,
    receivedWeek,
    subscriptionsActive,
  ] = await Promise.all([
    Appointment.find({ date: { $gte: queryMin, $lte: queryMax } })
      .select('date serviceId serviceTitle duration status price subscriptionId -_id')
      .lean(),
    SubscriptionModel.find({
      startDate: { $gte: queryMin, $lte: queryMax },
      status: { $nin: ['pending', 'cancelled'] },
    })
      .select('startDate price status paymentMode -_id')
      .lean(),
    InBody.find({
      date: { $gte: queryMin, $lte: queryMax },
      isPaid: true,
      feeAmount: { $gt: 0 },
    })
      .select('date feeAmount -_id')
      .lean(),
    Expense.find({ date: { $gte: queryMin, $lte: queryMax } })
      .select('date amount fundingSource -_id')
      .lean(),
    receivedDuring(chosen, chosen),
    receivedDuring(weekStartDT, weekEndDT),
    SubscriptionModel.countDocuments({
      status: 'active',
      startDate: { $lte: today.toISODate() },
      endDate: { $gte: today.toISODate() },
    }),
  ]);

  const subscriptionsStarted = subscriptions.filter(
    (s) => s.startDate >= weekStart && s.startDate <= weekEnd,
  ).length;

  // Day specific calculations
  const dayAppointments = appointments.filter((appointment) => appointment.date === date);
  const dayCompleted = dayAppointments.filter((appointment) => appointment.status === 'completed');
  const dayCounts = new Map<string, ClinicAnalytics['day']['services'][number]>();
  for (const appointment of dayAppointments) {
    const id = appointment.serviceId;
    const entry = dayCounts.get(id) ?? {
      id,
      title: appointment.serviceTitle,
      booked: 0,
      completed: 0,
    };
    entry.booked++;
    if (appointment.status === 'completed') entry.completed++;
    dayCounts.set(id, entry);
  }

  // Period specific calculations
  const periodAppointments = appointments.filter(
    (a) => a.date >= periodStart && a.date <= periodEnd,
  );
  const periodCompleted = periodAppointments.filter((a) => a.status === 'completed');
  const periodConfirmed = periodAppointments.filter((a) => a.status === 'confirmed');
  const periodPending = periodAppointments.filter((a) => a.status === 'pending');
  const periodNoShow = periodAppointments.filter((a) => a.status === 'no_show');

  // Revenue for period: ONLY completed visits count as realized revenue, plus upfront started subscriptions
  const periodApptRevenue = periodCompleted
    .filter((a) => !a.subscriptionId)
    .reduce((sum, a) => sum + (typeof a.price === 'number' ? a.price : 0), 0);
  const periodSubApptRevenue = periodCompleted
    .filter((a) => Boolean(a.subscriptionId))
    .reduce((sum, a) => sum + (typeof a.price === 'number' ? a.price : 0), 0);
  const periodExpectedApptRevenue = periodConfirmed.reduce(
    (sum, a) => sum + (typeof a.price === 'number' ? a.price : 0),
    0,
  );
  const periodSubs = subscriptions.filter(
    (s) => s.startDate >= periodStart && s.startDate <= periodEnd,
  );
  const periodUpfrontSubRevenue = periodSubs
    .filter((s) => s.paymentMode !== 'per_session')
    .reduce((sum, s) => sum + (typeof s.price === 'number' ? s.price : 0), 0);
  const periodSubRevenue = periodUpfrontSubRevenue + periodSubApptRevenue;
  const periodInbodyRevenue = paidInbodies
    .filter((r) => r.date >= periodStart && r.date <= periodEnd)
    .reduce((sum, r) => sum + (typeof r.feeAmount === 'number' ? r.feeAmount : 0), 0);
  const periodRevenue = periodApptRevenue + periodSubRevenue + periodInbodyRevenue;
  const periodExpenseRows = expenses.filter((e) => e.date >= periodStart && e.date <= periodEnd);
  const periodDrawerExpenses = periodExpenseRows
    .filter((e) => e.fundingSource !== 'monthly_budget')
    .reduce((sum, e) => sum + (typeof e.amount === 'number' ? e.amount : 0), 0);
  const periodBudgetExpenses = periodExpenseRows
    .filter((e) => e.fundingSource === 'monthly_budget')
    .reduce((sum, e) => sum + (typeof e.amount === 'number' ? e.amount : 0), 0);
  const periodExpenses = periodDrawerExpenses + periodBudgetExpenses;
  // Today view strictly reflects daily drawer (no negative -50 from monthly bills or empty drawer);
  // multi-day views aggregate full revenue minus expenses without negative cash display.
  const effectiveDeductedForRange = rangeType === 'today' ? periodDrawerExpenses : periodExpenses;
  const periodNetRevenue = Math.max(0, periodRevenue - effectiveDeductedForRange);
  const periodUncoveredDeficit = Math.max(0, effectiveDeductedForRange - periodRevenue);

  const periodCounts = new Map<string, ClinicAnalytics['day']['services'][number]>();
  for (const appointment of periodAppointments) {
    const id = appointment.serviceId;
    const entry = periodCounts.get(id) ?? {
      id,
      title: appointment.serviceTitle,
      booked: 0,
      completed: 0,
    };
    entry.booked++;
    if (appointment.status === 'completed') entry.completed++;
    periodCounts.set(id, entry);
  }

  const daysDiff = Math.max(1, Math.round(periodEndDT.diff(periodStartDT, 'days').days) + 1);
  const periodDays = Array.from({ length: daysDiff }, (_, index) => {
    const day = periodStartDT.plus({ days: index });
    const iso = day.toISODate()!;
    const dayAppts = appointments.filter((a) => a.date === iso);
    const visits = dayAppts.filter((a) => a.status === 'completed');
    const dayConfirmed = dayAppts.filter((a) => a.status === 'confirmed');
    // Realized revenue strictly counts attended/completed visits:
    const dayApptRev = visits
      .filter((a) => !a.subscriptionId)
      .reduce((sum, a) => sum + (typeof a.price === 'number' ? a.price : 0), 0);
    const daySubApptRev = visits
      .filter((a) => Boolean(a.subscriptionId))
      .reduce((sum, a) => sum + (typeof a.price === 'number' ? a.price : 0), 0);
    const dayExpectedApptRev = dayConfirmed.reduce(
      (sum, a) => sum + (typeof a.price === 'number' ? a.price : 0),
      0,
    );
    const daySubs = subscriptions.filter((s) => s.startDate === iso && s.paymentMode !== 'per_session');
    const daySubRev =
      daySubApptRev +
      daySubs.reduce((sum, s) => sum + (typeof s.price === 'number' ? s.price : 0), 0);
    const dayExpRows = expenses.filter((e) => e.date === iso);
    const dayDrawerExpenses = dayExpRows
      .filter((e) => e.fundingSource !== 'monthly_budget')
      .reduce((sum, e) => sum + (typeof e.amount === 'number' ? e.amount : 0), 0);
    const dayBudgetExpenses = dayExpRows
      .filter((e) => e.fundingSource === 'monthly_budget')
      .reduce((sum, e) => sum + (typeof e.amount === 'number' ? e.amount : 0), 0);
    const dayExpenses = dayDrawerExpenses + dayBudgetExpenses;
    const dayInbodyRev = paidInbodies
      .filter((r) => r.date === iso)
      .reduce((sum, r) => sum + (typeof r.feeAmount === 'number' ? r.feeAmount : 0), 0);
    const dayRevenue = dayApptRev + daySubRev + dayInbodyRev;
    return {
      date: iso,
      scheduledMinutes: scheduledMinutes(clinic, day, iso),
      turnCapacity: turnCapacity(clinic, day, iso),
      completed: visits.length,
      booked: dayAppts.length,
      visitMinutes: visits.reduce((sum, a) => sum + (a.duration || 0), 0),
      revenue: dayRevenue,
      expectedRevenue: dayExpectedApptRev,
      expenses: dayExpenses,
      drawerExpenses: dayDrawerExpenses,
      budgetExpenses: dayBudgetExpenses,
      netRevenue: Math.max(0, dayRevenue - dayDrawerExpenses),
    };
  });

  const result: ClinicAnalytics = {
    date,
    today: today.toISODate()!,
    weekStart,
    weekEnd,
    timezone: clinic.timezone,
    demoSchedule: clinic.demoSchedule,
    day: {
      received: receivedDay,
      booked: dayAppointments.length,
      completed: dayCompleted.length,
      pending: dayAppointments.filter((appointment) => appointment.status === 'pending').length,
      confirmed: dayAppointments.filter((appointment) => appointment.status === 'confirmed').length,
      noShow: dayAppointments.filter((appointment) => appointment.status === 'no_show').length,
      services: [...dayCounts.values()].sort(
        (a, b) => b.completed - a.completed || b.booked - a.booked,
      ),
    },
    week: {
      received: receivedWeek,
      subscriptionsStarted,
      subscriptionsActive,
      days: Array.from({ length: 7 }, (_, index) => {
        const day = weekStartDT.plus({ days: index });
        const iso = day.toISODate()!;
        const dayAppts = appointments.filter((a) => a.date === iso);
        const visits = dayAppts.filter((a) => a.status === 'completed');
        return {
          date: iso,
          scheduledMinutes: scheduledMinutes(clinic, day, iso),
          turnCapacity: turnCapacity(clinic, day, iso),
          completed: visits.length,
          booked: dayAppts.length,
          visitMinutes: visits.reduce((sum, appointment) => sum + (appointment.duration || 0), 0),
        };
      }),
    },
    period: {
      range: rangeType,
      startDate: periodStart,
      endDate: periodEnd,
      revenue: periodRevenue,
      expectedRevenue: periodExpectedApptRevenue,
      appointmentRevenue: periodApptRevenue,
      subscriptionRevenue: periodSubRevenue,
      inbodyRevenue: periodInbodyRevenue,
      expenses: periodExpenses,
      drawerExpenses: periodDrawerExpenses,
      budgetExpenses: periodBudgetExpenses,
      netRevenue: periodNetRevenue,
      uncoveredDeficit: periodUncoveredDeficit,
      booked: periodAppointments.length,
      completed: periodCompleted.length,
      confirmed: periodConfirmed.length,
      pending: periodPending.length,
      noShow: periodNoShow.length,
      attendanceRate:
        periodAppointments.length > 0
          ? Math.round((periodCompleted.length / periodAppointments.length) * 100)
          : 100,
      services: [...periodCounts.values()].sort(
        (a, b) => b.completed - a.completed || b.booked - a.booked,
      ),
      scheduledMinutes: periodDays.reduce((sum, d) => sum + d.scheduledMinutes, 0),
      visitMinutes: periodDays.reduce((sum, d) => sum + d.visitMinutes, 0),
      turnCapacity: periodDays.reduce((sum, d) => sum + (d.turnCapacity || 0), 0),
      subscriptionsStarted: subscriptions.filter(
        (s) => s.startDate >= periodStart && s.startDate <= periodEnd,
      ).length,
      days: periodDays,
    },
  };
  res.json(result);
});
