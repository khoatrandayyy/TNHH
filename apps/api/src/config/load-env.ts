import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import dotenv from 'dotenv';

/** Tìm thư mục gốc monorepo (nơi có pnpm-workspace.yaml). */
function findRepoRoot(start: string): string {
  let dir = resolve(start);
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) {
    const parent = dirname(dir);
    if (parent === dir) return start;
    dir = parent;
  }
  return dir;
}

/**
 * Nạp biến môi trường từ file ở thư mục gốc: mặc định `.env` (Supabase chính),
 * hoặc `DT06_ENV_FILE=.env.backup` (Supabase dự phòng). Đặt múi giờ +07 cho tiến trình.
 */
export function loadEnv(): string {
  const envName = process.env.DT06_ENV_FILE || '.env';
  const envPath = join(findRepoRoot(__dirname), envName);
  if (existsSync(envPath)) {
    dotenv.config({ path: envPath, quiet: true });
  } else {
    console.warn(`[env] Không tìm thấy ${envPath} – dùng biến môi trường hệ thống.`);
  }
  process.env.TZ ||= 'Asia/Ho_Chi_Minh';
  return envName;
}
