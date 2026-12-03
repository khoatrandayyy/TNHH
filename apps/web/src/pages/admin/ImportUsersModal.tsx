import { useRef, useState, type ChangeEvent } from 'react';
import { DownloadOutlined, UploadOutlined } from '@ant-design/icons';
import { Button, Flex, Modal, Table, Typography } from 'antd';
import { SEMESTER_MAX, SEMESTER_MIN, USER_CSV_HEADER, USER_CSV_HEADER_WITH_SEMESTER, USER_IMPORT_MAX_ROWS, type ImportPreview, type ImportResult, type ImportResultRow, type ImportRow } from '@dt06/shared';
import { ErrorBanner } from '../../components/ErrorBanner';
import { StatusTag, type StatusKind } from '../../components/StatusTag';
import { api, getErrorMessage } from '../../lib/api';
import { color } from '../../theme/tokens';

const MAX_BYTES = 1024 * 1024;
const SAMPLE = `\uFEFF${USER_CSV_HEADER_WITH_SEMESTER.join(',')}\r\nsv.moi@dt06.test,Nguyễn Văn Mới,SV,SV101,SE,2\r\n`;
const OUTCOME: Record<ImportResultRow['outcome'], { label: string; kind: StatusKind }> = {
  created: { label: 'Đã tạo', kind: 'success' },
  skipped: { label: 'Bỏ qua', kind: 'neutral' },
  failed: { label: 'Lỗi', kind: 'error' },
};

function downloadSample() {
  const url = URL.createObjectURL(new Blob([SAMPLE], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'mau-tai-khoan.csv';
  link.click();
  URL.revokeObjectURL(url);
}

/** Đọc file thành chữ UTF-8 (FileReader chạy được cả trên trình duyệt cũ và trong test). */
const readText = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không đọc được file'));
    reader.readAsText(file, 'utf-8');
  });

interface Props {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}

/** AD-03: chọn file → xem trước lỗi từng dòng → xác nhận → kết quả. */
export function ImportUsersModal({ open, onClose, onImported }: Props) {
  return (
    <Modal title="Nhập tài khoản từ CSV" open={open} onCancel={onClose} width={880} footer={null} destroyOnHidden maskClosable={false}>
      <ImportSteps onClose={onClose} onImported={onImported} />
    </Modal>
  );
}

function ImportSteps({ onClose, onImported }: Pick<Props, 'onClose' | 'onImported'>) {
  const input = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPreview(null);
    setResult(null);
    setError(null);
    if (file.size > MAX_BYTES) {
      setError('File quá lớn (tối đa 1 MB)');
      return;
    }
    setBusy(true);
    try {
      const text = await readText(file);
      setCsv(text);
      setPreview((await api.post<ImportPreview>('/admin/users/import/preview', { csv: text })).data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult((await api.post<ImportResult>('/admin/users/import', { csv })).data);
      setPreview(null);
      onImported();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {!result && (
        <>
          <Typography.Paragraph>
            Cột theo đúng thứ tự: <Typography.Text code>{USER_CSV_HEADER.join(',')}</Typography.Text>. Có thể thêm cột{' '}
            <Typography.Text code>ky_hien_tai</Typography.Text> ({SEMESTER_MIN}–{SEMESTER_MAX}, chỉ cho SV đã có ngành). Vai trò SV hoặc NV. Tối đa{' '}
            {USER_IMPORT_MAX_ROWS} dòng. Email đã có tài khoản sẽ được bỏ qua.
          </Typography.Paragraph>
          <input ref={input} type="file" accept=".csv,text/csv" aria-label="Chọn file CSV" hidden onChange={(e) => void choose(e)} />
          <Flex gap={8} wrap style={{ marginBottom: 16 }}>
            <Button shape="round" className="btn-navy" icon={<UploadOutlined aria-hidden="true" />} loading={busy} onClick={() => input.current?.click()}>
              Chọn file
            </Button>
            <Button shape="round" icon={<DownloadOutlined aria-hidden="true" />} onClick={downloadSample}>
              Tải file mẫu
            </Button>
          </Flex>
        </>
      )}

      {error && <ErrorBanner message={error} />}

      {preview && (
        <>
          <Typography.Paragraph strong>{`${preview.valid} dòng hợp lệ · ${preview.invalid} dòng lỗi · ${preview.existing} email đã có`}</Typography.Paragraph>
          <Table<ImportRow>
            rowKey="line"
            size="small"
            dataSource={preview.rows}
            scroll={{ x: 'max-content', y: 320 }}
            pagination={false}
            columns={[
              { title: 'Dòng', dataIndex: 'line' },
              { title: 'Email', dataIndex: 'email' },
              { title: 'Họ tên', dataIndex: 'fullName' },
              { title: 'Vai trò', dataIndex: 'role' },
              { title: 'Mã SV', dataIndex: 'studentCode' },
              { title: 'Ngành', dataIndex: 'majorCode' },
              { title: 'Kỳ', dataIndex: 'currentSemester' },
              { title: 'Lỗi', render: (_, r) => <span style={{ color: color.text }}>{r.errors.join('; ')}</span>, onCell: (r) => ({ className: r.errors.length ? 'row-alert' : '' }) },
            ]}
          />
          <Flex justify="flex-end" gap={8} style={{ marginTop: 16 }}>
            <Button shape="round" onClick={onClose} disabled={busy}>
              Hủy
            </Button>
            <Button type="primary" shape="round" loading={busy} disabled={preview.invalid > 0 || preview.valid === 0} onClick={() => void confirm()}>
              {`Nhập ${preview.valid} tài khoản`}
            </Button>
          </Flex>
        </>
      )}

      {result && (
        <>
          <Typography.Paragraph strong>{`Đã tạo ${result.created} · bỏ qua ${result.skipped} · lỗi ${result.failed}`}</Typography.Paragraph>
          <Table<ImportResultRow>
            rowKey="line"
            size="small"
            dataSource={result.rows}
            scroll={{ x: 'max-content', y: 320 }}
            pagination={false}
            columns={[
              { title: 'Dòng', dataIndex: 'line' },
              { title: 'Email', dataIndex: 'email' },
              { title: 'Kết quả', render: (_, r) => <StatusTag kind={OUTCOME[r.outcome].kind}>{OUTCOME[r.outcome].label}</StatusTag> },
              { title: 'Thư', render: (_, r) => (r.outcome !== 'created' ? '—' : r.mailSent ? 'Đã gửi link' : 'Chưa gửi được link') },
              { title: 'Ghi chú', render: (_, r) => r.message ?? '' },
            ]}
          />
          <Flex justify="flex-end" style={{ marginTop: 16 }}>
            <Button className="btn-navy" shape="round" onClick={onClose}>
              Đóng
            </Button>
          </Flex>
        </>
      )}
    </>
  );
}
