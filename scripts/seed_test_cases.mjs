import 'dotenv/config';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { config } from '../server/dist/config.js';
import { Appointment } from '../server/dist/models/appointment.model.js';

const testCases = [
  {
    name: 'يوسف أحمد كمال',
    phone: '01012345601',
    whatsapp: '201012345601',
    time: '13:00',
    startMinute: 780,
    endMinute: 825,
    duration: 45,
    serviceId: 'nutrition',
    serviceTitle: 'كشف واستشارة بالعيادة (حضور شخصي)',
    price: 200,
    status: 'confirmed',
  },
  {
    name: 'نوران إبراهيم السيد',
    phone: '01123456702',
    whatsapp: '201123456702',
    time: '13:45',
    startMinute: 825,
    endMinute: 855,
    duration: 30,
    serviceId: 'followup',
    serviceTitle: 'إعادة كشف واستشارة متابعة بالعيادة',
    price: 70,
    status: 'confirmed',
  },
  {
    name: 'أحمد طارق الشافعي',
    phone: '01234567803',
    whatsapp: '201234567803',
    time: '14:30',
    startMinute: 870,
    endMinute: 915,
    duration: 45,
    serviceId: 'nutrition',
    serviceTitle: 'كشف واستشارة بالعيادة (حضور شخصي)',
    price: 200,
    status: 'confirmed',
  },
  {
    name: 'مريم عبد العزيز المنشاوي',
    phone: '01098765404',
    whatsapp: '201098765404',
    time: '15:15',
    startMinute: 915,
    endMinute: 960,
    duration: 45,
    serviceId: 'pregnant',
    serviceTitle: 'تغذية المرأة ورعاية الحمل بالعيادة',
    price: 250,
    status: 'confirmed',
  },
  {
    name: 'كريم مصطفى الجوهري',
    phone: '01512345605',
    whatsapp: '201512345605',
    time: '16:00',
    startMinute: 960,
    endMinute: 1005,
    duration: 45,
    serviceId: 'nutrition',
    serviceTitle: 'كشف واستشارة بالعيادة (حضور شخصي)',
    price: 200,
    status: 'confirmed',
  },
];

async function main() {
  await mongoose.connect(config.MONGODB_URI);

  // Delete previously seeded test cases if any
  await Appointment.deleteMany({
    name: { $in: testCases.map((c) => c.name) },
  });

  // Also reset existing appointments to completed/expired so testCases form the fresh queue
  for (const t of testCases) {
    const randomHex = crypto.randomBytes(6).toString('hex');
    const ref = `FC-${Math.floor(10000 + Math.random() * 90000)}`;

    await Appointment.create({
      reference: ref,
      date: '2026-11-24',
      time: t.time,
      startMinute: t.startMinute,
      endMinute: t.endMinute,
      duration: t.duration,
      name: t.name,
      phone: t.phone,
      whatsapp: t.whatsapp,
      serviceId: t.serviceId,
      serviceTitle: t.serviceTitle,
      price: t.price,
      status: t.status,
      idempotencyHash: `test-idem-${randomHex}`,
      payloadHash: `test-payload-${randomHex}`,
      tokenHash: `test-token-${randomHex}`,
      history: [
        {
          status: 'confirmed',
          at: new Date(),
          message: 'تم حجز وتأكيد الموعد للتجربة الحية بالعيادة',
          actor: 'admin',
        },
      ],
    });
    console.log(`Created test appointment: ${t.name} (${t.time}) - Ref: ${ref}`);
  }

  console.log('Successfully seeded 5 test cases for today (2026-11-24)!');
  await mongoose.disconnect();
}

main().catch(console.error);
