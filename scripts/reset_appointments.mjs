import 'dotenv/config';
import mongoose from 'mongoose';
import { config } from '../server/dist/config.js';
import { Appointment } from '../server/dist/models/appointment.model.js';

async function main() {
  await mongoose.connect(config.MONGODB_URI);
  const res = await Appointment.updateMany(
    { name: { $in: ['رنا محمود', 'ملك محمد'] } },
    { $set: { status: 'confirmed' } },
  );
  console.log('Appointments updated to confirmed:', res.modifiedCount);
  await mongoose.disconnect();
}

main().catch(console.error);
