/**
 * Dữ liệu demo cho trợ lý: mỗi môn một giáo trình chính, đủ để kỳ 3 SE và kỳ 4 SS hiện 3 cuốn.
 * Môn lấy theo mã đã có (do script nhập khung tạo); môn chưa có thì bỏ qua. Không ghi khung chương trình.
 * Chạy lại không trùng, không ghi đè kỳ của SV, tóm tắt NV đã sửa hay dòng lộ trình đã có.
 * Bảng điểm của SV mẫu là dữ liệu GIẢ, bịa ra chỉ để demo.
 */
import type { PrismaClient } from '@prisma/client';
import { formatCopyBarcode } from '@dt06/shared';

/**
 * [mã, tên, tác giả, số bản, tóm tắt mẫu] – đầu sách mới; CTDL, CSDL, OOP là đầu sách GĐ2 có sẵn.
 * Môn nhập từ khung có tên tiếng Anh, nên sách ngoại ngữ ghi rõ "Tiếng Nhật" / "Tiếng Trung" trong tên để SV tìm được.
 */
const TITLES: [string, string, string, number, string][] = [
  ['MINNA1', 'Minna no Nihongo Sơ cấp 1 – Tiếng Nhật (bản tiếng Việt)', '3A Corporation', 1,
    'Giáo trình tiếng Nhật sơ cấp phổ biến cho người mới bắt đầu, gồm 25 bài đầu với hội thoại, từ vựng và ngữ pháp cơ bản.\n\nPhù hợp để học bảng chữ Hiragana, Katakana và giao tiếp hằng ngày ở trình độ A1.'],
  ['MINNA2', 'Minna no Nihongo Sơ cấp 2 – Tiếng Nhật (bản tiếng Việt)', '3A Corporation', 2,
    'Phần tiếp theo của Minna no Nihongo Sơ cấp 1, mở rộng ngữ pháp và từ vựng sơ cấp qua các bài hội thoại tình huống.\n\nDành cho người đã học xong phần 1, chuẩn bị lên trình độ A2.'],
  ['HANNGU1', 'Giáo trình Hán ngữ – Tiếng Trung, quyển 1', 'Dương Ký Châu', 1,
    'Giáo trình tiếng Trung nhập môn: phát âm pinyin, thanh điệu, chữ Hán cơ bản và các mẫu câu giao tiếp đơn giản.\n\nPhù hợp người mới học, mỗi bài có hội thoại ngắn và bài tập luyện.'],
  ['HANNGU2', 'Giáo trình Hán ngữ – Tiếng Trung, quyển 2', 'Dương Ký Châu', 2,
    'Tiếp nối Quyển 1, tăng dần lượng từ vựng và cấu trúc câu, luyện đọc hiểu và hội thoại theo chủ đề đời sống.'],
  ['TTDN', 'Truyền thông doanh nghiệp', 'Bộ môn Truyền thông', 2,
    'Giới thiệu vai trò của truyền thông trong doanh nghiệp: truyền thông nội bộ, quan hệ công chúng và xây dựng hình ảnh tổ chức.\n\nCó các tình huống thực tế để luyện lập kế hoạch truyền thông.'],
  ['KHTT', 'Lập kế hoạch truyền thông', 'Bộ môn Truyền thông', 2,
    'Hướng dẫn các bước lập kế hoạch truyền thông: phân tích bối cảnh, xác định công chúng, thông điệp, kênh và ngân sách.\n\nPhù hợp làm tài liệu chính cho môn Media Planning.'],
];

/** [mã môn, mã đầu sách] – đều là giáo trình chính. */
const LINKS: [string, string][] = [
  ['CSD201', 'CTDL'], ['DBI202', 'CSDL'], ['JPD113', 'MINNA1'], ['JPD123', 'MINNA2'],
  ['CCO201', 'TTDN'], ['CHN113', 'HANNGU1'], ['MPL201', 'KHTT'], ['CHN123', 'HANNGU2'],
  ['PRO192', 'OOP'],
];

/** [email, mã ngành, kỳ hiện tại] – SV mẫu không dùng trong demo "Nên ôn" của sv.d. */
const STUDENTS: [string, string, number][] = [
  ['sv.a@dt06.test', 'SE', 2],
  ['sv.c@dt06.test', 'SS', 3],
];

/**
 * Bảng điểm GIẢ của SV mẫu, các kỳ trong khung đều "Đã học": email → mã ngành, [kỳ học, [mã môn, điểm]].
 * PRO192 (sv.a) và IPR102 (sv.c) cố ý thấp hơn ngưỡng 6.5 (BR-15) để demo "Nên ôn".
 */
const TRANSCRIPTS: Record<string, { major: string; terms: [string, [string, number][]][] }> = {
  'sv.a@dt06.test': {
    major: 'SE',
    terms: [
      ['2025-2', [['CEA201', 7.5], ['CSI104', 8.0], ['MAE101', 6.8], ['PRF192', 7.0], ['SSL101c', 8.2]]],
      ['2026-1', [['MAD101', 7.2], ['NWC204', 7.8], ['OSG202', 6.6], ['PRO192', 5.2], ['SSG104', 8.5]]],
    ],
  },
  'sv.c@dt06.test': {
    major: 'SS',
    terms: [
      ['2025-1', [['DTG111', 7.4], ['MED201', 8.1], ['MGT103', 6.9], ['MKT101', 7.6], ['SSL101c', 8.4]]],
      ['2025-2', [['ACC101', 6.8], ['CMC201c', 7.9], ['IPR102', 5.5], ['MMP201', 8.0], ['SSG104', 8.8]]],
      ['2026-1', [['IMC301c', 7.7], ['PFD201', 8.3], ['RMC301', 7.1], ['SDP201', 7.3], ['WMC201', 8.6]]],
    ],
  },
};

/** Chỉ thêm cho SV đang ở đúng ngành demo; môn chưa có thì bỏ qua, dòng đã có giữ nguyên. */
async function seedTranscripts(prisma: PrismaClient): Promise<number> {
  let inserted = 0;
  for (const [email, { major, terms }] of Object.entries(TRANSCRIPTS)) {
    const user = await prisma.user.findFirst({ where: { email, major: { code: major } }, select: { id: true } });
    if (!user) continue;
    const codes = terms.flatMap(([, rows]) => rows.map(([code]) => code));
    const ids = new Map((await prisma.course.findMany({ where: { code: { in: codes } }, select: { id: true, code: true } })).map((c) => [c.code, c.id]));
    const { count } = await prisma.studentCourseProgress.createMany({
      data: terms.flatMap(([term, rows]) =>
        rows.filter(([code]) => ids.has(code)).map(([code, score]) => ({ userId: user.id, courseId: ids.get(code)!, term, status: 'DaHoc' as const, score })),
      ),
      skipDuplicates: true,
    });
    inserted += count;
  }
  return inserted;
}

export interface AssistantDemoSummary { titles: number; links: number; skippedCourses: string[]; students: number; progress: number }

export async function seedAssistantDemo(prisma: PrismaClient): Promise<AssistantDemoSummary> {
  for (const [code, name, author, copies, summary] of TITLES) {
    const t = await prisma.title.upsert({ where: { code }, update: { name, author }, create: { code, name, author }, select: { id: true } });
    await prisma.title.updateMany({ where: { id: t.id, summary: null }, data: { summary, summaryAiDrafted: false, summaryUpdatedAt: new Date() } });
    await prisma.copy.createMany({
      data: Array.from({ length: copies }, (_, i) => ({ barcode: formatCopyBarcode(code, i + 1), titleId: t.id })),
      skipDuplicates: true,
    });
  }
  const courses = new Map((await prisma.course.findMany({ where: { code: { in: LINKS.map(([c]) => c) } }, select: { id: true, code: true } })).map((c) => [c.code, c.id]));
  const titles = new Map((await prisma.title.findMany({ where: { code: { in: LINKS.map(([, t]) => t) } }, select: { id: true, code: true } })).map((t) => [t.code, t.id]));
  const usable = LINKS.filter(([c, t]) => courses.has(c) && titles.has(t));
  await prisma.courseMaterial.createMany({
    data: usable.map(([c, t]) => ({ courseId: courses.get(c)!, titleId: titles.get(t)!, kind: 'GiaoTrinhChinh' as const })),
    skipDuplicates: true,
  });
  let students = 0;
  for (const [email, majorCode, semester] of STUDENTS) {
    const major = await prisma.major.findUnique({ where: { code: majorCode }, select: { id: true } });
    if (!major) continue;
    const { count } = await prisma.user.updateMany({ where: { email, currentSemester: null }, data: { majorId: major.id, currentSemester: semester } });
    students += count;
  }
  const progress = await seedTranscripts(prisma);
  return { titles: TITLES.length, links: usable.length, skippedCourses: LINKS.filter(([c]) => !courses.has(c)).map(([c]) => c), students, progress };
}
