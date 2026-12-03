import { Injectable } from '@nestjs/common';
import { Prisma, type MaterialKind } from '@prisma/client';
import type { NextTermGroup, NextTermItem, NextTermRecommendations } from '@dt06/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RequestsService } from '../requests/requests.service';
import { SystemConfigService } from '../system-config/system-config.service';

interface CountRow {
  id: string;
  available: bigint;
  total: bigint;
  waiting: bigint;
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
   * TM-02 / BR-15: (a) học liệu các môn kỳ tới, giáo trình chính trước; (b) học liệu môn tiên quyết
   * SV đạt dưới ngưỡng, nhãn "Nên ôn". Bỏ đầu sách SV đang chờ / được giữ / đang mượn; mỗi đầu sách một lần.
   */
  async nextTerm(userId: string): Promise<NextTermRecommendations> {
    const reviewThreshold = await this.config.reviewScoreThreshold();
    const progress = await this.prisma.studentCourseProgress.findMany({
      where: { userId },
      select: { courseId: true, status: true, score: true, course: { select: { id: true, code: true, name: true } } },
    });
    const upcoming = progress
      .filter((p) => p.status === 'KyToi')
      .sort((a, b) => a.course.name.localeCompare(b.course.name, 'vi'));
    if (upcoming.length === 0) return { hasUpcoming: false, reviewThreshold, groups: [] };

    const weak = new Map(
      progress.filter((p) => p.status === 'DaHoc' && p.score !== null && p.score < reviewThreshold).map((p) => [p.courseId, p]),
    );
    const prereqs = weak.size
      ? await this.prisma.coursePrerequisite.findMany({
          where: { courseId: { in: upcoming.map((u) => u.courseId) }, prerequisiteId: { in: [...weak.keys()] } },
          select: { courseId: true, prerequisiteId: true },
        })
      : [];
    const materials: Material[] = await this.prisma.courseMaterial.findMany({
      where: { courseId: { in: [...upcoming.map((u) => u.courseId), ...prereqs.map((p) => p.prerequisiteId)] } },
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
      for (const m of materials.filter((x) => x.courseId === u.courseId).sort(byKindThenName)) {
        add(m, false, `Môn kỳ tới: ${u.course.name}`);
      }
      for (const p of prereqs.filter((x) => x.courseId === u.courseId)) {
        const w = weak.get(p.prerequisiteId)!;
        const reason = `Nên ôn ${w.course.name} (điểm ${formatScore(w.score!)}) – tiên quyết của ${u.course.name}`;
        for (const m of materials.filter((x) => x.courseId === p.prerequisiteId).sort(byKindThenName)) add(m, true, reason);
      }
      if (items.length) groups.push({ course: u.course, items });
    }
    return { hasUpcoming: true, reviewThreshold, groups };
  }

  /** Bản có thể giữ ngay (Sẵn sàng + Chờ về kệ, như SV-01), tổng bản, số người Đang chờ. */
  private async copyCounts(titleIds: string[]): Promise<Map<string, CountRow>> {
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
