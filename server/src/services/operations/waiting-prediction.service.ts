import type { WaitingPrediction } from '@future/shared';
import { DateTime } from 'luxon';
import { Appointment } from '../../models/appointment.model.js';
import { DoctorShift } from '../../models/doctor-shift.model.js';
import { ServiceModel } from '../../models/service.model.js';
import { waitingQueueKey } from '../../presenters/appointment.js';

export function formatCairoClock(ms: number | Date): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      timeZone: 'Africa/Cairo',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export async function computeWaitingPredictions(
  date: string,
  timezone = 'Africa/Cairo',
): Promise<Map<string, WaitingPrediction>> {
  const predictions = new Map<string, WaitingPrediction>();

  const [appointments, shift, services, recentCompleted] = await Promise.all([
    Appointment.find({ date, status: { $in: ['confirmed', 'completed'] } })
      .select(
        'reference serviceId status time duration plannedDurationMinutes arrivedAt sessionStartedAt sessionEndedAt actualDurationMinutes queueOrder turnNumber isQueueOnly',
      )
      .lean(),
    DoctorShift.findOne({ date }).lean(),
    ServiceModel.find({}).select('id duration plannedDurationMinutes').lean(),
    Appointment.find({ status: 'completed', actualDurationMinutes: { $gt: 0 } })
      .sort({ sessionEndedAt: -1 })
      .limit(200)
      .select('serviceId actualDurationMinutes')
      .lean(),
  ]);

  const serviceMap = new Map(services.map((s) => [s.id, s]));
  const samplesByService = new Map<string, number[]>();
  for (const r of recentCompleted) {
    if (typeof r.actualDurationMinutes === 'number' && r.actualDurationMinutes > 0) {
      const list = samplesByService.get(r.serviceId) || [];
      list.push(r.actualDurationMinutes);
      samplesByService.set(r.serviceId, list);
    }
  }

  const avgByService = new Map<string, number>();
  for (const [svcId, vals] of samplesByService.entries()) {
    avgByService.set(svcId, Math.round(vals.reduce((sum, d) => sum + d, 0) / vals.length));
  }

  const expectedDurationFor = (a: {
    serviceId: string;
    plannedDurationMinutes?: number;
    duration?: number;
  }) => {
    const empirical = avgByService.get(a.serviceId);
    if (typeof empirical === 'number' && empirical > 0) return empirical;
    const svc = serviceMap.get(a.serviceId);
    if (svc && typeof svc.plannedDurationMinutes === 'number' && svc.plannedDurationMinutes > 0) {
      return svc.plannedDurationMinutes;
    }
    if (typeof a.plannedDurationMinutes === 'number' && a.plannedDurationMinutes > 0) {
      return a.plannedDurationMinutes;
    }
    return svc?.duration || a.duration || 30;
  };

  const confirmed = appointments.filter((a) => a.status === 'confirmed');
  const nowDT = DateTime.now().setZone(timezone);
  const nowMs = nowDT.toMillis();

  // Today, before the doctor has arrived ("الدكتورة وصلت" not pressed and nobody in a
  // session yet), there is nothing to estimate from: keep everyone on their booked turn,
  // in turn order. Live estimates start the moment the doctor arrives.
  const isToday = date === nowDT.toISODate();
  const anyoneInSession = confirmed.some((a) => a.sessionStartedAt && !a.sessionEndedAt);
  if (isToday && !shift?.startedAt && !anyoneInSession) {
    const queue = confirmed
      .filter((a) => !a.sessionEndedAt)
      .sort((x, y) => waitingQueueKey({ ...x, date }) - waitingQueueKey({ ...y, date }));
    queue.forEach((p, idx) => {
      const scheduled = DateTime.fromISO(`${date}T${p.time}`, { zone: timezone });
      predictions.set(p.reference, {
        reference: p.reference,
        queueOrder: idx + 1,
        queueStage: p.arrivedAt ? 'waiting' : 'booked',
        estimatedStartTime: p.isQueueOnly
          ? p.turnNumber
            ? `طابور اليوم · دور #${p.turnNumber}`
            : 'طابور اليوم'
          : scheduled.isValid
            ? formatCairoClock(scheduled.toMillis())
            : p.time,
        estimatedWaitMinutes: 0,
        expectedDurationMinutes: expectedDurationFor(p),
        note: 'الحساب الفعلي يبدأ أول ما الدكتورة توصل.',
        confidence: 'estimated',
        isDynamicEstimate: true,
        awaitingDoctor: true,
      });
    });
    return predictions;
  }

  // Active in session
  const inSessionPatients = confirmed
    .filter((a) => Boolean(a.sessionStartedAt && !a.sessionEndedAt))
    .sort(
      (x, y) => new Date(y.sessionStartedAt!).getTime() - new Date(x.sessionStartedAt!).getTime(),
    );

  // In lobby waiting
  const waitingPatients = confirmed
    .filter((a) => Boolean(a.arrivedAt && !a.sessionStartedAt))
    .sort((x, y) => waitingQueueKey({ ...x, date }) - waitingQueueKey({ ...y, date }));

  // Booked / Not arrived yet (respect explicit queueOrder deferrals and queue-only turn sequence)
  const notArrivedPatients = confirmed
    .filter((a) => !a.arrivedAt && !a.sessionStartedAt)
    .sort((x, y) => waitingQueueKey({ ...x, date }) - waitingQueueKey({ ...y, date }));

  let cumulativeDelayMinutes = 0;
  const estimateNote = shift?.isPaused
    ? 'الدكتورة في توقف مؤقت حالياً؛ الوقت المتوقع قد يتأخر حتى استئناف الكشف.'
    : 'الوقت المتوقع استرشادي وقد يتأخر إذا طال كشف سابق أو حدث توقف للدكتورة.';

  // If doctor is currently paused, reflect the active pause duration without erasing ongoing delay
  if (shift?.isPaused && shift.currentPauseStartedAt) {
    const elapsedPause = Math.max(
      1,
      Math.floor((nowMs - new Date(shift.currentPauseStartedAt).getTime()) / 60000),
    );
    cumulativeDelayMinutes += Math.max(5, elapsedPause);
  }

  // 1. Current Active Patient
  if (inSessionPatients.length > 0) {
    const active = inSessionPatients[0];
    const startedMs = new Date(active.sessionStartedAt!).getTime();
    const expectedDur = expectedDurationFor(active);
    predictions.set(active.reference, {
      reference: active.reference,
      queueOrder: 1,
      queueStage: 'in_session',
      estimatedStartTime: formatCairoClock(startedMs),
      estimatedWaitMinutes: 0,
      expectedDurationMinutes: expectedDur,
      note: estimateNote,
      confidence: 'high',
      isDynamicEstimate: true,
    });

    const elapsedInSession = Math.max(0, Math.floor((nowMs - startedMs) / 60000));
    const remainingInSession = Math.max(1, expectedDur - elapsedInSession);
    cumulativeDelayMinutes += remainingInSession;
  }

  // 2. Waiting Patients in Lobby
  let orderIndex = inSessionPatients.length + 1;
  for (const p of waitingPatients) {
    const estStartMs = nowMs + cumulativeDelayMinutes * 60000;
    const dur = expectedDurationFor(p);
    predictions.set(p.reference, {
      reference: p.reference,
      queueOrder: orderIndex,
      queueStage: 'waiting',
      estimatedStartTime: formatCairoClock(estStartMs),
      estimatedWaitMinutes: cumulativeDelayMinutes,
      expectedDurationMinutes: dur,
      note: estimateNote,
      confidence: orderIndex <= 3 ? 'high' : 'medium',
      isDynamicEstimate: true,
    });

    cumulativeDelayMinutes += dur;
    orderIndex++;
  }

  // 3. Not Arrived Patients — never predict earlier than booked clock time for fixed turns,
  // while queue-only overflow patients follow the live rolling queue cursor.
  let rollingCursorMs = nowMs + cumulativeDelayMinutes * 60000;
  for (const p of notArrivedPatients) {
    const scheduledDT = DateTime.fromISO(`${date}T${p.time}`, { zone: timezone });
    const scheduledMs = scheduledDT.isValid ? scheduledDT.toMillis() : rollingCursorMs;
    const estStartMs = p.isQueueOnly ? rollingCursorMs : Math.max(scheduledMs, rollingCursorMs);
    const delayWaitMinutes =
      p.isQueueOnly || nowMs >= scheduledMs
        ? Math.max(0, Math.round((estStartMs - nowMs) / 60000))
        : Math.max(0, Math.round((estStartMs - scheduledMs) / 60000));
    const dur = expectedDurationFor(p);

    predictions.set(p.reference, {
      reference: p.reference,
      queueOrder: orderIndex,
      queueStage: 'booked',
      estimatedStartTime: formatCairoClock(estStartMs),
      estimatedWaitMinutes: delayWaitMinutes,
      expectedDurationMinutes: dur,
      note: estimateNote,
      confidence: 'estimated',
      isDynamicEstimate: true,
    });

    rollingCursorMs = estStartMs + dur * 60000;
    orderIndex++;
  }

  return predictions;
}
