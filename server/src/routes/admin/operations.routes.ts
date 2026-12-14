import { dateSchema } from '@future/shared';
import { Router } from 'express';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { Clinic } from '../../models/clinic.model.js';
import {
  endDoctorShift,
  getDoctorShift,
  getOrCreateDoctorShift,
  openClinicDay,
  pauseDoctorShift,
  publicDoctorShift,
  resetDoctorShift,
  resumeDoctorShift,
  startDoctorShift,
} from '../../services/operations/doctor-shift.service.js';
import { getClinicOperationalStatus } from '../../services/operations/schedule-drift.service.js';
import { computeWaitingPredictions } from '../../services/operations/waiting-prediction.service.js';

export const router = Router();

function getCairoToday(): string {
  return DateTime.now().setZone('Africa/Cairo').toISODate()!;
}

// -------------------------------------------------------------
// Doctor Shift Endpoints (بداية العمل، التوقف، الاستئناف، الإنهاء)
// -------------------------------------------------------------

router.get('/operations/doctor-shift', async (req, res) => {
  const dateParam = typeof req.query.date === 'string' ? req.query.date : undefined;
  const date = dateParam ? dateSchema.parse(dateParam) : getCairoToday();
  const shift = await getDoctorShift(date);
  if (!shift) {
    const fresh = await getOrCreateDoctorShift(date);
    return res.json({ shift: publicDoctorShift(fresh) });
  }
  res.json({ shift: publicDoctorShift(shift) });
});

router.post('/operations/doctor-shift/open-day', async (req, res) => {
  const schema = z.object({
    date: dateSchema.default(() => getCairoToday()),
    doctorName: z.string().trim().max(100).optional(),
  });
  const body = schema.parse(req.body || {});
  const shift = await openClinicDay(body.date, req.authUser?._id, body.doctorName);
  res.json({ ok: true, shift });
});

router.post('/operations/doctor-shift/start', async (req, res) => {
  const schema = z.object({
    date: dateSchema.default(() => getCairoToday()),
    doctorName: z.string().trim().max(100).optional(),
  });
  const body = schema.parse(req.body || {});
  const shift = await startDoctorShift(body.date, req.authUser?._id, body.doctorName);
  res.json({ ok: true, shift });
});

router.post('/operations/doctor-shift/end', async (req, res) => {
  const schema = z.object({
    date: dateSchema.default(() => getCairoToday()),
  });
  const body = schema.parse(req.body || {});
  const shift = await endDoctorShift(body.date, req.authUser?._id);
  res.json({ ok: true, shift });
});

router.post('/operations/doctor-shift/pause', async (req, res) => {
  const schema = z.object({
    date: dateSchema.default(() => getCairoToday()),
    reason: z.enum(['phone_call', 'emergency', 'break', 'other']),
    notes: z.string().trim().max(300).default(''),
  });
  const body = schema.parse(req.body);
  const shift = await pauseDoctorShift(body.date, body.reason, body.notes, req.authUser?._id);
  res.json({ ok: true, shift });
});

router.post('/operations/doctor-shift/resume', async (req, res) => {
  const schema = z.object({
    date: dateSchema.default(() => getCairoToday()),
  });
  const body = schema.parse(req.body || {});
  const shift = await resumeDoctorShift(body.date, req.authUser?._id);
  res.json({ ok: true, shift });
});

router.post('/operations/doctor-shift/reset', async (req, res) => {
  const schema = z.object({
    date: dateSchema.default(() => getCairoToday()),
  });
  const body = schema.parse(req.body || {});
  const shift = await resetDoctorShift(body.date, req.authUser?._id);
  res.json({ ok: true, shift });
});

// -------------------------------------------------------------
// Schedule Drift & Operations Indicator (مؤشر تقدم/تأخر العيادة)
// -------------------------------------------------------------

router.get('/operations/clinic-drift', async (req, res) => {
  const dateParam = typeof req.query.date === 'string' ? req.query.date : undefined;
  const date = dateParam ? dateSchema.parse(dateParam) : getCairoToday();
  const clinic = await Clinic.findOne({ key: 'main' }).lean();
  const status = await getClinicOperationalStatus(date, clinic?.timezone || 'Africa/Cairo');
  res.json(status);
});

// -------------------------------------------------------------
// Dynamic Waiting Predictions (توقعات الانتظار الديناميكية لكل مريض)
// -------------------------------------------------------------

router.get('/operations/waiting-predictions', async (req, res) => {
  const dateParam = typeof req.query.date === 'string' ? req.query.date : undefined;
  const date = dateParam ? dateSchema.parse(dateParam) : getCairoToday();
  const clinic = await Clinic.findOne({ key: 'main' }).lean();
  const predictionsMap = await computeWaitingPredictions(date, clinic?.timezone || 'Africa/Cairo');
  res.json({
    date,
    predictions: Array.from(predictionsMap.values()),
  });
});
