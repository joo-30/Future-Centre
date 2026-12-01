import mongoose from 'mongoose';
import '../server/dist/config.js';
import { passwordHash } from '../server/dist/services/auth.service.js';

async function update() {
  await mongoose.connect('mongodb://127.0.0.1:27027/future_center?replicaSet=future-center');
  const User = mongoose.model('User');
  const h = await passwordHash('Rana@2026');
  await User.updateOne({ phone: '+201099000111' }, { $set: { passwordHash: h } });
  console.log('Password updated successfully for 01099000111 to Rana@2026');
  await mongoose.disconnect();
}

update().catch(console.error);
