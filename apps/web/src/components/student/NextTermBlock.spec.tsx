import { render, screen, within } from '@testing-library/react';
import type { NextTermRecommendations, TitleSearchItem } from '@dt06/shared';
import { NextTermBlock } from './NextTermBlock';

const get = vi.fn();
vi.mock('../../lib/api', () => ({
  api: { get: (...args: unknown[]) => get(...args) },
  getErrorMessage: () => 'lỗi',
}));

const item = (code: string, name: string, extra: Partial<NextTermRecommendations['groups'][0]['items'][0]> = {}) => ({
  title: { id: `id-${code}`, code, name, author: null },
  kind: 'GiaoTrinhChinh' as const,
  isReview: false,
  reason: 'Môn kỳ tới: Giải tích 2',
  availableCopies: 2,
  totalCopies: 3,
  waitingCount: 0,
  softCopyUrl: null,
  ...extra,
});

const data: NextTermRecommendations = {
  hasUpcoming: true,
  reviewThreshold: 6.5,
  groups: [
    {
      course: { id: 'c1', code: 'MA102', name: 'Giải tích 2' },
      items: [
        item('GT2', 'Giải tích 2'),
        item('BTGT2', 'Bài tập Giải tích 2', { kind: 'ThamKhao', availableCopies: 0, totalCopies: 0, softCopyUrl: 'https://example.org/x' }),
      ],
    },
    {
      course: { id: 'c2', code: 'AI301', name: 'Trí tuệ nhân tạo' },
      items: [item('XSTK', 'Xác suất thống kê', { isReview: true, reason: 'Nên ôn Xác suất thống kê (điểm 5,0) – tiên quyết của Trí tuệ nhân tạo', waitingCount: 4, availableCopies: 0 })],
    },
  ],
};

describe('NextTermBlock (TM-02)', () => {
  beforeEach(() => get.mockReset());

  it('lists suggestions grouped by course with reasons, status and the request action', async () => {
    get.mockResolvedValue({ data });
    const renderAction = vi.fn((i: TitleSearchItem) => <button>Gửi {i.code}</button>);
    render(<NextTermBlock reloadKey={0} renderAction={renderAction} />);

    expect(await screen.findByRole('heading', { name: 'Chuẩn bị cho kỳ tới' })).toBeInTheDocument();
    const gt2 = screen.getByRole('region', { name: 'Giải tích 2' });
    const rows = within(gt2).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Giáo trình chính');
    expect(rows[0]).toHaveTextContent('Môn kỳ tới: Giải tích 2');
    expect(rows[0]).toHaveTextContent('Còn 2/3 bản');
    expect(rows[1]).toHaveTextContent('Tham khảo');
    expect(rows[1]).toHaveTextContent('Hết bản cứng');
    expect(rows[1]).toHaveTextContent('Có bản mềm');
    const ai = screen.getByRole('region', { name: 'Trí tuệ nhân tạo' });
    expect(within(ai).getByText('Nên ôn')).toBeInTheDocument();
    expect(within(ai).getByText(/4 người đang chờ/)).toBeInTheDocument();
    expect(renderAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'id-GT2', code: 'GT2', name: 'Giải tích 2', availableCopies: 2, totalCopies: 3, waitingCount: 0 }),
    );
    expect(screen.getByRole('button', { name: 'Gửi XSTK' })).toBeInTheDocument();
  });

  it('says there is no roadmap when the student has no upcoming course', async () => {
    get.mockResolvedValue({ data: { hasUpcoming: false, reviewThreshold: 6.5, groups: [] } });
    render(<NextTermBlock reloadKey={0} renderAction={() => null} />);
    expect(await screen.findByText('Chưa có lộ trình kỳ tới')).toBeInTheDocument();
  });

  it('reloads when reloadKey changes', async () => {
    get.mockResolvedValue({ data });
    const { rerender } = render(<NextTermBlock reloadKey={0} renderAction={() => null} />);
    await screen.findByText('Chuẩn bị cho kỳ tới');
    rerender(<NextTermBlock reloadKey={1} renderAction={() => null} />);
    expect(get).toHaveBeenCalledTimes(2);
    expect(get).toHaveBeenLastCalledWith('/recommendations/next-term');
  });
});
