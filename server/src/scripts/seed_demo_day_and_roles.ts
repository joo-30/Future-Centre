import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import { connectDatabase } from '../database/connect.js';
import { Appointment } from '../models/appointment.model.js';
import { Clinic } from '../models/clinic.model.js';
import { DoctorShift } from '../models/doctor-shift.model.js';
import { User } from '../models/user.model.js';
import { passwordHash, recoveryCode } from '../services/auth.service.js';
import { hash } from '../lib/crypto.js';

async function main() {
  await connectDatabase('mongodb://127.0.0.1:27027/future_center?replicaSet=future-center');
  console.log('Connected to Future Center database.');

  const todayStr = DateTime.now().setZone('Africa/Cairo').toISODate()!;
  console.log('Today (Africa/Cairo):', todayStr);

  // 1. Ensure Staff Accounts Exist
  const staffAccounts = [
    {
      name: 'مدير المركز (Admin)',
      phone: '+201000000000',
      password: 'Admin@123456',
      role: 'admin' as const,
    },
    {
      name: 'د. رنا ياسر الشوري (Doctor)',
      phone: '+201011111111',
      password: 'Doctor@123456',
      role: 'doctor' as const,
    },
    {
      name: 'موظفة الاستقبال (Reception)',
      phone: '+201022222222',
      password: 'Reception@123456',
      role: 'receptionist' as const,
    },
  ];

  for (const s of staffAccounts) {
    let user = await User.findOne({ phone: s.phone });
    if (!user) {
      user = await User.create({
        name: s.name,
        phone: s.phone,
        passwordHash: await passwordHash(s.password),
        recoveryHash: hash(recoveryCode()),
        role: s.role,
      });
      console.log(`Created staff account: ${s.name} (${s.phone}) [Role: ${s.role}]`);
    } else {
      user.role = s.role;
      user.passwordHash = await passwordHash(s.password);
      await user.save();
      console.log(`Updated staff account: ${s.name} (${s.phone}) [Role: ${s.role}]`);
    }
  }

  // 2. Ensure Clinic is open today
  const todayDT = DateTime.now().setZone('Africa/Cairo');
  const todayWeekday = todayDT.weekday;
  await Clinic.updateOne(
    { key: 'main' },
    {
      $set: {
        'hours.$[elem].open': true,
        'hours.$[elem].start': '13:00',
        'hours.$[elem].end': '20:00',
      },
    },
    { arrayFilters: [{ 'elem.weekday': todayWeekday }] },
  );
  console.log(`Ensured clinic is OPEN today (weekday ${todayWeekday}) from 13:00 to 20:00.`);

  // 3. Clear previous mock test appointments for today if any (only FC-DEMO-*), keep real ones safe!
  await Appointment.deleteMany({ reference: /^FC-DEMO-/ });
  await DoctorShift.deleteMany({ date: todayStr });
  console.log('Reset demo shift and demo appointments for clean test run.');

  // 4. Seed Simulated Clinic Day with Synthetic Mock Patients (Strictly Non-Real Data)
  const mockAppointments = [
    {
      reference: 'FC-DEMO-00',
      name: 'مريض تجريبي 0 - هبة محمود (كشف مكتمل)',
      phone: '+20100009900',
      whatsapp: '+20100009900',
      serviceId: 'nutrition',
      serviceTitle: 'كشف واستشارة بالعيادة (حضور شخصي)',
      duration: 45,
      price: 200,
      date: todayStr,
      time: '12:30',
      startMinute: 750,
      endMinute: 795,
      status: 'completed' as const,
      arrivedAt: new Date(Date.now() - 90 * 60000),
      sessionStartedAt: new Date(Date.now() - 85 * 60000),
      sessionEndedAt: new Date(Date.now() - 65 * 60000),
      actualDurationMinutes: 20,
      idempotencyHash: 'demo-h0',
      payloadHash: 'demo-p0',
      tokenHash: 'demo-t0',
    },
    {
      reference: 'FC-DEMO-01',
      name: 'مريض تجريبي 1 - سارة كمال (بالصالة الآن)',
      phone: '+20100009901',
      whatsapp: '+20100009901',
      serviceId: 'followup',
      serviceTitle: 'إعادة كشف واستشارة متابعة بالعيادة',
      duration: 30,
      price: 70,
      date: todayStr,
      time: '13:00',
      startMinute: 780,
      endMinute: 810,
      status: 'confirmed' as const,
      arrivedAt: new Date(Date.now() - 15 * 60000), // arrived 15 mins ago
      sessionStartedAt: null,
      sessionEndedAt: null,
      queueOrder: 1,
      idempotencyHash: 'demo-h1',
      payloadHash: 'demo-p1',
      tokenHash: 'demo-t1',
    },
    {
      reference: 'FC-DEMO-02',
      name: 'مريض تجريبي 2 - أحمد فؤاد (التالي بالجدول)',
      phone: '+20100009902',
      whatsapp: '+20100009902',
      serviceId: 'nutrition',
      serviceTitle: 'كشف واستشارة بالعيادة (حضور شخصي)',
      duration: 45,
      price: 200,
      date: todayStr,
      time: '13:45',
      startMinute: 825,
      endMinute: 870,
      status: 'confirmed' as const,
      arrivedAt: null,
      sessionStartedAt: null,
      sessionEndedAt: null,
      idempotencyHash: 'demo-h2',
      payloadHash: 'demo-p2',
      tokenHash: 'demo-t2',
    },
    {
      reference: 'FC-DEMO-03',
      name: 'مريض تجريبي 3 - نادية سامي (متابعة)',
      phone: '+20100009903',
      whatsapp: '+20100009903',
      serviceId: 'followup',
      serviceTitle: 'إعادة كشف واستشارة متابعة بالعيادة',
      duration: 30,
      price: 70,
      date: todayStr,
      time: '14:30',
      startMinute: 870,
      endMinute: 900,
      status: 'confirmed' as const,
      arrivedAt: null,
      sessionStartedAt: null,
      sessionEndedAt: null,
      idempotencyHash: 'demo-h3',
      payloadHash: 'demo-p3',
      tokenHash: 'demo-t3',
    },
    {
      reference: 'FC-DEMO-04',
      name: 'مريض تجريبي 4 - كريم شريف (كشف جديد)',
      phone: '+20100009904',
      whatsapp: '+20100009904',
      serviceId: 'nutrition',
      serviceTitle: 'كشف واستشارة بالعيادة (حضور شخصي)',
      duration: 45,
      price: 200,
      date: todayStr,
      time: '15:15',
      startMinute: 915,
      endMinute: 960,
      status: 'confirmed' as const,
      arrivedAt: null,
      sessionStartedAt: null,
      sessionEndedAt: null,
      idempotencyHash: 'demo-h4',
      payloadHash: 'demo-p4',
      tokenHash: 'demo-t4',
    },
  ];

  await Appointment.insertMany(mockAppointments);
  console.log(`Seeded ${mockAppointments.length} simulated appointments for today.`);

  await mongoose.disconnect();
  console.log('Done! Ready for live testing.');
}

main().catch(console.error);
