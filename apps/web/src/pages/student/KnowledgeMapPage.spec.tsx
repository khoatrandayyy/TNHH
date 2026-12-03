import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { KnowledgeMap } from '@dt06/shared';
import { KnowledgeMapPage } from './KnowledgeMapPage';

const get = vi.fn();
vi.mock('../../lib/api', () => ({
  api: { get: (...args: unknown[]) => get(...args) },
  getErrorMessage: () => 'lỗi mạng',
}));

// jsdom không có WebGL: thay Sigma bằng bản giả ghi lại handler để giả lập bấm nút.
type Handler = (payload: { node: string }) => void;
type MockGraph = { order: number; filterNodes(fn: (key: string, attrs: { kind: string }) => boolean): string[] };
const sigmas: { handlers: Record<string, Handler>; graph: MockGraph }[] = [];
const webgl = { broken: false };
vi.mock('sigma', () => ({
  default: class FakeSigma {
    handlers: Record<string, Handler> = {};
    constructor(public graph: MockGraph) {
      if (webgl.broken) throw new Error('WebGL2 không có');
      sigmas.push(this);
    }
    on(event: string, handler: Handler) {
      this.handlers[event] = handler;
    }
    setSetting() {}
    kill() {}
    getNodeDisplayData() {
      return { x: 0.5, y: 0.5 };
    }
    framedGraphToViewport(position: { x: number; y: number }) {
      return position;
    }
    getCamera() {
      return { setState: vi.fn(), animate: vi.fn(), animatedZoom: vi.fn(), animatedUnzoom: vi.fn(), animatedReset: vi.fn() };
    }
  },
}));

const data: KnowledgeMap = {
  hasProgress: true,
  major: null,
  reviewThreshold: 6.5,
  nodes: [
    { id: 'gt1', code: 'MA101', name: 'Giải tích 1', state: 'Dat', score: 7.5, isReview: false, term: '2025-1', semester: null },
    { id: 'gt2', code: 'MA102', name: 'Giải tích 2', state: 'KyToi', score: null, isReview: false, term: '2026-2', semester: null },
    { id: 'xs', code: 'MA201', name: 'Xác suất thống kê', state: 'ChuaDat', score: 5, isReview: true, term: '2025-2', semester: null },
  ],
  edges: [{ from: 'gt1', to: 'gt2' }],
  materialsByCourse: {
    gt2: [
      {
        title: { id: 't1', code: 'GT2', name: 'Giải tích 2', author: null },
        kind: 'GiaoTrinhChinh',
        availableCopies: 2,
        totalCopies: 3,
        waitingCount: 0,
        softCopyUrl: null,
      },
      {
        title: { id: 't2', code: 'BTGT2', name: 'Bài tập Giải tích 2', author: null },
        kind: 'ThamKhao',
        availableCopies: 0,
        totalCopies: 0,
        waitingCount: 0,
        softCopyUrl: 'https://example.org/btgt2',
      },
    ],
  },
};

function Where() {
  const loc = useLocation();
  return <div data-testid="where">{loc.pathname + loc.search}</div>;
}

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/student/map']}>
      <Routes>
        <Route path="/student/map" element={<KnowledgeMapPage />} />
        <Route path="/student" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

/** Đợi bản đồ tải và Sigma (nạp động) được tạo. */
const ready = async () => {
  await screen.findByRole('img', { name: /Bản đồ kiến thức/ });
  await waitFor(() => expect(sigmas.length).toBeGreaterThan(0));
};

const clickNode = (node: string) => act(() => sigmas.at(-1)!.handlers.clickNode({ node }));

describe('KnowledgeMapPage (TM-03)', () => {
  beforeEach(() => {
    get.mockReset();
    sigmas.length = 0;
    webgl.broken = false;
  });

  it('keeps the page usable when the browser cannot draw WebGL', async () => {
    webgl.broken = true;
    get.mockResolvedValue({ data });
    renderPage();
    expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent('Trình duyệt không vẽ được bản đồ');
    expect(screen.getByRole('combobox')).toBeInTheDocument();
  });

  it('loads the map of the student and shows the BR-16 legend', async () => {
    get.mockResolvedValue({ data });
    renderPage();
    expect(await screen.findByRole('img', { name: /Bản đồ kiến thức gồm 3 môn/ })).toBeInTheDocument();
    await waitFor(() => expect(sigmas).toHaveLength(1));
    expect(get).toHaveBeenCalledWith('/recommendations/knowledge-map');
    const legend = screen.getByRole('list', { name: 'Chú thích màu' });
    for (const text of ['Đạt (≥ 6,5)', 'Dưới 6,5 / trượt', 'Kỳ tới', 'Đang học', 'Chưa học']) {
      expect(within(legend).getByText(text)).toBeInTheDocument();
    }
    expect(sigmas.at(-1)!.graph.filterNodes((_, a) => a.kind !== 'header')).toHaveLength(3);
    // Mỗi kỳ trong lộ trình có một tiêu đề cột.
    expect(sigmas.at(-1)!.graph.filterNodes((_, a) => a.kind === 'header')).toHaveLength(3);
  });

  it('opens the materials of a course when its node is clicked, with copy status', async () => {
    get.mockResolvedValue({ data });
    renderPage();
    await ready();
    clickNode('gt2');
    const panel = screen.getByRole('region', { name: 'Học liệu môn Giải tích 2' });
    expect(within(panel).getByRole('heading', { name: 'Giải tích 2' })).toBeInTheDocument();
    expect(within(panel).getByText('Kỳ tới')).toBeInTheDocument();
    const rows = within(panel).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Giáo trình chính');
    expect(rows[0]).toHaveTextContent('Còn 2/3 bản');
    expect(rows[1]).toHaveTextContent('Hết bản cứng');
    // Đồ thị mở rộng 2 nút học liệu quanh môn.
    expect(sigmas.at(-1)!.graph.filterNodes((_, a) => a.kind !== 'header')).toHaveLength(5);
  });

  it('offers the soft copy only when no hard copy is available (BR-14)', async () => {
    get.mockResolvedValue({ data });
    renderPage();
    await ready();
    clickNode('gt2');
    const links = screen.getAllByRole('link', { name: 'Đọc bản mềm' });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', 'https://example.org/btgt2');
    expect(links[0]).toHaveAttribute('target', '_blank');
    expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('goes to the search page to request a material from the panel or the graph', async () => {
    get.mockResolvedValue({ data });
    renderPage();
    await ready();
    clickNode('gt2');
    clickNode('m:gt2:t2');
    expect(screen.getByTestId('where')).toHaveTextContent('/student?q=B%C3%A0i%20t%E1%BA%ADp%20Gi%E1%BA%A3i%20t%C3%ADch%202');
  });

  it('marks a weak prerequisite as "Nên ôn" and shows its score', async () => {
    get.mockResolvedValue({ data });
    renderPage();
    await ready();
    clickNode('xs');
    const panel = screen.getByRole('region', { name: 'Học liệu môn Xác suất thống kê' });
    expect(within(panel).getByText('Nên ôn')).toBeInTheDocument();
    expect(within(panel).getByText('Điểm 5,0')).toBeInTheDocument();
    expect(within(panel).getByText('Môn này chưa có học liệu trong thư viện.')).toBeInTheDocument();
  });

  it('finds a course by name without accents', async () => {
    get.mockResolvedValue({ data });
    renderPage();
    await ready();
    const search = screen.getByRole('combobox');
    fireEvent.change(search, { target: { value: 'xac suat' } });
    fireEvent.click(await screen.findByTitle('Xác suất thống kê'));
    expect(screen.getByRole('region', { name: 'Học liệu môn Xác suất thống kê' })).toBeInTheDocument();
  });

  it('shows a safe empty state for a student without roadmap', async () => {
    get.mockResolvedValue({ data: { ...data, hasProgress: false } });
    renderPage();
    expect(await screen.findByText('Chưa có lộ trình học')).toBeInTheDocument();
    expect(sigmas).toHaveLength(0);
  });

  it('draws the curriculum of the major for a student without roadmap', async () => {
    get.mockResolvedValue({
      data: {
        ...data,
        hasProgress: false,
        major: { code: 'SE', name: 'Kỹ thuật phần mềm' },
        nodes: data.nodes.map((n, i) => ({ ...n, state: 'ChuaHoc', score: null, isReview: false, term: null, semester: i })),
      },
    });
    renderPage();
    expect(await screen.findByRole('img', { name: /Bản đồ kiến thức gồm 3 môn/ })).toBeInTheDocument();
    expect(screen.getByText(/Khung chương trình ngành SE – Kỹ thuật phần mềm/)).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('offers the rest of the major curriculum behind a switch', async () => {
    get.mockResolvedValue({
      data: {
        ...data,
        major: { code: 'SE', name: 'Kỹ thuật phần mềm' },
        nodes: [...data.nodes, { id: 'prf', code: 'PRF192', name: 'Programming Fundamentals', state: 'ChuaHoc', score: null, isReview: false, term: null, semester: 1 }],
      },
    });
    renderPage();
    expect(await screen.findByText('Hiện thêm 1 môn trong khung ngành SE')).toBeInTheDocument();
  });

  it('shows upcoming curriculum courses by default and counts only the hidden ones', async () => {
    const extra = { score: null, isReview: false, term: null };
    get.mockResolvedValue({
      data: {
        ...data,
        major: { code: 'SE', name: 'Kỹ thuật phần mềm' },
        nodes: [
          ...data.nodes,
          { ...extra, id: 'jpd', code: 'JPD113', name: 'Tiếng Nhật 1', state: 'KyToi', semester: 3 },
          { ...extra, id: 'prf', code: 'PRF192', name: 'Programming Fundamentals', state: 'ChuaHoc', semester: 1 },
        ],
      },
    });
    renderPage();
    expect(await screen.findByText('Hiện thêm 1 môn trong khung ngành SE')).toBeInTheDocument();
  });

  it('shows an error with retry when the map fails to load', async () => {
    get.mockRejectedValueOnce(new Error('x')).mockResolvedValue({ data });
    renderPage();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Không tải được bản đồ: lỗi mạng');
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('img', { name: /Bản đồ kiến thức/ })).toBeInTheDocument();
  });
});
