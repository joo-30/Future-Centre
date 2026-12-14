import {
  dateSchema,
  isClinicAdminRole,
  type ExpenseCategory,
  type ExpensePublic,
} from '@future/shared';
import { Router, type Request } from 'express';
import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import { z } from 'zod';
import { ApiError } from '../../lib/api-error.js';
import { requireDirectorAccess } from '../../middleware/admin-access.js';
import { Audit } from '../../models/audit.model.js';
import {
  Expense,
  expenseCategories,
  expenseFundingSources,
  type ExpenseRecord,
} from '../../models/expense.model.js';
import {
  assertDailyDrawerCanCover,
  getDailyAndMonthBalance,
  getPeriodGrossRevenue,
} from '../../services/expenses/balance.service.js';
import { getDailyZakatStatus, settleDailyZakat } from '../../services/expenses/zakat.service.js';

export const router = Router();

function cairoToday(): string {
  return DateTime.now().setZone('Africa/Cairo').toISODate()!;
}

function assertClinicAdminToday(req: Request, dateStr: string) {
  if (isClinicAdminRole(req.authUser?.role) && dateStr !== cairoToday()) {
    throw new ApiError(
      403,
      'FORBIDDEN_EXPENSE_DATE',
      'صلاحية الإدارة مقتصرة على مصروفات اليوم الحالي فقط.',
    );
  }
}

function assertClinicAdminDailyDrawerOnly(
  req: Request,
  fundingSource?: string | null,
  category?: string | null,
) {
  if (!isClinicAdminRole(req.authUser?.role)) return;
  if (fundingSource === 'monthly_budget' || category === 'rent_utilities') {
    throw new ApiError(
      403,
      'FORBIDDEN_EXPENSE_SCOPE',
      'الميزانية الشهرية والإيجار مخصصة للدكتورة فقط. الإدارة تسجل وتخصم من درج اليوم فقط.',
    );
  }
}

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
  const date = req.query.date ? dateSchema.parse(req.query.date) : cairoToday();
  assertClinicAdminToday(req, date);
  const balance = await getDailyAndMonthBalance(date);
  if (isClinicAdminRole(req.authUser?.role)) {
    return res.json({
      ...balance,
      monthGrossRevenue: 0,
      monthTotalExpenses: 0,
      availableMonthBalance: 0,
      monthRestricted: true,
    });
  }
  res.json(balance);
});

router.get('/expenses/zakat', async (req, res) => {
  const date = req.query.date ? dateSchema.parse(req.query.date) : cairoToday();
  assertClinicAdminToday(req, date);
  const status = await getDailyZakatStatus(date);
  res.json(status);
});

router.post('/expenses/zakat/settle', async (req, res) => {
  const body = z
    .object({
      date: dateSchema.optional(),
      createdByName: z.string().trim().max(60).optional(),
    })
    .parse(req.body ?? {});

  const date = body.date || cairoToday();
  assertClinicAdminToday(req, date);
  const createdByName = body.createdByName?.trim() || req.authUser?.name || 'إدارة العيادة';
  const result = await settleDailyZakat({
    date,
    actorId: req.authUser?._id,
    createdByName,
  });
  res.json({ ok: true, ...result });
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

  const today = cairoToday();
  const isClinicAdmin = isClinicAdminRole(req.authUser?.role);
  if (isClinicAdmin) {
    if (
      (q.date && q.date !== today) ||
      (q.startDate && q.startDate !== today) ||
      (q.endDate && q.endDate !== today)
    ) {
      throw new ApiError(
        403,
        'FORBIDDEN_EXPENSE_RANGE',
        'عرض المصروفات للإدارة مقتصر على اليوم الحالي فقط.',
      );
    }
    if (q.fundingSource === 'monthly_budget' || q.billingMonth || q.category === 'rent_utilities') {
      throw new ApiError(
        403,
        'FORBIDDEN_EXPENSE_SCOPE',
        'بيانات الميزانية الشهرية والإيجار مخصصة للدكتورة فقط.',
      );
    }
  }

  const startDate = isClinicAdmin ? today : q.date || q.startDate || today;
  const endDate = isClinicAdmin ? today : q.date || q.endDate || today;

  const filter: Record<string, unknown> = {
    date: isClinicAdmin ? today : q.date ? q.date : { $gte: startDate, $lte: endDate },
  };
  if (q.category) filter.category = q.category;
  if (q.billingMonth) filter.billingMonth = q.billingMonth;
  if (q.createdByName) filter.createdByName = q.createdByName;
  if (isClinicAdmin) {
    filter.fundingSource = { $in: ['daily_drawer', null, undefined] };
  } else if (q.fundingSource) {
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

  // Single-day ledger net strictly reflects daily drawer cash (monthly_budget does not reduce today's drawer);
  // multi-day / 30-day / monthly views deduct both drawer + monthly budget for true period profit.
  const isSingleDayView = startDate === endDate;
  const effectiveDeducted = isSingleDayView ? drawerAmount : totalAmount;
  const rawNet = periodGrossRevenue - effectiveDeducted;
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

router.post('/expenses', async (req, res) => {
  const input = createExpenseSchema.parse(req.body);
  const date = input.date || cairoToday();
  assertClinicAdminToday(req, date);
  assertClinicAdminDailyDrawerOnly(req, input.fundingSource, input.category);

  const amount = Math.round(input.amount * 100) / 100;
  const isClinicAdmin = isClinicAdminRole(req.authUser?.role);
  const fundingSource = isClinicAdmin
    ? 'daily_drawer'
    : input.fundingSource ||
      (input.category === 'rent_utilities' ? 'monthly_budget' : 'daily_drawer');

  // Strict control: daily_drawer CANNOT spend more than available revenue in that day's drawer
  if (fundingSource === 'daily_drawer') {
    await assertDailyDrawerCanCover(date, amount);
  }

  const createdByName = input.createdByName?.trim() || req.authUser?.name || 'إدارة العيادة';

  const billingMonth = isClinicAdmin
    ? ''
    : input.billingMonth || (input.category === 'rent_utilities' ? date.slice(0, 7) : '');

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

router.put('/expenses/:id', requireDirectorAccess, async (req, res) => {
  const id = String(req.params.id);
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
    input.fundingSource ||
    (input.category === 'rent_utilities' ? 'monthly_budget' : 'daily_drawer');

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

router.delete('/expenses/:id', requireDirectorAccess, async (req, res) => {
  const id = String(req.params.id);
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
