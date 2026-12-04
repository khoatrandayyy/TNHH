import { randomUUID } from 'node:crypto';
import { formatCopyBarcode } from '@dt06/shared';
import type { AuthUser } from '../../src/auth/auth.types';
import { PrismaService } from '../../src/prisma/prisma.service';

/** Prisma thật nối vào CSDL test (DATABASE_URL do setup-db-env.ts đặt). */
export function createTestPrisma(): PrismaService {
  return new PrismaService();
}

/** Xóa sạch dữ liệu nghiệp vụ giữa các test (giữ nguyên lược đồ). */
export async function resetDb(prisma: PrismaService): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE chat_daily_usage, student_course_progress, course_materials, course_prerequisites, curriculum_courses, majors, courses, ' +
      'audit_logs, reminder_logs, notifications, loans, borrow_requests, copies, titles, system_configs, users CASCADE',
  );
}

let studentSeq = 0;

export async function createStudent(prisma: PrismaService, fullName = 'Sinh viên'): Promise<AuthUser> {
  studentSeq += 1;
  const user = await prisma.user.create({
    data: {
      id: randomUUID(),
      email: `sv${studentSeq}-${randomUUID().slice(0, 6)}@dt06.test`,
      fullName,
      role: 'SV',
      studentCode: `T${String(studentSeq).padStart(5, '0')}${randomUUID().slice(0, 4)}`,
    },
  });
  return { id: user.id, email: user.email, fullName: user.fullName, role: 'SV', studentCode: user.studentCode };
}

export async function createStaff(prisma: PrismaService): Promise<AuthUser> {
  const user = await prisma.user.create({
    data: { id: randomUUID(), email: `nv-${randomUUID().slice(0, 6)}@dt06.test`, fullName: 'Nhân viên', role: 'NV' },
  });
  return { id: user.id, email: user.email, fullName: user.fullName, role: 'NV', studentCode: null };
}

/** Tạo đầu sách kèm `copies` bản Sẵn sàng. */
export async function createTitle(prisma: PrismaService, code: string, name: string, copies: number) {
  const title = await prisma.title.create({ data: { code, name, author: 'Tác giả' } });
  await prisma.copy.createMany({
    data: Array.from({ length: copies }, (_, i) => ({ barcode: formatCopyBarcode(code, i + 1), titleId: title.id })),
  });
  return title;
}
