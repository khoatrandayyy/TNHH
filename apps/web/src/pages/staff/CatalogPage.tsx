import { useCallback, useEffect, useState } from 'react';
import { Button, Form, Input, InputNumber, Modal, Table, Typography } from 'antd';
import { BookOutlined, LinkOutlined, PlusOutlined } from '@ant-design/icons';
import type { AddCopiesResult, CreatedTitle, TitleSearchItem, TitleSearchResult, UpdateSoftCopyResult } from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { ListSkeleton } from '../../components/ListSkeleton';
import { PageHeader } from '../../components/PageHeader';
import { api, getErrorMessage } from '../../lib/api';
import { useNotify } from '../../lib/notify';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import './staff-pages.css';

interface TitleForm {
  code: string;
  name: string;
  author?: string;
}

/** NV-06: danh mục tối giản – thêm đầu sách và bản sao. Không có sửa / xóa trong MVP. */
export function CatalogPage() {
  const notify = useNotify();
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query, 300);
  const [result, setResult] = useState<TitleSearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [titleOpen, setTitleOpen] = useState(false);
  const [copyTarget, setCopyTarget] = useState<TitleSearchItem | null>(null);
  const [softCopyTarget, setSoftCopyTarget] = useState<TitleSearchItem | null>(null);

  const load = useCallback(() => {
    api
      .get<TitleSearchResult>('/catalog/titles', { params: { q: debounced } })
      .then((res) => {
        setResult(res.data);
        setError(null);
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, [debounced]);
  useEffect(load, [load]);

  return (
    <>
      <PageHeader
        title="Danh mục"
        description="Thêm đầu sách và bản sao."
        extra={
          <Button type="primary" shape="round" icon={<PlusOutlined />} onClick={() => setTitleOpen(true)}>
            Thêm đầu sách
          </Button>
        }
      />
      <Input.Search
        aria-label="Lọc theo tên đầu sách"
        placeholder="Lọc theo tên đầu sách"
        allowClear
        size="large"
        style={{ maxWidth: 480, marginBottom: 16 }}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {error && !result ? (
        <ErrorBanner message={`Không tải được danh mục. ${error}`} onRetry={load} />
      ) : !result ? (
        <ListSkeleton variant="row" rows={4} />
      ) : result.items.length === 0 ? (
        <div className="staff-card">
          <EmptyState icon={<BookOutlined />} title={debounced ? `Không tìm thấy “${debounced}”` : 'Chưa có đầu sách nào'} />
        </div>
      ) : (
        <Table<TitleSearchItem>
          className="staff-table"
          rowKey="id"
          dataSource={result.items}
          pagination={false}
          columns={[
            { title: 'Mã', width: 110, render: (_v, t) => <Typography.Text strong>{t.code}</Typography.Text> },
            { title: 'Đầu sách', render: (_v, t) => t.name },
            { title: 'Tác giả', render: (_v, t) => t.author ?? '—' },
            { title: 'Bản sao', width: 90, align: 'right', render: (_v, t) => <span className="num">{t.totalCopies}</span> },
            {
              title: '',
              width: 260,
              render: (_v, t) => (
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  <Button shape="round" icon={<LinkOutlined />} onClick={() => setSoftCopyTarget(t)}>
                    Bản mềm
                  </Button>
                  <Button shape="round" onClick={() => setCopyTarget(t)}>
                    Thêm bản sao
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}

      <AddTitleModal
        open={titleOpen}
        onClose={() => setTitleOpen(false)}
        onCreated={(t) => {
          setTitleOpen(false);
          notify.success({ title: `Đã thêm đầu sách ${t.code}`, description: `${t.name}. Bấm “Thêm bản sao” để có bản cho mượn.` });
          load();
        }}
      />
      <AddCopiesModal
        title={copyTarget}
        onClose={() => setCopyTarget(null)}
        onAdded={(r) => {
          setCopyTarget(null);
          notify.success({
            title: `Đã thêm ${r.barcodes.length} bản ${r.title.name}`,
            description:
              r.pendingHolds > 0
                ? `${r.barcodes.join(', ')} · Sẵn sàng. Có ${r.pendingHolds} yêu cầu mới ở “Cần giữ bản”.`
                : `${r.barcodes.join(', ')} · Sẵn sàng.`,
          });
          load();
        }}
      />
      <SoftCopyModal
        key={softCopyTarget?.id ?? 'none'}
        title={softCopyTarget}
        onClose={() => setSoftCopyTarget(null)}
        onSaved={(r) => {
          setSoftCopyTarget(null);
          notify.success({
            title: r.softCopyUrl ? `Đã gắn bản mềm · ${r.name}` : `Đã gỡ link bản mềm · ${r.name}`,
          });
          load();
        }}
      />
    </>
  );
}

function AddTitleModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (t: CreatedTitle) => void }) {
  const [form] = Form.useForm<TitleForm>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (values: TitleForm) => {
    setSaving(true);
    try {
      const { data } = await api.post<CreatedTitle>('/catalog/titles', { code: values.code, name: values.name, author: values.author || undefined });
      form.resetFields();
      setError(null);
      onCreated(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Thêm đầu sách"
      open={open}
      okText="Thêm đầu sách"
      cancelText="Hủy"
      confirmLoading={saving}
      onOk={() => form.submit()}
      onCancel={() => {
        setError(null);
        onClose();
      }}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" onFinish={(v) => void submit(v)} preserve={false}>
        <Form.Item name="code" label="Mã đầu sách" rules={[{ required: true, pattern: /^[A-Za-z0-9]{2,10}$/, message: 'Gồm 2–10 chữ cái hoặc số, VD GT1' }]}>
          <Input placeholder="GT1" maxLength={10} />
        </Form.Item>
        <Form.Item name="name" label="Tên đầu sách" rules={[{ required: true, whitespace: true, message: 'Nhập tên đầu sách' }]}>
          <Input placeholder="Giải tích 1" maxLength={200} />
        </Form.Item>
        <Form.Item name="author" label="Tác giả">
          <Input maxLength={200} />
        </Form.Item>
        {error && <Typography.Text type="danger">{error}</Typography.Text>}
      </Form>
    </Modal>
  );
}

function AddCopiesModal({ title, onClose, onAdded }: { title: TitleSearchItem | null; onClose: () => void; onAdded: (r: AddCopiesResult) => void }) {
  const [count, setCount] = useState(1);
  const [preview, setPreview] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!title) return;
    let cancelled = false;
    api
      .get<string[]>(`/catalog/titles/${title.id}/next-barcodes`, { params: { count } })
      .then((res) => {
        if (!cancelled) setPreview(res.data);
      })
      .catch(() => {
        if (!cancelled) setPreview([]);
      });
    return () => {
      cancelled = true;
    };
  }, [title, count]);

  const close = () => {
    setCount(1);
    setError(null);
    onClose();
  };

  const submit = async () => {
    if (!title) return;
    setSaving(true);
    try {
      const { data } = await api.post<AddCopiesResult>(`/catalog/titles/${title.id}/copies`, { count });
      setCount(1);
      setError(null);
      onAdded(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={title ? `Thêm bản sao · ${title.name}` : ''}
      open={title !== null}
      okText={`Thêm ${count} bản`}
      okButtonProps={{ type: 'default', className: 'btn-navy', shape: 'round' }}
      cancelButtonProps={{ shape: 'round' }}
      cancelText="Hủy"
      confirmLoading={saving}
      onOk={() => void submit()}
      onCancel={close}
    >
      <Form layout="vertical">
        <Form.Item label="Số bản thêm">
          <InputNumber aria-label="Số bản thêm" min={1} max={50} value={count} onChange={(v) => setCount(v ?? 1)} />
        </Form.Item>
      </Form>
      <div className="code-preview">
        <Typography.Text className="num">Mã sẽ tạo: {preview.length ? preview.join(', ') : '…'}</Typography.Text>
      </div>
      {error && (
        <div style={{ marginTop: 8 }}>
          <Typography.Text type="danger">{error}</Typography.Text>
        </div>
      )}
    </Modal>
  );
}

function SoftCopyModal({
  title,
  onClose,
  onSaved,
}: {
  title: TitleSearchItem | null;
  onClose: () => void;
  onSaved: (r: UpdateSoftCopyResult) => void;
}) {
  const [url, setUrl] = useState(title?.softCopyUrl ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!title) return;
    setSaving(true);
    try {
      const trimmed = url.trim();
      const { data } = await api.patch<UpdateSoftCopyResult>(`/catalog/titles/${title.id}/soft-copy`, {
        softCopyUrl: trimmed === '' ? null : trimmed,
      });
      setError(null);
      onSaved(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={title ? `Link bản mềm · ${title.name}` : ''}
      open={title !== null}
      okText="Lưu link bản mềm"
      okButtonProps={{ type: 'default', className: 'btn-navy', shape: 'round' }}
      cancelButtonProps={{ shape: 'round' }}
      cancelText="Hủy"
      confirmLoading={saving}
      onOk={() => void submit()}
      onCancel={onClose}
    >
      <Form layout="vertical">
        <Form.Item label="URL bản mềm (để trống nếu muốn gỡ link)">
          <Input
            aria-label="URL bản mềm"
            placeholder="https://thu-vien.dt06.test/soft-copy/GT1.pdf"
            maxLength={500}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </Form.Item>
      </Form>
      {error && <Typography.Text type="danger">{error}</Typography.Text>}
    </Modal>
  );
}
