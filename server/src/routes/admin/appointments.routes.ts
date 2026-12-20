import {
  bookingSchema,
  dateSchema,
  isClinicAdminRole,
  statuses,
  statusLabels,
  timeSchema,
  buildArabicPattern,
  rankByRelevance,
} from '@future/shared';
import { Router } from 'express';
import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import { z } from 'zod';
import { ApiError } from '../../lib/api-error.js';
import {
  cairoTodayIso,
  calculateRelativeArabic,
  diffIsoDays,
  evaluateConsultationEligibility,
  extractPhoneVariants,
} from '../../lib/consultation-eligibility.js';
import { Appointment } from '../../models/appointment.model.js';
import { Audit } from '../../models/audit.model.js';
import { Clinic } from '../../models/clinic.model.js';
import { Expense } from '../../models/expense.model.js';
import { InBody } from '../../models/inbody.model.js';
import { InBodyPayment } from '../../models/inbody-payment.model.js';
import { Interest } from '../../models/interest.model.js';
import { PatientCredit } from '../../models/patient-credit.model.js';
import { Reservation } from '../../models/reservation.model.js';
import { SubscriptionModel } from '../../models/subscription.model.js';
import { User } from '../../models/user.model.js';
import { publicAppointment } from '../../presenters/appointment.js';
import { resolveSubscriptionSessions } from '../../presenters/portal.js';
import { audit } from '../../services/audit.service.js';
import { adminDecision, reorderWaitingQueue } from '../../services/booking/admin-actions.js';
import { createNotification } from '../../services/notification.service.js';
import {
  adminManualAvailability,
  appointmentAvailability,
} from '../../services/booking/availability.js';
import { createBooking } from '../../services/booking/requests.js';
import { expirePending } from '../../services/booking/reservations.js';
import { verifyQrPayload } from '../../services/qr.service.js';
import { computeWaitingPredictions } from '../../services/operations/waiting-prediction.service.js';
import {
  executePatientCaseDeletion,
  previewPatientCaseDeletion,
  type PatientCaseTarget,
} from '../../services/patients/patient-file.service.js';
import {
  buildActiveSubscriptionMapForAppointments,
  findActiveSubscriptionForPatient,
  revertSubscriptionOnAppointmentDelete,
} from '../../services/patients/subscription-sync.service.js';

export async function enrichAppointmentsWithLastVisits(
  appointments: Array<any>,
): Promise<Array<any>> {
  if (!appointments || appointments.length === 0) return appointments;

  // Use every registration on each relevant day so filtering and pagination keep case numbers.
  const dates = [...new Set(appointments.map((appointment) => appointment.date as string))];
  const dailyRegistrations = await Appointment.find({ date: { $in: dates } })
    .select('date reference')
    .sort({ date: 1, createdAt: 1, _id: 1 })
    .lean();
  const caseNumbers = new Map<string, number>();
  const countersByDate = new Map<string, number>();
  for (const { date, reference } of dailyRegistrations) {
    const next = (countersByDate.get(date) ?? 0) + 1;
    caseNumbers.set(reference, next);
    countersByDate.set(date, next);
  }

  const todayStr = cairoTodayIso();

  // Collect phones, names, and userIds
  const allPhones: string[] = [];
  const allNames: string[] = [];
  const allUserIds: string[] = [];

  for (const a of appointments) {
    if (a.phone) allPhones.push(...extractPhoneVariants(a.phone));
    if (a.whatsapp) allPhones.push(...extractPhoneVariants(a.whatsapp));
    if (a.name && typeof a.name === 'string' && a.name.trim().length >= 3) {
      allNames.push(a.name.trim());
    }
    if (a.userId && mongoose.Types.ObjectId.isValid(a.userId)) {
      allUserIds.push(String(a.userId));
    }
  }

  // Pre-fetch matching Users to identify registered patients
  const users = await User.find({
    role: 'patient',
    $or: [
      ...(allUserIds.length > 0 ? [{ _id: { $in: allUserIds } }] : []),
      ...(allPhones.length > 0 ? [{ phone: { $in: allPhones } }] : []),
      ...(allNames.length > 0 ? [{ name: { $in: allNames } }] : []),
    ],
  })
    .select('_id name phone fileNumber creditBalance')
    .lean();

  const userById = new Map<string, any>();
  const userByPhone = new Map<string, any>();
  const userByName = new Map<string, any>();

  for (const u of users) {
    userById.set(String(u._id), u);
    for (const pv of extractPhoneVariants(u.phone)) {
      userByPhone.set(pv, u);
    }
    if (u.name) userByName.set(u.name.trim(), u);
  }

  // Pre-fetch all past confirmed or completed visits in clinic + active subscriptions + patient credits
  const [pastVisits, activeSubMap, creditDocs] = await Promise.all([
    Appointment.find({
      status: { $in: ['confirmed', 'completed'] },
    })
      .select('userId phone whatsapp name reference date time serviceId serviceTitle status price')
      .sort({ date: -1, time: -1 })
      .lean(),
    buildActiveSubscriptionMapForAppointments(appointments),
    allPhones.length > 0 || allUserIds.length > 0
      ? PatientCredit.find({
          $or: [
            ...(allPhones.length > 0 ? [{ phoneKey: { $in: allPhones } }] : []),
            ...(allUserIds.length > 0 ? [{ userId: { $in: allUserIds } }] : []),
          ],
        })
          .select('phoneKey userId balance')
          .lean()
      : Promise.resolve([]),
  ]);

  const creditByPhone = new Map<string, number>();
  const creditByUserId = new Map<string, number>();
  for (const cd of creditDocs) {
    if (cd.phoneKey) creditByPhone.set(cd.phoneKey, cd.balance || 0);
    if (cd.userId) creditByUserId.set(String(cd.userId), cd.balance || 0);
  }

  return appointments.map((appointment) => {
    const a = {
      ...appointment,
      dailyCaseNumber: caseNumbers.get(appointment.reference),
    };
    const activeSubscription = activeSubMap.get(a.reference) || null;
    const aPhones = new Set<string>();
    for (const pv of extractPhoneVariants(a.phone)) aPhones.add(pv);
    for (const pv of extractPhoneVariants(a.whatsapp)) aPhones.add(pv);

    // Identify registered user
    const matchedUser =
      (a.userId ? userById.get(String(a.userId)) : null) ||
      Array.from(aPhones)
        .map((p) => userByPhone.get(p))
        .find(Boolean) ||
      (a.name ? userByName.get(a.name.trim()) : null) ||
      null;

    const matchedUserId = matchedUser
      ? String(matchedUser._id)
      : a.userId
        ? String(a.userId)
        : null;
    const fileNumber = matchedUser?.fileNumber || a.fileNumber;
    const resolvedCreditBalance =
      (matchedUserId ? creditByUserId.get(matchedUserId) : undefined) ??
      Array.from(aPhones)
        .map((p) => creditByPhone.get(p))
        .find((v) => typeof v === 'number') ??
      (typeof matchedUser?.creditBalance === 'number' ? matchedUser.creditBalance : 0);

    // Filter past visits belonging to this patient
    const patientVisits = pastVisits.filter((v) => {
      if (a.reference && v.reference && v.reference === a.reference) return false;
      if (matchedUserId && v.userId && String(v.userId) === matchedUserId) return true;
      if (v.phone && aPhones.has(v.phone)) return true;
      if (v.whatsapp && aPhones.has(v.whatsapp)) return true;
      if (a.name && v.name && a.name.trim().length >= 3 && v.name.trim() === a.name.trim())
        return true;
      return false;
    });

    // History list sorted newest to oldest
    const history = patientVisits.map((v) => {
      const diff = diffIsoDays(todayStr, v.date);
      return {
        reference: v.reference,
        date: v.date,
        time: v.time,
        serviceId: v.serviceId,
        serviceTitle: v.serviceTitle,
        status: v.status,
        price: v.price ?? null,
        daysAgo: diff,
        humanRelative: calculateRelativeArabic(diff),
      };
    });

    if (history.length === 0) {
      if (matchedUser || a.userId || fileNumber) {
        return {
          ...a,
          fileNumber,
          patientCreditBalance: resolvedCreditBalance,
          lastVisit: {
            hasPreviousVisit: false,
            isRegisteredPatient: true,
            fileNumber,
            isConsultationValid: true,
            daysRemaining: 30,
            statusBadge: 'registered' as const,
            humanLabel: fileNumber
              ? `ملف #${fileNumber} • متاح الكشف والإعادة`
              : 'مريض مسجل • متاح الكشف والإعادة',
            history: [],
            activeSubscription,
          },
        };
      }

      return {
        ...a,
        patientCreditBalance: resolvedCreditBalance,
        lastVisit: {
          hasPreviousVisit: false,
          isRegisteredPatient: false,
          isConsultationValid: true,
          daysRemaining: 30,
          statusBadge: 'new' as const,
          humanLabel: 'أول تسجيل بالنظام • متاح الكشف والإعادة',
          history: [],
          activeSubscription,
        },
      };
    }

    const evaluated = evaluateConsultationEligibility(history, todayStr);
    const latest = evaluated.latestAny!;
    const primaryRef = evaluated.latestPrimary || latest;

    const humanLabel = evaluated.isConsultationValid
      ? `آخر زيارة: ${evaluated.humanLabel} • استشارة سارية`
      : `آخر زيارة: ${evaluated.humanLabel} • انتهت الاستشارة`;

    return {
      ...a,
      fileNumber,
      patientCreditBalance: resolvedCreditBalance,
      lastVisit: {
        hasPreviousVisit: true,
        isRegisteredPatient: Boolean(matchedUser || a.userId || fileNumber),
        fileNumber,
        lastDate: primaryRef.date,
        daysAgo: evaluated.daysAgo,
        serviceId: primaryRef.serviceId,
        serviceTitle: primaryRef.serviceTitle,
        isConsultationValid: evaluated.isConsultationValid,
        daysRemaining: evaluated.daysRemaining,
        statusBadge: evaluated.isConsultationValid ? ('valid' as const) : ('expired' as const),
        humanLabel,
        history,
        activeSubscription,
      },
    };
  });
}

export const router = Router();
router.get('/appointments', async (req, res) => {
  await expirePending();
  const q = z
    .object({ date: dateSchema.optional(), status: z.enum(statuses).optional() })
    .parse(req.query);
  const rows = await Appointment.find(q)
    .select('+phone +whatsapp')
    .sort({ date: 1, time: 1 })
    .limit(200)
    .lean();

  const userIds = rows.map((r) => r.userId).filter(Boolean);
  const users =
    userIds.length > 0
      ? await User.find({ _id: { $in: userIds } })
          .select('_id name fileNumber age')
          .lean()
      : [];
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const rawAppointments = rows.map((r) => {
    const u = r.userId ? userMap.get(String(r.userId)) : null;
    return {
      ...publicAppointment(r),
      name: u?.name || r.name,
      fileNumber: u?.fileNumber,
      age: r.age ?? (u as any)?.age ?? null,
      phone: r.phone,
      whatsapp: r.whatsapp,
      userId: r.userId ? String(r.userId) : null,
    };
  });

  const enriched = await enrichAppointmentsWithLastVisits(rawAppointments);

  let predictionsMap: Map<string, any> | null = null;
  if (q.date) {
    try {
      predictionsMap = await computeWaitingPredictions(q.date);
    } catch {}
  }

  const finalAppointments = predictionsMap
    ? enriched.map((a) => ({
        ...a,
        waitingPrediction: predictionsMap!.get(a.reference) || undefined,
      }))
    : enriched;

  res.json({ appointments: finalAppointments });
});

router.post('/appointments/verify-qr', async (req, res) => {
  const { qrData } = z
    .object({ qrData: z.string().trim().min(1, 'كود الـ QR مطلوب.') })
    .parse(req.body);
  const verifyResult = verifyQrPayload(qrData);

  if (!verifyResult.valid || !verifyResult.reference) {
    throw new ApiError(400, 'INVALID_QR', verifyResult.error || 'رمز QR غير صالح.');
  }

  const appt = await Appointment.findOne({ reference: verifyResult.reference.toUpperCase() })
    .select('+phone +whatsapp')
    .lean();

  if (!appt) {
    throw new ApiError(
      404,
      'NOT_FOUND',
      'لم يتم العثور على أي حجز مسجل يطابق هذا الرمز في النظام.',
    );
  }

  // Strict workflow: A pending (unconfirmed) booking cannot be used to check in or enter the patient profile!
  if (appt.status === 'pending') {
    throw new ApiError(
      400,
      'APPOINTMENT_PENDING',
      `طلب الحجز #${appt.reference} ما زال معلقاً وبانتظار الموافقة! لا يمكن الدخول إلى الملف الطبي بناءً على حجز غير معتمد. يرجى مراجعة واعتماد الطلب أولاً من جدول المواعيد.`,
    );
  }

  if (['cancelled', 'rejected', 'expired'].includes(appt.status)) {
    throw new ApiError(
      400,
      'APPOINTMENT_INVALID',
      `لا يمكن استخدام هذا الرمز: حالة الحجز غير صالحة للدخول (${statusLabels[appt.status] || appt.status}).`,
    );
  }

  // Audit logging as required
  if (verifyResult.isLegacy) {
    await audit(req.authUser?._id, 'qr.legacy_scan', appt.reference);
  } else {
    await audit(req.authUser?._id, 'qr.scan', appt.reference);
  }

  res.json({
    valid: true,
    isLegacy: Boolean(verifyResult.isLegacy),
    reference: appt.reference,
    appointmentId: String(appt._id),
    name: appt.name,
    phone: appt.phone,
    userId: appt.userId ? String(appt.userId) : null,
    targetUrl: `/admin/patients/${encodeURIComponent(appt.reference)}`,
  });
});

router.post('/appointments/reorder-queue', async (req, res) => {
  const { orderedReferences } = z
    .object({
      orderedReferences: z.array(z.string().trim().min(1)).min(1).max(200),
    })
    .parse(req.body);
  const result = await reorderWaitingQueue(orderedReferences);
  await audit(req.authUser?._id, 'appointment.reorder_queue', orderedReferences.join(','));
  res.json(result);
});

router.post('/appointments/:reference/decision', async (req, res) => {
  const d = z
    .object({
      action: z.enum([
        'approve',
        'reject',
        'cancel',
        'complete',
        'no_show',
        'reschedule',
        'decline_change',
        'update_price',
        'change_service',
        'check_in',
        'undo_check_in',
        'start_session',
        'undo_start_session',
        'skip_queue',
        'long_visit',
        'single_visit',
      ]),
      reason: z.string().trim().max(250).optional(),
      date: dateSchema.optional(),
      time: timeSchema.optional(),
      price: z.number().min(0).max(100000).nullable().optional(),
      serviceId: z.string().trim().min(1).max(80).optional(),
      skipSteps: z.number().int().min(1).max(999).optional(),
      useSubscriptionId: z.string().trim().max(64).optional(),
      creditUsed: z.number().min(0).max(100000).optional(),
      creditAdded: z.number().min(0).max(100000).optional(),
    })
    .strict()
    .parse(req.body);
  if (['reject', 'decline_change'].includes(d.action) && !d.reason)
    throw new ApiError(400, 'REASON_REQUIRED', 'أضيفي سبب الرفض.');
  if (d.action === 'change_service' && !d.serviceId)
    throw new ApiError(400, 'SERVICE_REQUIRED', 'يرجى اختيار نوع الزيارة الجديد.');
  const result = await adminDecision(
    String(req.params.reference),
    d.action,
    d.reason,
    d.date,
    d.time,
    d.price,
    d.skipSteps,
    d.useSubscriptionId,
    d.serviceId,
    {
      creditUsed: d.creditUsed,
      creditAdded: d.creditAdded,
      actorName: req.authUser?.name || '',
    },
  );
  await Audit.create({
    actorId: req.authUser?._id,
    action: 'appointment.' + d.action,
    target: String(req.params.reference),
  });

  // Automatically notify patient of appointment status updates
  try {
    const rawAppt = await Appointment.findOne({ reference: String(req.params.reference) })
      .select('+phone userId date time service')
      .lean();
    if (rawAppt && (rawAppt.userId || rawAppt.phone)) {
      let notifTitle = '';
      let notifBody = '';
      if (d.action === 'approve') {
        notifTitle = 'تم تأكيد موعدك بنجاح! 📅';
        notifBody =
          'تم تأكيد حجز موعدك بتاريخ ' +
          rawAppt.date +
          ' الساعة ' +
          rawAppt.time +
          '. يسعدنا استقبالك في مركز المستقبل.';
      } else if (d.action === 'reschedule') {
        notifTitle = 'تعديل موعد الحجز 🕒';
        notifBody = 'تم تعديل موعدك إلى تاريخ ' + rawAppt.date + ' الساعة ' + rawAppt.time + '.';
      } else if (d.action === 'cancel' || d.action === 'reject') {
        notifTitle = 'تحديث بشأن الموعد ⚠️';
        notifBody = d.reason
          ? 'تم إلغاء الموعد. السبب: ' + d.reason
          : 'تم إلغاء حجز موعدك لدى مركز المستقبل.';
      } else if (d.action === 'complete') {
        notifTitle = 'زيارتك لمركز المستقبل ✨';
        notifBody = 'سعدنا بزيارتك اليوم لمركز المستقبل للتغذية. نتمنى لكِ دوام الصحة والعافية!';
      }

      if (notifTitle) {
        await createNotification({
          userId: rawAppt.userId ? String(rawAppt.userId) : undefined,
          patientPhone: rawAppt.phone || undefined,
          type: 'appointment',
          title: notifTitle,
          body: notifBody,
          link: '/account?tab=appointments',
        });
      }
    }
  } catch (err) {
    console.error('[Notification] Failed to create appointment notification:', err);
  }
  res.json(result);
});

router.delete('/appointments/:reference', async (req, res) => {
  const reference = String(req.params.reference || '').trim();
  if (!reference) throw new ApiError(400, 'INVALID_REFERENCE', 'رقم الموعد غير صالح.');

  const deletedInfo = { reference: '', name: '', date: '' };
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const appointment = await Appointment.findOne({ reference }).session(session).lean();
      if (!appointment) throw new ApiError(404, 'NOT_FOUND', 'الموعد غير موجود.');

      await Clinic.updateOne({ key: 'main' }, { $inc: { revision: 1 } }, { session });
      await revertSubscriptionOnAppointmentDelete(appointment, session);
      await Reservation.deleteMany({ appointmentId: appointment._id }, { session });
      await Appointment.deleteOne({ _id: appointment._id }, { session });

      deletedInfo.reference = appointment.reference;
      deletedInfo.name = appointment.name;
      deletedInfo.date = appointment.date;
    });
  } finally {
    await session.endSession();
  }

  if (!deletedInfo.reference) throw new ApiError(404, 'NOT_FOUND', 'الموعد غير موجود.');
  await audit(
    req.authUser?._id,
    'appointment.delete',
    `${deletedInfo.reference}:${deletedInfo.name}:${deletedInfo.date}`,
  );
  res.json({ ok: true, reference: deletedInfo.reference });
});

async function resolveAppointmentCaseTarget(reference: string): Promise<PatientCaseTarget> {
  const appt = await Appointment.findOne({ reference }).select('+phone +whatsapp').lean();
  if (!appt) throw new ApiError(404, 'NOT_FOUND', 'الموعد أو الحالة غير موجودة.');

  const phoneCandidates = [
    ...extractPhoneVariants(appt.phone),
    ...extractPhoneVariants(appt.whatsapp),
  ];

  let user = appt.userId
    ? await User.findOne({ _id: appt.userId, role: 'patient' }).lean()
    : null;
  if (!user && phoneCandidates.length > 0) {
    user = await User.findOne({ phone: { $in: phoneCandidates }, role: 'patient' }).lean();
  }

  return {
    user,
    name: user?.name || appt.name,
    phone: user?.phone || appt.phone || appt.whatsapp || '',
    extraPhones: [appt.phone, appt.whatsapp].filter(Boolean) as string[],
    fallbackAppointmentId: appt._id,
  };
}

router.get('/appointments/:reference/case-delete-preview', async (req, res) => {
  const reference = String(req.params.reference || '').trim();
  if (!reference) throw new ApiError(400, 'INVALID_REFERENCE', 'رقم الموعد غير صالح.');
  const target = await resolveAppointmentCaseTarget(reference);
  res.json(await previewPatientCaseDeletion(target));
});

router.delete('/appointments/:reference/case', async (req, res) => {
  const reference = String(req.params.reference || '').trim();
  if (!reference) throw new ApiError(400, 'INVALID_REFERENCE', 'رقم الموعد غير صالح.');
  const target = await resolveAppointmentCaseTarget(reference);
  const deleted = await executePatientCaseDeletion(target);
  await audit(
    req.authUser?._id,
    'patient_case.delete',
    `${reference}:${target.name}:${target.phone}`,
  );
  res.json({ ok: true, deleted });
});

router.get('/reservations', async (_req, res) =>
  res.json({ active: await Reservation.countDocuments() }),
);
router.get('/overview', async (req, res) => {
  await expirePending();
  const cairoNow = DateTime.now().setZone('Africa/Cairo');
  const today = cairoNow.toISODate()!;
  const in5Days = cairoNow.plus({ days: 5 }).toISODate()!;

  const [
    pending,
    confirmedToday,
    changes,
    awaitingOutcome,
    newInterests,
    patients,
    confirmedTotal,
    todayTotal,
    todayAppts,
    allActiveSubs,
    todaySubs,
    todayPaidInbodies,
    todayStandaloneInbodies,
    todayExpenseRows,
    total,
    completedTotal,
  ] = await Promise.all([
    Appointment.countDocuments({ status: 'pending' }),
    Appointment.countDocuments({ status: 'confirmed', date: today }),
    Appointment.countDocuments({
      status: { $in: ['pending', 'confirmed'] },
      reschedule: { $ne: null },
    }),
    Appointment.find({ status: 'confirmed', date: { $lte: today } })
      .select('date time duration')
      .lean()
      .then(
        (rows) =>
          rows.filter(
            (a) => DateTime.fromISO(`${a.date}T${a.time}`, { zone: 'Africa/Cairo' }) <= cairoNow,
          ).length,
      ),
    Interest.countDocuments({ status: 'new' }),
    User.countDocuments({ role: 'patient' }),
    Appointment.countDocuments({ status: 'confirmed' }),
    Appointment.countDocuments({ date: today }),
    Appointment.find({ date: today }).select('status price subscriptionId creditUsed creditAdded').lean(),
    SubscriptionModel.find({ status: 'active' }).lean(),
    SubscriptionModel.find({
      startDate: today,
      status: { $nin: ['pending', 'cancelled'] },
      paymentMode: { $ne: 'per_session' },
    })
      .select('price')
      .lean(),
    InBody.find({ date: today, isPaid: true, feeAmount: { $gt: 0 } })
      .select('feeAmount')
      .lean(),
    InBodyPayment.find({ date: today, amount: { $gt: 0 } })
      .select('amount')
      .lean(),
    Expense.find({ date: today }).select('amount fundingSource').lean(),
    Appointment.countDocuments(),
    Appointment.countDocuments({ status: 'completed' }),
  ]);

  let todayRevenue = 0;
  let todayExpectedRevenue = 0;
  let todaySubscriptionRevenue = 0;
  let todayCompleted = 0;
  let todayConfirmed = 0;
  let todayPending = 0;

  for (const a of todayAppts) {
    if (a.status === 'completed') {
      todayCompleted++;
      if (typeof a.price === 'number') {
        const cash =
          Math.max(0, a.price - (typeof a.creditUsed === 'number' ? a.creditUsed : 0)) +
          (typeof a.creditAdded === 'number' ? a.creditAdded : 0);
        if (a.subscriptionId) todaySubscriptionRevenue += cash;
        else todayRevenue += cash;
      }
    } else if (a.status === 'confirmed') {
      todayConfirmed++;
      if (typeof a.price === 'number') todayExpectedRevenue += a.price;
    } else if (a.status === 'pending') {
      todayPending++;
    }
  }

  let expiringSubscriptionsCount = 0;

  for (const sub of allActiveSubs) {
    const { sessionsTotal, sessionsUsed } = resolveSubscriptionSessions(sub);
    const isExpiringSessions = sessionsTotal - sessionsUsed <= 1;
    const isExpiringDate = Boolean(sub.endDate && sub.endDate <= in5Days);
    if (isExpiringSessions || isExpiringDate) {
      expiringSubscriptionsCount++;
    }
  }

  for (const s of todaySubs) {
    if (typeof s.price === 'number') todaySubscriptionRevenue += s.price;
  }

  const todayInbodyRevenue =
    todayPaidInbodies.reduce(
      (sum, r) => sum + (typeof r.feeAmount === 'number' ? r.feeAmount : 0),
      0,
    ) +
    todayStandaloneInbodies.reduce(
      (sum, r) => sum + (typeof r.amount === 'number' ? r.amount : 0),
      0,
    );

  const totalDailyRevenue = todayRevenue + todaySubscriptionRevenue + todayInbodyRevenue;
  const todayDrawerExpenses = todayExpenseRows
    .filter((item) => item.fundingSource !== 'monthly_budget')
    .reduce((sum, item) => sum + (typeof item.amount === 'number' ? item.amount : 0), 0);
  const todayBudgetExpenses = todayExpenseRows
    .filter((item) => item.fundingSource === 'monthly_budget')
    .reduce((sum, item) => sum + (typeof item.amount === 'number' ? item.amount : 0), 0);
  const todayExpenses = todayDrawerExpenses + todayBudgetExpenses;
  // Daily drawer net never shows negative when empty; only covered drawer expenses reduce it
  const todayNetRevenue = Math.max(0, totalDailyRevenue - todayDrawerExpenses);

  const hideMonthlyBudget = isClinicAdminRole(req.authUser?.role);
  const exposedBudgetExpenses = hideMonthlyBudget ? 0 : todayBudgetExpenses;
  const exposedExpenses = hideMonthlyBudget ? todayDrawerExpenses : todayExpenses;

  res.json({
    pending,
    confirmedToday,
    changes,
    awaitingOutcome,
    newInterests,
    patients,
    confirmedTotal,
    todayTotal,
    todayRevenue,
    todayExpectedRevenue,
    todaySubscriptionRevenue,
    todayInbodyRevenue,
    totalDailyRevenue,
    todayExpenses: exposedExpenses,
    todayDrawerExpenses,
    todayBudgetExpenses: exposedBudgetExpenses,
    todayNetRevenue,
    todayCompleted,
    todayConfirmed,
    todayPending,
    total,
    completedTotal,
    activeSubscriptionsCount: allActiveSubs.length,
    expiringSubscriptionsCount,
  });
});

router.get('/booking-list', async (req, res) => {
  await expirePending();
  const q = z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(200).default(20),
      search: z.string().max(100).default(''),
      date: dateSchema.optional(),
      status: z.enum(statuses).optional(),
      serviceId: z.string().max(60).optional(),
      changes: z.enum(['true']).optional(),
    })
    .parse(req.query);
  const filter: Record<string, unknown> = {};
  if (q.date) filter.date = q.date;
  if (q.status) filter.status = q.status;
  if (q.serviceId) filter.serviceId = q.serviceId;
  if (q.changes) filter.reschedule = { $ne: null };
  if (q.search && q.search.trim()) {
    const trimmed = q.search.trim();
    const pattern = buildArabicPattern(trimmed);
    const rawDigits = trimmed.replace(/\D/g, '');
    const userPhoneCond = rawDigits.length >= 3 ? [{ phone: { $regex: rawDigits } }] : [];
    const fileNum = Number(rawDigits);
    const userFileNumCond =
      !isNaN(fileNum) && rawDigits.length >= 1 && rawDigits.length <= 6
        ? [{ fileNumber: fileNum }]
        : [];

    const matchedUsers = await User.find({
      $or: [{ name: { $regex: pattern, $options: 'i' } }, ...userPhoneCond, ...userFileNumCond],
    })
      .select('_id')
      .lean();
    const matchedUserIds = matchedUsers.map((u) => u._id);

    const apptPhoneCond = rawDigits.length >= 3 ? [{ phone: { $regex: rawDigits } }] : [];

    filter.$or = [
      { reference: { $regex: trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
      { name: { $regex: pattern, $options: 'i' } },
      ...apptPhoneCond,
      ...(matchedUserIds.length > 0 ? [{ userId: { $in: matchedUserIds } }] : []),
    ];

    // Fetch all matching candidates (up to 300) so relevance ranking works across the whole dataset
    const rows = await Appointment.find(filter)
      .select('+phone +whatsapp')
      .sort({ date: -1, time: 1 })
      .limit(300)
      .lean();

    const userIds = rows.map((a) => a.userId).filter(Boolean);
    const users =
      userIds.length > 0
        ? await User.find({ _id: { $in: userIds } })
            .select('_id name fileNumber')
            .lean()
        : [];
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    let mappedAppointments = rows.map((a) => {
      const u = a.userId ? userMap.get(String(a.userId)) : null;
      return {
        ...publicAppointment(a),
        name: u?.name || a.name,
        fileNumber: u?.fileNumber,
        phone: a.phone,
        whatsapp: a.whatsapp,
        userId: a.userId ? String(a.userId) : null,
        createdAt: new Date(a.createdAt).toISOString(),
      };
    });

    mappedAppointments = rankByRelevance(
      mappedAppointments,
      trimmed,
      (a) => a.name,
      (a) => a.phone,
      (a) => a.reference,
      (a) => (a as any).fileNumber,
    );

    const total = mappedAppointments.length;
    const paginated = mappedAppointments.slice((q.page - 1) * q.limit, q.page * q.limit);
    const enriched = await enrichAppointmentsWithLastVisits(paginated);

    return res.json({
      appointments: enriched,
      total,
      page: q.page,
    });
  }

  const [rows, total] = await Promise.all([
    Appointment.find(filter)
      .select('+phone +whatsapp')
      .sort({ date: -1, time: 1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .lean(),
    Appointment.countDocuments(filter),
  ]);

  const userIds = rows.map((a) => a.userId).filter(Boolean);
  const users =
    userIds.length > 0
      ? await User.find({ _id: { $in: userIds } })
          .select('_id name fileNumber')
          .lean()
      : [];
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const mappedAppointments = rows.map((a) => {
    const u = a.userId ? userMap.get(String(a.userId)) : null;
    return {
      ...publicAppointment(a),
      name: u?.name || a.name,
      fileNumber: u?.fileNumber,
      phone: a.phone,
      whatsapp: a.whatsapp,
      userId: a.userId ? String(a.userId) : null,
      createdAt: new Date(a.createdAt).toISOString(),
    };
  });

  const enriched = await enrichAppointmentsWithLastVisits(mappedAppointments);
  res.json({
    appointments: enriched,
    total,
    page: q.page,
  });
});

router.get('/appointments/check-eligibility', async (req, res) => {
  const {
    phone,
    userId,
    name,
    date: targetDateQuery,
  } = z
    .object({
      phone: z.string().optional(),
      userId: z.string().optional(),
      name: z.string().optional(),
      date: dateSchema.optional(),
    })
    .parse(req.query);

  const phoneVariants = extractPhoneVariants(phone);
  const userIdClean = userId?.trim();
  const nameClean = name?.trim();
  const todayStr = cairoTodayIso();
  const evaluationDateStr = targetDateQuery || todayStr;

  const userConds: any[] = [
    ...(userIdClean && mongoose.Types.ObjectId.isValid(userIdClean)
      ? [{ _id: new mongoose.Types.ObjectId(userIdClean) }]
      : []),
    ...(phoneVariants.length > 0 ? [{ phone: { $in: phoneVariants } }] : []),
    ...(nameClean && nameClean.length >= 3 ? [{ name: nameClean }] : []),
  ];

  // Find if registered patient
  const user =
    userConds.length > 0
      ? await User.findOne({ role: 'patient', $or: userConds })
          .select('_id name phone fileNumber')
          .lean()
      : null;

  const matchedUserId = user
    ? String(user._id)
    : userIdClean && mongoose.Types.ObjectId.isValid(userIdClean)
      ? userIdClean
      : undefined;

  // Find past visits
  const queryConds: any[] = [];
  if (matchedUserId) queryConds.push({ userId: new mongoose.Types.ObjectId(matchedUserId) });
  if (phoneVariants.length > 0) {
    queryConds.push({ phone: { $in: phoneVariants } });
    queryConds.push({ whatsapp: { $in: phoneVariants } });
  }
  if (nameClean && nameClean.length >= 3) queryConds.push({ name: nameClean });

  const [pastVisits, activeSubscription] = await Promise.all([
    queryConds.length > 0
      ? Appointment.find({
          $or: queryConds,
          status: { $in: ['confirmed', 'completed'] },
        })
          .select('reference date time serviceId serviceTitle status price')
          .sort({ date: -1, time: -1 })
          .lean()
      : Promise.resolve([]),
    findActiveSubscriptionForPatient({
      userId: matchedUserId,
      phone: user?.phone || phone,
      referenceDate: evaluationDateStr,
    }),
  ]);

  const history = pastVisits.map((v) => {
    const diff = diffIsoDays(todayStr, v.date);
    return {
      reference: v.reference,
      date: v.date,
      time: v.time,
      serviceId: v.serviceId,
      serviceTitle: v.serviceTitle,
      status: v.status,
      price: v.price ?? null,
      daysAgo: diff,
      humanRelative: calculateRelativeArabic(diff),
    };
  });

  if (history.length === 0) {
    if (user || matchedUserId) {
      return res.json({
        hasPreviousVisit: false,
        isRegisteredPatient: true,
        fileNumber: user?.fileNumber,
        isConsultationValid: true,
        daysRemaining: 30,
        suggestedServiceId: 'nutrition',
        humanLabel: user?.fileNumber
          ? `ملف #${user.fileNumber} • أول حجز بالنظام`
          : 'مريض مسجل بالعيادة',
        notice: `المريض مسجل بالمركز${user?.fileNumber ? ` برقم ملف #${user.fileNumber}` : ''} بدون زيارات سابقة مسجلة بالنظام — خيار «كشف» و«إعادة كشف (70 ج.م)» متاحان، وتبدأ مهلة الـ 30 يوماً بعد إتمام الزيارة.`,
        history: [],
        activeSubscription,
      });
    }

    return res.json({
      hasPreviousVisit: false,
      isRegisteredPatient: false,
      isConsultationValid: true,
      daysRemaining: 30,
      suggestedServiceId: activeSubscription ? 'followup' : 'nutrition',
      humanLabel: 'بدون سجل مسبق • الكشف والإعادة متاحان',
      notice:
        'لا توجد زيارات سابقة مسجلة بالنظام لهذا الرقم — يمكنك اختيار «كشف (200 ج.م)» أو «إعادة كشف (70 ج.م)» لمرضى العيادة الحاليين، وتُغلق الإعادة تلقائياً بعد مرور 30 يوماً من الزيارة.',
      history: [],
      activeSubscription,
    });
  }

  const evaluated = evaluateConsultationEligibility(history, evaluationDateStr);
  const primaryRef = evaluated.latestPrimary || evaluated.latestAny!;

  if (evaluated.isConsultationValid) {
    return res.json({
      hasPreviousVisit: true,
      isRegisteredPatient: Boolean(user || matchedUserId),
      fileNumber: user?.fileNumber,
      lastDate: primaryRef.date,
      daysAgo: evaluated.daysAgo,
      serviceId: primaryRef.serviceId,
      serviceTitle: primaryRef.serviceTitle,
      isConsultationValid: true,
      isUpcomingPrimary: evaluated.isUpcomingPrimary,
      daysRemaining: evaluated.daysRemaining,
      suggestedServiceId: 'followup',
      humanLabel: evaluated.humanLabel,
      notice: evaluated.isUpcomingPrimary
        ? `الموعد القادم مسجل بتاريخ ${primaryRef.date} (${evaluated.humanLabel}) — تبدأ مهلة الـ 30 يوماً للمتابعة من يوم الموعد (${primaryRef.date})؛ يمكنك حجز المتابعة من ذلك التاريخ وحتى 30 يوماً.`
        : `استشارة سارية: آخر موعد مسجل كان بتاريخ ${primaryRef.date} (${calculateRelativeArabic(evaluated.daysAgo)})، ومتبقي ${evaluated.daysRemaining} يوماً في فترة السماح. يمكن اختيار «إعادة كشف واستشارة متابعة (70 ج.م)».`,
      history,
      activeSubscription,
    });
  }

  return res.json({
    hasPreviousVisit: true,
    isRegisteredPatient: Boolean(user || matchedUserId),
    fileNumber: user?.fileNumber,
    lastDate: primaryRef.date,
    daysAgo: evaluated.daysAgo,
    serviceId: primaryRef.serviceId,
    serviceTitle: primaryRef.serviceTitle,
    isConsultationValid: Boolean(activeSubscription),
    daysRemaining: 0,
    suggestedServiceId: activeSubscription ? 'followup' : 'nutrition',
    humanLabel: evaluated.humanLabel,
    notice: activeSubscription
      ? activeSubscription.paymentMode === 'per_session' && (activeSubscription.perSessionPrice ?? 0) > 0
        ? `لدى المريض اشتراك نشط (${activeSubscription.programTitle} · متبقي ${activeSubscription.remainingSessions} من ${activeSubscription.sessionsTotal} جلسات) — رسوم الجلسة ضمن الاشتراك ${activeSubscription.perSessionPrice} ج.م.`
        : `لدى المريض اشتراك نشط (${activeSubscription.programTitle} · متبقي ${activeSubscription.remainingSessions} من ${activeSubscription.sessionsTotal} جلسات) — يمكنك حجز الجلسة ضمن الاشتراك مجاناً (0 ج.م).`
      : `انتهت صلاحية المتابعة: آخر موعد مسجل كان بتاريخ ${primaryRef.date} (${calculateRelativeArabic(evaluated.daysAgo)}، أكثر من 30 يوماً). تم قفل «إعادة الكشف» وتحديد «كشف واستشارة بالعيادة (200 ج.م)» تلقائياً.`,
    history,
    activeSubscription,
  });
});

// Confirmed visits whose time has fully passed but whose outcome (attended / no-show)
// was never recorded. Oldest first, so the backlog is cleared in order.
router.get('/appointments/awaiting-outcome', async (_req, res) => {
  const now = DateTime.now().setZone('Africa/Cairo');
  const today = now.toISODate()!;
  const candidates = await Appointment.find({ status: 'confirmed', date: { $lte: today } })
    .select('+phone +whatsapp')
    .sort({ date: 1, time: 1 })
    .lean();
  const rows = candidates.filter((a) => {
    const apptDT = DateTime.fromISO(`${a.date}T${a.time}`, { zone: 'Africa/Cairo' });
    return apptDT <= now;
  });

  const userIds = rows.map((a) => a.userId).filter(Boolean);
  const users =
    userIds.length > 0
      ? await User.find({ _id: { $in: userIds } })
          .select('_id name fileNumber')
          .lean()
      : [];
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  res.json({
    total: rows.length,
    appointments: rows.slice(0, 50).map((a) => {
      const u = a.userId ? userMap.get(String(a.userId)) : null;
      return {
        ...publicAppointment(a),
        name: u?.name || a.name,
        fileNumber: u?.fileNumber,
        phone: a.phone,
        whatsapp: a.whatsapp,
        userId: a.userId ? String(a.userId) : null,
        createdAt: new Date(a.createdAt).toISOString(),
      };
    }),
  });
});

router.get('/appointments/:reference/availability', async (req, res) => {
  const a = await Appointment.findOne({ reference: req.params.reference }).lean();
  if (!a) throw new ApiError(404, 'NOT_FOUND', 'الطلب غير موجود.');
  res.json(await appointmentAvailability(a, dateSchema.parse(req.query.date)));
});

router.get('/manual-availability', async (req, res) => {
  const q = z.object({ serviceId: z.string().min(1).max(60), date: dateSchema }).parse(req.query);
  res.json(await adminManualAvailability(q.serviceId, q.date));
});

router.post('/manual-booking', async (req, res) => {
  const rawBody =
    req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? { ...(req.body as Record<string, unknown>) }
      : {};
  const requestedUserId =
    typeof rawBody.userId === 'string' && rawBody.userId.trim() ? rawBody.userId.trim() : undefined;
  const arrivedNow = Boolean(rawBody.arrivedNow);
  const bypassDailyCapacity = Boolean(rawBody.bypassDailyCapacity);
  const allowOverlap = Boolean(rawBody.allowOverlap);
  const longVisit = Boolean(rawBody.longVisit);
  const queueOnly = Boolean(rawBody.queueOnly);
  const requestedRecordedByName =
    typeof rawBody.recordedByName === 'string'
      ? rawBody.recordedByName.trim().slice(0, 60)
      : '';
  const requestedSubscriptionId =
    typeof rawBody.subscriptionId === 'string' && rawBody.subscriptionId.trim()
      ? rawBody.subscriptionId.trim()
      : undefined;
  const recordedByName = requestedRecordedByName || req.authUser?.name?.trim().slice(0, 60) || '';
  const requestedAge =
    typeof rawBody.age === 'number'
      ? rawBody.age
      : typeof rawBody.age === 'string' && rawBody.age.trim() && !isNaN(Number(rawBody.age))
        ? Number(rawBody.age)
        : undefined;
  const rawPrice = rawBody.price;
  let requestedPrice: number | undefined;
  if (rawPrice !== undefined && rawPrice !== null && String(rawPrice).trim() !== '') {
    const parsedPrice = Number(rawPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 100000) {
      throw new ApiError(400, 'INVALID_PRICE', 'يرجى إدخال مبلغ صحيح بين 0 و 100000 ج.م.');
    }
    requestedPrice = Math.round(parsedPrice);
  }
  delete rawBody.userId;
  delete rawBody.arrivedNow;
  delete rawBody.bypassDailyCapacity;
  delete rawBody.allowOverlap;
  delete rawBody.longVisit;
  delete rawBody.queueOnly;
  delete rawBody.channel;
  delete rawBody.onlineChannelType;
  delete rawBody.age;
  delete rawBody.price;
  delete rawBody.recordedByName;
  delete rawBody.subscriptionId;

  if (queueOnly && (!rawBody.time || typeof rawBody.time !== 'string' || !rawBody.time.trim())) {
    rawBody.time = '21:00';
  }

  const data = bookingSchema.parse(rawBody);
  const key = z.string().uuid().parse(req.get('Idempotency-Key'));

  let matchedUserId: string | undefined;
  if (requestedUserId && mongoose.Types.ObjectId.isValid(requestedUserId)) {
    const existingById = await User.findOne({ _id: requestedUserId, role: 'patient' })
      .select('_id')
      .lean();
    if (existingById) matchedUserId = String(existingById._id);
  }
  if (!matchedUserId) {
    const existingByPhone = await User.findOne({ phone: data.phone, role: 'patient' })
      .select('_id')
      .lean();
    if (existingByPhone) matchedUserId = String(existingByPhone._id);
  }

  const result = await createBooking(data, key, matchedUserId, {
    autoConfirm: true,
    allowOverlap,
    longVisit,
    queueOnly,
    bypassPatientDailyLimit: true,
    bypassDailyCapacity: bypassDailyCapacity || queueOnly,
    checkedInNow: arrivedNow,
    actor: 'admin',
    bookingSource: 'admin',
    recordedByName,
    subscriptionId: requestedSubscriptionId,
    ...(typeof requestedPrice === 'number' ? { customPrice: requestedPrice } : {}),
  });

  if (typeof requestedAge === 'number') {
    await Appointment.updateOne(
      { reference: result.appointment.reference },
      { $set: { age: requestedAge } },
    );
    result.appointment.age = requestedAge;
    if (matchedUserId) {
      await User.updateOne({ _id: matchedUserId, age: null }, { $set: { age: requestedAge } });
    }
  }

  await audit(req.authUser?._id, 'appointment.create', result.appointment.reference);

  try {
    await createNotification({
      userId: matchedUserId,
      patientPhone: data.phone,
      type: 'appointment',
      title: 'تم تأكيد موعدك بنجاح! 📅',
      body: result.appointment.isQueueOnly
        ? `تم تسجيل وتأكيد موعدك على طابور اليوم (دور #${result.appointment.turnNumber ?? ''}) بتاريخ ${data.date}. يسعدنا استقبالك في مركز المستقبل.`
        : `تم تسجيل وتأكيد موعدك بتاريخ ${data.date} الساعة ${data.time}. يسعدنا استقبالك في مركز المستقبل.`,
      link: '/account?tab=appointments',
    });
  } catch (err) {
    console.error('[Notification] Failed to create manual booking notification:', err);
  }

  res.status(201).json(result);
});
