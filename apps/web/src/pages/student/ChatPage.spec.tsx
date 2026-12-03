import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter } from 'react-router-dom';
import { ChatPage } from './ChatPage';

const get = vi.fn();
const post = vi.fn();
vi.mock('../../lib/api', () => ({
  api: { get: (...args: unknown[]) => get(...args), post: (...args: unknown[]) => post(...args) },
  getErrorMessage: (err: { response?: { data?: { message?: string } } }) => err.response?.data?.message ?? 'lỗi',
}));

const httpError = (status: number, message: string) =>
  new AxiosError(message, String(status), undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { message },
  });

const renderPage = () =>
  render(
    <MemoryRouter>
      <ChatPage />
    </MemoryRouter>,
  );

const ask = (text: string) => {
  fireEvent.change(screen.getByLabelText('Câu hỏi'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Gửi câu hỏi' }));
};

describe('ChatPage (TM-04)', () => {
  beforeEach(() => {
    get.mockReset().mockResolvedValue({ data: { dailyLimit: 20, remainingToday: 20 } });
    post.mockReset();
  });

  it('shows the remaining questions of today', async () => {
    renderPage();
    expect(await screen.findByText('20/20')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/chat/quota');
  });

  it('asks the question and shows the answer with links to the cited materials', async () => {
    post.mockResolvedValue({
      data: { answer: 'Bạn nên đọc [GT1] Giải tích 1.', citations: [{ titleId: 't1', code: 'GT1', name: 'Giải tích 1' }], remainingToday: 19 },
    });
    renderPage();
    await screen.findByText('20/20');
    ask('Gợi ý sách giải tích');
    expect(post).toHaveBeenCalledWith('/chat/ask', { message: 'Gợi ý sách giải tích' });
    const log = await screen.findByRole('log', { name: 'Hội thoại với trợ lý' });
    expect(await within(log).findByText('Bạn nên đọc [GT1] Giải tích 1.')).toBeInTheDocument();
    expect(within(log).getByText('Gợi ý sách giải tích')).toBeInTheDocument();
    const link = within(log).getByRole('link', { name: /Giải tích 1/ });
    expect(link).toHaveAttribute('href', '/student?q=Gi%E1%BA%A3i%20t%C3%ADch%201');
    expect(screen.getByText('19/20')).toBeInTheDocument();
    expect(screen.getByLabelText('Câu hỏi')).toHaveValue('');
  });

  it('sends with Enter but not with Shift+Enter', async () => {
    post.mockResolvedValue({ data: { answer: 'ok', citations: [], remainingToday: 19 } });
    renderPage();
    const box = screen.getByLabelText('Câu hỏi');
    fireEvent.change(box, { target: { value: 'giải tích' } });
    fireEvent.keyDown(box, { key: 'Enter', shiftKey: true });
    expect(post).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(post).toHaveBeenCalledTimes(1);
    await screen.findByText('ok');
  });

  it('shows the BR-18 message and locks the box when the daily limit is reached', async () => {
    post.mockRejectedValue(httpError(429, 'Bạn đã dùng hết lượt hỏi hôm nay'));
    renderPage();
    await screen.findByText('20/20');
    ask('giải tích');
    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn đã dùng hết lượt hỏi hôm nay');
    expect(screen.queryByLabelText('Câu hỏi')).not.toBeInTheDocument();
    expect(screen.getByText('0/20')).toBeInTheDocument();
  });

  it('starts locked when no question is left today', async () => {
    get.mockResolvedValue({ data: { dailyLimit: 20, remainingToday: 0 } });
    renderPage();
    expect(await screen.findByText('Bạn đã dùng hết lượt hỏi hôm nay')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gửi câu hỏi' })).not.toBeInTheDocument();
  });

  it('keeps the question and offers retry when the AI fails (NFR-08)', async () => {
    post.mockRejectedValueOnce(httpError(503, 'Trợ lý đang bận, bạn thử lại sau ít phút. Lượt hỏi này không bị tính.'));
    post.mockResolvedValueOnce({ data: { answer: 'Đã trả lời', citations: [], remainingToday: 19 } });
    renderPage();
    await screen.findByText('20/20');
    ask('giải tích');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Trợ lý đang bận');
    expect(screen.getByLabelText('Câu hỏi')).toHaveValue('giải tích');
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Đã trả lời')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(post).toHaveBeenLastCalledWith('/chat/ask', { message: 'giải tích' });
  });
});
