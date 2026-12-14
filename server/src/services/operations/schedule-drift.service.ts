import type {
  AppointmentDriftAnalysis,
  ClinicOperationalStatus,
  DelayPrimaryCause,
} from '@future/shared';
import { DateTime } from 'luxon';
import { Appointment, type AppointmentRecord } from '../../models/appointment.model.js';
import { Clinic } from '../../models/clinic.model.js';
import { DoctorShift } from '../../models/doctor-shift.model.js';
import { minutes } from '../booking/policy.js';

export function parseMinuteOfDay(isoOrTime: string, timezone = 'Africa/Cairo'): number {
  if (isoOrTime.includes('T') || isoOrTime.includes(':')) {
    if (isoOrTime.length <= 5) {
      return minutes(isoOrTime);
    }
    const dt = DateTime.fromISO(isoOrTime, { zone: timezone });
    return dt.hour * 60 + dt.minute;
  }
  return 0;
}

export async function analyzeAppointmentDrift(
  appointment: AppointmentRecord,
  allDayAppointments: AppointmentRecord[] = [],
  timezone = 'Africa/Cairo',
): Promise<AppointmentDriftAnalysis> {
  const scheduledTime = appointment.time;
  const scheduledMinute = minutes(scheduledTime);

  const shift = await DoctorShift.findOne({ date: appointment.date }).lean();
  const clinic = await Clinic.findOne({ key: 'main' }).lean();

  const apptDateDT = DateTime.fromISO(appointment.date, { zone: timezone });
  const weekdayHours = clinic?.hours?.find((h) => h.weekday === apptDateDT.weekday);
  const clinicOpenMinute = weekdayHours?.open ? minutes(weekdayHours.start) : scheduledMinute;

  let actualStartTime: string | null = null;
  let actualStartMinute = scheduledMinute;

  if (appointment.sessionStartedAt) {
    const startedDT = DateTime.fromJSDate(new Date(appointment.sessionStartedAt), {
      zone: timezone,
    });
    actualStartTime = startedDT.toFormat('HH:mm');
    actualStartMinute = startedDT.hour * 60 + startedDT.minute;
  } else if (appointment.arrivedAt) {
    const arrivedDT = DateTime.fromJSDate(new Date(appointment.arrivedAt), { zone: timezone });
    actualStartMinute = Math.max(scheduledMinute, arrivedDT.hour * 60 + arrivedDT.minute);
  }

  const driftMinutes = actualStartMinute - scheduledMinute;

  // 1. Doctor shift start delay
  let doctorShiftDelayMinutes = 0;
  if (shift?.startedAt) {
    const shiftStartDT = DateTime.fromJSDate(new Date(shift.startedAt), { zone: timezone });
    const shiftStartMinute = shiftStartDT.hour * 60 + shiftStartDT.minute;
    doctorShiftDelayMinutes = Math.max(0, shiftStartMinute - clinicOpenMinute);
  }

  // 2. Patient late arrival
  let patientLateArrivalMinutes = 0;
  if (appointment.arrivedAt) {
    const arrivedDT = DateTime.fromJSDate(new Date(appointment.arrivedAt), { zone: timezone });
    const arrivedMinute = arrivedDT.hour * 60 + arrivedDT.minute;
    patientLateArrivalMinutes = Math.max(0, arrivedMinute - scheduledMinute);
  }

  // 3. Prior consultation overrun
  let priorOverrunMinutes = 0;
  const completedPreceding = allDayAppointments
    .filter(
      (a) =>
        a.reference !== appointment.reference &&
        a.status === 'completed' &&
        a.sessionEndedAt &&
        new Date(a.sessionEndedAt).getTime() <=
          (appointment.sessionStartedAt
            ? new Date(appointment.sessionStartedAt).getTime()
            : Date.now()),
    )
    .sort((x, y) => new Date(y.sessionEndedAt!).getTime() - new Date(x.sessionEndedAt!).getTime());

  if (completedPreceding.length > 0) {
    const lastSession = completedPreceding[0];
    const actualDur = lastSession.actualDurationMinutes || lastSession.duration;
    const scheduledDur = lastSession.plannedDurationMinutes || lastSession.duration || 30;
    priorOverrunMinutes = Math.max(0, actualDur - scheduledDur);
  }

  // 4. Doctor pauses that occurred before this appointment started
  let doctorPauseMinutes = 0;
  if (shift?.pauses && shift.pauses.length > 0) {
    const sessionStartMs = appointment.sessionStartedAt
      ? new Date(appointment.sessionStartedAt).getTime()
      : Date.now();
    for (const p of shift.pauses) {
      if (new Date(p.startedAt).getTime() < sessionStartMs) {
        doctorPauseMinutes += p.durationMinutes || 0;
      }
    }
  }

  // Determine Primary Cause
  let primaryCause: DelayPrimaryCause = 'on_time';
  let explanation = 'الموعد تم في الوقت المحدد بدقة.';

  if (driftMinutes > 3) {
    const candidates = [
      { cause: 'patient_late_arrival' as DelayPrimaryCause, mins: patientLateArrivalMinutes },
      { cause: 'doctor_shift_delay' as DelayPrimaryCause, mins: doctorShiftDelayMinutes },
      { cause: 'prior_consultation_overrun' as DelayPrimaryCause, mins: priorOverrunMinutes },
      { cause: 'doctor_pause' as DelayPrimaryCause, mins: doctorPauseMinutes },
    ];
    candidates.sort((a, b) => b.mins - a.mins);
    const top = candidates[0];

    if (top && top.mins >= 3) {
      primaryCause = top.cause;
    } else {
      primaryCause = 'prior_consultation_overrun';
    }

    const reasons: string[] = [];
    if (patientLateArrivalMinutes >= 3) reasons.push(`تأخر المريض ${patientLateArrivalMinutes} د`);
    if (doctorShiftDelayMinutes >= 3)
      reasons.push(`تأخر بداية الدكتورة ${doctorShiftDelayMinutes} د`);
    if (priorOverrunMinutes >= 3) reasons.push(`طول الكشف السابق ${priorOverrunMinutes} د`);
    if (doctorPauseMinutes >= 3) reasons.push(`توقف مؤقت ${doctorPauseMinutes} د`);

    explanation =
      reasons.length > 0
        ? `تأخر بدء الكشف بمقدار ${driftMinutes} دقيقة (${reasons.join('، ')}).`
        : `تأخر بدء الكشف بمقدار ${driftMinutes} دقيقة.`;
  } else if (driftMinutes < -3) {
    primaryCause = 'ahead_of_schedule';
    explanation = `بدأ الكشف مبكراً عن الموعد المجدول بـ ${Math.abs(driftMinutes)} دقيقة.`;
  }

  return {
    scheduledTime,
    actualStartTime,
    driftMinutes,
    primaryCause,
    breakdown: {
      doctorShiftDelayMinutes,
      patientLateArrivalMinutes,
      priorOverrunMinutes,
      doctorPauseMinutes,
    },
    explanation,
  };
}

export async function getClinicOperationalStatus(
  date: string,
  timezone = 'Africa/Cairo',
): Promise<ClinicOperationalStatus> {
  const clinic = await Clinic.findOne({ key: 'main' }).lean();
  const shift = await DoctorShift.findOne({ date }).lean();
  const appointments = await Appointment.find({ date, status: { $in: ['confirmed', 'completed'] } })
    .sort({ time: 1 })
    .lean();

  const nowDT = DateTime.now().setZone(timezone);
  const currentMinute = nowDT.hour * 60 + nowDT.minute;

  const apptDateDT = DateTime.fromISO(date, { zone: timezone });
  const weekdayHours = clinic?.hours?.find((h) => h.weekday === apptDateDT.weekday);
  void weekdayHours;

  const doctorShiftStarted = Boolean(shift?.startedAt);
  const doctorShiftEnded = Boolean(shift?.endedAt);
  const isPaused = Boolean(shift?.isPaused);

  let activePauseElapsedMinutes: number | undefined;
  if (isPaused && shift?.currentPauseStartedAt) {
    activePauseElapsedMinutes = Math.max(
      0,
      Math.floor((nowDT.toMillis() - new Date(shift.currentPauseStartedAt).getTime()) / 60000),
    );
  }

  const activeInSession = appointments.find((a) => a.sessionStartedAt && !a.sessionEndedAt);

  if (doctorShiftEnded) {
    return {
      status: 'not_started',
      driftMinutes: 0,
      signedDriftMinutes: 0,
      label: 'انتهى عمل اليوم',
      doctorShiftStarted,
      doctorShiftEnded: true,
      isPaused: false,
    };
  }

  if (!doctorShiftStarted && appointments.length === 0) {
    return {
      status: 'not_started',
      driftMinutes: 0,
      signedDriftMinutes: 0,
      label: 'عيادة اليوم لم تبدأ بعد',
      doctorShiftStarted: false,
      doctorShiftEnded: false,
      isPaused: false,
    };
  }

  // Calculate live drift
  let signedDrift = 0;

  if (activeInSession && activeInSession.sessionStartedAt) {
    const sessionStartMinute = parseMinuteOfDay(
      new Date(activeInSession.sessionStartedAt).toISOString(),
      timezone,
    );
    const scheduledApptMinute = minutes(activeInSession.time);
    const startDrift = sessionStartMinute - scheduledApptMinute;
    const elapsedMinutes = Math.max(0, currentMinute - sessionStartMinute);
    const expectedDur = activeInSession.duration || 45;
    const overrunSoFar = Math.max(0, elapsedMinutes - expectedDur);
    signedDrift = startDrift + overrunSoFar;
  } else {
    // If between appointments:
    const waitingPatients = appointments.filter(
      (a) => a.status === 'confirmed' && a.arrivedAt && !a.sessionStartedAt,
    );
    if (waitingPatients.length > 0) {
      const nextDue = waitingPatients[0];
      const scheduledDueMinute = minutes(nextDue.time);
      signedDrift = currentMinute - scheduledDueMinute;
    } else {
      const upcomingNotArrived = appointments.filter(
        (a) => a.status === 'confirmed' && !a.sessionStartedAt,
      );
      if (upcomingNotArrived.length > 0) {
        const nextAppt = upcomingNotArrived[0];
        const nextMinute = minutes(nextAppt.time);
        if (currentMinute > nextMinute) {
          signedDrift = currentMinute - nextMinute;
        }
      }
    }
  }

  // Add active pause if running
  if (isPaused && activePauseElapsedMinutes) {
    signedDrift += activePauseElapsedMinutes;
  }

  let status: 'ahead' | 'delayed' | 'on_schedule' | 'not_started' = 'on_schedule';
  let label = 'العيادة تسير وفق الجدول تماماً 🟢';

  if (signedDrift > 3) {
    status = 'delayed';
    label = `العيادة متأخرة ${signedDrift} دقيقة عن الجدول ⚠️`;
  } else if (signedDrift < -3) {
    status = 'ahead';
    label = `العيادة متقدمة ${Math.abs(signedDrift)} دقيقة عن الجدول ⚡`;
  }

  return {
    status,
    driftMinutes: Math.abs(signedDrift),
    signedDriftMinutes: signedDrift,
    label,
    doctorShiftStarted,
    doctorShiftEnded,
    isPaused,
    activePauseReason: shift?.currentPauseReason || undefined,
    activePauseElapsedMinutes,
    activePatientRef: activeInSession?.reference || null,
  };
}
