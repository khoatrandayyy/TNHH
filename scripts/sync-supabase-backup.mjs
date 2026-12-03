/**
 * Sao chép dữ liệu một chiều từ Supabase CHÍNH (.env) sang Supabase DỰ PHÒNG (.env.backup).
 * Dùng cho kịch bản dự phòng trước buổi demo hội đồng (cong-nghe.md §5).
 *
 * Cách dùng:
 *   pnpm db:sync:backup            # chạy migrate + sao chép toàn bộ 9 bảng nghiệp vụ (và Auth nếu có key)
 *   pnpm db:sync:backup --dry-run  # chỉ kiểm tra kết nối và đếm số dòng hiện có, không ghi gì
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiRequire = createRequire(resolve(rootDir, 'apps', 'api', 'package.json'));
const { PrismaClient } = apiRequire('@prisma/client');
const { createClient } = apiRequire('@supabase/supabase-js');
const dotenv = apiRequire('dotenv');

const BATCH_SIZE = 500;
const args = new Set(process.argv.slice(2));
const isDryRun = args.has('--dry-run');

function loadEnvFile(envName) {
  const filePath = resolve(rootDir, envName);
  if (!existsSync(filePath)) {
    throw new Error(`Không tìm thấy ${filePath}. Hãy sao chép từ ${envName}.example rồi điền thông tin.`);
  }
  return dotenv.parse(readFileSync(filePath, 'utf8'));
}

function dbUrlOf(env, label) {
  const url = env.DIRECT_URL || env.DATABASE_URL;
  if (!url) throw new Error(`Thiếu DIRECT_URL hoặc DATABASE_URL trong ${label}`);
  return url;
}

function normalizeUrl(url) {
  try {
    const u = new URL(url);
    return `${u.hostname}:${u.port}${u.pathname}`;
  } catch {
    return url;
  }
}

async function countTables(prisma) {
  const [users, titles, copies, systemConfigs, borrowRequests, loans, auditLogs, notifications, reminderLogs] =
    await Promise.all([
      prisma.user.count(),
      prisma.title.count(),
      prisma.copy.count(),
      prisma.systemConfig.count(),
      prisma.borrowRequest.count(),
      prisma.loan.count(),
      prisma.auditLog.count(),
      prisma.notification.count(),
      prisma.reminderLog.count(),
    ]);
  return { users, titles, copies, systemConfigs, borrowRequests, loans, auditLogs, notifications, reminderLogs };
}

async function createManyChunked(delegate, rows, skipDuplicates = false) {
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const chunk = rows.slice(i, i + BATCH_SIZE);
    await delegate.createMany({ data: chunk, ...(skipDuplicates ? { skipDuplicates: true } : {}) });
  }
}

function runBackupMigrate(targetEnvName) {
  const script = resolve(rootDir, 'apps', 'api', 'scripts', 'prisma-env.mjs');
  const result = spawnSync(process.execPath, [script, 'migrate', 'deploy'], {
    cwd: resolve(rootDir, 'apps', 'api'),
    stdio: 'inherit',
    env: { ...process.env, DT06_ENV_FILE: targetEnvName },
  });
  if (result.status !== 0) {
    throw new Error(`prisma migrate deploy trên ${targetEnvName} thất bại (mã ${result.status ?? 1})`);
  }
}

async function syncSupabaseAuth(targetEnv, users) {
  const url = targetEnv.SUPABASE_URL;
  const key = targetEnv.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || url.includes('<project-ref>')) {
    console.log('  - Bỏ qua đồng bộ Supabase Auth (thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY ở env đích).');
    return;
  }

  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } }).auth.admin;
  const password = targetEnv.SEED_DEFAULT_PASSWORD || '123456';
  const existing = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    existing.push(...data.users);
    if (data.users.length < 1000) break;
  }

  const byId = new Map(existing.map((u) => [u.id, u]));
  const byEmail = new Map(existing.map((u) => [u.email?.toLowerCase(), u]));

  let synced = 0;
  for (const user of users) {
    const emailKey = user.email.toLowerCase();
    const matchedById = byId.get(user.id);
    if (matchedById) {
      await admin.updateUserById(user.id, {
        email: user.email,
        password,
        email_confirm: true,
        user_metadata: { full_name: user.fullName },
      });
      synced += 1;
      continue;
    }
    const matchedByEmail = byEmail.get(emailKey);
    if (matchedByEmail && matchedByEmail.id !== user.id) {
      await admin.deleteUser(matchedByEmail.id);
    }
    const { error } = await admin.createUser({
      id: user.id,
      email: user.email,
      password,
      email_confirm: true,
      user_metadata: { full_name: user.fullName },
    });
    if (error) throw error;
    synced += 1;
  }
  console.log(`  ✓ Đồng bộ ${synced} tài khoản Supabase Auth sang dự phòng (giữ nguyên UUID).`);
}

async function main() {
  const startedAt = Date.now();
  const sourceEnvName = process.env.DT06_ENV_FILE || '.env';
  const targetEnvName = process.env.DT06_BACKUP_ENV_FILE || '.env.backup';

  const sourceEnv = loadEnvFile(sourceEnvName);
  const targetEnv = loadEnvFile(targetEnvName);
  const sourceUrl = dbUrlOf(sourceEnv, sourceEnvName);
  const targetUrl = dbUrlOf(targetEnv, targetEnvName);

  if (normalizeUrl(sourceUrl) === normalizeUrl(targetUrl)) {
    throw new Error(`CSDL nguồn (${sourceEnvName}) và đích (${targetEnvName}) trùng nhau — từ chối ghi đè.`);
  }

  console.log(`[sync-backup] Nguồn: ${sourceEnvName} -> Đích: ${targetEnvName}${isDryRun ? ' (DRY RUN)' : ''}`);

  const source = new PrismaClient({ datasources: { db: { url: sourceUrl } } });
  const target = new PrismaClient({ datasources: { db: { url: targetUrl } } });

  try {
    const sourceCounts = await countTables(source);
    console.log('[sync-backup] Số dòng hiện có ở nguồn:', JSON.stringify(sourceCounts));

    if (isDryRun) {
      await target.$queryRaw`SELECT 1`;
      try {
        const targetCounts = await countTables(target);
        console.log('[sync-backup] Số dòng hiện có ở đích:', JSON.stringify(targetCounts));
      } catch {
        console.log('[sync-backup] Kết nối đích OK (chưa chạy migration, sẽ tự chạy migrate khi đồng bộ thật).');
      }
      return;
    }

    console.log('[sync-backup] 1/4 Chạy prisma migrate deploy trên dự phòng...');
    runBackupMigrate(targetEnvName);

    console.log('[sync-backup] 2/4 Đọc snapshot nhất quán từ nguồn...');
    const [systemConfigs, users, titles, copies, borrowRequests, loans, auditLogs, notifications, reminderLogs] =
      await Promise.all([
        source.systemConfig.findMany(),
        // Bảng ngành / khung chương trình không đồng bộ sang dự phòng, nên bỏ liên kết ngành của người dùng
        // (kỳ hiện tại không có nghĩa khi không có ngành).
        source.user.findMany({ omit: { majorId: true, currentSemester: true } }),
        source.title.findMany({ select: { id: true, code: true, name: true, author: true, createdAt: true } }),
        source.copy.findMany(),
        source.borrowRequest.findMany(),
        source.loan.findMany(),
        source.auditLog.findMany(),
        source.notification.findMany(),
        source.reminderLog.findMany(),
      ]);

    console.log('[sync-backup] 3/4 Ghi dữ liệu sang CSDL dự phòng...');
    await target.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(
          'TRUNCATE TABLE "reminder_logs", "notifications", "audit_logs", "loans", "borrow_requests", "copies", "titles", "users", "system_configs" RESTART IDENTITY CASCADE',
        );
        await createManyChunked(tx.systemConfig, systemConfigs);
        await createManyChunked(tx.user, users);
        await createManyChunked(tx.title, titles);
        await createManyChunked(tx.copy, copies);
        await createManyChunked(tx.borrowRequest, borrowRequests);
        await createManyChunked(tx.loan, loans);
        await createManyChunked(tx.auditLog, auditLogs);
        await createManyChunked(tx.notification, notifications);
        await createManyChunked(tx.reminderLog, reminderLogs);
      },
      { maxWait: 10_000, timeout: 120_000 },
    );

    console.log('[sync-backup] 4/4 Kiểm tra tài khoản Auth & đối soát số dòng...');
    await syncSupabaseAuth(targetEnv, users);

    const targetCounts = await countTables(target);
    console.log('[sync-backup] Số dòng sau đồng bộ ở đích:', JSON.stringify(targetCounts));
    for (const [k, v] of Object.entries(sourceCounts)) {
      if (targetCounts[k] !== v) {
        throw new Error(`Lệch số dòng ở bảng ${k}: nguồn=${v}, đích=${targetCounts[k]}`);
      }
    }
    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2);
    console.log(`[sync-backup] Hoàn tất trong ${elapsedSec}s.`);
  } finally {
    await Promise.all([source.$disconnect(), target.$disconnect()]);
  }
}

main().catch((err) => {
  console.error('[sync-backup] Lỗi:', err.message || err);
  process.exit(1);
});
