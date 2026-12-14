import 'dotenv/config';
import mongoose from 'mongoose';
import { config } from '../server/dist/config.js';
import { Appointment } from '../server/dist/models/appointment.model.js';

async function main() {
  await mongoose.connect(config.MONGODB_URI);
  const appts = await Appointment.find({ date: '2026-11-24' }).lean();
  console.log('Today appointments count:', appts.length);
  appts.forEach((a) => console.log(a.time, a.name, a.status, a.reference));
  await mongoose.disconnect();
}

main().catch(console.error);
