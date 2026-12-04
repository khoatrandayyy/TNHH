import Graph from 'graphology';
import type { CourseMapState, CourseNode, KnowledgeMap, MapMaterialItem } from '@dt06/shared';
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
  kind: 'course' | 'material' | 'header';
  /** Môn: id môn. Học liệu: id môn cha. Tiêu đề cột: rỗng. */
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
const LAYER_GAP = 4;
const ROW_GAP = 2.4;
/** Số ký tự tối đa một dòng tên môn dưới nút, đủ hẹp để hai cột cạnh nhau không đè nhãn. */
const LABEL_LINE = 18;

export const formatScore = (score: number) => score.toFixed(1).replace('.', ',');

/** Nhãn dưới nút: tên môn tối đa hai dòng (cắt bằng …), phần điểm / tình trạng sách ở dòng riêng. */
export function labelLines(label: string): { name: string[]; meta: string } {
  const [title, ...rest] = label.split(' · ');
  const name: string[] = [];
  for (const word of title.split(' ')) {
    const last = name[name.length - 1];
    if (last !== undefined && `${last} ${word}`.length <= LABEL_LINE) name[name.length - 1] = `${last} ${word}`;
    else name.push(word);
  }
  if (name.length > 2) name.splice(1, name.length - 1, `${name[1].slice(0, LABEL_LINE - 1)}…`);
  return { name, meta: rest.join(' · ') };
}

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

/** Độ sâu tiên quyết: độ dài đường dài nhất từ môn gốc. Chịu được chu trình (dữ liệu lỗi) – nút trong chu trình ở 0. */
function prerequisiteDepths(nodeIds: string[], edges: { from: string; to: string }[]): Map<string, number> {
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
  return depth;
}

type Pos = { x: number; y: number };

/** Đặt từng cột: x theo chỉ số cột, các môn trong cột căn giữa theo chiều dọc. */
function placeColumns(columns: string[][]): Map<string, Pos> {
  const pos = new Map<string, Pos>();
  columns.forEach((col, c) => col.forEach((id, i) => pos.set(id, { x: c * LAYER_GAP, y: ((col.length - 1) / 2 - i) * ROW_GAP })));
  return pos;
}

/** Xếp lớp chỉ theo quan hệ tiên quyết: cột = độ sâu tiên quyết, hàng = thứ tự trong cột. */
export function layeredLayout(nodeIds: string[], edges: { from: string; to: string }[]): Map<string, Pos> {
  const depth = prerequisiteDepths(nodeIds, edges);
  const columns: string[][] = [];
  for (const id of nodeIds) (columns[depth.get(id)!] ??= []).push(id);
  return placeColumns(Array.from(columns, (c) => c ?? []));
}

export interface MapColumn {
  /** Tiêu đề đầu cột, VD "Kỳ 2025-1", "Khung: kỳ 3" hoặc "Ngoài lộ trình". */
  label: string;
  x: number;
}

const STATE_RANK = new Map(MAP_STATE_ORDER.map((s, i) => [s, i]));

/** Tiêu đề cột theo kỳ trong khung ngành; có cột lộ trình đứng trước thì ghi rõ "Khung". */
function curriculumLabel(semester: number, afterPlan: boolean): string {
  const name = semester === 0 ? 'Kỳ dự bị' : `Kỳ ${semester}`;
  return afterPlan ? `Khung: ${name.toLowerCase()}` : name;
}

/**
 * Xếp cột theo học kỳ trong lộ trình của SV: mỗi kỳ một cột theo thứ tự thời gian. Môn không có trong
 * lộ trình nhưng thuộc khung ngành xếp tiếp theo kỳ của khung. Môn còn lại dồn sang các cột
 * "Ngoài lộ trình" phía sau, theo độ sâu tiên quyết giữa chúng.
 * Trong một cột: theo tình trạng (BR-16) rồi theo tên.
 */
export function semesterLayout(
  nodes: Pick<CourseNode, 'id' | 'name' | 'state' | 'term' | 'semester'>[],
  edges: { from: string; to: string }[],
): { pos: Map<string, Pos>; columns: MapColumn[] } {
  const terms = [...new Set(nodes.map((n) => n.term).filter((t): t is string => !!t))].sort();
  const termIndex = new Map(terms.map((t, i) => [t, i]));
  const outside = nodes.filter((n) => !n.term);
  const semesters = [...new Set(outside.map((n) => n.semester).filter((s): s is number => s !== null))].sort((a, b) => a - b);
  const loose = outside.filter((n) => n.semester === null).map((n) => n.id);
  const depth = prerequisiteDepths(loose, edges);
  const planned = terms.length + semesters.length;

  const columnOf = (n: (typeof nodes)[number]) => {
    if (n.term) return termIndex.get(n.term)!;
    return n.semester === null ? planned + depth.get(n.id)! : terms.length + semesters.indexOf(n.semester);
  };
  const grouped: (typeof nodes)[] = [];
  for (const n of nodes) (grouped[columnOf(n)] ??= []).push(n);
  const columns = Array.from(grouped, (col) =>
    (col ?? [])
      .slice()
      .sort((a, b) => STATE_RANK.get(a.state)! - STATE_RANK.get(b.state)! || a.name.localeCompare(b.name, 'vi'))
      .map((n) => n.id),
  );

  const labels = [...terms.map((t) => `Kỳ ${t}`), ...semesters.map((s) => curriculumLabel(s, terms.length > 0))];
  const headers: MapColumn[] = labels.map((label, i) => ({ label, x: i * LAYER_GAP }));
  if (planned > 0 && loose.length > 0) headers.push({ label: 'Ngoài lộ trình', x: planned * LAYER_GAP });
  return { pos: placeColumns(columns), columns: headers };
}

/** TM-03: tình trạng sách của cả môn, gộp mọi học liệu – còn bao nhiêu bản giữ được ngay, hoặc hết bản và bao nhiêu người chờ. */
export function courseStockText(items: MapMaterialItem[] | undefined): string | null {
  if (!items || items.length === 0) return null;
  const available = items.reduce((s, m) => s + m.availableCopies, 0);
  if (available > 0) return `còn ${available} bản`;
  const waiting = items.reduce((s, m) => s + m.waitingCount, 0);
  return waiting > 0 ? `hết bản · ${waiting} chờ` : 'hết bản';
}

const HEADER_GAP = 1.4;

/** Môn bị ẩn khi chưa bật công tắc: không có trong lộ trình và không phải môn kỳ tới (kỳ tới theo khung ngành chưa có dòng lộ trình). */
export const isHiddenByDefault = (n: Pick<CourseNode, 'term' | 'state'>) => !n.term && n.state !== 'KyToi';

/** Đồ thị môn học: mỗi môn một nút tô màu BR-16, cạnh có hướng là quan hệ tiên quyết, cột theo học kỳ. */
export function createCourseGraph(map: KnowledgeMap, { showUnplanned = true } = {}): Graph<MapNodeAttributes> {
  const graph = new Graph<MapNodeAttributes>({ type: 'directed', multi: false });
  const nodes = showUnplanned ? map.nodes : map.nodes.filter((n) => !isHiddenByDefault(n));
  const { pos, columns } = semesterLayout(nodes, map.edges);
  for (const n of nodes) {
    const focus = n.state === 'KyToi' || n.isReview;
    const parts = [n.name, n.score === null ? null : formatScore(n.score), courseStockText(map.materialsByCourse[n.id])];
    graph.addNode(n.id, {
      ...pos.get(n.id)!,
      label: parts.filter(Boolean).join(' · '),
      size: focus ? FOCUS_SIZE : COURSE_SIZE,
      color: MAP_STATE[n.state].color,
      kind: 'course',
      courseId: n.id,
      highlighted: focus,
      forceLabel: true,
    });
  }
  // Tiêu đề cột: nút nhỏ không bấm được, đặt trên môn cao nhất.
  const top = Math.max(0, ...[...pos.values()].map((p) => p.y)) + HEADER_GAP;
  columns.forEach((c, i) =>
    graph.addNode(`h:${i}`, { x: c.x, y: top, label: c.label, size: 3, color: color.surfaceSky, kind: 'header', courseId: '', forceLabel: true }),
  );
  for (const e of map.edges) {
    if (graph.hasNode(e.from) && graph.hasNode(e.to) && !graph.hasEdge(e.from, e.to)) {
      graph.addDirectedEdge(e.from, e.to, { size: 2, color: color.neutral, type: 'arrow' });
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
      // Một cột gọn bên phải môn, nằm trong khoảng trống giữa hai lớp môn.
      graph.addNode(key, {
        x: x + 1.6,
        y: y + ((items.length - 1) / 2 - i) * 0.6,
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
