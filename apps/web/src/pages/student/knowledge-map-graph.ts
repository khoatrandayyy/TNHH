import Graph from 'graphology';
import type { CourseMapState, KnowledgeMap, MapMaterialItem } from '@dt06/shared';
import type { StatusKind } from '../../components/StatusTag';
import { color, status } from '../../theme/tokens';

/** Màu nút theo BR-16 (lấy từ token): xanh lá ≥ ngưỡng · đỏ dưới ngưỡng/trượt · cam kỳ tới · xanh dương đang học · xám chưa học. */
export const MAP_STATE: Record<CourseMapState, { label: string; color: string; kind: StatusKind }> = {
  Dat: { label: 'Đã đạt', color: status.success.fg, kind: 'success' },
  ChuaDat: { label: 'Dưới ngưỡng / trượt', color: status.error.fg, kind: 'error' },
  KyToi: { label: 'Kỳ tới', color: status.warning.fg, kind: 'warning' },
  DangHoc: { label: 'Đang học', color: status.info.fg, kind: 'info' },
  ChuaHoc: { label: 'Chưa học', color: color.neutral, kind: 'neutral' },
};

export const MAP_STATE_ORDER: CourseMapState[] = ['Dat', 'ChuaDat', 'KyToi', 'DangHoc', 'ChuaHoc'];

export type MapNodeAttributes = {
  x: number;
  y: number;
  label: string;
  size: number;
  color: string;
  kind: 'course' | 'material';
  /** Môn: id môn. Học liệu: id môn cha. */
  courseId: string;
  /** Chỉ có ở nút học liệu. */
  titleId?: string;
  titleName?: string;
  highlighted?: boolean;
  forceLabel?: boolean;
};

const COURSE_SIZE = 9;
const FOCUS_SIZE = 14;
const MATERIAL_SIZE = 6;
const LAYER_GAP = 3;
const ROW_GAP = 1;

export const formatScore = (score: number) => score.toFixed(1).replace('.', ',');

/** Bỏ dấu tiếng Việt, chữ thường – để tìm môn theo tên có dấu hay không dấu. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/**
 * Xếp lớp theo quan hệ tiên quyết: cột = độ dài đường dài nhất từ môn gốc, hàng = thứ tự trong cột.
 * Chịu được chu trình (dữ liệu lỗi) – nút trong chu trình ở cột 0.
 */
export function layeredLayout(nodeIds: string[], edges: { from: string; to: string }[]): Map<string, { x: number; y: number }> {
  const ids = new Set(nodeIds);
  const incoming = new Map(nodeIds.map((id) => [id, 0]));
  const next = new Map<string, string[]>(nodeIds.map((id) => [id, []]));
  for (const e of edges) {
    if (!ids.has(e.from) || !ids.has(e.to) || e.from === e.to) continue;
    next.get(e.from)!.push(e.to);
    incoming.set(e.to, incoming.get(e.to)! + 1);
  }
  const depth = new Map(nodeIds.map((id) => [id, 0]));
  const queue = nodeIds.filter((id) => incoming.get(id) === 0);
  while (queue.length) {
    const id = queue.shift()!;
    for (const to of next.get(id)!) {
      depth.set(to, Math.max(depth.get(to)!, depth.get(id)! + 1));
      incoming.set(to, incoming.get(to)! - 1);
      if (incoming.get(to) === 0) queue.push(to);
    }
  }
  const layers = new Map<number, string[]>();
  for (const id of nodeIds) {
    const d = depth.get(id)!;
    layers.set(d, [...(layers.get(d) ?? []), id]);
  }
  const pos = new Map<string, { x: number; y: number }>();
  for (const [d, layer] of layers) {
    layer.forEach((id, i) => pos.set(id, { x: d * LAYER_GAP, y: ((layer.length - 1) / 2 - i) * ROW_GAP }));
  }
  return pos;
}

/** Đồ thị môn học: mỗi môn một nút tô màu BR-16, cạnh có hướng là quan hệ tiên quyết. */
export function createCourseGraph(map: KnowledgeMap): Graph<MapNodeAttributes> {
  const graph = new Graph<MapNodeAttributes>({ type: 'directed', multi: false });
  const pos = layeredLayout(
    map.nodes.map((n) => n.id),
    map.edges,
  );
  for (const n of map.nodes) {
    const focus = n.state === 'KyToi' || n.isReview;
    graph.addNode(n.id, {
      ...pos.get(n.id)!,
      label: n.score === null ? n.name : `${n.name} · ${formatScore(n.score)}`,
      size: focus ? FOCUS_SIZE : COURSE_SIZE,
      color: MAP_STATE[n.state].color,
      kind: 'course',
      courseId: n.id,
      highlighted: focus,
      forceLabel: true,
    });
  }
  for (const e of map.edges) {
    if (graph.hasNode(e.from) && graph.hasNode(e.to) && !graph.hasEdge(e.from, e.to)) {
      graph.addDirectedEdge(e.from, e.to, { size: 1.5, color: color.border, type: 'arrow' });
    }
  }
  return graph;
}

const materialKey = (courseId: string, titleId: string) => `m:${courseId}:${titleId}`;

const materialLabel = (m: MapMaterialItem) =>
  m.availableCopies > 0 ? `${m.title.name} (còn ${m.availableCopies}/${m.totalCopies})` : `${m.title.name} (hết bản cứng)`;

/** Mở rộng nút học liệu quanh các môn đang mở; gỡ nút học liệu của môn đã đóng. */
export function showMaterials(graph: Graph<MapNodeAttributes>, map: KnowledgeMap, courseIds: string[]): void {
  graph.forEachNode((key, attrs) => {
    if (attrs.kind === 'material') graph.dropNode(key);
  });
  for (const courseId of courseIds) {
    if (!graph.hasNode(courseId)) continue;
    const { x, y } = graph.getNodeAttributes(courseId);
    const items = map.materialsByCourse[courseId] ?? [];
    items.forEach((m, i) => {
      const key = materialKey(courseId, m.title.id);
      if (graph.hasNode(key)) return;
      const angle = items.length === 1 ? 0 : -Math.PI / 3 + ((2 * Math.PI) / 3) * (i / (items.length - 1));
      graph.addNode(key, {
        x: x + Math.cos(angle) * 1.2,
        y: y + Math.sin(angle) * 1.2,
        label: materialLabel(m),
        size: MATERIAL_SIZE,
        color: m.availableCopies > 0 ? status.success.fg : status.warning.fg,
        kind: 'material',
        courseId,
        titleId: m.title.id,
        titleName: m.title.name,
        forceLabel: true,
      });
      graph.addDirectedEdge(courseId, key, { size: 1, color: color.surfaceSky, type: 'line' });
    });
  }
}
