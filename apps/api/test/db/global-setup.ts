import { execFileSync } from 'node:child_process';
import { TEST_DATABASE_URL } from './test-db-url';

/** Áp toàn bộ migration lên CSDL test (Postgres tạm trong Docker: `docker compose --profile test up -d testdb`). */
export default function globalSetup(): void {
  const prismaCli = require.resolve('prisma/build/index.js');
  try {
    execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
      cwd: `${__dirname}/../..`,
      env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL, DIRECT_URL: TEST_DATABASE_URL },
      stdio: 'pipe',
    });
  } catch (err) {
    const out = err as { stdout?: Buffer; stderr?: Buffer };
    throw new Error(
      `Không áp được migration lên ${TEST_DATABASE_URL}. Đã bật CSDL test chưa? (pnpm test:db tự bật)\n` +
        `${out.stdout?.toString() ?? ''}${out.stderr?.toString() ?? ''}`,
    );
  }
}
