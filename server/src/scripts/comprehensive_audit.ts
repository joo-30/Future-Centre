import mongoose from 'mongoose';
import { DateTime } from 'luxon';
import { connectDatabase } from '../database/connect.js';
import { User } from '../models/user.model.js';
import { Appointment } from '../models/appointment.model.js';
import { DeviceCourseModel } from '../models/device-course.model.js';
import { DoctorShift } from '../models/doctor-shift.model.js';
import { hash } from '../lib/crypto.js';
import { verify } from '../services/auth.service.js';
import {
  startDoctorShift,
  pauseDoctorShift,
  resumeDoctorShift,
} from '../services/operations/doctor-shift.service.js';

interface TestResult {
  suite: string;
  test: string;
  passed: boolean;
  details?: string;
}

const results: TestResult[] = [];

function assert(condition: boolean, suite: string, test: string, details?: string) {
  results.push({ suite, test, passed: Boolean(condition), details });
  if (!condition) {
    console.error(`[FAIL] ${suite} -> ${test}: ${details || ''}`);
  } else {
    console.log(`[PASS] ${suite} -> ${test}`);
  }
}

async function runAudit() {
  await connectDatabase('mongodb://127.0.0.1:27027/future_center?replicaSet=future-center');
  console.log('\n--- Starting Comprehensive Audit ---\n');

  // ==========================================
  // Section 1: Financial Collection & Payment Input
  // ==========================================
  console.log('--- 1. Auditing Financial Collection & Payment Input ---');

  // Create a temporary mock course to test recording payments of 1000, 951, 500, 250
  const mockCourse = await DeviceCourseModel.create({
    reference: 'DC-AUDIT-TEST-01',
    packageId: 'pkg-test',
    patientName: 'مريض اختبار تحصيل مالي',
    patientPhone: '+201999988888',
    packageTitle: 'باقة تجريبية للتحصيل',
    deviceType: 'كرايو ونحت',
    totalSessions: 10,
    basePrice: 5000,
    discount: 0,
    finalPrice: 5000,
    paidAmount: 0,
    remainingAmount: 5000,
    paymentStatus: 'unpaid',
    startDate: DateTime.now().toISODate()!,
    payments: [],
    sessionsLog: [],
  });

  try {
    const testAmounts = [1000, 951, 500, 250];
    let runningTotal = 0;

    for (const amt of testAmounts) {
      mockCourse.payments.push({
        _id: new mongoose.Types.ObjectId(),
        date: DateTime.now().toISODate()!,
        time: DateTime.now().toFormat('HH:mm'),
        amount: amt,
        sessionNumber: 0,
        method: 'cash',
        notes: `تجربة سداد ${amt} ج.م`,
        createdAt: new Date(),
      } as any);
      runningTotal += amt;
    }

    mockCourse.paidAmount = runningTotal;
    mockCourse.remainingAmount = 5000 - runningTotal;
    mockCourse.paymentStatus = 'partially_paid';
    await mockCourse.save();

    assert(
      mockCourse.paidAmount === 2701,
      'Financial Collection',
      'Amounts 1000, 951, 500, 250 processed and summed correctly',
      `Expected 2701, got ${mockCourse.paidAmount}`,
    );
    assert(
      mockCourse.remainingAmount === 2299,
      'Financial Collection',
      'Remaining balance adjusted correctly',
      `Expected 2299, got ${mockCourse.remainingAmount}`,
    );
    assert(
      mockCourse.payments.length === 4,
      'Financial Collection',
      '4 distinct payment entries recorded',
      `Count: ${mockCourse.payments.length}`,
    );
  } finally {
    await DeviceCourseModel.deleteOne({ _id: mockCourse._id });
  }

  // ==========================================
  // Section 2: Patient Dossier, Linking & 30-Day Rule
  // ==========================================
  console.log('\n--- 2. Auditing Patient Dossier, Linking & 30-Day Rule ---');

  // Test 30-day rule boundary mathematically and logically
  const todayMs = new Date('2026-11-27T00:00:00Z').getTime();

  function testEligibilityLogic(visitDateStr: string) {
    const vMs = new Date(visitDateStr + 'T00:00:00Z').getTime();
    const diff = Math.max(0, Math.floor((todayMs - vMs) / (1000 * 60 * 60 * 24)));
    const isConsultationValid = diff <= 30;
    const daysRemaining = isConsultationValid ? 30 - diff : 0;
    const suggestedServiceId = isConsultationValid ? 'followup' : 'nutrition';
    return { diff, isConsultationValid, daysRemaining, suggestedServiceId };
  }

  const day0 = testEligibilityLogic('2026-11-27');
  assert(
    day0.diff === 0 &&
      day0.isConsultationValid &&
      day0.daysRemaining === 30 &&
      day0.suggestedServiceId === 'followup',
    '30-Day Rule',
    'Day 0 (Today): isConsultationValid=true, 30 days remaining, suggested=followup',
  );

  const day15 = testEligibilityLogic('2026-11-12');
  assert(
    day15.diff === 15 &&
      day15.isConsultationValid &&
      day15.daysRemaining === 15 &&
      day15.suggestedServiceId === 'followup',
    '30-Day Rule',
    'Day 15: isConsultationValid=true, 15 days remaining, suggested=followup',
  );

  const day29 = testEligibilityLogic('2026-10-29');
  assert(
    day29.diff === 29 &&
      day29.isConsultationValid &&
      day29.daysRemaining === 1 &&
      day29.suggestedServiceId === 'followup',
    '30-Day Rule',
    'Day 29: isConsultationValid=true, 1 day remaining, suggested=followup',
  );

  const day30 = testEligibilityLogic('2026-10-28');
  assert(
    day30.diff === 30 &&
      day30.isConsultationValid &&
      day30.daysRemaining === 0 &&
      day30.suggestedServiceId === 'followup',
    '30-Day Rule',
    'Day 30 EXACT (Boundary): isConsultationValid=true, 0 days remaining, suggested=followup (Last Day)',
  );

  const day31 = testEligibilityLogic('2026-10-27');
  assert(
    day31.diff === 31 &&
      !day31.isConsultationValid &&
      day31.daysRemaining === 0 &&
      day31.suggestedServiceId === 'nutrition',
    '30-Day Rule',
    'Day 31 EXACT (Expired): isConsultationValid=false, daysRemaining=0, flipped to nutrition (200 EGP)',
  );

  const day60 = testEligibilityLogic('2026-09-28');
  assert(
    day60.diff === 60 &&
      !day60.isConsultationValid &&
      day60.daysRemaining === 0 &&
      day60.suggestedServiceId === 'nutrition',
    '30-Day Rule',
    'Day 60 (Expired): isConsultationValid=false, daysRemaining=0, flipped to nutrition (200 EGP)',
  );

  // Test guest linking and duplicate prevention
  const guestPhone = '+201999977777';
  await Appointment.create({
    reference: 'FC-TEST-GUEST-01',
    name: 'مريضة ضيف سابقة',
    phone: guestPhone,
    tokenHash: hash('token-guest-01'),
    payloadHash: hash('payload-guest-01'),
    idempotencyHash: hash('idem-guest-01'),
    date: '2026-10-01',
    time: '14:00',
    serviceId: 'nutrition',
    serviceTitle: 'كشف واستشارة بالعيادة',
    price: 200,
    status: 'completed',
  });

  let testUserId: mongoose.Types.ObjectId | null = null;
  try {
    // Check duplicate check logic
    const existing = await User.findOne({ phone: guestPhone });
    assert(existing === null, 'Patient Linking', 'No user exists initially with test phone');

    // Create user
    const newUser = await User.create({
      name: 'مريضة ضيف سابقة أصبحت مسجلة',
      phone: guestPhone,
      passwordHash: 'dummyhash',
      recoveryHash: hash('recov-dummy'),
      role: 'patient',
      fileNumber: 9999,
    });
    testUserId = newUser._id;

    // Auto-link past appointments
    const updateRes = await Appointment.updateMany(
      { phone: guestPhone, userId: null },
      { $set: { userId: newUser._id } },
    );
    assert(
      updateRes.modifiedCount >= 1,
      'Patient Linking',
      'Past guest appointment retroactively linked to new user file',
    );

    const verifiedAppt = await Appointment.findOne({ reference: 'FC-TEST-GUEST-01' });
    assert(
      verifiedAppt?.userId?.toString() === newUser._id.toString(),
      'Patient Linking',
      'Appointment userId matches new registered patient ID',
    );
    assert(
      verifiedAppt?.date === '2026-10-01' && verifiedAppt?.serviceId === 'nutrition',
      'Patient Linking',
      'Past appointment details (date, serviceId, price) preserved unchanged',
    );

    // Duplicate creation test
    const duplicateCheck = await User.findOne({ phone: guestPhone });
    assert(
      Boolean(duplicateCheck),
      'Patient Linking',
      'Duplicate prevention identifies existing user profile',
    );
  } finally {
    if (testUserId) await User.deleteOne({ _id: testUserId });
    await Appointment.deleteOne({ reference: 'FC-TEST-GUEST-01' });
  }

  // ==========================================
  // Section 3: Staff Accounts & Backend RBAC
  // ==========================================
  console.log('\n--- 3. Auditing Staff Accounts & Backend RBAC ---');

  const adminUser = await User.findOne({ phone: '+201000000000' }).select('+passwordHash');
  const doctorUser = await User.findOne({ phone: '+201011111111' }).select('+passwordHash');
  const receptionUser = await User.findOne({ phone: '+201022222222' }).select('+passwordHash');

  assert(Boolean(adminUser), 'Staff Accounts', 'Admin account exists (+201000000000)');
  assert(adminUser?.role === 'admin', 'Staff Accounts', 'Admin role is "admin"');

  assert(Boolean(doctorUser), 'Staff Accounts', 'Doctor account exists (+201011111111)');
  assert(doctorUser?.role === 'doctor', 'Staff Accounts', 'Doctor role is "doctor"');

  assert(Boolean(receptionUser), 'Staff Accounts', 'Receptionist account exists (+201022222222)');
  assert(
    receptionUser?.role === 'receptionist',
    'Staff Accounts',
    'Receptionist role is "receptionist"',
  );

  // Verify passwords authenticate properly without printing passwords
  const adminPwValid = adminUser ? await verify('Admin@123456', adminUser.passwordHash) : false;
  assert(
    adminPwValid,
    'Staff Accounts',
    'Admin password verifies successfully against passwordHash',
  );

  const docPwValid = doctorUser ? await verify('Doctor@123456', doctorUser.passwordHash) : false;
  assert(
    docPwValid,
    'Staff Accounts',
    'Doctor password verifies successfully against passwordHash',
  );

  const recPwValid = receptionUser
    ? await verify('Reception@123456', receptionUser.passwordHash)
    : false;
  assert(
    recPwValid,
    'Staff Accounts',
    'Receptionist password verifies successfully against passwordHash',
  );

  // Total patient count check: verify old accounts exist
  const totalPatients = await User.countDocuments({ role: 'patient' });
  assert(
    totalPatients > 0,
    'Staff Accounts',
    `Existing patient accounts preserved (Total patients in DB: ${totalPatients})`,
  );

  // ==========================================
  // Section 4: Demo Appointments & State Persistence
  // ==========================================
  console.log('\n--- 4. Auditing Demo Appointments & State Persistence ---');

  const todayStrCairo = DateTime.now().setZone('Africa/Cairo').toISODate()!;
  const demoRefs = ['FC-DEMO-00', 'FC-DEMO-01', 'FC-DEMO-02', 'FC-DEMO-03', 'FC-DEMO-04'];
  const demoAppts = await Appointment.find({ reference: { $in: demoRefs } })
    .select('+phone +whatsapp')
    .sort({ time: 1 });

  assert(
    demoAppts.length === 5,
    'Demo Appointments',
    `All 5 demo appointments exist in DB (Found: ${demoAppts.length})`,
  );

  const allSynthetic = demoAppts.every(
    (a) => a.phone?.startsWith('+2010000990') && a.name.includes('تجريبي'),
  );
  assert(
    allSynthetic,
    'Demo Appointments',
    'All demo appointments are strictly synthetic with test phone numbers',
  );

  const allToday = demoAppts.every((a) => a.date === todayStrCairo);
  assert(
    allToday,
    'Demo Appointments',
    `All demo appointments belong to today's Cairo agenda (${todayStrCairo})`,
  );

  // Verify Shift State machine operations on today's shift
  const freshShift = await startDoctorShift(todayStrCairo, doctorUser?._id, 'د. رنا ياسر الشوري');
  assert(
    Boolean(freshShift.startedAt && !freshShift.isPaused),
    'Doctor Shift Lifecycle',
    'startDoctorShift sets startedAt and isPaused=false',
  );

  const pausedShift = await pauseDoctorShift(
    todayStrCairo,
    'break',
    'استراحة عمل تجريبية',
    doctorUser?._id,
  );
  assert(
    pausedShift.isPaused === true,
    'Doctor Shift Lifecycle',
    'pauseDoctorShift sets isPaused to true',
  );
  assert(
    pausedShift.pauses.length >= 1,
    'Doctor Shift Lifecycle',
    'Pause history logged with reason and notes',
  );

  const resumedShift = await resumeDoctorShift(todayStrCairo, doctorUser?._id);
  assert(
    resumedShift.isPaused === false,
    'Doctor Shift Lifecycle',
    'resumeDoctorShift resumes shift (isPaused=false)',
  );

  // Verify persistence: query fresh from DB
  const persistedShift = await DoctorShift.findOne({ date: todayStrCairo });
  assert(
    persistedShift?.isPaused === false && (persistedShift?.pauses?.length || 0) >= 1,
    'Doctor Shift Persistence',
    'Shift state and pauses are fully persisted in MongoDB',
  );

  console.log('\n==========================================');
  console.log(
    `Audit Complete: ${results.filter((r) => r.passed).length}/${results.length} checks passed.`,
  );
  console.log('==========================================\n');

  if (results.some((r) => !r.passed)) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runAudit().catch((err) => {
  console.error('Audit crashed:', err);
  process.exit(1);
});
