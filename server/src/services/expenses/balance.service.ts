import type { ExpenseBalanceInfo } from '@future/shared';
import { DateTime } from 'luxon';
import { ApiError } from '../../lib/api-error.js';
import { Appointment } from '../../models/appointment.model.js';
import { Expense } from '../../models/expense.model.js';
import { SubscriptionModel } from '../../models/subscription.model.js';

export async function getPeriodGrossRevenue(startDate: string, endDate: string): Promise<number> {
  const [appointments, subscriptions] = await Promise.all([
    Appointment.find({
      date: { $gte: startDate, $lte: endDate },
      status: 'completed',
    })
      .select('price -_id')
      .lean(),
    SubscriptionModel.find({
      startDate: { $gte: startDate, $lte: endDate },
      status: { $nin: ['pending', 'cancelled'] },
    })
      .select('price -_id')
      .lean(),
  ]);

  const apptRev = appointments.reduce((s, a) => s + (typeof a.price === 'number' ? a.price : 0), 0);
  const subRev = subscriptions.reduce(
    (s, sub) => s + (typeof sub.price === 'number' ? sub.price : 0),
    0,
  );
  return apptRev + subRev;
}

export async function getDailyAndMonthBalance(date: string): Promise<ExpenseBalanceInfo> {
  const dt = DateTime.fromISO(date, { zone: 'Africa/Cairo' });
  const monthStart = dt.isValid ? dt.startOf('month').toISODate()! : date.slice(0, 8) + '01';
  const monthEnd = dt.isValid ? dt.endOf('month').toISODate()! : date;

  const [dailyGrossRevenue, monthGrossRevenue, dailyExpenses, monthExpenses] = await Promise.all([
    getPeriodGrossRevenue(date, date),
    getPeriodGrossRevenue(monthStart, monthEnd),
    Expense.find({ date }).select('amount fundingSource -_id').lean(),
    Expense.find({ date: { $gte: monthStart, $lte: monthEnd } })
      .select('amount -_id')
      .lean(),
  ]);

  const dailyDrawerExpenses = dailyExpenses
    .filter((e) => e.fundingSource !== 'monthly_budget')
    .reduce((sum, e) => sum + (typeof e.amount === 'number' ? e.amount : 0), 0);

  const monthTotalExpenses = monthExpenses.reduce(
    (sum, e) => sum + (typeof e.amount === 'number' ? e.amount : 0),
    0,
  );

  return {
    date,
    dailyGrossRevenue,
    dailyDrawerExpenses,
    availableDailyDrawer: Math.max(0, dailyGrossRevenue - dailyDrawerExpenses),
    monthStart,
    monthEnd,
    monthGrossRevenue,
    monthTotalExpenses,
    availableMonthBalance: Math.max(0, monthGrossRevenue - monthTotalExpenses),
  };
}

/** Verify that the daily cash drawer for `date` can cover an additional or updated expense amount. */
export async function assertDailyDrawerCanCover(
  date: string,
  amount: number,
  previousExpense?: { date: string; fundingSource?: string; amount: number } | null,
) {
  const balance = await getDailyAndMonthBalance(date);
  const previousSameDayDrawer =
    previousExpense &&
    previousExpense.date === date &&
    (previousExpense.fundingSource || 'daily_drawer') === 'daily_drawer'
      ? previousExpense.amount
      : 0;
  const effectiveAvailable = balance.availableDailyDrawer + previousSameDayDrawer;

  if (balance.dailyGrossRevenue <= 0) {
    throw new ApiError(
      400,
      'NO_DAILY_REVENUE',
      'لا يوجد إيراد محصّل في درج هذا اليوم بعد، ولا يمكن الخصم بالسالب من الدرج. اختر «الميزانية الشهرية / الخزنة العامة» أو سجّل بعد تحصيل كشف.',
    );
  }
  if (amount > effectiveAvailable) {
    throw new ApiError(
      400,
      'INSUFFICIENT_DRAWER_FUNDS',
      `الرصيد المتاح في درج هذا اليوم هو ${effectiveAvailable} ج.م فقط، ولا يكفي لخصم ${amount} ج.م. يمكنك تقليل المبلغ أو الخصم من «الميزانية الشهرية / الخزنة العامة».`,
    );
  }
}
