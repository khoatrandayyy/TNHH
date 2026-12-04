import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App as AntApp } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import type { AdminUserList } from '@dt06/shared';
import { UsersPage } from './UsersPage';

const { get, post, patch } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('../../lib/api', () => ({ api: { get, post, patch }, getErrorMessage: () => 'lỗi mạng' }));

const list: AdminUserList = {
  items: [
    { id: 'u1', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001', major: { code: 'SE', name: 'Kỹ thuật phần mềm' }, currentSemester: 2, disabled: false, createdAt: '2026-12-01T00:00:00Z' },
    { id: 'u2', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null, major: null, currentSemester: null, disabled: true, createdAt: '2026-12-01T00:00:00Z' },
  ],
  total: 2, page: 1, pageSize: 20,
};

beforeEach(() => {
  vi.clearAllMocks();
  get.mockImplementation((url: string) => Promise.resolve({ data: url === '/admin/majors' ? [{ code: 'SE', name: 'Kỹ thuật phần mềm' }] : list }));
});
const renderPage = () =>
  render(
    <AntApp>
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>
    </AntApp>,
  );

it('lists users with role, major and status', async () => {
  renderPage();
  const row = (await screen.findByText('Nguyễn Văn A')).closest('tr')!;
  expect(within(row).getByText('SE180001')).toBeInTheDocument();
  expect(within(row).getByText('SE · kỳ 2')).toBeInTheDocument();
  expect(within(screen.getByText('Phạm Thủ Thư').closest('tr')!).getByText('Đã khoá')).toBeInTheDocument();
});

it('searches and filters through the API', async () => {
  renderPage();
  await screen.findByText('Nguyễn Văn A');
  fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm người dùng' }), { target: { value: 'nguyen' } });
  await waitFor(() => expect(get).toHaveBeenLastCalledWith('/admin/users', { params: expect.objectContaining({ q: 'nguyen', page: 1 }) }));
});

it('creates a student and tells the admin the link was sent', async () => {
  post.mockResolvedValue({ data: { user: list.items[0], mailSent: true } });
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Thêm tài khoản' }));
  const dialog = await screen.findByRole('dialog', { name: 'Thêm tài khoản' });
  fireEvent.change(within(dialog).getByLabelText('Email'), { target: { value: 'moi@dt06.test' } });
  fireEvent.change(within(dialog).getByLabelText('Họ tên'), { target: { value: 'Người Mới' } });
  fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Ngành' }));
  fireEvent.click(await screen.findByTitle('SE – Kỹ thuật phần mềm'));
  fireEvent.change(within(dialog).getByLabelText('Mã sinh viên'), { target: { value: ' se180901 ' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo và gửi link' }));
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith('/admin/users', { email: 'moi@dt06.test', fullName: 'Người Mới', role: 'SV', studentCode: 'SE180901', majorCode: 'SE', currentSemester: null }),
  );
  expect(await screen.findByText('Đã tạo tài khoản và gửi link đặt mật khẩu tới sv.a@dt06.test')).toBeInTheDocument();
});

it('checks the student code against the major before sending', async () => {
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Thêm tài khoản' }));
  const dialog = await screen.findByRole('dialog', { name: 'Thêm tài khoản' });
  fireEvent.change(within(dialog).getByLabelText('Email'), { target: { value: 'moi@dt06.test' } });
  fireEvent.change(within(dialog).getByLabelText('Họ tên'), { target: { value: 'Người Mới' } });
  fireEvent.change(within(dialog).getByLabelText('Mã sinh viên'), { target: { value: 'SV001' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo và gửi link' }));
  expect(await within(dialog).findByText('Sinh viên phải có ngành')).toBeInTheDocument();
  fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Ngành' }));
  fireEvent.click(await screen.findByTitle('SE – Kỹ thuật phần mềm'));
  expect(await within(dialog).findByText('Mã sinh viên phải là SE + 6 chữ số, ví dụ SE180001')).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
});

it('only lets a student with a major have a current semester', async () => {
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Thêm tài khoản' }));
  const dialog = await screen.findByRole('dialog', { name: 'Thêm tài khoản' });
  expect(within(dialog).getByRole('spinbutton', { name: 'Kỳ hiện tại' })).toBeDisabled();
});

it('edits the current semester of a student', async () => {
  patch.mockResolvedValue({ data: { ...list.items[0], currentSemester: 3 } });
  renderPage();
  const row = (await screen.findByText('Nguyễn Văn A')).closest('tr')!;
  fireEvent.click(within(row).getByRole('button', { name: 'Sửa Nguyễn Văn A' }));
  const dialog = await screen.findByRole('dialog', { name: 'Sửa tài khoản' });
  const semester = within(dialog).getByRole('spinbutton', { name: 'Kỳ hiện tại' });
  expect(semester).toBeEnabled();
  expect(semester).toHaveValue('2');
  fireEvent.change(semester, { target: { value: '3' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
  await waitFor(() =>
    expect(patch).toHaveBeenCalledWith('/admin/users/u1', { fullName: 'Nguyễn Văn A', studentCode: 'SE180001', majorCode: 'SE', currentSemester: 3 }),
  );
  expect(await within(row).findByText('SE · kỳ 3')).toBeInTheDocument();
});

it('warns when the account was created but the mail failed', async () => {
  post.mockResolvedValue({ data: { user: list.items[0], mailSent: false } });
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Thêm tài khoản' }));
  const dialog = await screen.findByRole('dialog', { name: 'Thêm tài khoản' });
  fireEvent.click(within(dialog).getByRole('radio', { name: 'Nhân viên' }));
  fireEvent.change(within(dialog).getByLabelText('Email'), { target: { value: 'nv@dt06.test' } });
  fireEvent.change(within(dialog).getByLabelText('Họ tên'), { target: { value: 'NV' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo và gửi link' }));
  expect(await screen.findByText(/chưa gửi được link/)).toBeInTheDocument();
});

it('resends the link, then disables after confirmation', async () => {
  post.mockResolvedValue({ data: { sent: true } });
  renderPage();
  const row = (await screen.findByText('Nguyễn Văn A')).closest('tr')!;
  fireEvent.click(within(row).getByRole('button', { name: 'Gửi lại link cho Nguyễn Văn A' }));
  await waitFor(() => expect(post).toHaveBeenCalledWith('/admin/users/u1/password-link'));
  post.mockResolvedValue({ data: { ...list.items[0], disabled: true } });
  fireEvent.click(within(row).getByRole('button', { name: 'Khoá Nguyễn Văn A' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Khoá tài khoản' }));
  await waitFor(() => expect(post).toHaveBeenCalledWith('/admin/users/u1/disable'));
  expect(await within(row).findByText('Đã khoá')).toBeInTheDocument();
  expect(within(row).getByRole('button', { name: 'Gửi lại link cho Nguyễn Văn A' })).toBeDisabled();
});

it('shows an error with retry when the list fails', async () => {
  get.mockRejectedValueOnce(new Error('x'));
  renderPage();
  expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được danh sách: lỗi mạng');
});
