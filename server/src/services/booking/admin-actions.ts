import type { AppointmentStatus } from '@future/shared';
import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import { ApiError } from '../../lib/api-error.js';
import { Appointment, type AppointmentRecord } from '../../models/appointment.model.js';
import { Clinic } from '../../models/clinic.model.js';
import { Reservation } from '../../models/reservation.model.js';
import { publicAppointment } from '../../presenters/appointment.js';
import { minutes, slotPolicy } from './policy.js';
import { expirePending, reserve } from './reservations.js';
import { analyzeAppointmentDrift } from '../operations/schedule-drift.service.js';
import { startDoctorShift } from '../operations/doctor-shift.service.js';

export async function adminDecision(
  reference: string,
  action: string,
  reason = '',
  newDate?: string,
  newTime?: string,
  newPrice?: number | null,
) {
  await expirePending();
  let result: AppointmentRecord | undefined;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const clinic = await Clinic.findOneAndUpdate(
        { key: 'main' },
        { $inc: { revision: 1 } },
        { returnDocument: 'after', session },
      ).lean();
      const appointment = await Appointment.findOne({ reference })
        .select('+phone')
        .session(session);
      if (!clinic || !appointment) throw new ApiError(404, 'NOT_FOUND', 'الطلب غير موجود.');
      let message = '';
      let status: AppointmentStatus = appointment.status;
      if (action === 'approve') {
        if (!['pending', 'expired'].includes(appointment.status))
          throw new ApiError(409, 'INVALID_STATE', 'يمكن تأكيد الطلبات الجديدة أو المنتهية فقط.');
        if (
          DateTime.fromISO(`${appointment.date}T${appointment.time}`, { zone: clinic.timezone }) <=
          DateTime.now()
        )
          throw new ApiError(409, 'PAST_APPOINTMENT', 'لا يمكن تأكيد موعد مضى.');
        if (appointment.status === 'expired') {
          await Reservation.deleteMany({ appointmentId: appointment._id }, { session });
          await reserve(
            appointment._id,
            appointment.date,
            appointment.startMinute,
            appointment.endMinute,
            session,
            Math.max(1, Number(clinic.dailyLimit?.slotCapacity) || 1),
          );
        }
        status = 'confirmed';
        message = 'أكد المركز موعدك.';
      } else if (action === 'check_in') {
        if (appointment.status !== 'confirmed')
          throw new ApiError(409, 'INVALID_STATE', 'يجب تأكيد الموعد أولاً قبل تسجيل الوصول.');
        const now = new Date();
        appointment.arrivedAt = appointment.arrivedAt || now;
        message = 'وصل المريض إلى العيادة (في صالة الانتظار).';
      } else if (action === 'undo_check_in') {
        if (appointment.status !== 'confirmed')
          throw new ApiError(409, 'INVALID_STATE', 'هذا الإجراء متاح للمواعيد المؤكدة فقط.');
        if (appointment.sessionStartedAt && !appointment.sessionEndedAt)
          throw new ApiError(409, 'INVALID_STATE', 'المريض داخل غرفة الكشف حالياً.');
        appointment.arrivedAt = null;
        appointment.queueOrder = null;
        message = 'تم التراجع عن تسجيل وصول المريض للصالة.';
      } else if (action === 'start_session') {
        if (appointment.status !== 'confirmed')
          throw new ApiError(409, 'INVALID_STATE', 'يجب تأكيد الموعد أولاً لبدء الكشف.');
        const now = new Date();
        appointment.arrivedAt = appointment.arrivedAt || now;
        appointment.sessionStartedAt = now;
        appointment.sessionEndedAt = null;

        // Auto-start doctor shift if not yet started
        try {
          await startDoctorShift(appointment.date);
        } catch {}

        // Compute Schedule Drift Analysis
        try {
          const allDay = await Appointment.find({
            date: appointment.date,
            _id: { $ne: appointment._id },
          }).lean();
          appointment.driftAnalysis = await analyzeAppointmentDrift(
            appointment,
            allDay,
            clinic.timezone,
          );
        } catch (err) {
          console.error('[Drift Engine] Error computing drift:', err);
        }

        const driftNote = appointment.driftAnalysis?.explanation
          ? ` (${appointment.driftAnalysis.explanation})`
          : '';
        message = `دخل المريض غرفة الكشف وبدأ الكشف.${driftNote}`;
      } else if (action === 'skip_queue') {
        if (appointment.status !== 'confirmed')
          throw new ApiError(409, 'INVALID_STATE', 'هذا الإجراء متاح للمواعيد المؤكدة فقط.');
        appointment.queueOrder = Date.now() + 10000000;
        message = reason
          ? `تم تخطي دور المريض في الطابور. السبب: ${reason}`
          : 'تم تخطي دور المريض في الطابور مؤقتاً لتقديم الحالات الحاضرة.';
      } else if (action === 'undo_start_session') {
        if (appointment.status !== 'confirmed')
          throw new ApiError(409, 'INVALID_STATE', 'هذا الإجراء متاح للمواعيد المؤكدة فقط.');
        if (!appointment.sessionStartedAt || appointment.sessionEndedAt)
          throw new ApiError(409, 'INVALID_STATE', 'المريض ليس داخل غرفة الكشف حالياً.');
        appointment.arrivedAt = appointment.arrivedAt || new Date();
        appointment.sessionStartedAt = null;
        appointment.sessionEndedAt = null;
        message = 'تم إرجاع المريض إلى صالة الانتظار وإيقاف العداد.';
      } else if (action === 'reject') {
        if (!['pending', 'expired'].includes(appointment.status))
          throw new ApiError(409, 'INVALID_STATE', 'لا يمكن رفض الطلب بحالته الحالية.');
        status = 'rejected';
        message = reason || 'تعذر تأكيد الوقت المطلوب. تواصلي مع المركز لاختيار بديل.';
      } else if (action === 'cancel') {
        if (!['pending', 'confirmed'].includes(appointment.status))
          throw new ApiError(409, 'INVALID_STATE', 'هذا الموعد غير نشط.');
        status = 'cancelled';
        appointment.sessionStartedAt = null;
        message = reason || 'ألغى المركز الموعد.';
      } else if (action === 'complete' || action === 'no_show') {
        if (appointment.status !== 'confirmed')
          throw new ApiError(409, 'INVALID_STATE', 'يجب تأكيد الموعد أولًا.');
        const apptDate = DateTime.fromISO(appointment.date, { zone: clinic.timezone }).startOf('day');
        const today = DateTime.now().setZone(clinic.timezone).startOf('day');
        if (apptDate > today)
          throw new ApiError(409, 'VISIT_IN_FUTURE', 'لا يمكن تسجيل نتيجة موعد في تاريخ مستقبلي قبل حلول موعده.');
        const now = new Date();
        status = action === 'complete' ? 'completed' : 'no_show';
        if (action === 'complete') {
          appointment.arrivedAt = appointment.arrivedAt || appointment.sessionStartedAt || now;
          appointment.sessionEndedAt = now;
          if (appointment.sessionStartedAt) {
            appointment.actualDurationMinutes = Math.max(
              1,
              Math.round((now.getTime() - new Date(appointment.sessionStartedAt).getTime()) / 60000),
            );
          }
          if (newPrice !== undefined) {
            appointment.price = newPrice;
          }
        } else {
          appointment.sessionStartedAt = null;
        }
        const durNote =
          action === 'complete' && appointment.actualDurationMinutes
            ? ` (مدة الكشف: ${appointment.actualDurationMinutes} د)`
            : '';
        message =
          action === 'complete'
            ? appointment.price !== null && appointment.price !== undefined
              ? `تم تسجيل الزيارة كمكتملة (تم الحضور)${durNote} - المبلغ المحصل: ${appointment.price} ج.م.`
              : `تم تسجيل الزيارة كمكتملة (تم الحضور)${durNote}.`
            : 'سجل المركز عدم الحضور.';
      } else if (action === 'update_price') {
        if (newPrice !== undefined) {
          appointment.price = newPrice;
        }
        message = `تم تعديل رسوم الكشف إلى: ${appointment.price ?? 0} ج.م.`;
      } else if (action === 'decline_change') {
        if (!['pending', 'confirmed'].includes(appointment.status) || !appointment.reschedule)
          throw new ApiError(409, 'INVALID_STATE', 'لا يوجد طلب تغيير قائم.');
        appointment.reschedule = null;
        appointment.history.push({
          status: appointment.status,
          at: new Date(),
          message: reason || 'تعذر اعتماد تغيير الوقت. موعدك الأصلي ما زال قائمًا.',
          actor: 'admin',
        });
        await appointment.save({ session });
        result = appointment.toObject();
        return;
      } else if (action === 'reschedule') {
        if (!['pending', 'confirmed'].includes(appointment.status))
          throw new ApiError(409, 'INVALID_STATE', 'لا يمكن تغيير موعد غير نشط.');
        const date = newDate || appointment.reschedule?.date;
        const time = newTime || appointment.reschedule?.time;
        const lockedSpan =
          typeof appointment.bookedDurationMinutes === 'number' && appointment.bookedDurationMinutes > 0
            ? appointment.bookedDurationMinutes
            : appointment.duration;
        if (!date || !time || !slotPolicy(clinic, date, time, lockedSpan).ok)
          throw new ApiError(409, 'SLOT_UNAVAILABLE', 'الوقت الجديد غير متاح.');
        await Reservation.deleteMany({ appointmentId: appointment._id }, { session });
        await reserve(
          appointment._id,
          date,
          minutes(time),
          minutes(time) + lockedSpan,
          session,
          Math.max(1, Number(clinic.dailyLimit?.slotCapacity) || 1),
        );
        appointment.date = date;
        appointment.time = time;
        appointment.startMinute = minutes(time);
        appointment.endMinute = appointment.startMinute + lockedSpan;
        status = 'confirmed';
        message = 'اعتمد المركز تغيير موعدك وأكد الوقت الجديد.';
      } else throw new ApiError(400, 'INVALID_ACTION', 'الإجراء غير صحيح.');
      appointment.status = status;
      appointment.holdUntil = null;
      appointment.reschedule = null;
      appointment.history.push({ status, at: new Date(), message, actor: 'admin' });
      await appointment.save({ session });
      if (!['pending', 'confirmed'].includes(status))
        await Reservation.deleteMany({ appointmentId: appointment._id }, { session });
      result = appointment.toObject();
    });
  } catch (e) {
    if ((e as { code?: number }).code === 11000)
      throw new ApiError(
        409,
        'SLOT_UNAVAILABLE',
        'الوقت الجديد حُجز أثناء المراجعة. الموعد الأصلي محفوظ.',
      );
    throw e;
  } finally {
    await session.endSession();
  }
  return publicAppointment(result!);
}

export async function reorderWaitingQueue(orderedReferences: string[]) {
  const uniqueRefs = Array.from(new Set(orderedReferences.filter(Boolean)));
  if (uniqueRefs.length === 0) return { ok: true };

  const rows = await Appointment.find({
    reference: { $in: uniqueRefs },
    status: 'confirmed',
    arrivedAt: { $ne: null },
  })
    .select('reference arrivedAt')
    .lean();

  if (rows.length === 0) return { ok: true };

  const arrivedTimes = rows
    .map((r) => (r.arrivedAt ? new Date(r.arrivedAt).getTime() : Date.now()))
    .filter((t) => Number.isFinite(t));
  const baseMs = arrivedTimes.length > 0 ? Math.min(...arrivedTimes) : Date.now();

  const validSet = new Set(rows.map((r) => r.reference));
  const ops = uniqueRefs
    .filter((ref) => validSet.has(ref))
    .map((ref, idx) => ({
      updateOne: {
        filter: { reference: ref, status: 'confirmed' as const },
        update: { $set: { queueOrder: baseMs + idx * 10 } },
      },
    }));

  if (ops.length > 0) {
    await Appointment.bulkWrite(ops);
  }
  return { ok: true };
}
