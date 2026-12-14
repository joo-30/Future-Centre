import type { ClinicSchedulingConfig, ServicePlanningSummary } from '@future/shared';
import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../lib/api-error.js';
import { Appointment } from '../../models/appointment.model.js';
import { Audit } from '../../models/audit.model.js';
import { Clinic } from '../../models/clinic.model.js';
import { ServiceModel } from '../../models/service.model.js';
import { validateHours } from '../../services/booking/policy.js';
import { scheduleSchema } from '../../validation/schedule.js';

export const router = Router();
router.get('/schedule', async (_req, res) => {
  const clinic = await Clinic.findOne({ key: 'main' }).lean();
  res.json({ hours: clinic?.hours, blocks: clinic?.blocks, demoSchedule: clinic?.demoSchedule });
});

router.put('/schedule', async (req, res) => {
  const data = scheduleSchema.parse(req.body);
  validateHours(data.hours);
  for (const b of data.blocks)
    if (b.end <= b.start)
      throw new ApiError(400, 'INVALID_BLOCK', 'نهاية الفترة يجب أن تكون بعد بدايتها.');
  await Clinic.updateOne({ key: 'main' }, { $set: data, $inc: { revision: 1 } });
  await Audit.create({ actorId: req.authUser?._id, action: 'schedule.save', target: 'main' });
  res.json({ ok: true });
});

router.get('/scheduling/durations', async (_req, res) => {
  const [clinic, services, completedStats] = await Promise.all([
    Clinic.findOne({ key: 'main' }).lean(),
    ServiceModel.find({ active: { $ne: false } })
      .sort({ featured: -1 })
      .lean(),
    Appointment.aggregate<{ _id: string; count: number; avgDuration: number }>([
      { $match: { status: 'completed', actualDurationMinutes: { $gt: 0 } } },
      {
        $group: {
          _id: '$serviceId',
          count: { $sum: 1 },
          avgDuration: { $avg: '$actualDurationMinutes' },
        },
      },
    ]),
  ]);

  const statsMap = new Map(completedStats.map((s) => [s._id, s]));
  const serviceSummaries: ServicePlanningSummary[] = services.map((s) => {
    const stat = statsMap.get(s.id);
    const completedSamplesCount = stat?.count ?? 0;
    const avgActualDurationMinutes =
      stat && typeof stat.avgDuration === 'number' ? Math.round(stat.avgDuration) : null;
    const hasExplicitPlanned =
      typeof s.plannedDurationMinutes === 'number' && s.plannedDurationMinutes > 0;
    const displayDuration = Math.max(5, Number(s.duration) || 30);
    const plannedDurationMinutes = hasExplicitPlanned ? s.plannedDurationMinutes! : displayDuration;

    const suggestedPlannedMinutes =
      completedSamplesCount >= 3 && avgActualDurationMinutes !== null
        ? Math.max(5, Math.min(180, Math.round(avgActualDurationMinutes / 5) * 5))
        : null;

    return {
      serviceId: s.id,
      title: s.title || s.id,
      displayDuration,
      plannedDurationMinutes,
      isInitialDefault: !hasExplicitPlanned,
      completedSamplesCount,
      avgActualDurationMinutes,
      suggestedPlannedMinutes,
    };
  });

  const payload: ClinicSchedulingConfig = {
    safetyBufferMinutes: Math.max(0, Math.min(30, Number(clinic?.safetyBufferMinutes) || 0)),
    services: serviceSummaries,
  };
  res.json(payload);
});

router.put('/scheduling/durations', async (req, res) => {
  const schema = z.object({
    safetyBufferMinutes: z.number().int().min(0).max(30).multipleOf(5),
    services: z
      .array(
        z.object({
          serviceId: z.string().min(1).max(60),
          plannedDurationMinutes: z.number().int().min(5).max(180).multipleOf(5).nullable(),
        }),
      )
      .max(50),
  });

  const data = schema.parse(req.body);
  await Clinic.updateOne(
    { key: 'main' },
    { $set: { safetyBufferMinutes: data.safetyBufferMinutes }, $inc: { revision: 1 } },
  );

  for (const item of data.services) {
    await ServiceModel.updateOne(
      { id: item.serviceId },
      { $set: { plannedDurationMinutes: item.plannedDurationMinutes } },
    );
  }

  await Audit.create({
    actorId: req.authUser?._id,
    action: 'scheduling.durations.save',
    target: 'main',
  });
  res.json({ ok: true });
});
