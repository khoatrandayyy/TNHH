import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../auth/auth-context';
import { AssistantBubble } from './AssistantBubble';

const get = vi.fn();
const post = vi.fn();
vi.mock('../lib/api', () => ({
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  getErrorMessage: (err: { response?: { data?: { message?: string } } }) => err.response?.data?.message ?? 'lỗi',
}));

const profile = { id: 'u1', email: 'sv.a@dt06.test', fullName: 'Phạm Trường Long', role: 'SV' as const, studentCode: 'SE180001' };
const minna = { titleId: '11111111-1111-4111-8111-111111111111', code: 'MINNA1', name: 'Minna 1', author: null, course: { code: 'JPD113', name: 'Tiếng Nhật 1' }, isElective: false, availableCopies: 1, totalCopies: 1, waitingCount: 0, mine: null };
const ctdl = { ...minna, titleId: '22222222-2222-4222-8222-222222222222', code: 'CTDL', name: 'Cấu trúc dữ liệu', course: { code: 'CSD201', name: 'CTDL và giải thuật' }, availableCopies: 0, waitingCount: 1 };
const context = { major: { code: 'SE', name: 'Kỹ thuật phần mềm' }, currentSemester: 2, dailyLimit: 20, remainingToday: 20 };
let picks: unknown;
let remaining: number;

const apiError = (status: number, code: string, message: string) =>
  Object.assign(new Error(message), { isAxiosError: true, response: { status, data: { code, message } } });

const renderBubble = (url = '/student', strict = false) => {
  const tree = (
    <AuthContext.Provider value={{ status: 'authenticated', profile, signIn: vi.fn(), signOut: vi.fn() }}>
      <MemoryRouter initialEntries={[url]}>
        <AssistantBubble />
      </MemoryRouter>
    </AuthContext.Provider>
  );
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
};

const openDialog = async () => {
  renderBubble('/student?assistant=open');
  const dialog = await screen.findByRole('dialog', { name: 'Trợ lý học liệu' });
  await within(dialog).findByText(/Chào Long/);
  return dialog;
};
const say = (dialog: HTMLElement, text: string) => {
  fireEvent.change(within(dialog).getByLabelText('Tin nhắn cho trợ lý'), { target: { value: text } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi' }));
};

beforeEach(() => {
  sessionStorage.clear();
  remaining = 20;
  picks = { source: 'curriculum', semester: 3, books: [minna], coursesWithoutBook: 2, nextOffset: null };
  get.mockReset().mockImplementation(async (url: string) => {
    if (url === '/chat/context') return { data: { ...context, remainingToday: remaining } };
    if (url === '/chat/next-term') return { data: picks };
    if (url === '/chat/search') return { data: [ctdl] };
    if (url.startsWith('/chat/books/')) return { data: { ...(url.includes(ctdl.titleId) ? ctdl : minna), summary: null, summaryAiDrafted: false } };
    throw new Error(url);
  });
  post.mockReset().mockImplementation(async (url: string) => {
    if (url.endsWith('/summary')) {
      remaining = 19;
      return { data: { ...minna, summary: 'Giáo trình sơ cấp.', summaryAiDrafted: true } };
    }
    throw new Error(url);
  });
});

it('greets on open, suggests next-term books, summarises, then books the chosen one', async () => {
  renderBubble();
  fireEvent.click(screen.getByRole('button', { name: 'Mở trợ lý học liệu' }));
  const dialog = await screen.findByRole('dialog', { name: 'Trợ lý học liệu' });
  expect(await within(dialog).findByText(/Chào Long 👋 Bạn đang học kỳ 2 ngành Kỹ thuật phần mềm/)).toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole('button', { name: 'Gợi ý sách kỳ tới' }));
  expect(await within(dialog).findByText('Kỳ 3 mình đề xuất mỗi môn một giáo trình:')).toBeInTheDocument();
  expect(within(dialog).getByText('2 môn thư viện chưa có giáo trình.')).toBeInTheDocument();
  expect(within(dialog).getByText('Giáo trình chính môn Tiếng Nhật 1')).toBeInTheDocument();
  expect(within(dialog).getByText('còn 1/1 bản')).toBeInTheDocument();
  expect(within(dialog).getByText(/Bạn muốn xem tóm tắt cuốn nào không/)).toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole('button', { name: 'Tóm tắt' }));
  expect(await within(dialog).findByText('Giáo trình sơ cấp.')).toBeInTheDocument();
  expect(within(dialog).getByText('Tóm tắt do AI tạo, thư viện chưa kiểm tra')).toBeInTheDocument();
  expect(within(dialog).getByText('Bạn chốt được cuốn này chưa?')).toBeInTheDocument();
  // Viết tóm tắt có thể trừ lượt: số lượt được đọc lại.
  expect(await within(dialog).findByText('Còn 19 lượt hỏi AI hôm nay')).toBeInTheDocument();

  await waitFor(() => expect(within(dialog).getAllByRole('button', { name: 'Chốt cuốn này' }).at(-1)).toBeEnabled());
  fireEvent.click(within(dialog).getAllByRole('button', { name: 'Chốt cuốn này' }).at(-1)!);
  expect(await within(dialog).findByText('Chỉ còn 1 bản thôi, bạn đặt sớm để giữ chỗ nhé!')).toBeInTheDocument();
  post.mockResolvedValueOnce({ data: { request: { id: 'r1', status: 'DangCho', position: 1, awaitingHold: true }, quota: {} } });
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Đặt ngay' })).toBeEnabled());
  fireEvent.click(within(dialog).getByRole('button', { name: 'Đặt ngay' }));
  await waitFor(() => expect(post).toHaveBeenCalledWith('/requests', { titleId: minna.titleId }));
  expect(await within(dialog).findByText(/Đã gửi yêu cầu!/)).toBeInTheDocument();
  expect(within(dialog).queryByRole('button', { name: 'Đặt ngay' })).not.toBeInTheDocument();
});

it('keeps "Xem 3 môn tiếp" under the latest list, below the follow-up question', async () => {
  picks = { source: 'curriculum', semester: 3, books: [minna], coursesWithoutBook: 0, nextOffset: 3 };
  const dialog = await openDialog();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Gợi ý sách kỳ tới' }));
  await within(dialog).findByText(/Bạn muốn xem tóm tắt cuốn nào không/);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xem 3 môn tiếp' }));
  await waitFor(() => expect(get).toHaveBeenCalledWith('/chat/next-term', { params: { offset: 3 } }));
});

it('shows the reason when booking is refused', async () => {
  const dialog = await openDialog();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Gợi ý sách kỳ tới' }));
  fireEvent.click(await within(dialog).findByRole('button', { name: 'Chốt cuốn này' }));
  const order = await within(dialog).findByRole('button', { name: 'Đặt ngay' });
  await waitFor(() => expect(order).toBeEnabled());
  post.mockRejectedValueOnce(apiError(400, 'REQUEST_LIMIT_WAITING', 'Bạn đã có 3 yêu cầu đang chờ'));
  fireEvent.click(order);
  expect(await within(dialog).findByText('Bạn đã có 3 yêu cầu đang chờ')).toBeInTheDocument();
});

it('searches by course name without asking AI after "Tìm sách theo môn"', async () => {
  const dialog = await openDialog();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tìm sách theo môn' }));
  await within(dialog).findByText(/Bạn gõ tên môn hoặc tên sách nhé/);
  say(dialog, 'giải thuật');
  expect(await within(dialog).findByText('Mình tìm được 1 cuốn cho “giải thuật”:')).toBeInTheDocument();
  expect(within(dialog).getByText('hết bản, 1 người chờ')).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
});

it('treats the next message as a course name when the next term is unknown', async () => {
  picks = { source: 'none', semester: null, books: [], coursesWithoutBook: 0, nextOffset: null };
  const dialog = await openDialog();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Gợi ý sách kỳ tới' }));
  await within(dialog).findByText(/Mình chưa biết kỳ tới bạn học môn nào/);
  say(dialog, 'giải thuật');
  await waitFor(() => expect(get).toHaveBeenCalledWith('/chat/search', { params: { q: 'giải thuật' } }));
  expect(post).not.toHaveBeenCalled();
});

it('takes a typed "chốt cuốn này" to mean the book just summarised', async () => {
  picks = { source: 'curriculum', semester: 3, books: [minna, ctdl], coursesWithoutBook: 0, nextOffset: null };
  const dialog = await openDialog();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Gợi ý sách kỳ tới' }));
  fireEvent.click((await within(dialog).findAllByRole('button', { name: 'Tóm tắt' }))[0]!);
  await within(dialog).findByText('Bạn chốt được cuốn này chưa?');
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Xem cuốn khác' })).toBeEnabled());
  post.mockResolvedValueOnce({ data: { intent: 'choose', titleId: null, query: null, usedAi: false, remainingToday: 19 } });
  say(dialog, 'chốt cuốn này');
  expect(await within(dialog).findByRole('button', { name: 'Đặt ngay' })).toBeInTheDocument();
  expect(post).toHaveBeenLastCalledWith('/chat/understand', { message: 'chốt cuốn này', candidates: [minna.titleId, ctdl.titleId] });
});

it('answers an off-topic message with the fixed sentence and suggestions', async () => {
  post.mockResolvedValue({ data: { intent: 'out-of-scope', titleId: null, query: null, usedAi: true, remainingToday: 19 } });
  const dialog = await openDialog();
  say(dialog, 'kể chuyện cười đi');
  expect(await within(dialog).findByText(/Mình chỉ hỗ trợ gợi ý và tóm tắt học liệu của thư viện/)).toBeInTheDocument();
  expect(within(dialog).getByText('Còn 19 lượt hỏi AI hôm nay')).toBeInTheDocument();
});

it('says the daily limit is used up and keeps the suggestion buttons', async () => {
  post.mockRejectedValue(apiError(429, 'CHAT_DAILY_LIMIT', 'Bạn đã dùng hết lượt hỏi hôm nay'));
  const dialog = await openDialog();
  say(dialog, 'hôm nay trời đẹp nhỉ');
  expect(await within(dialog).findByText('Bạn đã dùng hết lượt hỏi hôm nay. Bạn vẫn dùng được các nút gợi ý.')).toBeInTheDocument();
  expect(within(dialog).getByText('Còn 0 lượt hỏi AI hôm nay')).toBeInTheDocument();
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Gợi ý sách kỳ tới' })).toBeEnabled());
});

it('keeps the conversation after closing and reopening', async () => {
  renderBubble();
  fireEvent.click(screen.getByRole('button', { name: 'Mở trợ lý học liệu' }));
  await screen.findByText(/Chào Long/);
  fireEvent.click(screen.getAllByRole('button', { name: 'Đóng trợ lý' })[0]!);
  fireEvent.click(screen.getByRole('button', { name: 'Mở trợ lý học liệu' }));
  expect(await screen.findAllByText(/Chào Long/)).toHaveLength(1);
  expect(get).toHaveBeenCalledTimes(1);
});

it('greets only once in strict mode and restores the conversation after a reload', async () => {
  const first = renderBubble('/student?assistant=open', true);
  await screen.findByText(/Chào Long/);
  expect(screen.getAllByText(/Chào Long/)).toHaveLength(1);
  first.unmount();
  remaining = 7;
  renderBubble('/student?assistant=open');
  expect(await screen.findByText('Còn 7 lượt hỏi AI hôm nay')).toBeInTheDocument();
  expect(screen.getAllByText(/Chào Long/)).toHaveLength(1);
});

it('moves focus into the dialog and gives it back to the bubble on Escape', async () => {
  renderBubble();
  const fab = screen.getByRole('button', { name: 'Mở trợ lý học liệu' });
  fireEvent.click(fab);
  const dialog = await screen.findByRole('dialog', { name: 'Trợ lý học liệu' });
  expect(dialog).toHaveFocus();
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(fab).toHaveFocus();
});
