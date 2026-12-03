/**
 * Nhập khung chương trình theo ngành từ CSV: đọc file → lập kế hoạch → so với database → ghi.
 * Chỉ thêm / cập nhật theo mã môn, không xoá gì; chạy lại không tạo trùng.
 */
import type { PrismaClient } from '@prisma/client';

export const CSV_HEADER = ['stt', 'ma_mon', 'ten_mon', 'ky', 'mon_to_hop', 'tien_quyet', 'tuong_duong'];

/** Các tiên quyết thay thế nhau (đạt một môn là đủ). Mọi tiên quyết khác đều bắt buộc. */
const ALTERNATIVES: Record<string, string[][]> = { MAS291: [['MAC101', 'MAE101']] };

export interface CurriculumRow {
  position: number;
  code: string;
  name: string;
  /** 0 = kỳ dự bị. */
  semester: number;
  isElectiveGroup: boolean;
  prerequisites: { code: string; minScore: number | null }[];
  equivalentCodes: string[];
}

export interface MajorCurriculum {
  code: string;
  name: string;
  rows: CurriculumRow[];
}

export interface PrerequisitePlan {
  course: string;
  prerequisite: string;
  minScore: number | null;
  alternativeGroup: number | null;
}

export interface ImportPlan {
  majors: MajorCurriculum[];
  courses: { code: string; name: string }[];
  prerequisites: PrerequisitePlan[];
  /** Tiên quyết trỏ tới mã không có trong khung nào: không tạo môn, không nối. */
  skipped: { course: string; prerequisite: string }[];
  warnings: string[];
}

interface Change {
  create: number;
  update: number;
}

export interface ImportSummary {
  applied: boolean;
  /** false khi database chưa chạy migration khung chương trình (chỉ chạy thử được). */
  migrated: boolean;
  majors: Change;
  courses: Change;
  curriculumCourses: Change;
  prerequisites: Change;
}

/** Tách CSV có trường đặt trong ngoặc kép (dấu phẩy, "" là một dấu "). */
function splitCsvLine(line: string): string[] {
  const cells: string[] = [''];
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch !== '"') cells[cells.length - 1] += ch;
      else if (line[i + 1] === '"') cells[cells.length - 1] += line[++i];
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') cells.push('');
    else cells[cells.length - 1] += ch;
  }
  return cells.map((c) => c.trim());
}

const list = (cell: string) => cell.split(';').map((s) => s.trim()).filter(Boolean);

export function parseCurriculumCsv(text: string, fileName: string): CurriculumRow[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const fail = (line: number, reason: string): never => {
    throw new Error(`${fileName} dòng ${line}: ${reason}`);
  };
  if (splitCsvLine(lines[0]).join(',') !== CSV_HEADER.join(',')) fail(1, `tiêu đề cột phải là ${CSV_HEADER.join(',')}`);

  const rows: CurriculumRow[] = [];
  const seen = new Set<string>();
  lines.forEach((line, index) => {
    if (index === 0 || !line.trim()) return;
    const n = index + 1;
    const cells = splitCsvLine(line);
    if (cells.length !== CSV_HEADER.length) fail(n, `cần ${CSV_HEADER.length} cột, có ${cells.length}`);
    const [stt, code, name, term, elective, prereqs, equivalents] = cells;
    if (!/^\d+$/.test(stt)) fail(n, `stt "${stt}" không phải số`);
    if (!/^\d$/.test(term)) fail(n, `kỳ "${term}" phải từ 0 đến 9`);
    if (!code || !name) fail(n, 'thiếu mã môn hoặc tên môn');
    if (seen.has(code)) fail(n, `mã môn ${code} bị lặp`);
    seen.add(code);
    rows.push({
      position: Number(stt),
      code,
      name,
      semester: Number(term),
      isElectiveGroup: elective.toLowerCase() === 'x',
      prerequisites: list(prereqs).map((token) => {
        const match = /^([^()\s]+)\((?:>=\s*(\d+(?:\.\d+)?)|dat)\)$/i.exec(token);
        if (!match) fail(n, `tiên quyết "${token}" phải có dạng MA(>=4) hoặc MA(dat)`);
        return { code: match![1], minScore: match![2] === undefined ? null : Number(match![2]) };
      }),
      equivalentCodes: list(equivalents),
    });
  });
  return rows;
}

export function buildImportPlan(majors: MajorCurriculum[]): ImportPlan {
  const names = new Map<string, string>();
  const warnings: string[] = [];
  for (const major of majors) {
    for (const row of major.rows) {
      const known = names.get(row.code);
      if (known === undefined) names.set(row.code, row.name);
      else if (known !== row.name) warnings.push(`${row.code}: hai khung ghi tên khác nhau, giữ "${known}"`);
    }
  }

  const prerequisites = new Map<string, PrerequisitePlan>();
  const skipped = new Map<string, { course: string; prerequisite: string }>();
  for (const row of majors.flatMap((m) => m.rows)) {
    for (const p of row.prerequisites) {
      const key = `${row.code}|${p.code}`;
      if (!names.has(p.code)) {
        skipped.set(key, { course: row.code, prerequisite: p.code });
        continue;
      }
      const group = ALTERNATIVES[row.code]?.findIndex((codes) => codes.includes(p.code)) ?? -1;
      const next = { course: row.code, prerequisite: p.code, minScore: p.minScore, alternativeGroup: group < 0 ? null : group + 1 };
      const known = prerequisites.get(key);
      if (!known) prerequisites.set(key, next);
      else if (known.minScore !== next.minScore) warnings.push(`${row.code} ← ${p.code}: hai khung ghi điểm khác nhau, giữ ${known.minScore ?? 'đạt'}`);
    }
  }

  const byKey = <T>(map: Map<string, T>) => [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v);
  return {
    majors,
    courses: [...names].map(([code, name]) => ({ code, name })),
    prerequisites: byKey(prerequisites),
    skipped: byKey(skipped),
    warnings,
  };
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * So kế hoạch với database và đếm dòng sẽ thêm / sửa. Chỉ ghi khi `apply`, tất cả trong một transaction.
 */
export async function applyImportPlan(prisma: PrismaClient, plan: ImportPlan, { apply }: { apply: boolean }): Promise<ImportSummary> {
  const [{ migrated }] = await prisma.$queryRaw<{ migrated: boolean }[]>`
    SELECT to_regclass('public.curriculum_courses') IS NOT NULL AS migrated`;
  if (apply && !migrated) throw new Error('Database chưa chạy migration khung chương trình (pnpm --filter @dt06/api db:migrate).');

  return prisma.$transaction(
    async (tx) => {
      const summary: ImportSummary = {
        applied: apply,
        migrated,
        majors: { create: 0, update: 0 },
        courses: { create: 0, update: 0 },
        curriculumCourses: { create: 0, update: 0 },
        prerequisites: { create: 0, update: 0 },
      };

      const codes = plan.courses.map((c) => c.code);
      const courses = new Map(
        (await tx.course.findMany({ where: { code: { in: codes } }, select: { id: true, code: true, name: true } })).map((c) => [c.code, c]),
      );
      const newCourses = plan.courses.filter((c) => !courses.has(c.code));
      const renamed = plan.courses.filter((c) => courses.has(c.code) && courses.get(c.code)!.name !== c.name);
      summary.courses = { create: newCourses.length, update: renamed.length };
      if (apply) {
        if (newCourses.length) {
          const created = await tx.course.createManyAndReturn({ data: newCourses, select: { id: true, code: true, name: true } });
          for (const c of created) courses.set(c.code, c);
        }
        for (const c of renamed) await tx.course.update({ where: { code: c.code }, data: { name: c.name } });
      }

      for (const major of plan.majors) {
        let existing = migrated ? await tx.major.findUnique({ where: { code: major.code } }) : null;
        if (!existing) summary.majors.create += 1;
        else if (existing.name !== major.name) summary.majors.update += 1;
        if (apply) {
          existing = await tx.major.upsert({
            where: { code: major.code },
            create: { code: major.code, name: major.name },
            update: existing?.name === major.name ? {} : { name: major.name },
          });
        }
        const current = new Map(
          (existing ? await tx.curriculumCourse.findMany({ where: { majorId: existing.id } }) : []).map((r) => [r.courseId, r]),
        );
        for (const row of major.rows) {
          const courseId = courses.get(row.code)?.id;
          const old = courseId ? current.get(courseId) : undefined;
          const data = {
            semester: row.semester,
            position: row.position,
            isElectiveGroup: row.isElectiveGroup,
            equivalentCodes: row.equivalentCodes,
          };
          if (!old) summary.curriculumCourses.create += 1;
          else if (
            old.semester === data.semester &&
            old.position === data.position &&
            old.isElectiveGroup === data.isElectiveGroup &&
            sameList(old.equivalentCodes, data.equivalentCodes)
          ) {
            continue;
          } else summary.curriculumCourses.update += 1;
          if (apply) {
            const id = { majorId: existing!.id, courseId: courseId! };
            await tx.curriculumCourse.upsert({ where: { majorId_courseId: id }, create: { ...id, ...data }, update: data });
          }
        }
      }

      const ids = [...courses.values()].map((c) => c.id);
      // Trước migration, hai cột mới chưa tồn tại: chỉ đọc khoá.
      const links = await tx.coursePrerequisite.findMany({
        where: { courseId: { in: ids } },
        select: migrated ? { courseId: true, prerequisiteId: true, minScore: true, alternativeGroup: true } : { courseId: true, prerequisiteId: true },
      });
      const currentLinks = new Map(links.map((l) => [`${l.courseId}|${l.prerequisiteId}`, l as typeof l & Partial<PrerequisitePlan>]));
      for (const p of plan.prerequisites) {
        const courseId = courses.get(p.course)?.id;
        const prerequisiteId = courses.get(p.prerequisite)?.id;
        const old = currentLinks.get(`${courseId}|${prerequisiteId}`);
        const data = { minScore: p.minScore, alternativeGroup: p.alternativeGroup };
        if (!old) summary.prerequisites.create += 1;
        else if ((old.minScore ?? null) === data.minScore && (old.alternativeGroup ?? null) === data.alternativeGroup) continue;
        else summary.prerequisites.update += 1;
        if (apply) {
          const id = { courseId: courseId!, prerequisiteId: prerequisiteId! };
          await tx.coursePrerequisite.upsert({ where: { courseId_prerequisiteId: id }, create: { ...id, ...data }, update: data });
        }
      }
      return summary;
    },
    { maxWait: 10_000, timeout: 120_000 },
  );
}
