/**
 * CLI seed script: creates (or reuses) a demo user and fills it with demo data.
 *
 *   npm run seed
 *
 * Demo login: demo@hooktrace.dev / Demo@12345  (demonstration account only)
 */
import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import User from '../models/User.js';
import { seedDemoData } from '../services/demo.service.js';

const DEMO_EMAIL = 'demo@hooktrace.dev';
const DEMO_PASSWORD = 'Demo@12345';

async function main() {
  await connectDatabase();

  let user = await User.findOne({ email: DEMO_EMAIL });
  if (!user) {
    user = await User.create({
      name: 'Demo Developer',
      email: DEMO_EMAIL,
      passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12),
    });
    console.log(`[seed] created demo user ${DEMO_EMAIL}`);
  } else {
    console.log(`[seed] reusing demo user ${DEMO_EMAIL}`);
  }

  const result = await seedDemoData(user._id);
  console.log(`[seed] inserted ${result.endpoints} demo endpoints and ${result.events} demo events`);
  console.log(`[seed] log in with ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error('[seed] failed:', err.message);
    process.exitCode = 1;
  })
  .finally(disconnectDatabase);
