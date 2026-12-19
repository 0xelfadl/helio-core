import { execFileSync } from 'child_process';
import { TEST_ENV } from './test-env.js';

export default function setup(): void {
  const dbName = new URL(TEST_ENV.DATABASE_URL).pathname.slice(1);
  if (!dbName.endsWith('_test')) {
    throw new Error(`Refusing to run integration tests against "${dbName}"`);
  }
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: TEST_ENV.DATABASE_URL },
    stdio: 'inherit',
  });
}
