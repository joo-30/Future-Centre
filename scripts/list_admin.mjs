import 'dotenv/config';
import mongoose from 'mongoose';
import { config } from '../server/dist/config.js';
import { User } from '../server/dist/models/user.model.js';

async function main() {
  await mongoose.connect(config.MONGODB_URI);
  const admins = await User.find({ role: 'admin' }).select('phone name').lean();
  console.log('Admins in DB:', admins);
  await mongoose.disconnect();
}

main().catch(console.error);
