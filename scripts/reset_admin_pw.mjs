import 'dotenv/config';
import mongoose from 'mongoose';
import { config } from '../server/dist/config.js';
import { User } from '../server/dist/models/user.model.js';
import { passwordHash } from '../server/dist/services/auth.service.js';

async function main() {
  await mongoose.connect(config.MONGODB_URI);
  const pw = await passwordHash('Admin@123456');
  const user = await User.findOneAndUpdate(
    { phone: '+201285523418' },
    { $set: { passwordHash: pw, role: 'admin' } },
    { new: true },
  );
  console.log('Updated user:', user?.name, user?.phone);
  await mongoose.disconnect();
}

main().catch(console.error);
