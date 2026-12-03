import type { KnowledgeMap } from '@dt06/shared';
import { color, status } from '../../theme/tokens';
import { createCourseGraph, layeredLayout, normalize, showMaterials } from './knowledge-map-graph';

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
  reviewThreshold: 6.5,
  nodes: [
    { id: 'gt1', code: 'MA101', name: 'Giải tích 1', state: 'Dat', score: 7.5, isReview: false },
    { id: 'xs', code: 'MA201', name: 'Xác suất thống kê', state: 'ChuaDat', score: 5, isReview: true },
    { id: 'gt2', code: 'MA102', name: 'Giải tích 2', state: 'KyToi', score: null, isReview: false },
    { id: 'ctdl', code: 'IT201', name: 'Cấu trúc dữ liệu', state: 'DangHoc', score: null, isReview: false },
    { id: 'ml', code: 'AI302', name: 'Học máy', state: 'ChuaHoc', score: null, isReview: false },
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
    expect(g.getNodeAttribute('gt2', 'label')).toBe('Giải tích 2');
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
    expect(g.order).toBe(5);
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
    }));
    const big: KnowledgeMap = {
      hasProgress: true,
      reviewThreshold: 6.5,
      nodes,
      edges: nodes.slice(1).map((n, i) => ({ from: `c${Math.floor(i / 2)}`, to: n.id })),
      materialsByCourse: Object.fromEntries(nodes.map((n, i) => [n.id, Array.from({ length: 4 }, (_, k) => material(`t${i}-${k}`, `Sách ${i}-${k}`))])),
    };
    const started = performance.now();
    const g = createCourseGraph(big);
    showMaterials(g, big, nodes.map((n) => n.id));
    expect(performance.now() - started).toBeLessThan(2000);
    expect(g.order).toBe(60 + 240);
  });
});
