import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { connectDatabase } from '../database/connect.js';
import { Appointment } from '../models/appointment.model.js';

async function main() {
  await connectDatabase('mongodb://127.0.0.1:27027/future_center?replicaSet=future-center');

  // Check if Rana Mohamed has an old completed visit from 4 months ago
  const ranaOld = await Appointment.findOne({
    phone: '+201018948888',
    date: '2026-07-20',
  });
  if (!ranaOld) {
    await Appointment.create({
      reference: 'HIST-RN-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
      name: 'رنا محمد',
      phone: '+201018948888',
      whatsapp: '+201018948888',
      serviceId: 'nutrition',
      serviceTitle: 'كشف واستشارة بالعيادة (حضور شخصي)',
      date: '2026-07-20',
      time: '14:00',
      duration: 30,
      startMinute: 14 * 60,
      endMinute: 14 * 60 + 30,
      price: 200,
      status: 'completed',
      idempotencyHash: crypto.randomBytes(16).toString('hex'),
      payloadHash: crypto.randomBytes(16).toString('hex'),
      tokenHash: crypto.randomBytes(16).toString('hex'),
      history: [
        {
          status: 'completed',
          at: new Date('2026-07-20T14:30:00Z'),
          message: 'تم حضور الكشف واستلام النظام الغذائي',
          actor: 'admin',
        },
      ],
    });
    console.log('Created Rana Mohamed 4-month-old appointment.');
  }

  // Check if Jany Ahmed has a completed visit from 12 days ago
  const janyRecent = await Appointment.findOne({
    phone: '+20111414255',
    date: '2026-11-14',
  });
  if (!janyRecent) {
    await Appointment.create({
      reference: 'HIST-JN-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
      name: 'جني احمد',
      phone: '+20111414255',
      whatsapp: '+20111414255',
      serviceId: 'nutrition',
      serviceTitle: 'كشف واستشارة بالعيادة (حضور شخصي)',
      date: '2026-11-14',
      time: '15:30',
      duration: 30,
      startMinute: 15 * 60 + 30,
      endMinute: 16 * 60,
      price: 200,
      status: 'completed',
      idempotencyHash: crypto.randomBytes(16).toString('hex'),
      payloadHash: crypto.randomBytes(16).toString('hex'),
      tokenHash: crypto.randomBytes(16).toString('hex'),
      history: [
        {
          status: 'completed',
          at: new Date('2026-11-14T16:00:00Z'),
          message: 'تم حضور الكشف بنجاح والمتابعة مستمرة',
          actor: 'admin',
        },
      ],
    });
    console.log('Created Jany Ahmed 12-day-old appointment.');
  }

  console.log('History data seeded successfully.');
  await mongoose.disconnect();
}

main().catch(console.error);
