import type { DailyZakatStatus, ExpensePublic } from '@future/shared';
import type mongoose from 'mongoose';
import { ApiError } from '../../lib/api-error.js';
import { Appointment } from '../../models/appointment.model.js';
import { Audit } from '../../models/audit.model.js';
import { Clinic } from '../../models/clinic.model.js';
import { Expense, type ExpenseRecord } from '../../models/expense.model.js';
import { assertDailyDrawerCanCover } from './balance.service.js';

function toPublicExpense(doc: ExpenseRecord): ExpensePublic {
  return {
    id: String(doc._id),
    date: doc.date,
    title: doc.title,
    category: doc.category,
    fundingSource: doc.fundingSource || 'daily_drawer',
    billingMonth: doc.billingMonth || undefined,
    amount: doc.amount,
    notes: doc.notes || '',
    createdByName: doc.createdByName || '',
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
  };
}

function formatArabicCasesLabel(count: number): string {
  if (count === 1) return 'حالة واحدة';
  if (count === 2) return 'حالتان';
  if (count >= 3 && count <= 10) return `${count} حالات`;
  return `${count} حالة`;
}

/**
 * Compute daily Zakat deduction status for `dateStr`.
 * Counts all completed appointments on that day (all appointments represent in-clinic visits).
 */
export async function getDailyZakatStatus(dateStr: string): Promise<DailyZakatStatus> {
  const [clinic, completedCases, zakatExpenses] = await Promise.all([
    Clinic.findOne({ key: 'main' }).select('zakatEnabled zakatPerCase -_id').lean(),
    Appointment.countDocuments({ date: dateStr, status: 'completed' }),
    Expense.find({ date: dateStr, category: 'zakat' }).sort({ createdAt: 1 }).lean(),
  ]);

  const enabled = clinic?.zakatEnabled !== false;
  const rawRate = typeof clinic?.zakatPerCase === 'number' ? clinic.zakatPerCase : 5;
  const ratePerCase = Math.max(0, Math.round(rawRate * 100) / 100);
  const expectedAmount = enabled ? Math.round(completedCases * ratePerCase * 100) / 100 : 0;
  const recordedAmount =
    Math.round(
      zakatExpenses.reduce(
        (sum, item) => sum + (typeof item.amount === 'number' ? item.amount : 0),
        0,
      ) * 100,
    ) / 100;
  const remainingAmount = enabled
    ? Math.max(0, Math.round((expectedAmount - recordedAmount) * 100) / 100)
    : 0;
  const isSettled = enabled && expectedAmount > 0 && remainingAmount === 0;

  return {
    date: dateStr,
    enabled,
    ratePerCase,
    completedCases,
    expectedAmount,
    recordedAmount,
    remainingAmount,
    isSettled,
    recordedExpenseId: zakatExpenses[0] ? String(zakatExpenses[0]._id) : undefined,
  };
}

/**
 * Idempotently settle (or top-up if more cases completed later) the daily Zakat expense
 * from the daily cash drawer (`daily_drawer`). Keeps one clean ledger row per day.
 */
export async function settleDailyZakat(params: {
  date: string;
  actorId?: string | mongoose.Types.ObjectId;
  createdByName?: string;
}): Promise<{
  alreadySettled: boolean;
  status: DailyZakatStatus;
  expense: ExpensePublic | null;
}> {
  const { date, actorId, createdByName } = params;
  const status = await getDailyZakatStatus(date);

  if (!status.enabled || status.ratePerCase <= 0) {
    throw new ApiError(400, 'ZAKAT_DISABLED', 'بند الزكاة اليومي متوقف حالياً من إعدادات المركز.');
  }

  if (status.completedCases <= 0 || status.expectedAmount <= 0) {
    throw new ApiError(
      400,
      'NO_COMPLETED_CASES',
      'لا توجد حالات مكتملة في هذا اليوم لخصم الزكاة عنها.',
    );
  }

  const existingRows = await Expense.find({ date, category: 'zakat' }).sort({ createdAt: 1 });
  if (status.remainingAmount <= 0) {
    return {
      alreadySettled: true,
      status,
      expense: existingRows[0] ? toPublicExpense(existingRows[0].toObject()) : null,
    };
  }

  await assertDailyDrawerCanCover(date, status.remainingAmount);

  const casesText = formatArabicCasesLabel(status.completedCases);
  const title = `الزكاة اليومية (${casesText} × ${status.ratePerCase} ج.م)`;
  const notes = `استقطاع تلقائي لبند الزكاة عن ${casesText} مكتملة (${status.ratePerCase} ج.م / حالة)`;
  const recorder = createdByName?.trim() || 'إدارة العيادة';

  let savedDoc: ExpenseRecord;
  if (existingRows.length > 0) {
    const primary = existingRows[0];
    const otherTotal = existingRows
      .slice(1)
      .reduce((sum, item) => sum + (typeof item.amount === 'number' ? item.amount : 0), 0);
    primary.title = title;
    primary.fundingSource = 'daily_drawer';
    primary.amount = Math.max(0.01, Math.round((status.expectedAmount - otherTotal) * 100) / 100);
    primary.notes = notes;
    if (createdByName?.trim()) {
      primary.createdByName = createdByName.trim();
    }
    await primary.save();
    savedDoc = primary.toObject();
  } else {
    const created = await Expense.create({
      date,
      title,
      category: 'zakat',
      fundingSource: 'daily_drawer',
      billingMonth: '',
      amount: status.expectedAmount,
      notes,
      createdByName: recorder,
    });
    savedDoc = created.toObject();
  }

  await Audit.create({
    actorId,
    action: 'expense.zakat_settle',
    target: `${date}:${status.expectedAmount}`,
  });

  const nextStatus = await getDailyZakatStatus(date);
  return {
    alreadySettled: false,
    status: nextStatus,
    expense: toPublicExpense(savedDoc),
  };
}
