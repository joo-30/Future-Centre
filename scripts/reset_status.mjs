import { PrismaClient } from '../server/node_modules/@prisma/client/index.js';
const prisma = new PrismaClient();

async function run() {
  const res = await prisma.appointment.updateMany({
    where: { name: { in: ['رنا محمود', 'ملك محمد'] } },
    data: { status: 'confirmed' },
  });
  console.log('Updated:', res.count);
  await prisma.$disconnect();
}
run();
