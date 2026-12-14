import mongoose from 'mongoose';
import { connectDatabase } from '../database/connect.js';

async function main() {
  await connectDatabase('mongodb://127.0.0.1:27027/future_center?replicaSet=future-center');
  const db = mongoose.connection.db!;
  const maryamApps = await db
    .collection('appointments')
    .find({
      $or: [{ name: /مريم/ }, { phone: /1112128888/ }],
    })
    .toArray();
  console.log('Maryam appointments count:', maryamApps.length);
  console.log(
    'Maryam appointments:',
    maryamApps.map((a) => ({
      date: a.date,
      service: a.serviceTitle,
      status: a.status,
      phone: a.phone,
    })),
  );

  const allUsers = await db.collection('users').find({ role: 'patient' }).toArray();
  console.log('Total patient users in DB:', allUsers.length);
  console.log(
    'Patients sample:',
    allUsers.slice(0, 5).map((u) => ({ name: u.name, phone: u.phone, fileNumber: u.fileNumber })),
  );

  // Check all appointments and see which patients have multiple appointments
  const allAppointments = await db.collection('appointments').find({}).toArray();
  const phoneCounts = new Map<string, number>();
  for (const a of allAppointments) {
    const p = (a.phone || '').trim();
    phoneCounts.set(p, (phoneCounts.get(p) || 0) + 1);
  }
  console.log('Phones with multiple appointments:');
  for (const [phone, count] of phoneCounts.entries()) {
    if (count > 1) {
      console.log(`  ${phone}: ${count} appointments`);
    }
  }

  await mongoose.disconnect();
}

main().catch(console.error);
