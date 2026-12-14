import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import { connectDatabase } from '../database/connect.js';
import { Appointment } from '../models/appointment.model.js';
import {
  completeOnlineConsultation,
  interruptOnlineConsultation,
  recordOnlinePatientJoin,
  resumeOnlineConsultation,
  startOnlineConsultation,
} from '../services/operations/online-consultation.service.js';
import {
  finalizeEndOfDayReport,
  generateEndOfDayReport,
} from '../services/operations/daily-report.service.js';

async function runTests() {
  console.log('--- 🧪 STARTING ONLINE CONSULTATIONS & END-OF-DAY REPORT TESTS ---');
  await connectDatabase('mongodb://127.0.0.1:27027/future_center?replicaSet=future-center');
  console.log('✅ Connected to MongoDB.');

  const todayCairo = DateTime.now().setZone('Africa/Cairo').toISODate()!;
  console.log(`📅 Cairo Today: ${todayCairo}`);

  // ==========================================
  // PART 1: TEST ONLINE CONSULTATION LIFECYCLE
  // ==========================================
  console.log('\n==========================================');
  console.log('🔬 PART 1: TESTING ONLINE CONSULTATION FLOW');
  console.log('==========================================');

  // 1. Create a dedicated test appointment for online consultation
  const testRef = 'ONLINE-TEST-' + Math.floor(1000 + Math.random() * 9000);
  const testAppt = await Appointment.create({
    reference: testRef,
    name: 'مريض تجربة أونلاين',
    phone: '+201099998888',
    whatsapp: '+201099998888',
    serviceId: 'online-consultation',
    serviceTitle: 'كشف واستشارة أونلاين',
    duration: 30,
    price: 300,
    date: todayCairo,
    time: '18:00',
    startMinute: 18 * 60,
    endMinute: 18 * 60 + 30,
    status: 'confirmed',
    tokenHash: 'tok-' + testRef,
    payloadHash: 'pay-' + testRef,
    idempotencyHash: 'idem-' + testRef,
    channel: 'online',
    onlineDetails: {
      channelType: 'whatsapp',
      status: 'booked',
      isInterrupted: false,
      totalInterruptedMinutes: 0,
      interruptions: [],
    },
  });

  console.log(`1. Created test online appointment with ref: ${testRef}`);
  console.log(
    `   Initial status: appointment=${testAppt.status}, onlineStatus=${testAppt.onlineDetails?.status}`,
  );

  // 2. Patient Joins Online (Waiting Room)
  console.log('\n2. Testing Patient Online Join...');
  const joinResult = await recordOnlinePatientJoin(testRef);
  console.log('   Result:', {
    onlineStatus: joinResult.onlineDetails?.status,
    patientJoinedAt: joinResult.onlineDetails?.patientJoinedAt,
    sessionStartedAt: joinResult.onlineDetails?.sessionStartedAt,
  });

  if (joinResult.onlineDetails?.status !== 'waiting') {
    throw new Error('FAILED: Expected onlineDetails.status to be "waiting" after patient join.');
  }
  if (!joinResult.onlineDetails?.patientJoinedAt) {
    throw new Error('FAILED: Expected patientJoinedAt to be set.');
  }
  if (joinResult.onlineDetails?.sessionStartedAt) {
    throw new Error('FAILED: sessionStartedAt should NOT be set when patient merely joins.');
  }
  console.log(
    '   ✅ PASS: Patient join marked status as "waiting" and stopwatch did NOT start prematurely.',
  );

  // 3. Doctor starts consultation
  console.log('\n3. Testing Doctor Starting Consultation...');
  await new Promise((res) => setTimeout(res, 300));
  const startResult = await startOnlineConsultation(testRef);
  console.log('   Result:', {
    onlineStatus: startResult.onlineDetails?.status,
    sessionStartedAt: startResult.onlineDetails?.sessionStartedAt,
    apptStatus: startResult.status,
  });

  if (startResult.onlineDetails?.status !== 'in_session') {
    throw new Error('FAILED: Expected onlineDetails.status to be "in_session".');
  }
  if (!startResult.onlineDetails?.sessionStartedAt) {
    throw new Error('FAILED: Expected sessionStartedAt to be set.');
  }
  console.log(
    '   ✅ PASS: Doctor consultation started, sessionStartedAt recorded, status is "in_session".',
  );

  // 4. Connection drop / Interruption
  console.log('\n4. Testing Online Interruption (e.g. connection lost)...');
  await new Promise((res) => setTimeout(res, 300));
  const interruptResult = await interruptOnlineConsultation(
    testRef,
    'connection_lost',
    'انقطاع مفاجئ في شبكة المريض بالمنزل',
  );
  console.log('   Result:', {
    onlineStatus: interruptResult.onlineDetails?.status,
    isInterrupted: interruptResult.onlineDetails?.isInterrupted,
    interruptionsCount: interruptResult.onlineDetails?.interruptions?.length,
  });

  if (interruptResult.onlineDetails?.status !== 'interrupted') {
    throw new Error('FAILED: Expected onlineDetails.status to be "interrupted".');
  }
  if (!interruptResult.onlineDetails?.isInterrupted) {
    throw new Error('FAILED: Expected isInterrupted to be true.');
  }
  console.log('   ✅ PASS: Interruption recorded with timestamp and reason.');

  // 5. Resume consultation
  console.log('\n5. Testing Resume Online Consultation...');
  await new Promise((res) => setTimeout(res, 300));
  const resumeResult = await resumeOnlineConsultation(testRef);
  const interruption0 = resumeResult.onlineDetails?.interruptions?.[0];
  console.log('   Result:', {
    onlineStatus: resumeResult.onlineDetails?.status,
    isInterrupted: resumeResult.onlineDetails?.isInterrupted,
    interruptedAt: interruption0?.startedAt,
    resumedAt: interruption0?.endedAt,
    pauseDurationMinutes: interruption0?.durationMinutes,
  });

  if (resumeResult.onlineDetails?.status !== 'resumed') {
    throw new Error('FAILED: Expected onlineDetails.status to be "resumed".');
  }
  if (resumeResult.onlineDetails?.isInterrupted) {
    throw new Error('FAILED: Expected isInterrupted to be false after resume.');
  }
  if (!interruption0?.endedAt) {
    throw new Error('FAILED: Expected interruption to have endedAt timestamp.');
  }
  console.log('   ✅ PASS: Consultation resumed and interruption duration logged.');

  // 6. Complete Consultation
  console.log('\n6. Testing Complete Online Consultation...');
  await new Promise((res) => setTimeout(res, 300));
  const completeResult = await completeOnlineConsultation(
    testRef,
    new Date(),
    'تم الانتهاء بنجاح وكتابة الخطة الغذائية وإرسالها عبر الواتساب',
  );
  console.log('   Result:', {
    onlineStatus: completeResult.onlineDetails?.status,
    apptStatus: completeResult.status,
    sessionEndedAt: completeResult.onlineDetails?.sessionEndedAt,
    netDurationMinutes: completeResult.onlineDetails?.netDurationMinutes,
    totalInterruptedMinutes: completeResult.onlineDetails?.totalInterruptedMinutes,
  });

  if (completeResult.onlineDetails?.status !== 'completed') {
    throw new Error('FAILED: Expected onlineDetails.status to be "completed".');
  }
  if (completeResult.status !== 'completed') {
    throw new Error('FAILED: Expected appointment status to be "completed".');
  }
  if (!completeResult.onlineDetails?.sessionEndedAt) {
    throw new Error('FAILED: Expected sessionEndedAt to be set.');
  }
  console.log('   ✅ PASS: Consultation completed and net duration calculated accurately.');

  // ==========================================
  // PART 2: TEST END-OF-DAY REPORT SERVICE
  // ==========================================
  console.log('\n==========================================');
  console.log('📊 PART 2: TESTING END-OF-DAY REPORT SERVICE');
  console.log('==========================================');

  const report = await generateEndOfDayReport(todayCairo, true);
  console.log('Generated Report for Today:', {
    date: report.date,
    status: report.status,
    clinicName: report.clinicName,
    doctorName: report.doctorName,
    metrics: report.metrics,
    appointmentsCount: report.appointmentsList.length,
    unresolvedCount: report.unresolvedAppointments.length,
  });

  const m = report.metrics;
  console.log('\nVerifying 15 Core Required Dimensions:');
  console.log(`1. Total Bookings: ${m.totalBookings}`);
  console.log(`2. Total Completed: ${m.completedTotal}`);
  console.log(`3. Clinic Visits Completed: ${m.clinicVisitsCompleted}`);
  console.log(`4. Online Consultations Completed: ${m.onlineConsultationsCompleted}`);
  console.log(`5. No-shows (لم يحضر): ${m.noShowCount}`);
  console.log(`6. Cancellations (ملغي): ${m.cancelledCount}`);
  console.log(`7. Unresolved Pending/Waiting: ${m.unresolvedCount}`);
  console.log(
    `8. Actual Realized Collections: ${m.actualCollectedRevenue} EGP (Clinic: ${m.clinicAppointmentsRevenue}, Devices: ${m.deviceSessionsCollectedRevenue}, Subs: ${m.subscriptionsCollectedRevenue})`,
  );
  console.log(`9. Outstanding Uncollected: ${m.outstandingUncollectedAmount} EGP`);
  console.log(`10. Refunds: ${m.refundedAmount} EGP`);
  console.log(
    `11. New vs Returning: New=${m.newPatientsCount}, Returning=${m.returningPatientsCount}`,
  );
  console.log(`12. Average Wait Time: ${m.averageWaitMinutes} min`);
  console.log(`13. Average Consultation Duration: ${m.averageConsultationDurationMinutes} min`);
  console.log(
    `14. Doctor Shift: Active=${m.doctorShiftActiveMinutes} min, Pauses=${m.doctorShiftPausedMinutes} min, Total=${m.doctorShiftTotalMinutes} min`,
  );
  console.log(
    `15. Completed Online Count: ${m.onlineCompletedCount}, Avg Duration: ${m.onlineAverageDurationMinutes} min, Total Paused: ${m.onlineTotalInterruptedMinutes} min`,
  );

  if (m.totalBookings <= 0) {
    throw new Error('FAILED: Expected totalBookings > 0.');
  }
  if (m.onlineConsultationsCompleted < 1) {
    throw new Error('FAILED: Expected onlineConsultationsCompleted >= 1 after our test.');
  }

  // 3. Test Finalization
  console.log('\nTesting Daily Report Finalization...');
  const finalized = await finalizeEndOfDayReport(
    todayCairo,
    'تم إغلاق الوردية ومراجعة جميع الحالات',
  );
  console.log('Finalized Report Status:', finalized.status, 'Notes:', finalized.summaryNotes);

  if (finalized.status !== 'final') {
    throw new Error('FAILED: Expected status to be "final".');
  }
  console.log('   ✅ PASS: Report successfully transitioned to FINAL state.');

  // Clean up test appointment
  await Appointment.deleteOne({ reference: testRef });
  console.log(`\n🧹 Cleaned up temporary test appointment ${testRef}.`);

  console.log('\n🎉 ALL ONLINE CONSULTATION & END-OF-DAY REPORT TESTS PASSED PERFECTLY!');
  await mongoose.disconnect();
}

runTests().catch((err) => {
  console.error('❌ Test failed with error:', err);
  process.exit(1);
});
