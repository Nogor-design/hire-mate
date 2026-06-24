const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

async function check() {
  const rows = await p.$queryRawUnsafe('SELECT id, "agentSteps" IS NOT NULL as has_steps, "evaluationTimeSeconds" FROM "Application"');
  console.log(JSON.stringify(rows, (k,v) => typeof v === 'bigint' ? Number(v) : v, 2));
  await p.$disconnect();
}
check().catch(e => { console.error(e); p.$disconnect(); });
