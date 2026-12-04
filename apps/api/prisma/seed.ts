/**
 * Dữ liệu mẫu DT-06 (chạy bằng `pnpm db:seed`, chạy lại nhiều lần không bị trùng).
 * - 3 SV + 1 NV tạo qua Supabase Auth Admin API (service role key) + hồ sơ bảng users
 * - system_configs mặc định (BR-05/08/13, NFR-06)
 * - "Giải tích 1" (1 bản – đúng kịch bản demo SRS §8) và "Giải tích 2" (3 bản)
 * - SEED_BENCHMARK=1: thêm 2.000 đầu sách × 5 bản = 10.000 bản sao (NFR-04)
 * - GĐ2: môn học, lộ trình SV mẫu, liên kết môn – học liệu, link bản mềm (prisma/seed-gd2.ts)
 * - Trợ lý: sách demo theo mã môn, ngành / kỳ và bảng điểm giả của SV mẫu, tóm tắt mẫu (prisma/seed-assistant-demo.ts)
 */
import { PrismaClient, Prisma } from '@prisma/client';
import { createClient, type User as AuthUser } from '@supabase/supabase-js';
import { DEFAULT_SYSTEM_CONFIG, formatCopyBarcode } from '@dt06/shared';
import { seedAssistantDemo } from './seed-assistant-demo';
import { seedSmartLibrary } from './seed-gd2';

const prisma = new PrismaClient();

interface SeedAccount {
  email: string;
  fullName: string;
  role: 'SV' | 'NV' | 'AD';
  studentCode: string | null;
  /** Mã ngành trong khung (có sau db:import-curriculum); mã SV = mã ngành + 6 chữ số. */
  majorCode?: 'SE' | 'SS';
}

const ACCOUNTS: SeedAccount[] = [
  { email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001', majorCode: 'SE' },
  { email: 'sv.b@dt06.test', fullName: 'Trần Thị B', role: 'SV', studentCode: 'SS180002', majorCode: 'SS' },
  { email: 'sv.c@dt06.test', fullName: 'Lê Văn C', role: 'SV', studentCode: 'SS180003', majorCode: 'SS' },
  { email: 'sv.d@dt06.test', fullName: 'Phạm Thị D', role: 'SV', studentCode: 'SE180004', majorCode: 'SE' },
  { email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null },
  { email: 'admin@dt06.test', fullName: 'Quản trị viên', role: 'AD', studentCode: null },
];

const TITLES = [
  { code: 'GT1', name: 'Giải tích 1', author: 'Nguyễn Đình Trí', copies: 1 },
  { code: 'GT2', name: 'Giải tích 2', author: 'Nguyễn Đình Trí', copies: 3 },
];

const BENCHMARK_TITLES = 2000;
const BENCHMARK_COPIES_PER_TITLE = 5;
const BATCH_SIZE = 1000;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu biến môi trường ${name} (xem .env.example)`);
  return value;
}

async function findAuthUserByEmail(
  admin: ReturnType<typeof createClient>['auth']['admin'],
  email: string,
): Promise<AuthUser | undefined> {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const found = data.users.find((u) => u.email?.toLowerCase() === email);
    if (found || data.users.length < 1000) return found;
  }
}

async function seedAccounts(): Promise<void> {
  const supabase = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const password = requireEnv('SEED_DEFAULT_PASSWORD');
  const admin = supabase.auth.admin;
  const majors = new Map((await prisma.major.findMany({ select: { id: true, code: true } })).map((m) => [m.code, m.id]));

  for (const account of ACCOUNTS) {
    let authUser = await findAuthUserByEmail(admin, account.email);
    if (authUser) {
      const { error } = await admin.updateUserById(authUser.id, { password, email_confirm: true });
      if (error) throw error;
    } else {
      const { data, error } = await admin.createUser({
        email: account.email,
        password,
        email_confirm: true,
        user_metadata: { full_name: account.fullName },
      });
      if (error) throw error;
      authUser = data.user;
    }

    // Chưa import khung thì chưa có ngành: để trống, không xoá ngành đã gán.
    const majorId = account.majorCode ? majors.get(account.majorCode) : undefined;
    await prisma.user.upsert({
      where: { id: authUser.id },
      update: { email: account.email, fullName: account.fullName, role: account.role, studentCode: account.studentCode, majorId },
      create: {
        id: authUser.id,
        email: account.email,
        fullName: account.fullName,
        role: account.role,
        studentCode: account.studentCode,
        majorId,
      },
    });
    console.log(`  ✓ ${account.role} ${account.email}`);
  }
}

async function seedSystemConfig(): Promise<void> {
  for (const [key, entry] of Object.entries(DEFAULT_SYSTEM_CONFIG)) {
    // Không ghi đè giá trị nhóm đã chỉnh (VD bật demoMode), chỉ cập nhật mô tả.
    await prisma.systemConfig.upsert({
      where: { key },
      update: { description: entry.description },
      create: { key, value: entry.value, description: entry.description },
    });
  }
  console.log(`  ✓ ${Object.keys(DEFAULT_SYSTEM_CONFIG).length} tham số system_configs`);
}

async function seedTitle(code: string, name: string, author: string | null, copies: number): Promise<void> {
  const title = await prisma.title.upsert({
    where: { code },
    update: { name, author },
    create: { code, name, author },
  });
  await prisma.copy.createMany({
    data: Array.from({ length: copies }, (_, i) => ({ barcode: formatCopyBarcode(code, i + 1), titleId: title.id })),
    skipDuplicates: true,
  });
}

async function seedCatalog(): Promise<void> {
  for (const t of TITLES) {
    await seedTitle(t.code, t.name, t.author, t.copies);
    console.log(`  ✓ ${t.name} (${t.copies} bản)`);
  }
}

async function seedBenchmark(): Promise<void> {
  console.log(`  … benchmark: ${BENCHMARK_TITLES} đầu sách × ${BENCHMARK_COPIES_PER_TITLE} bản`);
  const subjects = ['Giải tích', 'Đại số tuyến tính', 'Xác suất thống kê', 'Cấu trúc dữ liệu', 'Kinh tế vi mô', 'Lập trình hướng đối tượng', 'Mạng máy tính', 'Cơ sở dữ liệu'];

  for (let start = 1; start <= BENCHMARK_TITLES; start += BATCH_SIZE / BENCHMARK_COPIES_PER_TITLE) {
    const end = Math.min(start + BATCH_SIZE / BENCHMARK_COPIES_PER_TITLE - 1, BENCHMARK_TITLES);
    const titleData: Prisma.TitleCreateManyInput[] = [];
    for (let n = start; n <= end; n++) {
      const code = `BM${String(n).padStart(4, '0')}`;
      titleData.push({ code, name: `${subjects[n % subjects.length]} – tập ${n}`, author: 'Dữ liệu benchmark' });
    }
    await prisma.title.createMany({ data: titleData, skipDuplicates: true });

    const titles = await prisma.title.findMany({
      where: { code: { in: titleData.map((t) => t.code) } },
      select: { id: true, code: true },
    });
    const copyData: Prisma.CopyCreateManyInput[] = titles.flatMap((t) =>
      Array.from({ length: BENCHMARK_COPIES_PER_TITLE }, (_, i) => ({
        barcode: formatCopyBarcode(t.code, i + 1),
        titleId: t.id,
      })),
    );
    await prisma.copy.createMany({ data: copyData, skipDuplicates: true });
    console.log(`    ${end}/${BENCHMARK_TITLES} đầu sách`);
  }
}

async function main(): Promise<void> {
  console.log('Seed DT-06:');
  await seedAccounts();
  await seedSystemConfig();
  await seedCatalog();
  const gd2 = await seedSmartLibrary(prisma);
  console.log(`  ✓ GĐ2: ${gd2.courses} môn, ${gd2.titles} đầu sách bổ sung, ${gd2.materials} liên kết môn – học liệu, lộ trình ${gd2.students} SV`);
  const demo = await seedAssistantDemo(prisma);
  console.log(`  ✓ Trợ lý: ${demo.titles} đầu sách demo, ${demo.links} liên kết môn – giáo trình, gán kỳ ${demo.students} SV, ${demo.progress} dòng bảng điểm giả`);
  if (demo.skippedCourses.length) console.log(`    (chưa có môn ${demo.skippedCourses.join(', ')} – chạy db:import-curriculum trước)`);
  if (process.env.SEED_BENCHMARK === '1') await seedBenchmark();
  const [titles, copies] = await Promise.all([prisma.title.count(), prisma.copy.count()]);
  console.log(`Xong: ${titles} đầu sách, ${copies} bản sao.`);
}

main()
  .catch((err) => {
    console.error('Seed thất bại:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
