import { dateSchema, isClinicAdminRole, type InBodyCollectionPublic } from '@future/shared';
import { Router, type Request } from 'express';
import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import { z } from 'zod';
import { ApiError } from '../../lib/api-error.js';
import { Audit } from '../../models/audit.model.js';
import { InBodyPayment, type InBodyPaymentRecord } from '../../models/inbody-payment.model.js';

export const router = Router();

function cairoToday(): string {
  return DateTime.now().setZone('Africa/Cairo').toISODate()!;
}

function assertClinicAdminToday(req: Request, dateStr: string) {
  if (isClinicAdminRole(req.authUser?.role) && dateStr !== cairoToday()) {
    throw new ApiError(
      403,
      'FORBIDDEN_INBODY_DATE',
      'صلاحية الإدارة مقتصرة على تحصيل الإنبادي لليوم الحالي فقط.',
    );
  }
}

function toPublicInBodyCollection(doc: InBodyPaymentRecord): InBodyCollectionPublic {
  return {
    id: String(doc._id),
    date: doc.date,
    amount: doc.amount,
    patientName: doc.patientName || '',
    notes: doc.notes || '',
    recordedByName: doc.recordedByName || '',
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
  };
}

const createInBodyCollectionSchema = z.object({
  date: dateSchema.optional(),
  amount: z.coerce
    .number()
    .positive('يرجى إدخال مبلغ صحيح أكبر من صفر.')
    .max(100_000, 'المبلغ أكبر من الحد المسموح.'),
  patientName: z.string().trim().max(100, 'الاسم طويل جدًا.').optional().default(''),
  notes: z.string().trim().max(250, 'الملاحظات طويلة جدًا.').optional().default(''),
  recordedByName: z.string().trim().max(60).optional(),
});

router.get('/inbody-collections', async (req, res) => {
  const today = cairoToday();
  const date = req.query.date ? dateSchema.parse(req.query.date) : today;
  assertClinicAdminToday(req, date);

  const items = await InBodyPayment.find({ date }).sort({ createdAt: -1 }).lean();
  const totalAmount = items.reduce(
    (sum, item) => sum + (typeof item.amount === 'number' ? item.amount : 0),
    0,
  );

  res.json({
    date,
    totalAmount,
    count: items.length,
    items: items.map(toPublicInBodyCollection),
  });
});

router.post('/inbody-collections', async (req, res) => {
  const payload = createInBodyCollectionSchema.parse(req.body);
  const date = payload.date || cairoToday();
  assertClinicAdminToday(req, date);

  const doc = await InBodyPayment.create({
    date,
    amount: payload.amount,
    patientName: payload.patientName,
    notes: payload.notes,
    recordedByName: payload.recordedByName || req.authUser?.name || '',
  });

  await Audit.create({
    actorId: req.authUser?._id,
    action: 'inbody_collection.create',
    target: String(doc._id),
  });

  res.status(201).json({ item: toPublicInBodyCollection(doc) });
});

router.delete('/inbody-collections/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'INVALID_ID', 'معرف التحصيل غير صالح.');
  }

  const existing = await InBodyPayment.findById(id).lean();
  if (!existing) {
    throw new ApiError(404, 'NOT_FOUND', 'سجل تحصيل الإنبادي غير موجود.');
  }

  assertClinicAdminToday(req, existing.date);

  await InBodyPayment.deleteOne({ _id: id });

  await Audit.create({
    actorId: req.authUser?._id,
    action: 'inbody_collection.delete',
    target: id,
  });

  res.json({ ok: true });
});
