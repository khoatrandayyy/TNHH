import { Injectable } from '@nestjs/common';
import { Prisma, type MaterialKind } from '@prisma/client';
import type {
  CourseMapState,
  CourseNode,
  KnowledgeMap,
  MapMaterialItem,
  NextTermGroup,
  NextTermItem,
  NextTermRecommendations,
} from '@dt06/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RequestsService } from '../requests/requests.service';
import { SystemConfigService } from '../system-config/system-config.service';

export interface CountRow {
  id: string;
  available: bigint;
  total: bigint;
  waiting: bigint;
}

export interface UpcomingCourse {
  id: string;
  code: string;
  name: string;
  isElective: boolean;
}

export interface UpcomingCourses {
  source: 'curriculum' | 'progress' | 'none';
  semester: number | null;
  courses: UpcomingCourse[];
}

type Material = {
  courseId: string;
  kind: MaterialKind;
  title: { id: string; code: string; name: string; author: string | null; softCopyUrl: string | null };
};

const KIND_ORDER: Record<MaterialKind, number> = { GiaoTrinhChinh: 0, ThamKhao: 1 };
const byKindThenName = (a: Material, b: Material) =>
  KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.title.name.localeCompare(b.title.name, 'vi');
const formatScore = (score: number) => score.toFixed(1).replace('.', ',');

@Injectable()
export class RecommendationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: SystemConfigService,
    private readonly requests: RequestsService,
  ) {}

  /**
   * Môn kỳ tới của SV. Có ngành + kỳ hiện tại: các môn kỳ (hiện tại + 1) trong khung, theo thứ tự khung,
   * bỏ môn đã học / đang học. Không thì dùng dòng lộ trình "Kỳ tới" (xếp theo tên).
   */
  async upcomingCourses(userId: string): Promise<UpcomingCourses> {
    const [user, progress] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { majorId: true, currentSemester: true } }),
      this.prisma.studentCourseProgress.findMany({
        where: { userId },
        select: { courseId: true, status: true, course: { select: { id: true, code: true, name: true } } },
      }),
    ]);
    if (user?.majorId && user.currentSemester !== null) {
      const semester = user.currentSemester + 1;
      const taken = new Set(progress.filter((p) => p.status === 'DaHoc' || p.status === 'DangHoc').map((p) => p.courseId));
      const rows = await this.prisma.curriculumCourse.findMany({
        where: { majorId: user.majorId, semester },
        orderBy: { position: 'asc' },
        select: { isElectiveGroup: true, course: { select: { id: true, code: true, name: true } } },
      });
      return {
        source: 'curriculum',
        semester,
        courses: rows.filter((r) => !taken.has(r.course.id)).map((r) => ({ ...r.course, isElective: r.isElectiveGroup })),
      };
    }
    const courses = progress
      .filter((p) => p.status === 'KyToi')
      .map((p) => ({ ...p.course, isElective: false }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    return { source: courses.length ? 'progress' : 'none', semester: null, courses };
  }

  /**
   * TM-02 / BR-15: (a) học liệu các môn kỳ tới, giáo trình chính trước; (b) học liệu môn tiên quyết
   * SV đạt dưới ngưỡng, nhãn "Nên ôn". Bỏ đầu sách SV đang chờ / được giữ / đang mượn; mỗi đầu sách một lần.
   */
  async nextTerm(userId: string): Promise<NextTermRecommendations> {
    const reviewThreshold = await this.config.reviewScoreThreshold();
    const progress = await this.prisma.studentCourseProgress.findMany({
      where: { userId },
      select: { courseId: true, status: true, score: true, course: { select: { id: true, code: true, name: true } } },
    });
    const { courses: upcoming } = await this.upcomingCourses(userId);
    if (upcoming.length === 0) return { hasUpcoming: false, reviewThreshold, groups: [] };

    const weak = new Map(
      progress.filter((p) => p.status === 'DaHoc' && p.score !== null && p.score < reviewThreshold).map((p) => [p.courseId, p]),
    );
    const prereqs = weak.size
      ? await this.prisma.coursePrerequisite.findMany({
          where: { courseId: { in: upcoming.map((u) => u.id) }, prerequisiteId: { in: [...weak.keys()] } },
          select: { courseId: true, prerequisiteId: true },
        })
      : [];
    const materials: Material[] = await this.prisma.courseMaterial.findMany({
      where: { courseId: { in: [...upcoming.map((u) => u.id), ...prereqs.map((p) => p.prerequisiteId)] } },
      select: { courseId: true, kind: true, title: { select: { id: true, code: true, name: true, author: true, softCopyUrl: true } } },
    });
    const titleIds = [...new Set(materials.map((m) => m.title.id))];
    const [states, counts] = await Promise.all([this.requests.titleStates(userId, titleIds), this.copyCounts(titleIds)]);

    const seen = new Set<string>();
    const groups: NextTermGroup[] = [];
    for (const u of upcoming) {
      const items: NextTermItem[] = [];
      const add = (m: Material, isReview: boolean, reason: string) => {
        const state = states.get(m.title.id);
        if (seen.has(m.title.id) || state?.borrowing || state?.request) return;
        seen.add(m.title.id);
        const { softCopyUrl, ...title } = m.title;
        const c = counts.get(m.title.id);
        items.push({
          title,
          kind: m.kind,
          isReview,
          reason,
          availableCopies: Number(c?.available ?? 0),
          totalCopies: Number(c?.total ?? 0),
          waitingCount: Number(c?.waiting ?? 0),
          softCopyUrl,
        });
      };
      for (const m of materials.filter((x) => x.courseId === u.id).sort(byKindThenName)) {
        add(m, false, `Môn kỳ tới: ${u.name}`);
      }
      for (const p of prereqs.filter((x) => x.courseId === u.id)) {
        const w = weak.get(p.prerequisiteId)!;
        const reason = `Nên ôn ${w.course.name} (điểm ${formatScore(w.score!)}) – tiên quyết của ${u.name}`;
        for (const m of materials.filter((x) => x.courseId === p.prerequisiteId).sort(byKindThenName)) add(m, true, reason);
      }
      if (items.length) groups.push({ course: { id: u.id, code: u.code, name: u.name }, items });
    }
    return { hasUpcoming: true, reviewThreshold, groups };
  }

  /**
   * TM-03 / BR-16: mỗi môn là một nút tô màu theo tình trạng của SV, cạnh là quan hệ tiên quyết,
   * kèm học liệu từng môn và tình trạng bản cứng. Môn "Kỳ tới" lấy từ upcomingCourses, như trang Gợi ý kỳ tới. SV chưa có lộ trình → mọi môn "Chưa học", hasProgress = false.
   * SV có ngành: môn trong khung ngành và môn đã có tiến độ. SV chưa có ngành: bỏ các môn chỉ thuộc khung ngành.
   */
  async knowledgeMap(userId: string): Promise<KnowledgeMap> {
    const [reviewThreshold, user, allCourses, curricula, allEdges, progress, allMaterials, nextTermCourses] = await Promise.all([
      this.config.reviewScoreThreshold(),
      this.prisma.user.findUnique({ where: { id: userId }, select: { major: { select: { id: true, code: true, name: true } } } }),
      this.prisma.course.findMany({ select: { id: true, code: true, name: true }, orderBy: { code: 'asc' } }),
      this.prisma.curriculumCourse.findMany({ select: { majorId: true, courseId: true, semester: true } }),
      this.prisma.coursePrerequisite.findMany({ select: { courseId: true, prerequisiteId: true } }),
      this.prisma.studentCourseProgress.findMany({ where: { userId }, select: { courseId: true, status: true, score: true, term: true } }),
      this.prisma.courseMaterial.findMany({
        select: { courseId: true, kind: true, title: { select: { id: true, code: true, name: true, author: true, softCopyUrl: true } } },
      }) as Promise<Material[]>,
      this.upcomingCourses(userId),
    ]);

    const major = user?.major ?? null;
    const byCourse = new Map(progress.map((p) => [p.courseId, p]));
    const semesters = new Map(curricula.filter((c) => c.majorId === major?.id).map((c) => [c.courseId, c.semester]));
    const inAnyCurriculum = new Set(curricula.map((c) => c.courseId));
    const courses = allCourses.filter((c) => byCourse.has(c.id) || (major ? semesters.has(c.id) : !inAnyCurriculum.has(c.id)));
    const shown = new Set(courses.map((c) => c.id));
    const edges = allEdges.filter((e) => shown.has(e.courseId) && shown.has(e.prerequisiteId));
    const materials = allMaterials.filter((m) => shown.has(m.courseId));
    const upcoming = new Set(nextTermCourses.courses.map((c) => c.id));
    const prereqOfUpcoming = new Set(edges.filter((e) => upcoming.has(e.courseId)).map((e) => e.prerequisiteId));
    const nodes: CourseNode[] = courses.map((c) => {
      const p = byCourse.get(c.id);
      const score = p?.status === 'DaHoc' ? p.score : null;
      const weak = score !== null && score < reviewThreshold;
      let state: CourseMapState = 'ChuaHoc';
      if (p?.status === 'DaHoc') state = weak ? 'ChuaDat' : 'Dat';
      else if (p?.status === 'DangHoc') state = 'DangHoc';
      else if (upcoming.has(c.id)) state = 'KyToi';
      return {
        ...c,
        state,
        score,
        isReview: weak && prereqOfUpcoming.has(c.id),
        term: p?.term ?? null,
        semester: semesters.get(c.id) ?? null,
      };
    });

    const counts = await this.copyCounts([...new Set(materials.map((m) => m.title.id))]);
    const materialsByCourse: Record<string, MapMaterialItem[]> = {};
    for (const m of [...materials].sort(byKindThenName)) {
      const c = counts.get(m.title.id);
      const { softCopyUrl, ...title } = m.title;
      (materialsByCourse[m.courseId] ??= []).push({
        title,
        kind: m.kind,
        availableCopies: Number(c?.available ?? 0),
        totalCopies: Number(c?.total ?? 0),
        waitingCount: Number(c?.waiting ?? 0),
        softCopyUrl,
      });
    }

    return {
      hasProgress: progress.length > 0,
      major: major && { code: major.code, name: major.name },
      reviewThreshold,
      nodes,
      edges: edges.map((e) => ({ from: e.prerequisiteId, to: e.courseId })),
      materialsByCourse,
    };
  }

  /** Bản có thể giữ ngay (Sẵn sàng + Chờ về kệ, như SV-01), tổng bản, số người Đang chờ. */
  async copyCounts(titleIds: string[]): Promise<Map<string, CountRow>> {
    if (titleIds.length === 0) return new Map();
    const ids = Prisma.join(titleIds.map((id) => Prisma.sql`${id}::uuid`));
    const rows = await this.prisma.$queryRaw<CountRow[]>`
      SELECT t.id,
        (SELECT count(*) FROM copies c WHERE c.title_id = t.id AND c.status IN ('SanSang', 'ChoVeKe')) AS available,
        (SELECT count(*) FROM copies c WHERE c.title_id = t.id) AS total,
        (SELECT count(*) FROM borrow_requests r WHERE r.title_id = t.id AND r.status = 'DangCho') AS waiting
      FROM titles t WHERE t.id IN (${ids})`;
    return new Map(rows.map((r) => [r.id, r]));
  }
}
