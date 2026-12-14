import { dateSchema, isClinicAdminRole } from '@future/shared';
import { Router } from 'express';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { requireDirectorAccess } from '../../middleware/admin-access.js';
import {
  finalizeEndOfDayReport,
  generateEndOfDayReport,
} from '../../services/operations/daily-report.service.js';

export const router = Router();

function getCairoToday(): string {
  return DateTime.now().setZone('Africa/Cairo').toISODate()!;
}

// GET /api/admin/reports/daily?date=YYYY-MM-DD
router.get('/reports/daily', async (req, res) => {
  const dateParam = typeof req.query.date === 'string' ? req.query.date : undefined;
  const date = dateParam ? dateSchema.parse(dateParam) : getCairoToday();
  const forceRecalculate = req.query.force === 'true';
  const report = await generateEndOfDayReport(date, forceRecalculate);
  if (isClinicAdminRole(req.authUser?.role)) {
    return res.json({
      ...report,
      metrics: {
        ...report.metrics,
        monthlyBudgetExpenses: 0,
      },
      expensesList: (report.expensesList || []).filter(
        (item) => item.fundingSource !== 'monthly_budget',
      ),
    });
  }
  res.json(report);
});

// POST /api/admin/reports/daily/finalize (strictly Dr. Rana / Director only)
router.post('/reports/daily/finalize', requireDirectorAccess, async (req, res) => {
  const schema = z.object({
    date: dateSchema.default(() => getCairoToday()),
    summaryNotes: z.string().trim().max(1000).default(''),
    settleZakat: z.boolean().optional(),
  });
  const body = schema.parse(req.body);
  const report = await finalizeEndOfDayReport(body.date, body.summaryNotes, req.authUser?._id, {
    settleZakat: body.settleZakat,
    createdByName: req.authUser?.name,
  });
  res.json({ ok: true, report });
});
