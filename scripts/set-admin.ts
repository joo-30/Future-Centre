import 'dotenv/config';
import mongoose from 'mongoose';
import readline from 'node:readline';
import { phoneSchema, passwordSchema, staffRoles, type StaffRole } from '@future/shared';
import { config } from '../server/src/config.js';
import { connectDatabase } from '../server/src/database/connect.js';
import { hash } from '../server/src/lib/crypto.js';
import { Session } from '../server/src/models/session.model.js';
import { User } from '../server/src/models/user.model.js';
import { passwordHash, recoveryCode } from '../server/src/services/auth.service.js';

function prompt(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  const roleArg = args.find((a) => a.startsWith('--role='))?.slice(7);
  const positional = args.filter((a) => !a.startsWith('--'));
  let rawPhone = positional[0];
  let rawPassword = positional[1];
  let rawName = positional[2];
  const rawRole = roleArg || positional[3] || 'admin';
  const role: StaffRole = (staffRoles as readonly string[]).includes(rawRole)
    ? (rawRole as StaffRole)
    : 'admin';

  if (!rawPhone) {
    rawPhone = await prompt('أدخل رقم هاتف الأدمن (مثال: 01018943002): ');
  }
  if (!rawPassword) {
    rawPassword = await prompt('أدخل كلمة المرور (8 خانات على الأقل تشمل حروف وأرقام): ');
  }
  if (!rawName) {
    const inputName = await prompt(
      'أدخل اسم الأدمن أو الطبيبة (مثال: د. رنا ياسر الشوري - أو اضغط Enter للافتراضي): ',
    );
    rawName = inputName.trim() || 'إدارة مركز المستقبل';
  }

  // Validate phone & password
  let phone: string;
  try {
    phone = phoneSchema.parse(rawPhone);
  } catch (err) {
    console.error('❌ رقم الهاتف غير صالح. يرجى إدخال رقم موبايل مصري صحيح (11 رقم).');
    process.exit(1);
  }

  let password: string;
  try {
    password = passwordSchema.parse(rawPassword);
  } catch (err) {
    console.error(
      '❌ كلمة المرور ضعيفة. يجب أن تتكون من 8 أحرف على الأقل وتجمع بين الحروف والأرقام.',
    );
    process.exit(1);
  }

  await connectDatabase(config.MONGODB_URI);

  try {
    const pwHash = await passwordHash(password);
    const recCode = recoveryCode();
    const recHash = hash(recCode);

    const existing = await User.findOne({ phone });
    const roleDesc =
      role === 'receptionist'
        ? 'receptionist (إدارة العيادة)'
        : role === 'doctor'
          ? 'doctor (الدكتورة رنا - صلاحية كاملة)'
          : 'admin (المدير العام - صلاحية كاملة)';

    if (existing) {
      existing.name = rawName;
      existing.role = role;
      existing.passwordHash = pwHash;
      existing.recoveryHash = recHash;
      existing.authVersion = (existing.authVersion || 0) + 1;
      await existing.save();

      // Revoke any old active sessions
      await Session.deleteMany({ userId: existing._id });
      console.log('\n=============================================');
      console.log('✅ تم بنجاح تحديث بيانات وصلاحية الحساب!');
      console.log(`👤 الاسم: ${existing.name}`);
      console.log(`📱 رقم الهاتف: ${phone}`);
      console.log(`🔑 الرتبة: ${roleDesc}`);
      console.log(`🛡️ كود الاستعادة: ${recCode}`);
      console.log('=============================================\n');
    } else {
      const newUser = await User.create({
        name: rawName,
        phone,
        role,
        passwordHash: pwHash,
        recoveryHash: recHash,
        authVersion: 1,
      });

      console.log('\n=============================================');
      console.log('✅ تم إنشاء الحساب الجديد بنجاح!');
      console.log(`👤 الاسم: ${newUser.name}`);
      console.log(`📱 رقم الهاتف: ${phone}`);
      console.log(`🔑 الرتبة: ${roleDesc}`);
      console.log(`🛡️ كود الاستعادة: ${recCode}`);
      console.log('=============================================\n');
    }

    console.log('جاهز لتسجيل الدخول الآن من المتصفح: http://localhost:5176/login');
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error('❌ خطأ:', err);
  process.exit(1);
});
