import { dateSchema, type ExpenseCategory, type ExpensePublic } from '@future/shared';
import { Router } from 'express';
import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import { z } from 'zod';
import { ApiError } from '../../lib/api-error.js';
import { Audit } from '../../models/audit.model.js';
import {
  Expense,
  expenseCategories,
  expenseFundingSources,
  type ExpenseRecord,
} from '../../models/expense.model.js';
import {
  getDailyAndMonthBalance,
  getPeriodGrossRevenue,
} from '../../services/expenses/balance.service.js';

export const router = Router();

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

const billingMonthSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'صيغة الشهر غير صالحة (YYYY-MM).');

const createExpenseSchema = z.object({
  date: dateSchema.optional(),
  title: z.string().trim().min(1, 'يرجى كتابة سبب أو وصف المصروف.').max(120, 'الوصف طويل جدًا.'),
  category: z.enum(expenseCategories).default('other'),
  fundingSource: z.enum(expenseFundingSources).optional(),
  billingMonth: billingMonthSchema.optional().or(z.literal('')),
  createdByName: z
    .string()
    .trim()
    .min(2, 'يرجى كتابة اسم المسجِّل (حرفين على الأقل).')
    .max(60, 'اسم المسجِّل طويل جدًا.')
    .optional(),
  amount: z.coerce
    .number()
    .positive('يرجى إدخال مبلغ صحيح أكبر من صفر.')
    .max(1_000_000, 'المبلغ أكبر من الحد المسموح.'),
  notes: z.string().trim().max(300, 'الملاحظات طويلة جدًا.').optional().default(''),
});

router.get('/expenses/balance', async (req, res) => {
  const date = req.query.date
    ? dateSchema.parse(req.query.date)
    : DateTime.now().setZone('Africa/Cairo').toISODate()!;
  const balance = await getDailyAndMonthBalance(date);
  res.json(balance);
});

router.get('/expenses', async (req, res) => {
  const q = z
    .object({
      date: dateSchema.optional(),
      startDate: dateSchema.optional(),
      endDate: dateSchema.optional(),
      category: z.enum(expenseCategories).optional(),
      fundingSource: z.enum(expenseFundingSources).optional(),
      billingMonth: billingMonthSchema.optional(),
      createdByName: z.string().trim().max(60).optional(),
      search: z.string().trim().max(100).optional(),
    })
    .parse(req.query);

  const today = DateTime.now().setZone('Africa/Cairo').toISODate()!;
  const startDate = q.date || q.startDate || today;
  const endDate = q.date || q.endDate || today;

  const filter: Record<string, unknown> = {
    date: q.date ? q.date : { $gte: startDate, $lte: endDate },
  };
  if (q.category) filter.category = q.category;
  if (q.billingMonth) filter.billingMonth = q.billingMonth;
  if (q.createdByName) filter.createdByName = q.createdByName;
  if (q.fundingSource) {
    if (q.fundingSource === 'daily_drawer') {
      filter.fundingSource = { $in: ['daily_drawer', null, undefined] };
    } else {
      filter.fundingSource = q.fundingSource;
    }
  }
  if (q.search) {
    const rx = { $regex: q.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    filter.$or = [{ title: rx }, { createdByName: rx }];
  }

  const [rows, periodGrossRevenue] = await Promise.all([
    Expense.find(filter).sort({ date: -1, createdAt: -1 }).limit(500).lean(),
    getPeriodGrossRevenue(startDate, endDate),
  ]);

  const expenses = rows.map(toPublicExpense);
  const totalAmount = expenses.reduce((sum, item) => sum + item.amount, 0);
  const drawerAmount = expenses
    .filter((item) => item.fundingSource !== 'monthly_budget')
    .reduce((sum, item) => sum + item.amount, 0);
  const budgetAmount = expenses
    .filter((item) => item.fundingSource === 'monthly_budget')
    .reduce((sum, item) => sum + item.amount, 0);

  const categoryMap = new Map<ExpenseCategory, { amount: number; count: number }>();
  for (const item of expenses) {
    const prev = categoryMap.get(item.category) ?? { amount: 0, count: 0 };
    prev.amount += item.amount;
    prev.count += 1;
    categoryMap.set(item.category, prev);
  }
  const byCategory = [...categoryMap.entries()]
    .map(([category, stats]) => ({ category, amount: stats.amount, count: stats.count }))
    .sort((a, b) => b.amount - a.amount);

  const rawNet = periodGrossRevenue - totalAmount;
  const periodNetRevenue = Math.max(0, rawNet);
  const uncoveredDeficit = Math.max(0, -rawNet);

  res.json({
    expenses,
    totalAmount,
    summary: {
      startDate,
      endDate,
      totalAmount,
      drawerAmount,
      budgetAmount,
      periodGrossRevenue,
      periodNetRevenue,
      uncoveredDeficit,
      byCategory,
    },
  });
});

async function assertDailyDrawerCanCover(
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

router.post('/expenses', async (req, res) => {
  const input = createExpenseSchema.parse(req.body);
  const date = input.date || DateTime.now().setZone('Africa/Cairo').toISODate()!;
  const amount = Math.round(input.amount * 100) / 100;
  const fundingSource =
    input.fundingSource || (input.category === 'rent_utilities' ? 'monthly_budget' : 'daily_drawer');

  // Strict control: daily_drawer CANNOT spend more than available revenue in that day's drawer
  if (fundingSource === 'daily_drawer') {
    await assertDailyDrawerCanCover(date, amount);
  }

  const createdByName = input.createdByName?.trim() || req.authUser?.name || 'إدارة العيادة';

  const billingMonth =
    input.billingMonth || (input.category === 'rent_utilities' ? date.slice(0, 7) : '');

  const doc = await Expense.create({
    date,
    title: input.title,
    category: input.category,
    fundingSource,
    billingMonth,
    amount,
    notes: input.notes,
    createdByName,
  });

  await Audit.create({
    actorId: req.authUser?._id,
    action: 'expense.create',
    target: String(doc._id),
  });

  res.status(201).json({ expense: toPublicExpense(doc.toObject()) });
});

router.put('/expenses/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, 'INVALID_ID', 'معرّف المصروف غير صالح.');
  }

  const existing = await Expense.findById(id);
  if (!existing) {
    throw new ApiError(404, 'NOT_FOUND', 'المصروف غير موجود أو تم حذفه بالفعل.');
  }

  const input = createExpenseSchema.parse(req.body);
  const date = input.date || existing.date;
  const amount = Math.round(input.amount * 100) / 100;
  const fundingSource =
    input.fundingSource || (input.category === 'rent_utilities' ? 'monthly_budget' : 'daily_drawer');

  if (fundingSource === 'daily_drawer') {
    await assertDailyDrawerCanCover(date, amount, {
      date: existing.date,
      fundingSource: existing.fundingSource,
      amount: existing.amount,
    });
  }

  existing.date = date;
  existing.title = input.title;
  existing.category = input.category;
  existing.fundingSource = fundingSource;
  existing.billingMonth =
    input.category === 'rent_utilities' ? input.billingMonth || date.slice(0, 7) : '';
  existing.amount = amount;
  existing.notes = input.notes ?? '';
  if (input.createdByName?.trim()) {
    existing.createdByName = input.createdByName.trim();
  }

  await existing.save();

  await Audit.create({
    actorId: req.authUser?._id,
    action: 'expense.update',
    target: String(existing._id),
  });

  res.json({ expense: toPublicExpense(existing.toObject()) });
});

router.delete('/expenses/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, 'INVALID_ID', 'معرّف المصروف غير صالح.');
  }

  const deleted = await Expense.findByIdAndDelete(id).lean();
  if (!deleted) {
    throw new ApiError(404, 'NOT_FOUND', 'المصروف غير موجود أو تم حذفه بالفعل.');
  }

  await Audit.create({
    actorId: req.authUser?._id,
    action: 'expense.delete',
    target: id,
  });

  res.json({ ok: true, id });
});
