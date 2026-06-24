const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const hashedPassword = await bcrypt.hash('admin123', 10);
  const user = await prisma.user.upsert({
    where: { email: 'admin@hiremate.com' },
    update: { role: 'ADMIN', password: hashedPassword },
    create: {
      email: 'admin@hiremate.com',
      name: 'Admin',
      password: hashedPassword,
      role: 'ADMIN',
    },
  });
  console.log('Admin created:', user.email, '| Password: admin123');
  await prisma.$disconnect();
}

main().catch(console.error);
