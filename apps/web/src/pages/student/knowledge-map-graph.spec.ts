import type { KnowledgeMap } from '@dt06/shared';
import { color, status } from '../../theme/tokens';
import { courseStockText, createCourseGraph, labelLines, layeredLayout, normalize, semesterLayout, showMaterials } from './knowledge-map-graph';

const material = (id: string, name: string, availableCopies = 1) => ({
  title: { id, code: id, name, author: null },
  kind: 'GiaoTrinhChinh' as const,
  availableCopies,
  totalCopies: 2,
  waitingCount: 0,
  softCopyUrl: null,
});

const map: KnowledgeMap = {
  hasProgress: true,
  major: null,
  reviewThreshold: 6.5,
  nodes: [
    { id: 'gt1', code: 'MA101', name: 'Giải tích 1', state: 'Dat', score: 7.5, isReview: false, term: '2025-1', semester: null },
    { id: 'xs', code: 'MA201', name: 'Xác suất thống kê', state: 'ChuaDat', score: 5, isReview: true, term: '2025-2', semester: null },
    { id: 'gt2', code: 'MA102', name: 'Giải tích 2', state: 'KyToi', score: null, isReview: false, term: '2026-2', semester: null },
    { id: 'ctdl', code: 'IT201', name: 'Cấu trúc dữ liệu', state: 'DangHoc', score: null, isReview: false, term: '2026-1', semester: null },
    { id: 'ml', code: 'AI302', name: 'Học máy', state: 'ChuaHoc', score: null, isReview: false, term: null, semester: null },
  ],
  edges: [
    { from: 'gt1', to: 'gt2' },
    { from: 'xs', to: 'ml' },
  ],
  materialsByCourse: { gt2: [material('t1', 'Giải tích 2'), material('t2', 'Bài tập Giải tích 2', 0)] },
};

describe('knowledge map graph (TM-03 / BR-16)', () => {
  it('colours each course by BR-16 using the design tokens', () => {
    const g = createCourseGraph(map);
    expect(g.getNodeAttribute('gt1', 'color')).toBe(status.success.fg); // xanh ≥ 6.5
    expect(g.getNodeAttribute('xs', 'color')).toBe(status.error.fg); // đỏ < 6.5
    expect(g.getNodeAttribute('gt2', 'color')).toBe(status.warning.fg); // cam kỳ tới
    expect(g.getNodeAttribute('ctdl', 'color')).toBe(status.info.fg); // xanh dương đang học
    expect(g.getNodeAttribute('ml', 'color')).toBe(color.neutral); // xám chưa học
  });

  it('shows the score in the label and highlights upcoming and "review" courses', () => {
    const g = createCourseGraph(map);
    expect(g.getNodeAttribute('gt1', 'label')).toBe('Giải tích 1 · 7,5');
    expect(g.getNodeAttribute('gt2', 'label')).toBe('Giải tích 2 · còn 1 bản');
    expect(g.getNodeAttribute('gt2', 'highlighted')).toBe(true);
    expect(g.getNodeAttribute('xs', 'highlighted')).toBe(true);
    expect(g.getNodeAttribute('ctdl', 'highlighted')).toBe(false);
    expect(g.getNodeAttribute('gt2', 'size')).toBeGreaterThan(g.getNodeAttribute('ctdl', 'size'));
  });

  it('draws directed prerequisite edges', () => {
    const g = createCourseGraph(map);
    expect(g.hasDirectedEdge('gt1', 'gt2')).toBe(true);
    expect(g.hasDirectedEdge('gt2', 'gt1')).toBe(false);
    expect(g.size).toBe(2);
  });

  it('places a course to the right of its prerequisites', () => {
    const pos = layeredLayout(['a', 'b', 'c'], [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
    ]);
    expect(pos.get('a')!.x).toBeLessThan(pos.get('b')!.x);
    expect(pos.get('b')!.x).toBeLessThan(pos.get('c')!.x);
  });

  it('survives a prerequisite cycle in bad data', () => {
    const pos = layeredLayout(['a', 'b'], [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'a' },
    ]);
    expect(pos.size).toBe(2);
  });

  it('expands material nodes of the opened course and removes them when it closes', () => {
    const g = createCourseGraph(map);
    showMaterials(g, map, ['gt2']);
    const materials = g.filterNodes((_, a) => a.kind === 'material');
    expect(materials).toHaveLength(2);
    expect(g.getNodeAttribute(materials[0], 'label')).toBe('Giải tích 2 (còn 1/2)');
    expect(g.getNodeAttribute(materials[1], 'label')).toBe('Bài tập Giải tích 2 (hết bản cứng)');
    showMaterials(g, map, []);
    expect(g.filterNodes((_, a) => a.kind === 'material')).toHaveLength(0);
    expect(g.filterNodes((_, a) => a.kind === 'course')).toHaveLength(5);
  });

  it('lays courses out in one column per term, in time order, with a header on each column', () => {
    const g = createCourseGraph(map);
    const x = (id: string) => g.getNodeAttribute(id, 'x');
    expect(x('gt1')).toBeLessThan(x('xs')); // 2025-1 < 2025-2
    expect(x('xs')).toBeLessThan(x('ctdl')); // < 2026-1
    expect(x('ctdl')).toBeLessThan(x('gt2')); // < 2026-2
    expect(x('gt2')).toBeLessThan(x('ml')); // môn ngoài lộ trình đứng sau
    const headers = g.filterNodes((_, a) => a.kind === 'header').map((h) => g.getNodeAttributes(h));
    expect(headers.map((h) => h.label)).toEqual(['Kỳ 2025-1', 'Kỳ 2025-2', 'Kỳ 2026-1', 'Kỳ 2026-2', 'Ngoài lộ trình']);
    expect(headers[0].x).toBe(x('gt1'));
    expect(Math.min(...headers.map((h) => h.y))).toBeGreaterThan(Math.max(...['gt1', 'xs', 'gt2', 'ctdl', 'ml'].map((id) => g.getNodeAttribute(id, 'y'))));
  });

  it('puts courses of the same term in one column and orders unplanned courses by prerequisites', () => {
    const { pos, columns } = semesterLayout(
      [
        { id: 'a', name: 'A', state: 'Dat', term: '2025-1', semester: null },
        { id: 'b', name: 'B', state: 'Dat', term: '2025-1', semester: null },
        { id: 'u1', name: 'U1', state: 'ChuaHoc', term: null, semester: null },
        { id: 'u2', name: 'U2', state: 'ChuaHoc', term: null, semester: null },
      ],
      [{ from: 'u1', to: 'u2' }],
    );
    expect(pos.get('a')!.x).toBe(pos.get('b')!.x);
    expect(pos.get('a')!.y).not.toBe(pos.get('b')!.y);
    expect(pos.get('a')!.x).toBeLessThan(pos.get('u1')!.x);
    expect(pos.get('u1')!.x).toBeLessThan(pos.get('u2')!.x);
    expect(columns.map((c) => c.label)).toEqual(['Kỳ 2025-1', 'Ngoài lộ trình']);
  });

  it('lays curriculum courses outside the plan in columns by their term, after the plan columns', () => {
    const planned = { id: 'a', name: 'A', state: 'Dat' as const, term: '2025-1', semester: 1 };
    const prep = { id: 'v', name: 'V', state: 'ChuaHoc' as const, term: null, semester: 0 };
    const third = { id: 'c', name: 'C', state: 'ChuaHoc' as const, term: null, semester: 3 };
    const withPlan = semesterLayout([third, prep, planned], [{ from: 'v', to: 'c' }]);
    expect(withPlan.columns.map((c) => c.label)).toEqual(['Kỳ 2025-1', 'Khung: kỳ dự bị', 'Khung: kỳ 3']);
    expect(withPlan.pos.get('a')!.x).toBeLessThan(withPlan.pos.get('v')!.x);
    expect(withPlan.pos.get('v')!.x).toBeLessThan(withPlan.pos.get('c')!.x);
    const noPlan = semesterLayout([third, prep], []);
    expect(noPlan.columns.map((c) => c.label)).toEqual(['Kỳ dự bị', 'Kỳ 3']);
    expect(noPlan.columns[0].x).toBe(noPlan.pos.get('v')!.x);
  });

  it('sums the stock of all materials of a course for its label (TM-03)', () => {
    expect(courseStockText(undefined)).toBeNull();
    expect(courseStockText([material('t1', 'A', 2), material('t2', 'B', 1)])).toBe('còn 3 bản');
    expect(courseStockText([{ ...material('t1', 'A', 0), waitingCount: 2 }, { ...material('t2', 'B', 0), waitingCount: 1 }])).toBe('hết bản · 3 chờ');
    expect(courseStockText([material('t1', 'A', 0)])).toBe('hết bản');
  });

  it('can leave courses outside the plan off the map so the terms stay readable', () => {
    const g = createCourseGraph(map, { showUnplanned: false });
    expect(g.hasNode('ml')).toBe(false);
    expect(g.filterNodes((_, a) => a.kind === 'course')).toHaveLength(4);
    expect(g.filterNodes((_, a) => a.kind === 'header').map((h) => g.getNodeAttribute(h, 'label'))).not.toContain('Ngoài lộ trình');
  });

  it('keeps upcoming curriculum courses on the map when courses outside the plan are hidden', () => {
    const next = { id: 'next', code: 'JPD113', name: 'Tiếng Nhật 1', state: 'KyToi' as const, score: null, isReview: false, term: null, semester: 3 };
    const g = createCourseGraph({ ...map, nodes: [...map.nodes, next] }, { showUnplanned: false });
    expect(g.hasNode('next')).toBe(true);
    expect(g.hasNode('ml')).toBe(false);
    expect(g.filterNodes((_, a) => a.kind === 'header').map((h) => g.getNodeAttribute(h, 'label'))).toContain('Khung: kỳ 3');
  });

  it('wraps a node label into at most two name lines plus the score and stock line', () => {
    expect(labelLines('Giải tích 1 · 7,5 · còn 3 bản')).toEqual({ name: ['Giải tích 1'], meta: '7,5 · còn 3 bản' });
    const long = labelLines('Phân tích yêu cầu phần mềm hướng đối tượng nâng cao');
    expect(long.name).toHaveLength(2);
    expect(long.name[1].endsWith('…')).toBe(true);
    expect(long.name.every((l) => l.length <= 18)).toBe(true);
  });

  it('finds courses with or without Vietnamese accents', () => {
    expect(normalize('Đại số tuyến tính')).toBe('dai so tuyen tinh');
    expect(normalize('Xác suất').includes(normalize('xac s'))).toBe(true);
  });

  it('builds ~60 courses with ~200 materials well under 2 seconds', () => {
    const nodes = Array.from({ length: 60 }, (_, i) => ({
      id: `c${i}`,
      code: `C${i}`,
      name: `Môn ${i}`,
      state: 'ChuaHoc' as const,
      score: null,
      isReview: false,
      term: null,
      semester: null,
    }));
    const big: KnowledgeMap = {
      hasProgress: true,
      major: null,
      reviewThreshold: 6.5,
      nodes,
      edges: nodes.slice(1).map((n, i) => ({ from: `c${Math.floor(i / 2)}`, to: n.id })),
      materialsByCourse: Object.fromEntries(nodes.map((n, i) => [n.id, Array.from({ length: 4 }, (_, k) => material(`t${i}-${k}`, `Sách ${i}-${k}`))])),
    };
    const started = performance.now();
    const g = createCourseGraph(big);
    showMaterials(g, big, nodes.map((n) => n.id));
    expect(performance.now() - started).toBeLessThan(2000);
    expect(g.filterNodes((_, a) => a.kind !== 'header').length).toBe(60 + 240);
  });
});
