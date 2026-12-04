/**
 * Dữ liệu nền GĐ2 – Thư viện thông minh (#24, SRS §5): chương trình đào tạo 1 ngành (~30 môn có tiên quyết),
 * đầu sách bổ sung, liên kết môn – học liệu, link bản mềm, lộ trình và bảng điểm của SV mẫu.
 * Chạy lại nhiều lần không trùng. Không đụng đầu sách GT1 / GT2 của GĐ1 ngoài việc liên kết môn.
 */
import { PrismaClient, type CourseProgressStatus, type MaterialKind } from '@prisma/client';
import { formatCopyBarcode } from '@dt06/shared';

const SOFT_COPY_BASE = 'https://example.org/dt06/ban-mem';

/** [mã môn, tên môn, mã các môn tiên quyết] */
const COURSES: [string, string, string[]][] = [
  ['MA101', 'Giải tích 1', []],
  ['MA102', 'Giải tích 2', ['MA101']],
  ['MA103', 'Đại số tuyến tính', []],
  ['MA104', 'Toán rời rạc', []],
  ['MA201', 'Xác suất thống kê', ['MA101']],
  ['IT101', 'Nhập môn lập trình', []],
  ['IT102', 'Lập trình hướng đối tượng', ['IT101']],
  ['IT201', 'Cấu trúc dữ liệu và giải thuật', ['IT102', 'MA104']],
  ['IT202', 'Cơ sở dữ liệu', ['MA104']],
  ['IT203', 'Kiến trúc máy tính', []],
  ['IT204', 'Hệ điều hành', ['IT203']],
  ['IT205', 'Mạng máy tính', ['IT204']],
  ['IT206', 'Thiết kế web', []],
  ['IT301', 'Lập trình web', ['IT102', 'IT202']],
  ['SE201', 'Nhập môn kỹ thuật phần mềm', ['IT102']],
  ['SE301', 'Phân tích yêu cầu phần mềm', ['SE201']],
  ['SE302', 'Thiết kế phần mềm', ['SE301', 'IT201']],
  ['SE303', 'Kiểm thử phần mềm', ['SE201']],
  ['SE304', 'Quản lý dự án phần mềm', ['SE201']],
  ['AI301', 'Nhập môn trí tuệ nhân tạo', ['IT201', 'MA201']],
  ['AI302', 'Học máy', ['AI301', 'MA103']],
  ['AI401', 'Học sâu', ['AI302']],
  ['IT302', 'Internet vạn vật', ['IT101']],
  ['IT303', 'An toàn thông tin', ['IT205']],
  ['IT304', 'Điện toán đám mây', ['IT205']],
  ['IT305', 'Kho dữ liệu', ['IT202']],
  ['PH101', 'Triết học Mác – Lênin', []],
  ['PH102', 'Kinh tế chính trị Mác – Lênin', ['PH101']],
  ['BU101', 'Khởi nghiệp', []],
  ['SE499', 'Đồ án tốt nghiệp', ['SE302', 'SE303', 'SE304']],
];

/** Đầu sách GĐ2 bổ sung: [mã, tên, tác giả, số bản, có bản mềm]. */
const TITLES: [string, string, string | null, number, boolean][] = [
  ['GTOT', 'Giải tích – Ôn tập cơ bản', 'Bộ môn Toán', 2, true],
  ['BTGT2', 'Bài tập Giải tích 2', 'Bộ môn Toán', 0, true],
  ['XSTK', 'Xác suất thống kê', 'Bộ môn Toán', 2, false],
  ['BTXS', 'Bài tập Xác suất thống kê', 'Bộ môn Toán', 1, true],
  ['DSTT', 'Đại số tuyến tính', 'Bộ môn Toán', 2, false],
  ['TRR', 'Toán rời rạc', 'Bộ môn Toán', 2, false],
  ['LTC', 'Nhập môn lập trình C', 'Bộ môn Công nghệ phần mềm', 3, false],
  ['OOP', 'Lập trình hướng đối tượng với Java', 'Bộ môn Công nghệ phần mềm', 2, false],
  ['CTDL', 'Cấu trúc dữ liệu và giải thuật', 'Bộ môn Khoa học máy tính', 2, true],
  ['CSDL', 'Cơ sở dữ liệu', 'Bộ môn Hệ thống thông tin', 2, false],
  ['HDH', 'Hệ điều hành', 'Bộ môn Mạng và hệ thống', 2, false],
  ['MMT', 'Mạng máy tính', 'Bộ môn Mạng và hệ thống', 2, false],
  ['KTPM', 'Kỹ thuật phần mềm', 'Bộ môn Công nghệ phần mềm', 2, false],
  ['TTNT', 'Trí tuệ nhân tạo', 'Bộ môn Khoa học máy tính', 1, false],
  ['HMCB', 'Học máy cơ bản', 'Bộ môn Khoa học máy tính', 1, true],
  ['ATTT', 'An toàn thông tin', 'Bộ môn Mạng và hệ thống', 1, false],
];

/** [mã môn, mã đầu sách, loại]. GT1 / GT2 là đầu sách GĐ1. */
const MATERIALS: [string, string, MaterialKind][] = [
  ['MA101', 'GT1', 'GiaoTrinhChinh'],
  ['MA101', 'GTOT', 'ThamKhao'],
  ['MA102', 'GT2', 'GiaoTrinhChinh'],
  ['MA102', 'BTGT2', 'ThamKhao'],
  ['MA103', 'DSTT', 'GiaoTrinhChinh'],
  ['MA104', 'TRR', 'GiaoTrinhChinh'],
  ['MA201', 'XSTK', 'GiaoTrinhChinh'],
  ['MA201', 'BTXS', 'ThamKhao'],
  ['IT101', 'LTC', 'GiaoTrinhChinh'],
  ['IT102', 'OOP', 'GiaoTrinhChinh'],
  ['IT201', 'CTDL', 'GiaoTrinhChinh'],
  ['IT202', 'CSDL', 'GiaoTrinhChinh'],
  ['IT204', 'HDH', 'GiaoTrinhChinh'],
  ['IT205', 'MMT', 'GiaoTrinhChinh'],
  ['SE201', 'KTPM', 'GiaoTrinhChinh'],
  ['SE301', 'KTPM', 'ThamKhao'],
  ['AI301', 'TTNT', 'GiaoTrinhChinh'],
  ['AI302', 'HMCB', 'GiaoTrinhChinh'],
  ['AI302', 'XSTK', 'ThamKhao'],
  ['AI302', 'DSTT', 'ThamKhao'],
  ['IT303', 'ATTT', 'GiaoTrinhChinh'],
];

/** Lộ trình – bảng điểm theo mã SV: [mã môn, kỳ, tình trạng, điểm]. */
const PROGRESS: Record<string, [string, string, CourseProgressStatus, number | null][]> = {
  // SV D – kịch bản demo §10 bước 7: kỳ tới học Giải tích 2, Xác suất 5.0.
  SE180004: [
    ['MA101', '2025-1', 'DaHoc', 7.5],
    ['MA104', '2025-1', 'DaHoc', 8],
    ['IT101', '2025-1', 'DaHoc', 7],
    ['MA201', '2025-2', 'DaHoc', 5],
    ['MA103', '2025-2', 'DaHoc', 6],
    ['IT102', '2025-2', 'DaHoc', 8.5],
    ['IT201', '2026-1', 'DangHoc', null],
    ['IT202', '2026-1', 'DangHoc', null],
    ['MA102', '2026-2', 'KyToi', null],
    ['AI301', '2026-2', 'KyToi', null],
    ['AI302', '2027-1', 'SauNay', null],
    ['AI401', '2027-2', 'SauNay', null],
  ],
  // SV B – đang học Giải tích 1 (nhãn tham khảo TM-05 khi B chờ GT1 ở demo GĐ1).
  SS180002: [
    ['IT101', '2025-2', 'DaHoc', 7],
    ['MA101', '2026-1', 'DangHoc', null],
    ['MA102', '2026-2', 'KyToi', null],
  ],
};

export interface SmartLibrarySeedSummary {
  courses: number;
  titles: number;
  materials: number;
  students: number;
}

export async function seedSmartLibrary(prisma: PrismaClient): Promise<SmartLibrarySeedSummary> {
  const courseIds = new Map<string, string>();
  for (const [code, name] of COURSES) {
    const c = await prisma.course.upsert({ where: { code }, update: { name }, create: { code, name }, select: { id: true } });
    courseIds.set(code, c.id);
  }
  await prisma.coursePrerequisite.createMany({
    data: COURSES.flatMap(([code, , prereqs]) =>
      prereqs.map((p) => ({ courseId: courseIds.get(code)!, prerequisiteId: courseIds.get(p)! })),
    ),
    skipDuplicates: true,
  });

  for (const [code, name, author, copies, soft] of TITLES) {
    const softCopyUrl = soft ? `${SOFT_COPY_BASE}/${code.toLowerCase()}` : null;
    const t = await prisma.title.upsert({
      where: { code },
      update: { name, author, softCopyUrl },
      create: { code, name, author, softCopyUrl },
      select: { id: true },
    });
    if (copies > 0) {
      await prisma.copy.createMany({
        data: Array.from({ length: copies }, (_, i) => ({ barcode: formatCopyBarcode(code, i + 1), titleId: t.id })),
        skipDuplicates: true,
      });
    }
  }

  const titleCodes = [...new Set(MATERIALS.map(([, t]) => t))];
  const titles = await prisma.title.findMany({ where: { code: { in: titleCodes } }, select: { id: true, code: true } });
  const titleIds = new Map(titles.map((t) => [t.code, t.id]));
  const materials = MATERIALS.filter(([, t]) => titleIds.has(t)).map(([c, t, kind]) => ({
    courseId: courseIds.get(c)!,
    titleId: titleIds.get(t)!,
    kind,
  }));
  await prisma.courseMaterial.createMany({ data: materials, skipDuplicates: true });

  let students = 0;
  for (const [studentCode, rows] of Object.entries(PROGRESS)) {
    const user = await prisma.user.findUnique({ where: { studentCode }, select: { id: true } });
    if (!user) continue;
    students += 1;
    for (const [course, term, status, score] of rows) {
      const courseId = courseIds.get(course)!;
      await prisma.studentCourseProgress.upsert({
        where: { userId_courseId: { userId: user.id, courseId } },
        update: { term, status, score },
        create: { userId: user.id, courseId, term, status, score },
      });
    }
  }
  return { courses: COURSES.length, titles: TITLES.length, materials: materials.length, students };
}
