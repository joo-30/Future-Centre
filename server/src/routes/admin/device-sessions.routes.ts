import type { DeviceCourse, DevicePaymentMethod } from '@future/shared';
import { Router } from 'express';
import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import { z } from 'zod';
import { ApiError } from '../../lib/api-error.js';
import {
  nextSequentialNumericRef,
  normalizeLegacyNumericRefs,
} from '../../lib/sequential-ref.js';
import { Clinic } from '../../models/clinic.model.js';
import {
  DeviceCourseModel,
  type DeviceCourseRecord,
} from '../../models/device-course.model.js';
import {
  DevicePackageModel,
  ensureDefaultDevicePackages,
} from '../../models/device-package.model.js';
import { User } from '../../models/user.model.js';
import { audit } from '../../services/audit.service.js';

export const router = Router();

const objectIdRegex = /^[a-f\d]{24}$/i;

function cleanPhone(raw: string): string {
  let p = raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^\d+]/g, '');
  if (p.startsWith('002')) p = '+' + p.slice(2);
  if (p.startsWith('20') && p.length === 12) p = '+' + p;
  if (/^01[0125]\d{8}$/.test(p)) p = '+2' + p;
  return p;
}

/** Generate an easy-to-remember sequential short code starting from 1 (e.g., "1", "2", "3"). */
async function generateEasyCourseRef(): Promise<string> {
  await normalizeLegacyNumericRefs(DeviceCourseModel, /^DC-/i);
  return nextSequentialNumericRef(DeviceCourseModel);
}

function recalculateCourseBalances(course: DeviceCourseRecord) {
  const totalPaid = (course.payments || []).reduce((sum, p) => sum + (p.amount || 0), 0);
  course.paidAmount = totalPaid;
  course.remainingAmount = Math.max(0, course.finalPrice - totalPaid);
  course.paymentStatus =
    course.remainingAmount === 0
      ? 'paid_in_full'
      : course.paidAmount > 0
        ? 'partially_paid'
        : 'unpaid';
}

function coursePublic(doc: DeviceCourseRecord): DeviceCourse {
  return {
    id: doc._id.toString(),
    reference: doc.reference,
    patientId: doc.patientId ? doc.patientId.toString() : null,
    patientName: doc.patientName,
    patientPhone: doc.patientPhone,
    patientAge: typeof doc.patientAge === 'number' ? doc.patientAge : null,
    packageId: doc.packageId,
    packageTitle: doc.packageTitle,
    deviceType: doc.deviceType,
    basePrice: doc.basePrice,
    discount: doc.discount,
    finalPrice: doc.finalPrice,
    paidAmount: doc.paidAmount,
    remainingAmount: doc.remainingAmount,
    totalSessions: doc.totalSessions,
    completedSessions: doc.completedSessions,
    status: doc.status,
    paymentStatus: doc.paymentStatus,
    startDate: doc.startDate,
    expiryDate: doc.expiryDate || '',
    notes: doc.notes || '',
    recordedByName: doc.recordedByName || '',
    payments: (doc.payments || []).map((p) => ({
      id: p._id.toString(),
      date: p.date,
      time: p.time || '',
      amount: p.amount,
      sessionNumber: p.sessionNumber || 0,
      method: p.method || 'cash',
      notes: p.notes || '',
      recordedByName: p.recordedByName || '',
      createdAt: p.createdAt ? p.createdAt.toISOString() : undefined,
    })),
    sessionsLog: (doc.sessionsLog || []).map((s) => ({
      id: s._id.toString(),
      sessionNumber: s.sessionNumber,
      date: s.date,
      time: s.time || '',
      targetArea: s.targetArea || '',
      notes: s.notes || '',
      paidAmount: s.paidAmount || 0,
      recordedByName: s.recordedByName || '',
      createdAt: s.createdAt ? s.createdAt.toISOString() : undefined,
    })),
    createdAt: (doc as unknown as { createdAt?: Date }).createdAt?.toISOString?.() || '',
    updatedAt: (doc as unknown as { updatedAt?: Date }).updatedAt?.toISOString?.() || '',
  };
}

// -------------------------------------------------------------
// Packages Endpoints
// -------------------------------------------------------------

router.get('/device-sessions/packages', async (_req, res) => {
  await ensureDefaultDevicePackages();
  const packages = await DevicePackageModel.find({}).sort({ defaultPrice: -1 }).lean();
  res.json({ packages });
});

router.post('/device-sessions/packages', async (req, res) => {
  const schema = z.object({
    id: z.string().trim().min(2).max(60).optional(),
    name: z.string().trim().min(2).max(120),
    deviceType: z.string().trim().max(80).default(''),
    defaultPrice: z.coerce.number().min(0).max(1000000).default(0),
    defaultSessions: z.coerce.number().int().min(0).max(100).default(0),
    description: z.string().trim().max(1000).default(''),
    active: z.boolean().default(true),
  });

  const parsed = schema.parse(req.body);
  const asciiSlug = parsed.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const pkgId = parsed.id || (asciiSlug ? `pkg-${asciiSlug}` : `pkg-${Date.now()}`);

  const created = await DevicePackageModel.findOneAndUpdate(
    { id: pkgId },
    { $set: { ...parsed, id: pkgId } },
    { upsert: true, returnDocument: 'after' },
  ).lean();

  await audit(req.authUser?._id, 'device_package.save', pkgId);
  res.json({ ok: true, package: created });
});

router.put('/device-sessions/packages/:id', async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(120),
    deviceType: z.string().trim().max(80).default(''),
    defaultPrice: z.coerce.number().min(0).max(1000000).default(0),
    defaultSessions: z.coerce.number().int().min(0).max(100).default(0),
    description: z.string().trim().max(1000).default(''),
    active: z.boolean().default(true),
  });

  const parsed = schema.parse(req.body);
  const updated = await DevicePackageModel.findOneAndUpdate(
    { id: req.params.id },
    { $set: parsed },
    { returnDocument: 'after' },
  ).lean();

  if (!updated) throw new ApiError(404, 'NOT_FOUND', 'الباقة غير موجودة.');
  await audit(req.authUser?._id, 'device_package.update', req.params.id);
  res.json({ ok: true, package: updated });
});

router.delete('/device-sessions/packages/:id', async (req, res) => {
  const result = await DevicePackageModel.deleteOne({ id: req.params.id });
  if (result.deletedCount === 0) throw new ApiError(404, 'NOT_FOUND', 'الباقة غير موجودة.');
  await audit(req.authUser?._id, 'device_package.delete', req.params.id);
  res.json({ ok: true });
});

// -------------------------------------------------------------
// Courses & Patient Sessions Endpoints
// -------------------------------------------------------------

router.get('/device-sessions/courses', async (req, res) => {
  const { search, status, paymentStatus, packageId } = req.query;
  const filter: Record<string, unknown> = {};

  if (status && status !== 'all') {
    filter.status = status;
  }

  if (paymentStatus === 'has_debt') {
    filter.remainingAmount = { $gt: 0 };
  } else if (paymentStatus === 'paid_in_full') {
    filter.paymentStatus = 'paid_in_full';
  } else if (paymentStatus === 'unpaid') {
    filter.paymentStatus = 'unpaid';
  }

  if (packageId && packageId !== 'all') {
    filter.packageId = packageId;
  }

  if (typeof search === 'string' && search.trim()) {
    const s = search.trim();
    const clean = cleanPhone(s);
    filter.$or = [
      { patientName: { $regex: s, $options: 'i' } },
      { patientPhone: { $regex: s } },
      { patientPhone: clean },
      { reference: { $regex: s.replace(/^#/, ''), $options: 'i' } },
    ];
  }

  await normalizeLegacyNumericRefs(DeviceCourseModel, /^DC-/i);
  const courses = await DeviceCourseModel.find(filter).sort({ createdAt: -1 }).limit(300).lean();

  res.json({
    courses: courses.map(coursePublic),
  });
});

router.post('/device-sessions/courses', async (req, res) => {
  const schema = z.object({
    patientName: z.string().trim().min(2).max(100),
    patientPhone: z.string().trim().min(8).max(30),
    patientAge: z.coerce.number().int().min(1).max(120).optional().nullable(),
    patientId: z.string().regex(objectIdRegex).optional().nullable(),
    packageId: z.string().trim().min(1),
    packageTitle: z.string().trim().min(1).optional(),
    deviceType: z.string().trim().default(''),
    basePrice: z.coerce.number().min(0).max(1000000),
    discount: z.coerce.number().min(0).max(1000000).default(0),
    finalPrice: z.coerce.number().min(0).max(1000000).optional(),
    totalSessions: z.coerce.number().int().min(1).max(100).default(5),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(() => DateTime.now().toISODate()!),
    expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
    notes: z.string().trim().max(2000).default(''),
    initialPayment: z.coerce.number().min(0).max(1000000).default(0),
    paymentMethod: z
      .enum(['cash', 'vodafone_cash', 'card', 'instapay', 'other'])
      .default('cash'),
    recordedByName: z.string().trim().max(60).optional(),
  });

  const body = schema.parse(req.body);
  const cleanPhoneNum = cleanPhone(body.patientPhone);
  const staffName = body.recordedByName?.trim() || req.authUser?.name || 'إدارة العيادة';

  // Link to existing user if patientId not provided
  let patientUserId = body.patientId ? new mongoose.Types.ObjectId(body.patientId) : null;
  if (!patientUserId) {
    const existingUser = await User.findOne({
      $or: [{ phone: cleanPhoneNum }, { phone: body.patientPhone.trim() }],
      role: 'patient',
    }).select('_id');
    if (existingUser) {
      patientUserId = existingUser._id;
    }
  }

  // Find package title if missing
  let title = body.packageTitle;
  let devType = body.deviceType;
  if (!title) {
    const pkg = await DevicePackageModel.findOne({ id: body.packageId }).lean();
    if (pkg) {
      title = pkg.name;
      devType = pkg.deviceType || devType;
    } else {
      title = body.packageId;
    }
  }

  const computedFinalPrice =
    typeof body.finalPrice === 'number'
      ? body.finalPrice
      : Math.max(0, body.basePrice - (body.discount || 0));

  const payments: DeviceCourseRecord['payments'] = [];
  let paidAmount = 0;

  if (body.initialPayment > 0) {
    const initPay = Math.min(body.initialPayment, computedFinalPrice);
    payments.push({
      _id: new mongoose.Types.ObjectId(),
      date: body.startDate,
      time: DateTime.now().setZone('Africa/Cairo').toFormat('HH:mm'),
      amount: initPay,
      sessionNumber: 0,
      method: body.paymentMethod,
      notes: 'دفعة مقدمة عند فتح الكورس',
      recordedByName: staffName,
      createdAt: new Date(),
    });
    paidAmount = initPay;
  }

  const remainingAmount = Math.max(0, computedFinalPrice - paidAmount);
  const paymentStatus =
    remainingAmount === 0
      ? 'paid_in_full'
      : paidAmount > 0
        ? 'partially_paid'
        : 'unpaid';

  let ref = await generateEasyCourseRef();
  let createdCourse: mongoose.HydratedDocument<DeviceCourseRecord> | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const candidate = new DeviceCourseModel({
        reference: ref,
        patientId: patientUserId,
        patientName: body.patientName.trim(),
        patientPhone: cleanPhoneNum,
        patientAge: typeof body.patientAge === 'number' ? body.patientAge : null,
        packageId: body.packageId,
        packageTitle: title,
        deviceType: devType,
        basePrice: body.basePrice,
        discount: body.discount || 0,
        finalPrice: computedFinalPrice,
        paidAmount,
        remainingAmount,
        totalSessions: body.totalSessions,
        completedSessions: 0,
        status: 'active',
        paymentStatus,
        startDate: body.startDate,
        expiryDate: body.expiryDate || '',
        notes: body.notes || '',
        recordedByName: staffName,
        payments,
        sessionsLog: [],
      });
      await candidate.save();
      createdCourse = candidate;

      if (patientUserId && typeof body.patientAge === 'number') {
        await User.updateOne(
          { _id: patientUserId, age: { $in: [null, undefined] } },
          { $set: { age: body.patientAge } },
        );
      }
      break;
    } catch (err: unknown) {
      const isDup =
        typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000;
      if (!isDup || attempt === 3) throw err;
      ref = await nextSequentialNumericRef(DeviceCourseModel);
    }
  }

  if (!createdCourse) throw new ApiError(500, 'CREATE_FAILED', 'تعذر إنشاء الكورس.');

  await audit(req.authUser?._id, 'device_course.create', String(createdCourse._id));
  res.json({ ok: true, course: coursePublic(createdCourse.toObject()) });
});

router.put('/device-sessions/courses/:id', async (req, res) => {
  const schema = z.object({
    patientName: z.string().trim().min(2).max(100).optional(),
    patientPhone: z.string().trim().min(8).max(30).optional(),
    patientAge: z.coerce.number().int().min(1).max(120).optional().nullable(),
    basePrice: z.coerce.number().min(0).max(1000000).optional(),
    discount: z.coerce.number().min(0).max(1000000).optional(),
    finalPrice: z.coerce.number().min(0).max(1000000).optional(),
    totalSessions: z.coerce.number().int().min(1).max(100).optional(),
    status: z.enum(['active', 'completed', 'paused', 'cancelled']).optional(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    expiryDate: z.string().optional(),
    notes: z.string().trim().max(2000).optional(),
  });

  const body = schema.parse(req.body);
  const course = await DeviceCourseModel.findById(req.params.id);
  if (!course) throw new ApiError(404, 'NOT_FOUND', 'الكورس غير موجود.');

  if (body.patientName) course.patientName = body.patientName.trim();
  if (body.patientPhone) course.patientPhone = cleanPhone(body.patientPhone);
  if (body.patientAge !== undefined) course.patientAge = body.patientAge;
  if (typeof body.basePrice === 'number') course.basePrice = body.basePrice;
  if (typeof body.discount === 'number') course.discount = body.discount;

  if (typeof body.finalPrice === 'number') {
    course.finalPrice = body.finalPrice;
  } else if (typeof body.basePrice === 'number' || typeof body.discount === 'number') {
    course.finalPrice = Math.max(0, course.basePrice - (course.discount || 0));
  }

  if (typeof body.totalSessions === 'number') {
    course.totalSessions = Math.max(body.totalSessions, course.completedSessions);
  }
  if (body.status) course.status = body.status;
  if (body.startDate) course.startDate = body.startDate;
  if (body.expiryDate !== undefined) course.expiryDate = body.expiryDate;
  if (body.notes !== undefined) course.notes = body.notes;

  recalculateCourseBalances(course);

  if (course.completedSessions >= course.totalSessions && course.status === 'active') {
    course.status = 'completed';
  } else if (course.completedSessions < course.totalSessions && course.status === 'completed' && !body.status) {
    course.status = 'active';
  }

  await course.save();
  await audit(req.authUser?._id, 'device_course.update', String(course._id));
  res.json({ ok: true, course: coursePublic(course.toObject()) });
});

router.delete('/device-sessions/courses/:id', async (req, res) => {
  const result = await DeviceCourseModel.findByIdAndDelete(req.params.id);
  if (!result) throw new ApiError(404, 'NOT_FOUND', 'الكورس غير موجود.');
  await audit(req.authUser?._id, 'device_course.delete', req.params.id);
  res.json({ ok: true });
});

// -------------------------------------------------------------
// Attend Session & Record Payment
// -------------------------------------------------------------

router.post('/device-sessions/courses/:id/attend', async (req, res) => {
  const schema = z.object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .default(() => DateTime.now().setZone('Africa/Cairo').toISODate()!),
    time: z.string().trim().max(20).optional().default(''),
    targetArea: z.string().trim().max(120).optional().default(''),
    notes: z.string().trim().max(1000).default(''),
    paidAmount: z.coerce.number().min(0).max(1000000).default(0),
    paymentMethod: z
      .enum(['cash', 'vodafone_cash', 'card', 'instapay', 'other'])
      .default('cash'),
    recordedByName: z.string().trim().max(60).optional(),
  });

  const body = schema.parse(req.body);
  const course = await DeviceCourseModel.findById(req.params.id);
  if (!course) throw new ApiError(404, 'NOT_FOUND', 'الكورس غير موجود.');

  if (course.status === 'cancelled' || course.status === 'paused') {
    throw new ApiError(
      409,
      'INVALID_STATE',
      course.status === 'cancelled'
        ? 'هذا الكورس ملغي ولا يمكن تسجيل جلسات جديدة عليه.'
        : 'هذا الكورس موقوف مؤقتًا؛ يرجى تفعيله أولاً لتسجيل جلسة.',
    );
  }

  if (course.completedSessions >= course.totalSessions) {
    throw new ApiError(
      409,
      'SESSIONS_COMPLETED',
      `تم استهلاك جميع جلسات هذا الكورس (${course.totalSessions} من ${course.totalSessions}). يمكنك فتح تجديد كورس جديد.`,
    );
  }

  if (body.paidAmount > course.remainingAmount) {
    throw new ApiError(
      400,
      'OVERPAYMENT',
      `المبلغ المسدد (${body.paidAmount}) أكبر من المتبقي على الكورس (${course.remainingAmount}).`,
    );
  }

  const staffName = body.recordedByName?.trim() || req.authUser?.name || 'إدارة العيادة';
  const nextSessionNum = course.completedSessions + 1;

  course.sessionsLog.push({
    _id: new mongoose.Types.ObjectId(),
    sessionNumber: nextSessionNum,
    date: body.date,
    time: body.time,
    targetArea: body.targetArea,
    notes: body.notes,
    paidAmount: body.paidAmount,
    recordedByName: staffName,
    createdAt: new Date(),
  });

  course.completedSessions = course.sessionsLog.length;

  if (body.paidAmount > 0) {
    course.payments.push({
      _id: new mongoose.Types.ObjectId(),
      date: body.date,
      time: body.time,
      amount: body.paidAmount,
      sessionNumber: nextSessionNum,
      method: body.paymentMethod,
      notes: body.notes
        ? `سداد مع الجلسة (${nextSessionNum}): ${body.notes}`
        : `سداد مع الجلسة (${nextSessionNum})`,
      recordedByName: staffName,
      createdAt: new Date(),
    });
  }

  recalculateCourseBalances(course);

  if (course.completedSessions >= course.totalSessions) {
    course.status = 'completed';
  }

  await course.save();
  await audit(req.authUser?._id, 'device_course.attend', String(course._id));
  res.json({ ok: true, course: coursePublic(course.toObject()) });
});

router.delete('/device-sessions/courses/:id/sessions/:sessionId', async (req, res) => {
  const course = await DeviceCourseModel.findById(req.params.id);
  if (!course) throw new ApiError(404, 'NOT_FOUND', 'الكورس غير موجود.');

  const idx = course.sessionsLog.findIndex((s) => s._id.toString() === req.params.sessionId);
  if (idx === -1) throw new ApiError(404, 'NOT_FOUND', 'سجل الجلسة غير موجود.');

  course.sessionsLog.splice(idx, 1);
  // Re-number remaining sessions chronologically so session numbers stay contiguous
  course.sessionsLog.forEach((s, i) => {
    s.sessionNumber = i + 1;
  });
  course.completedSessions = course.sessionsLog.length;

  if (course.completedSessions < course.totalSessions && course.status === 'completed') {
    course.status = 'active';
  }

  await course.save();
  await audit(req.authUser?._id, 'device_course.session_delete', `${course._id}:${req.params.sessionId}`);
  res.json({ ok: true, course: coursePublic(course.toObject()) });
});

// -------------------------------------------------------------
// Record / Delete Independent Payment
// -------------------------------------------------------------

router.post('/device-sessions/courses/:id/payments', async (req, res) => {
  const schema = z.object({
    amount: z.coerce.number().min(1).max(1000000),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .default(() => DateTime.now().setZone('Africa/Cairo').toISODate()!),
    time: z.string().default(() => DateTime.now().setZone('Africa/Cairo').toFormat('HH:mm')),
    method: z
      .enum(['cash', 'vodafone_cash', 'card', 'instapay', 'other'])
      .default('cash'),
    notes: z.string().trim().max(500).default(''),
    recordedByName: z.string().trim().max(60).optional(),
  });

  const body = schema.parse(req.body);
  const course = await DeviceCourseModel.findById(req.params.id);
  if (!course) throw new ApiError(404, 'NOT_FOUND', 'الكورس غير موجود.');

  if (body.amount > course.remainingAmount) {
    throw new ApiError(
      400,
      'OVERPAYMENT',
      `المبلغ المراد تحصيله (${body.amount}) أكبر من المتبقي على الكورس (${course.remainingAmount}).`,
    );
  }

  const staffName = body.recordedByName?.trim() || req.authUser?.name || 'إدارة العيادة';

  course.payments.push({
    _id: new mongoose.Types.ObjectId(),
    date: body.date,
    time: body.time,
    amount: body.amount,
    sessionNumber: 0,
    method: body.method,
    notes: body.notes || 'سداد دفعة حساب',
    recordedByName: staffName,
    createdAt: new Date(),
  });

  recalculateCourseBalances(course);

  await course.save();
  await audit(req.authUser?._id, 'device_course.payment', String(course._id));
  res.json({ ok: true, course: coursePublic(course.toObject()) });
});

router.delete('/device-sessions/courses/:id/payments/:paymentId', async (req, res) => {
  const course = await DeviceCourseModel.findById(req.params.id);
  if (!course) throw new ApiError(404, 'NOT_FOUND', 'الكورس غير موجود.');

  const idx = course.payments.findIndex((p) => p._id.toString() === req.params.paymentId);
  if (idx === -1) throw new ApiError(404, 'NOT_FOUND', 'سجل الدفعة غير موجود.');

  course.payments.splice(idx, 1);
  recalculateCourseBalances(course);

  await course.save();
  await audit(req.authUser?._id, 'device_course.payment_delete', `${course._id}:${req.params.paymentId}`);
  res.json({ ok: true, course: coursePublic(course.toObject()) });
});

// -------------------------------------------------------------
// Analytics for Device Sessions (مستقلة تماماً عن إيراد العيادة)
// -------------------------------------------------------------

router.get('/device-sessions/analytics', async (req, res) => {
  const clinic = await Clinic.findOne({ key: 'main' }).lean();
  const timezone = clinic?.timezone || 'Africa/Cairo';
  const todayDT = DateTime.now().setZone(timezone).startOf('day');
  const todayISO = todayDT.toISODate()!;

  const rangeRaw = req.query.range;
  const rangeType: 'today' | 'week' | 'month' | 'all' =
    rangeRaw === 'today' || rangeRaw === 'week' || rangeRaw === 'month' || rangeRaw === 'all'
      ? rangeRaw
      : 'month';

  let startDate = todayISO;
  let endDate = todayISO;

  if (rangeType === 'today') {
    startDate = todayISO;
    endDate = todayISO;
  } else if (rangeType === 'week') {
    const weekStartDT = todayDT.minus({ days: (todayDT.weekday + 1) % 7 });
    startDate = weekStartDT.toISODate()!;
    endDate = weekStartDT.plus({ days: 6 }).toISODate()!;
  } else if (rangeType === 'month') {
    startDate = todayDT.startOf('month').toISODate()!;
    endDate = todayDT.endOf('month').toISODate()!;
  } else {
    startDate = '2020-01-01';
    endDate = '2030-12-31';
  }

  const allCourses = await DeviceCourseModel.find({}).lean();

  let totalCollectedRevenue = 0;
  let todayCollectedRevenue = 0;
  let periodSessionsCount = 0;
  let todaySessionsCount = 0;
  let paymentsCount = 0;

  const packageMap = new Map<
    string,
    { packageId: string; packageName: string; coursesCount: number; revenue: number }
  >();
  const methodMap = new Map<
    DevicePaymentMethod,
    { method: DevicePaymentMethod; amount: number; count: number }
  >();

  for (const c of allCourses) {
    const pkgId = c.packageId || 'other';
    const pkgEntry = packageMap.get(pkgId) || {
      packageId: pkgId,
      packageName: c.packageTitle || pkgId,
      coursesCount: 0,
      revenue: 0,
    };
    pkgEntry.coursesCount++;

    for (const p of c.payments || []) {
      if (p.date === todayISO) {
        todayCollectedRevenue += p.amount || 0;
      }
      if (p.date >= startDate && p.date <= endDate) {
        totalCollectedRevenue += p.amount || 0;
        paymentsCount++;
        pkgEntry.revenue += p.amount || 0;

        const m = (p.method || 'cash') as DevicePaymentMethod;
        const mEntry = methodMap.get(m) || { method: m, amount: 0, count: 0 };
        mEntry.amount += p.amount || 0;
        mEntry.count += 1;
        methodMap.set(m, mEntry);
      }
    }
    packageMap.set(pkgId, pkgEntry);

    for (const s of c.sessionsLog || []) {
      if (s.date === todayISO) {
        todaySessionsCount++;
      }
      if (s.date >= startDate && s.date <= endDate) {
        periodSessionsCount++;
      }
    }
  }

  const totalOutstandingDebt = allCourses
    .filter((c) => c.status === 'active')
    .reduce((sum, c) => sum + (c.remainingAmount || 0), 0);

  const activeCoursesCount = allCourses.filter((c) => c.status === 'active').length;
  const completedCoursesCount = allCourses.filter((c) => c.status === 'completed').length;

  res.json({
    period: rangeType,
    startDate,
    endDate,
    totalCollectedRevenue,
    todayCollectedRevenue,
    totalOutstandingDebt,
    activeCoursesCount,
    completedCoursesCount,
    todaySessionsCount,
    periodSessionsCount,
    paymentsCount,
    byPackage: Array.from(packageMap.values()),
    byMethod: Array.from(methodMap.values()).sort((a, b) => b.amount - a.amount),
  });
});
