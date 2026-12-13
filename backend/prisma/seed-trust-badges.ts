/**
 * CLI: npx tsx prisma/seed-trust-badges.ts
 * or: npm run seed:trust-badges
 */
import { PrismaClient } from '@prisma/client';
import { seedDemoTrustBadges } from '../src/lib/trustBadgeSeed';

async function main() {
  const prisma = new PrismaClient();
  try {
    const result = await seedDemoTrustBadges(prisma as never);
    // eslint-disable-next-line no-console
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
