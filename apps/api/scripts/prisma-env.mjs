// Nạp file env ở thư mục gốc monorepo (mặc định .env, hoặc DT06_ENV_FILE=.env.backup)
// rồi chạy Prisma CLI với các tham số còn lại. Dùng được trên cả Windows lẫn macOS/Linux.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const apiDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rootDir = resolve(apiDir, '..', '..');
const envName = process.env.DT06_ENV_FILE || '.env';
const envPath = resolve(rootDir, envName);

if (!existsSync(envPath)) {
  console.error(`[prisma-env] Không tìm thấy ${envPath}. Hãy sao chép từ ${envName}.example rồi điền thông tin Supabase.`);
  process.exit(1);
}
// Biến đặt sẵn trong shell (VD SEED_BENCHMARK=1 từ cross-env) được ưu tiên hơn file.
dotenv.config({ path: envPath, quiet: true });
console.log(`[prisma-env] Dùng ${envName}`);

const result = spawnSync('prisma', process.argv.slice(2), { cwd: apiDir, stdio: 'inherit', shell: true, env: process.env });
process.exit(result.status ?? 1);
