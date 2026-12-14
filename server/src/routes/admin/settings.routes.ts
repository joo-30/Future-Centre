import { Router } from 'express';

import { isClinicAdminRole, phoneSchema } from '@future/shared';
import { z } from 'zod';
import { Audit } from '../../models/audit.model.js';
import { Clinic } from '../../models/clinic.model.js';
import { audit } from '../../services/audit.service.js';
export const router = Router();

router.get('/settings', async (_req, res) => {
  const c = await Clinic.findOne({ key: 'main' }).lean();
  res.json({
    name: c?.name,
    subtitle: c?.subtitle,
    phones: c?.phones,
    whatsapp: c?.whatsapp,
    address: c?.address,
    city: c?.city,
    demoPrices: c?.demoPrices,
    zakatEnabled: c?.zakatEnabled ?? true,
    zakatPerCase: typeof c?.zakatPerCase === 'number' ? c.zakatPerCase : 5,
  });
});

router.put('/settings', async (req, res) => {
  const data = z
    .object({
      name: z.string().trim().min(3).max(120),
      subtitle: z.string().trim().min(3).max(120),
      phones: z.array(phoneSchema).min(1).max(4),
      whatsapp: phoneSchema,
      address: z.string().trim().min(5).max(300),
      city: z.string().max(100),
      demoPrices: z.boolean(),
      zakatEnabled: z.boolean().optional(),
      zakatPerCase: z.coerce.number().min(0).max(1000).optional(),
    })
    .strict()
    .parse(req.body);
  await Clinic.updateOne({ key: 'main' }, { $set: data });
  await audit(req.authUser?._id, 'settings.save', 'main');
  res.json({ ok: true });
});

router.get('/staff-names', async (_req, res) => {
  const c = await Clinic.findOne({ key: 'main' }).select('staffNames -_id').lean();
  res.json({ staffNames: Array.isArray(c?.staffNames) ? c.staffNames : [] });
});

router.put('/staff-names', async (req, res) => {
  const body = z
    .object({
      staffNames: z.array(z.string().trim().min(2).max(60)).max(25),
    })
    .parse(req.body);

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const name of body.staffNames) {
    const clean = name.trim();
    if (clean.length >= 2 && !seen.has(clean)) {
      seen.add(clean);
      unique.push(clean);
    }
  }

  await Clinic.updateOne({ key: 'main' }, { $set: { staffNames: unique } });
  await audit(req.authUser?._id, 'staff_names.save', `count=${unique.length}`);
  res.json({ ok: true, staffNames: unique });
});

router.get('/audit', async (req, res) => {
  const filter = isClinicAdminRole(req.authUser?.role)
    ? { action: { $nin: ['expense.create', 'expense.update', 'expense.delete', 'monthly_report.finalize', 'daily_report.finalize'] } }
    : {};
  res.json({ events: await Audit.find(filter).sort({ at: -1 }).limit(100).lean() });
});
