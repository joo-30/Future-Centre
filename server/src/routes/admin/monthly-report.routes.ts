import { monthSchema } from '@future/shared';
import { Router } from 'express';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { requireDirectorAccess } from '../../middleware/admin-access.js';
import {
  finalizeMonthlyReport,
  generateMonthlyReport,
} from '../../services/operations/monthly-report.service.js';

export const router = Router();

function getCairoCurrentMonth(): string {
  return DateTime.now().setZone('Africa/Cairo').toFormat('yyyy-MM');
}

// GET /api/admin/reports/monthly?month=YYYY-MM
router.get('/reports/monthly', requireDirectorAccess, async (req, res) => {
  const monthParam = typeof req.query.month === 'string' ? req.query.month : undefined;
  const month = monthParam ? monthSchema.parse(monthParam) : getCairoCurrentMonth();
  const forceRecalculate = req.query.force === 'true';
  const report = await generateMonthlyReport(month, forceRecalculate);
  res.json(report);
});

// POST /api/admin/reports/monthly/finalize
router.post('/reports/monthly/finalize', requireDirectorAccess, async (req, res) => {
  const schema = z.object({
    month: monthSchema.default(() => getCairoCurrentMonth()),
    summaryNotes: z.string().trim().max(1000).default(''),
  });
  const body = schema.parse(req.body ?? {});
  const report = await finalizeMonthlyReport(
    body.month,
    body.summaryNotes,
    req.authUser?._id,
    req.authUser?.name,
  );
  res.json({ ok: true, report });
});
