import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { vi } from 'vitest';
import { ImportUsersModal } from './ImportUsersModal';

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('../../lib/api', () => ({ api: { post }, getErrorMessage: (e: Error) => e.message }));

const csv = 'email,ho_ten,vai_tro,ma_sv,nganh\na@dt06.test,A,SV,A1,SE\nb@dt06.test,,SV,,';
const file = () => new File([csv], 'sv.csv', { type: 'text/csv' });
const pick = () => fireEvent.change(screen.getByLabelText('Chọn file CSV'), { target: { files: [file()] } });

beforeEach(() => vi.clearAllMocks());

it('previews row errors and blocks the import', async () => {
  post.mockResolvedValueOnce({
    data: {
      rows: [
        { line: 2, email: 'a@dt06.test', fullName: 'A', role: 'SV', studentCode: 'A1', majorCode: 'SE', errors: [] },
        { line: 3, email: 'b@dt06.test', fullName: '', role: 'SV', studentCode: '', majorCode: '', errors: ['Thiếu họ tên', 'Sinh viên phải có mã sinh viên'] },
      ],
      valid: 1, invalid: 1, existing: 0,
    },
  });
  render(<ImportUsersModal open onClose={vi.fn()} onImported={vi.fn()} />);
  pick();
  await waitFor(() => expect(post).toHaveBeenCalledWith('/admin/users/import/preview', { csv }));
  expect(await screen.findByText('Thiếu họ tên; Sinh viên phải có mã sinh viên')).toBeInTheDocument();
  expect(screen.getByText('1 dòng hợp lệ · 1 dòng lỗi · 0 email đã có')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Nhập 1 tài khoản/ })).toBeDisabled();
});

it('imports a clean file and shows the per-row result', async () => {
  post
    .mockResolvedValueOnce({ data: { rows: [{ line: 2, email: 'a@dt06.test', fullName: 'A', role: 'SV', studentCode: 'A1', majorCode: 'SE', errors: [] }], valid: 1, invalid: 0, existing: 0 } })
    .mockResolvedValueOnce({ data: { rows: [{ line: 2, email: 'a@dt06.test', outcome: 'created', mailSent: false }], created: 1, skipped: 0, failed: 0 } });
  const onImported = vi.fn();
  render(<ImportUsersModal open onClose={vi.fn()} onImported={onImported} />);
  pick();
  fireEvent.click(await screen.findByRole('button', { name: 'Nhập 1 tài khoản' }));
  await waitFor(() => expect(post).toHaveBeenLastCalledWith('/admin/users/import', { csv }));
  expect(await screen.findByText('Đã tạo 1 · bỏ qua 0 · lỗi 0')).toBeInTheDocument();
  expect(within(screen.getByText('a@dt06.test').closest('tr')!).getByText('Chưa gửi được link')).toBeInTheDocument();
  expect(onImported).toHaveBeenCalled();
});

it('shows a file-level error from the API', async () => {
  post.mockRejectedValueOnce(new Error('Dòng tiêu đề phải là email,ho_ten,vai_tro,ma_sv,nganh'));
  render(<ImportUsersModal open onClose={vi.fn()} onImported={vi.fn()} />);
  pick();
  expect(await screen.findByRole('alert')).toHaveTextContent('Dòng tiêu đề phải là');
});

it('lists the optional current semester column and shows it in the preview', async () => {
  post.mockResolvedValueOnce({
    data: { rows: [{ line: 2, email: 'a@dt06.test', fullName: 'A', role: 'SV', studentCode: 'A1', majorCode: 'SE', currentSemester: '7', errors: [] }], valid: 1, invalid: 0, existing: 0 },
  });
  render(<ImportUsersModal open onClose={vi.fn()} onImported={vi.fn()} />);
  expect(screen.getByRole('dialog')).toHaveTextContent('Có thể thêm cột ky_hien_tai (0–9, chỉ cho SV đã có ngành)');
  pick();
  const row = (await screen.findByText('a@dt06.test')).closest('tr')!;
  expect(screen.getByRole('columnheader', { name: 'Kỳ' })).toBeInTheDocument();
  expect(within(row).getByText('7')).toBeInTheDocument();
});
