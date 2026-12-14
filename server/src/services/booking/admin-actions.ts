import type { AppointmentStatus } from '@future/shared';
import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import { ApiError } from '../../lib/api-error.js';
import { Appointment, type AppointmentRecord } from '../../models/appointment.model.js';
import { Clinic } from '../../models/clinic.model.js';
import { Reservation } from '../../models/reservation.model.js';
import { publicAppointment, waitingQueueKey } from '../../presenters/appointment.js';
import {
  dayTurnGrid,
  isTurnMode,
  minutes,
  resolveTurnRange,
  slotPolicy,
  timeString,
} from './policy.js';
import { expirePending, reserve } from './reservations.js';
import { analyzeAppointmentDrift } from '../operations/schedule-drift.service.js';
import { DoctorShift } from '../../models/doctor-shift.model.js';

export async function adminDecision(
  reference: string,
  action: string,
  reason = '',
  newDate?: string,
  newTime?: string,
  newPrice?: number | null,
  skipSteps?: number,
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
            isTurnMode(clinic) ? 1 : Math.max(1, Number(clinic.dailyLimit?.slotCapacity) || 1),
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
        const shift = await DoctorShift.findOne({ date: appointment.date }).session(session).lean();
        if (shift?.endedAt) {
          throw new ApiError(
            409,
            'SHIFT_ENDED',
            'تم إنهاء عمل اليوم بالفعل — يرجى إعادة فتح اليوم أولاً قبل بدء كشف جديد.',
          );
        }
        if (!shift || (!shift.dayOpenedAt && !shift.startedAt)) {
          throw new ApiError(
            409,
            'DAY_NOT_OPENED',
            'يجب الضغط على «بدء اليوم» أولاً قبل بدء أي كشف.',
          );
        }
        if (!shift.startedAt) {
          throw new ApiError(
            409,
            'DOCTOR_NOT_ARRIVED',
            'يجب تسجيل وصول الدكتورة («الدكتورة وصلت») أولاً قبل بدء الكشف.',
          );
        }
        const now = new Date();
        appointment.arrivedAt = appointment.arrivedAt || now;
        appointment.sessionStartedAt = now;
        appointment.sessionEndedAt = null;
        appointment.queueOrder = null;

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
        const steps = typeof skipSteps === 'number' && skipSteps > 0 ? Math.floor(skipSteps) : 999;
        if (steps < 999) {
          const sameLobbyGroupFilter = appointment.arrivedAt
            ? { arrivedAt: { $ne: null } }
            : { arrivedAt: null };
          const peers = await Appointment.find({
            date: appointment.date,
            status: 'confirmed',
            sessionStartedAt: null,
            ...sameLobbyGroupFilter,
          })
            .select('_id reference date time turnNumber queueOrder')
            .session(session)
            .lean();
          peers.sort((x, y) => waitingQueueKey(x) - waitingQueueKey(y));
          const idx = peers.findIndex((p) => String(p._id) === String(appointment._id));
          if (idx !== -1 && peers.length > 1) {
            const targetIdx = Math.min(peers.length - 1, idx + steps);
            const reordered = [...peers];
            const [moved] = reordered.splice(idx, 1);
            reordered.splice(targetIdx, 0, moved);
            const dayStartMs = DateTime.fromISO(`${appointment.date}T00:00`, {
              zone: clinic.timezone || 'Africa/Cairo',
            }).toMillis();
            const baseOrder = Number.isFinite(dayStartMs) ? dayStartMs + 1000 : Date.now();
            await Appointment.bulkWrite(
              reordered.map((p, i) => ({
                updateOne: {
                  filter: { _id: p._id },
                  update: { $set: { queueOrder: baseOrder + i * 1000 } },
                },
              })),
              { session },
            );
            appointment.queueOrder = baseOrder + targetIdx * 1000;
          } else {
            appointment.queueOrder = waitingQueueKey(appointment) + steps * 1000;
          }
          const stepLabel = steps === 1 ? 'دور واحد' : steps === 2 ? 'دورين' : `${steps} أدوار`;
          message = reason
            ? `تم تأجيل دور المريض (${stepLabel}). السبب: ${reason}`
            : `تم تأجيل دور المريض بمقدار ${stepLabel} في الطابور.`;
        } else {
          const dayEndMs = DateTime.fromISO(appointment.date, {
            zone: clinic.timezone || 'Africa/Cairo',
          })
            .endOf('day')
            .toMillis();
          // Guaranteed to sort after every scheduled time on this date while staying monotonic across skips.
          appointment.queueOrder = dayEndMs + Date.now();
          message = reason
            ? `تم تخطي دور المريض في الطابور. السبب: ${reason}`
            : 'تم تخطي دور المريض في الطابور مؤقتاً لتقديم الحالات الحاضرة.';
        }
      } else if (action === 'undo_start_session') {
        if (appointment.status !== 'confirmed')
          throw new ApiError(409, 'INVALID_STATE', 'هذا الإجراء متاح للمواعيد المؤكدة فقط.');
        if (!appointment.sessionStartedAt || appointment.sessionEndedAt)
          throw new ApiError(409, 'INVALID_STATE', 'المريض ليس داخل غرفة الكشف حالياً.');
        appointment.arrivedAt = appointment.arrivedAt || new Date();
        appointment.sessionStartedAt = null;
        appointment.sessionEndedAt = null;
        message = 'تم إرجاع المريض إلى صالة الانتظار وإيقاف العداد.';
      } else if (action === 'long_visit' || action === 'single_visit') {
        if (!['pending', 'confirmed'].includes(appointment.status))
          throw new ApiError(409, 'INVALID_STATE', 'هذا الإجراء متاح للمواعيد النشطة فقط.');
        if (!isTurnMode(clinic))
          throw new ApiError(
            409,
            'INVALID_STATE',
            'الكشف المطوّل متاح عند تفعيل نظام الأدوار فقط.',
          );
        const { grid } = dayTurnGrid(clinic, appointment.date, { allowClosedDay: true });
        const turn = resolveTurnRange(grid, appointment.startMinute, {
          exact: false,
          longVisit: action === 'long_visit',
        });
        if (!turn) throw new ApiError(409, 'INVALID_STATE', 'هذا الموعد خارج أدوار اليوم.');
        if (action === 'long_visit' && turn.span < 2)
          throw new ApiError(409, 'SLOT_UNAVAILABLE', 'لا يوجد دور بعد هذا الدور في نفس اليوم.');
        await Reservation.deleteMany({ appointmentId: appointment._id }, { session });
        await reserve(
          appointment._id,
          appointment.date,
          turn.start,
          turn.end,
          session,
          1,
          Boolean(appointment.overlapOverridden),
        );
        appointment.startMinute = turn.start;
        appointment.endMinute = turn.end;
        appointment.turnNumber = turn.turnNumber;
        appointment.turnSpan = turn.span;
        appointment.plannedDurationMinutes = turn.end - turn.start;
        appointment.bookedDurationMinutes = turn.end - turn.start;
        appointment.history.push({
          status: appointment.status,
          at: new Date(),
          message:
            action === 'long_visit'
              ? 'تم تسجيل الزيارة ككشف مطوّل (دورين متتاليين).'
              : 'تم إرجاع الزيارة لدور واحد.',
          actor: 'admin',
        });
        await appointment.save({ session });
        result = appointment.toObject();
        return;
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
        const apptDate = DateTime.fromISO(appointment.date, { zone: clinic.timezone }).startOf(
          'day',
        );
        const today = DateTime.now().setZone(clinic.timezone).startOf('day');
        if (apptDate > today)
          throw new ApiError(
            409,
            'VISIT_IN_FUTURE',
            'لا يمكن تسجيل نتيجة موعد في تاريخ مستقبلي قبل حلول موعده.',
          );
        const now = new Date();
        status = action === 'complete' ? 'completed' : 'no_show';
        if (action === 'complete') {
          appointment.arrivedAt = appointment.arrivedAt || appointment.sessionStartedAt || now;
          appointment.sessionEndedAt = now;
          if (appointment.sessionStartedAt) {
            appointment.actualDurationMinutes = Math.max(
              1,
              Math.round(
                (now.getTime() - new Date(appointment.sessionStartedAt).getTime()) / 60000,
              ),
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
        let lockStart = time ? minutes(time) : 0;
        let lockEnd =
          lockStart +
          (typeof appointment.bookedDurationMinutes === 'number' &&
          appointment.bookedDurationMinutes > 0
            ? appointment.bookedDurationMinutes
            : appointment.duration);
        let turnNumber: number | null = null;
        let turnSpan = 1;
        const turnMode = isTurnMode(clinic);
        if (turnMode && date && time) {
          const { grid } = dayTurnGrid(clinic, date, { allowClosedDay: true });
          const turn = resolveTurnRange(grid, minutes(time), {
            exact: false,
            longVisit: (appointment.turnSpan || 1) > 1,
          });
          if (!turn) throw new ApiError(409, 'SLOT_UNAVAILABLE', 'الوقت الجديد خارج أدوار اليوم.');
          lockStart = turn.start;
          lockEnd = turn.end;
          turnNumber = turn.turnNumber;
          turnSpan = turn.span;
        }
        if (
          !date ||
          !time ||
          !slotPolicy(clinic, date, timeString(lockStart), lockEnd - lockStart).ok
        )
          throw new ApiError(409, 'SLOT_UNAVAILABLE', 'الوقت الجديد غير متاح.');
        await Reservation.deleteMany({ appointmentId: appointment._id }, { session });
        await reserve(
          appointment._id,
          date,
          lockStart,
          lockEnd,
          session,
          turnMode ? 1 : Math.max(1, Number(clinic.dailyLimit?.slotCapacity) || 1),
        );
        appointment.date = date;
        appointment.time = turnMode ? timeString(lockStart) : time;
        appointment.startMinute = lockStart;
        appointment.endMinute = lockEnd;
        if (turnMode) {
          appointment.turnNumber = turnNumber;
          appointment.turnSpan = turnSpan;
          appointment.plannedDurationMinutes = lockEnd - lockStart;
          appointment.bookedDurationMinutes = lockEnd - lockStart;
          appointment.safetyBufferMinutes = 0;
        }
        status = 'confirmed';
        message = 'اعتمد المركز تغيير موعدك وأكد الوقت الجديد.';
      } else throw new ApiError(400, 'INVALID_ACTION', 'الإجراء غير صحيح.');
      appointment.status = status;
      appointment.holdUntil = null;
      appointment.reschedule = null;
      appointment.history.push({ status, at: new Date(), message, actor: 'admin' });
      await appointment.save({ session });
      // Turn mode: a completed visit used its turn and still counts toward the day's limit,
      // so its turn stays taken. Cancelled, rejected and no-show visits free it (none of
      // them count toward the limit).
      const keepsTurn = isTurnMode(clinic) && status === 'completed';
      if (!['pending', 'confirmed'].includes(status) && !keepsTurn)
        await Reservation.deleteMany({ appointmentId: appointment._id }, { session });
      result = appointment.toObject();
    });
  } catch (e) {
    if ((e as { code?: number }).code === 11000)
      throw new ApiError(
        409,
        'SLOT_UNAVAILABLE',
        action === 'long_visit'
          ? 'الدور التالي محجوز لمريض آخر، فلا يمكن جعل هذه الزيارة كشفًا مطوّلًا.'
          : 'الوقت الجديد حُجز أثناء المراجعة. الموعد الأصلي محفوظ.',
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
    .select('reference date time')
    .lean();

  if (rows.length === 0) return { ok: true };

  // Same scale as the default order (booked turn time), so patients who arrive after the
  // reorder still slot in by their turn.
  const turnTimes = rows
    .map((r) => waitingQueueKey({ queueOrder: null, date: r.date, time: r.time }))
    .filter((t) => Number.isFinite(t) && t < Number.MAX_SAFE_INTEGER);
  const baseMs = turnTimes.length > 0 ? Math.min(...turnTimes) : Date.now();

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
