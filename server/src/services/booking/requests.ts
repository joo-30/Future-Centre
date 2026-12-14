import { normalizePhone, type BookingData } from '@future/shared';
import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { ApiError } from '../../lib/api-error.js';
import { assertFollowupAllowed } from '../../lib/consultation-eligibility.js';
import { hash } from '../../lib/crypto.js';
import { tokenFor } from '../../lib/tracking-tokens.js';
import { Appointment, type AppointmentRecord } from '../../models/appointment.model.js';
import { Clinic } from '../../models/clinic.model.js';
import { ServiceModel } from '../../models/service.model.js';
import { publicAppointment } from '../../presenters/appointment.js';
import {
  dayTurnGrid,
  isTurnMode,
  minutes,
  resolveBookingPlanning,
  resolveTurnRange,
  slotPolicy,
  timeString,
} from './policy.js';
import { expirePending, reserve } from './reservations.js';

async function generateAppointmentReference(session?: mongoose.ClientSession): Promise<string> {
  // Generate clean, memorable numeric codes (e.g. 3002, 1250, 4820) as requested by clinic patients
  for (let i = 0; i < 15; i++) {
    const num = crypto.randomInt(1001, 9999);
    const ref = String(num);
    const exists = await Appointment.exists({
      $or: [{ reference: ref }, { reference: `FC-${ref}` }],
    }).session(session || null);
    if (!exists) return ref;
  }
  // Fallback to 5-digit number if 4-digit space has collisions
  for (let i = 0; i < 10; i++) {
    const num = crypto.randomInt(10001, 99999);
    const ref = String(num);
    const exists = await Appointment.exists({
      $or: [{ reference: ref }, { reference: `FC-${ref}` }],
    }).session(session || null);
    if (!exists) return ref;
  }
  return String(crypto.randomInt(100000, 999999));
}

export async function createBooking(
  data: BookingData,
  idempotencyKey: string,
  userId?: string,
  options?: {
    bypassPatientDailyLimit?: boolean;
    bypassDailyCapacity?: boolean;
    autoConfirm?: boolean;
    allowOverlap?: boolean;
    checkedInNow?: boolean;
    actor?: string;
    bookingSource?: 'website' | 'admin';
    /** Turn mode: hold two consecutive turns for an expected long visit. */
    longVisit?: boolean;
    /** Dashboard flex-queue entry without tying the patient to a fixed clock slot. */
    queueOnly?: boolean;
  },
) {
  await expirePending();
  const autoConfirm = Boolean(options?.autoConfirm);
  const allowOverlap = Boolean(options?.allowOverlap);
  const checkedInNow = Boolean(options?.checkedInNow);
  const keyHash = hash(idempotencyKey);
  const payloadHash = hash(
    JSON.stringify({
      data,
      userId: userId || null,
      autoConfirm,
      allowOverlap,
      ...(options?.longVisit ? { longVisit: true } : {}),
    }),
  );
  const existing = async () =>
    Appointment.findOne({ idempotencyHash: keyHash })
      .select('+idempotencyHash +payloadHash +phone')
      .lean();
  const replay = (previousAppointment: AppointmentRecord) => {
    if (previousAppointment.payloadHash !== payloadHash)
      throw new ApiError(
        409,
        'IDEMPOTENCY_MISMATCH',
        'تغيّرت بيانات الطلب. أعيدي إرساله مرة واحدة.',
      );
    return {
      appointment: publicAppointment(previousAppointment),
      trackingToken: tokenFor(previousAppointment._id.toString(), keyHash),
      replayed: true,
    };
  };
  const prior = await existing();
  if (prior) return replay(prior);
  const id = new mongoose.Types.ObjectId();
  const token = tokenFor(id.toString(), keyHash);
  let result: AppointmentRecord | undefined;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // This write serializes booking and schedule edits, avoiding a schedule/booking write-skew.
      const clinic = await Clinic.findOneAndUpdate(
        { key: 'main' },
        { $inc: { revision: 1 } },
        { returnDocument: 'after', session },
      ).lean();
      const service = await ServiceModel.findOne({ id: data.serviceId }).session(session).lean();
      if (!clinic || !service || service.active === false)
        throw new ApiError(404, 'SERVICE_NOT_FOUND', 'الخدمة غير متاحة.');
      await assertFollowupAllowed(session, {
        serviceId: data.serviceId,
        date: data.date,
        userId,
        phone: data.phone,
      });
      const already = await Appointment.findOne({ idempotencyHash: keyHash })
        .select('+idempotencyHash +payloadHash +phone')
        .session(session)
        .lean();
      if (already) {
        result = already;
        return;
      }

      // Enforce: Only ONE active appointment per patient per day
      if (!options?.bypassPatientDailyLimit) {
        const patientCriteria: Record<string, unknown>[] = [];
        if (userId) {
          patientCriteria.push({ userId: new mongoose.Types.ObjectId(userId) });
        }
        if (data.phone) {
          const normPhone = normalizePhone(data.phone);
          patientCriteria.push({ phone: normPhone });
          patientCriteria.push({ phone: data.phone });
        }

        if (patientCriteria.length > 0) {
          const existingSameDay = await Appointment.findOne({
            date: data.date,
            status: { $in: ['pending', 'confirmed'] },
            $or: patientCriteria,
          })
            .session(session)
            .select('+phone reference time status date serviceTitle')
            .lean();

          if (existingSameDay) {
            const statusLabel =
              existingSameDay.status === 'confirmed' ? 'مؤكد' : 'قيد المراجعة والاعتماد';
            throw new ApiError(
              409,
              'PATIENT_ALREADY_BOOKED_FOR_DAY',
              `لديك بالفعل حجز مسجل في هذا اليوم (${data.date}) الساعة ${existingSameDay.time} (كود الحجز: ${existingSameDay.reference} - ${statusLabel}). لا يُسمح بنظام العيادة بحجز أكثر من موعد لنفس المريض في اليوم الواحد لإتاحة الفرصة للجميع. يمكنك متابعة أو تعديل موعدك الحالي أو اختيار يوم آخر.`,
            );
          }
        }
      }

      // Enforce: Daily Capacity Limit
      if (clinic.dailyLimit?.enabled && !options?.bypassDailyCapacity) {
        const dObj = DateTime.fromISO(data.date, { zone: clinic.timezone || 'Africa/Cairo' });
        const weekdayKey = String(dObj.weekday);
        const dateLimit =
          clinic.dailyLimit.dateOverrides instanceof Map
            ? clinic.dailyLimit.dateOverrides.get(data.date)
            : clinic.dailyLimit.dateOverrides?.[data.date];
        const weekLimit =
          clinic.dailyLimit.weekdayLimits instanceof Map
            ? clinic.dailyLimit.weekdayLimits.get(weekdayKey)
            : clinic.dailyLimit.weekdayLimits?.[weekdayKey];
        const dayLimit =
          Number(dateLimit) || Number(weekLimit) || clinic.dailyLimit.maxPatients || 20;

        const currentBooked = await Appointment.countDocuments({
          date: data.date,
          status: { $in: ['pending', 'confirmed', 'completed'] },
        }).session(session);

        if (currentBooked >= dayLimit) {
          throw new ApiError(
            409,
            'DAILY_CAPACITY_REACHED',
            clinic.dailyLimit.closedMessage ||
              'عفواً، اكتمل الحد الأقصى للحجوزات لهذا اليوم لضمان أعلى جودة رعاية لكل مريض. يُرجى اختيار موعد في يوم آخر.',
          );
        }
      }

      const planned = resolveBookingPlanning(service, clinic);
      let { plannedDurationMinutes, safetyBufferMinutes, totalBookedMinutes } = planned;
      let start = minutes(data.time);
      let end = start + totalBookedMinutes;
      let slotCapacity = Math.max(1, Number(clinic.dailyLimit?.slotCapacity) || 1);
      const isAdminBooking = options?.actor === 'admin' || options?.bookingSource === 'admin';
      const bookingSource: 'website' | 'admin' =
        options?.bookingSource || (isAdminBooking ? 'admin' : 'website');

      // Turn mode: the booking holds one whole turn (two for a long visit), one patient per turn.
      let turnNumber: number | null = null;
      let turnSpan = 1;
      const isQueueOnly = Boolean(options?.queueOnly && isAdminBooking);

      if (isQueueOnly) {
        const day = DateTime.fromISO(data.date, { zone: clinic.timezone });
        const todayStart = DateTime.now().setZone(clinic.timezone).startOf('day');
        if (!day.isValid || day < todayStart || day > todayStart.plus({ days: 90 })) {
          throw new ApiError(409, 'SLOT_UNAVAILABLE', 'يرجى اختيار تاريخ صحيح خلال 90 يوماً.');
        }
        const { grid } = isTurnMode(clinic)
          ? dayTurnGrid(clinic, data.date, { allowClosedDay: true })
          : { grid: [] };
        const [activeCount, latestTurnDoc] = await Promise.all([
          Appointment.countDocuments({
            date: data.date,
            status: { $in: ['pending', 'confirmed', 'completed'] },
          }).session(session),
          Appointment.findOne({
            date: data.date,
            status: { $in: ['pending', 'confirmed', 'completed'] },
            turnNumber: { $ne: null },
          })
            .sort({ turnNumber: -1 })
            .select('turnNumber')
            .session(session)
            .lean(),
        ]);
        turnNumber = Math.max(grid.length, latestTurnDoc?.turnNumber || 0, activeCount) + 1;
        end = start;
        plannedDurationMinutes = service.duration;
        safetyBufferMinutes = 0;
        totalBookedMinutes = 0;
      } else if (isTurnMode(clinic)) {
        const { grid, pace } = dayTurnGrid(clinic, data.date, { allowClosedDay: isAdminBooking });
        const turn = resolveTurnRange(grid, start, {
          exact: !isAdminBooking,
          longVisit: Boolean(options?.longVisit),
        });
        if (turn) {
          // A walk-in entered at 3:07 keeps 3:07 as its time but holds the whole 3:00 turn.
          turnNumber = turn.turnNumber;
          turnSpan = turn.span;
          start = turn.start;
          end = turn.end;
        } else if (!isAdminBooking) {
          throw new ApiError(
            409,
            'SLOT_UNAVAILABLE',
            'هذا الدور غير متاح. اختاري دورًا من القائمة.',
          );
        } else {
          // Front desk entered an overflow turn or late evening time: hold one turn's length
          // and assign the next sequential turnNumber beyond the configured daily grid.
          const stepLen = Math.max(5, Math.min(30, Math.round(pace / 5) * 5 || totalBookedMinutes));
          end = Math.min(24 * 60 - 5, start + stepLen);
          const [activeCount, latestTurnDoc] = await Promise.all([
            Appointment.countDocuments({
              date: data.date,
              status: { $in: ['pending', 'confirmed', 'completed'] },
            }).session(session),
            Appointment.findOne({
              date: data.date,
              status: { $in: ['pending', 'confirmed', 'completed'] },
              turnNumber: { $ne: null },
            })
              .sort({ turnNumber: -1 })
              .select('turnNumber')
              .session(session)
              .lean(),
          ]);
          turnNumber = Math.max(grid.length, latestTurnDoc?.turnNumber || 0, activeCount) + 1;
        }
        plannedDurationMinutes = Math.max(5, end - start);
        safetyBufferMinutes = 0;
        totalBookedMinutes = plannedDurationMinutes;
        slotCapacity = 1;
      }

      if (isQueueOnly) {
        // Queue-only overflow appointments intentionally carry no fixed clock reservation.
      } else if (allowOverlap && isAdminBooking) {
        const day = DateTime.fromISO(data.date, { zone: clinic.timezone });
        const todayStart = DateTime.now().setZone(clinic.timezone).startOf('day');
        if (!day.isValid || day < todayStart || day > todayStart.plus({ days: 90 })) {
          throw new ApiError(409, 'SLOT_UNAVAILABLE', 'يرجى اختيار تاريخ صحيح خلال 90 يوماً.');
        }
        await reserve(id, data.date, start, end, session, slotCapacity, true);
      } else {
        const allowAfterHoursExtra = Boolean(
          isAdminBooking && isTurnMode(clinic) && options?.bypassDailyCapacity,
        );
        const policy = slotPolicy(
          clinic,
          data.date,
          timeString(start),
          end - start,
          DateTime.now(),
          {
            allowPast: isAdminBooking,
            allowClosedDay: isAdminBooking,
            allowAfterHours: allowAfterHoursExtra,
          },
        );
        if (!policy.ok)
          throw new ApiError(409, 'SLOT_UNAVAILABLE', 'هذا الوقت غير متاح. اختاري وقتًا آخر.');
        await reserve(id, data.date, start, end, session, slotCapacity, false);
      }

      const reference = await generateAppointmentReference(session);
      const initialStatus: AppointmentRecord['status'] = autoConfirm ? 'confirmed' : 'pending';
      const initialHoldUntil = autoConfirm
        ? null
        : DateTime.fromISO(`${data.date}T${data.time}`, { zone: clinic.timezone }).toJSDate();
      const overlapNote = allowOverlap && isAdminBooking ? ' (مع تجاوز تعارض الوقت إدارياً)' : '';
      const initialHistoryMessage = autoConfirm
        ? isQueueOnly
          ? checkedInNow
            ? `تم تسجيل وتأكيد الموعد يدوياً على طابور اليوم (دور #${turnNumber} — بدون ساعة محددة) مع تسجيل الوصول لصالة الانتظار.`
            : `تم تسجيل وتأكيد الموعد يدوياً على طابور اليوم (دور #${turnNumber} — بدون ساعة محددة).`
          : checkedInNow
            ? `تم تسجيل وتأكيد الموعد يدوياً بواسطة المركز مع تسجيل الوصول لصالة الانتظار${overlapNote}.`
            : `تم تسجيل وتأكيد الموعد يدوياً بواسطة المركز${overlapNote}.`
        : 'تم استلام طلب الموعد، بانتظار موافقة المركز.';
      const initialActor = options?.actor || (userId ? 'patient' : 'guest');
      const nowDate = new Date();

      const [createdAppointment] = await Appointment.create(
        [
          {
            _id: id,
            reference,
            userId: userId ? new mongoose.Types.ObjectId(userId) : null,
            idempotencyHash: keyHash,
            payloadHash,
            tokenHash: hash(token),
            serviceId: service.id,
            serviceTitle: service.title,
            duration: service.duration,
            plannedDurationMinutes,
            safetyBufferMinutes,
            bookedDurationMinutes: totalBookedMinutes,
            bookingSource,
            overlapOverridden: Boolean(allowOverlap && isAdminBooking),
            turnNumber,
            turnSpan,
            isQueueOnly,
            channel: 'clinic',
            price: service.price,
            name: data.name,
            phone: data.phone,
            whatsapp: data.whatsapp || data.phone,
            date: data.date,
            time: data.time,
            startMinute: start,
            endMinute: end,
            status: initialStatus,
            holdUntil: initialHoldUntil,
            arrivedAt: checkedInNow ? nowDate : null,
            history: [
              {
                status: initialStatus,
                at: nowDate,
                message: initialHistoryMessage,
                actor: initialActor,
              },
            ],
            reschedule: null,
          },
        ],
        { session },
      );
      result = createdAppointment.toObject();
    });
  } catch (e) {
    const prior = await existing();
    if (prior) return replay(prior);
    if ((e as { code?: number }).code === 11000)
      throw new ApiError(
        409,
        'SLOT_UNAVAILABLE',
        'هذا الوقت أصبح محجوزًا. احتفظنا ببياناتك؛ اختاري وقتًا آخر.',
      );
    throw e;
  } finally {
    await session.endSession();
  }
  if (!result) throw new Error('Booking transaction returned no record');
  return {
    appointment: publicAppointment(result),
    trackingToken: result._id.equals(id) ? token : tokenFor(result._id.toString(), keyHash),
    replayed: !result._id.equals(id),
  };
}

export async function findByToken(token: string) {
  if (!token) throw new ApiError(404, 'NOT_FOUND', 'رابط المتابعة غير صحيح أو لم يعد متاحًا.');
  const trimmed = token.trim();
  const candidates = [
    trimmed,
    trimmed.replace(/\s+/g, '+'),
    trimmed.replace(/\s+/g, '-'),
    trimmed.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  ];

  for (const t of new Set(candidates)) {
    if (t && /^[A-Za-z0-9_-]{43}$/.test(t)) {
      const appointment = await Appointment.findOne({ tokenHash: hash(t) })
        .select('+phone +idempotencyHash')
        .lean();
      if (appointment) return appointment;
    }
    const tokenHash = hash(t);
    const found = await Appointment.findOne({ tokenHash }).select('+phone +idempotencyHash').lean();
    if (found) return found;
  }

  // Resilient fallback: support reference lookup directly (e.g. "6629", "#6629", "FC-6629")
  const cleanRef = trimmed.replace(/^[#\s]+|[#\s]+$/g, '').trim();
  if (cleanRef) {
    const byRef = await Appointment.findOne({
      $or: [{ reference: cleanRef }, { reference: `FC-${cleanRef}` }],
    })
      .select('+phone +idempotencyHash')
      .lean();
    if (byRef) return byRef;
  }

  throw new ApiError(404, 'NOT_FOUND', 'رابط المتابعة غير صحيح أو لم يعد متاحًا.');
}
