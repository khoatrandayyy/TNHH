/**
 * Nhập khung chương trình ngành SE, SS. Mặc định chỉ chạy thử (không ghi); thêm --apply để ghi.
 *   pnpm --filter @dt06/api db:import-curriculum --se <SE.csv> --ss <SS.csv> [--apply]
 * Dùng database của file env ở thư mục gốc (.env, hoặc DT06_ENV_FILE).
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import { applyImportPlan, buildImportPlan, parseCurriculumCsv } from './curriculum/curriculum';

const MAJORS = [
  { flag: 'se', code: 'SE', name: 'Kỹ thuật phần mềm' },
  { flag: 'ss', code: 'SS', name: 'Truyền thông đa phương tiện' },
] as const;

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((a) => a !== '--'),
    options: { se: { type: 'string' }, ss: { type: 'string' }, apply: { type: 'boolean', default: false } },
  });
  // pnpm chạy script trong apps/api; đường dẫn tương đối tính từ thư mục người dùng đứng gõ lệnh.
  const from = process.env.INIT_CWD ?? process.cwd();
  const majors = MAJORS.map(({ flag, code, name }) => {
    const path = values[flag];
    if (!path) throw new Error(`Thiếu --${flag} <đường dẫn CSV khung ${code}>`);
    const file = resolve(from, path);
    return { code, name, rows: parseCurriculumCsv(readFileSync(file, 'utf8'), file) };
  });
  const plan = buildImportPlan(majors);

  const envName = process.env.DT06_ENV_FILE || '.env';
  const envPath = resolve(__dirname, '..', '..', '..', envName);
  if (!existsSync(envPath)) throw new Error(`Không tìm thấy ${envPath}`);
  dotenv.config({ path: envPath, quiet: true });
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) throw new Error(`Thiếu DIRECT_URL hoặc DATABASE_URL trong ${envName}`);

  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    console.log(`[khung] Database: ${new URL(url).hostname} (${envName})${values.apply ? '' : ' — CHẠY THỬ, không ghi'}`);
    for (const m of plan.majors) console.log(`[khung] ${m.code} – ${m.name}: ${m.rows.length} môn`);
    const summary = await applyImportPlan(prisma, plan, { apply: values.apply });
    if (!summary.migrated) console.log('[khung] Database chưa chạy migration khung chương trình.');
    const verb = values.apply ? ['đã thêm', 'đã sửa'] : ['sẽ thêm', 'sẽ sửa'];
    const labels = { majors: 'ngành', courses: 'môn', curriculumCourses: 'dòng khung', prerequisites: 'quan hệ tiên quyết' } as const;
    for (const [key, label] of Object.entries(labels) as [keyof typeof labels, string][]) {
      console.log(`[khung] ${label}: ${verb[0]} ${summary[key].create}, ${verb[1]} ${summary[key].update}`);
    }
    for (const s of plan.skipped) console.log(`[khung] Bỏ qua tiên quyết ${s.course} ← ${s.prerequisite} (mã không có trong khung)`);
    for (const w of plan.warnings) console.log(`[khung] Lưu ý: ${w}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error('[khung] Lỗi:', err instanceof Error ? err.message : err);
  process.exit(1);
});
