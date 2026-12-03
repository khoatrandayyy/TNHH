import { useCallback, useEffect, useState } from 'react';
import { AutoComplete, Button, Flex, Skeleton, Table, Tag, Typography } from 'antd';
import { InboxOutlined, ReloadOutlined } from '@ant-design/icons';
import { COPY_STATUS_LABEL, type AssignHoldResult, type PendingHoldItem } from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { api, getErrorMessage } from '../../lib/api';
import { useNotify } from '../../lib/notify';
import { formatDateTime } from '../../lib/time';

/** NV-01: "Cần giữ bản" – trang chủ nhân viên. Xếp theo thứ tự hàng chờ (BR-04). */
export function PendingHoldsPage() {
  const notify = useNotify();
  const [items, setItems] = useState<PendingHoldItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .get<PendingHoldItem[]>('/holds/pending')
      .then((res) => {
        setItems(res.data);
        setError(null);
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, []);
  useEffect(load, [load]);

  const codeFor = (item: PendingHoldItem) => codes[item.requestId] ?? item.copies[0]?.barcode ?? '';

  const assign = async (item: PendingHoldItem) => {
    const barcode = codeFor(item).trim();
    if (!barcode) {
      notify.warning({ title: 'Chưa có mã bản sao', description: 'Quét hoặc gõ mã bản sao rồi bấm Giữ bản.' });
      return;
    }
    setBusy(item.requestId);
    try {
      const { data } = await api.post<AssignHoldResult>('/holds/assign', { requestId: item.requestId, barcode });
      notify.success({
        title: `Đã giữ ${data.copyBarcode} cho ${data.student.fullName}`,
        description: `${data.title.name} · hạn giữ ${formatDateTime(data.holdExpiresAt)}. Sinh viên đã được báo.`,
      });
      setCodes((prev) => {
        const next = { ...prev };
        delete next[item.requestId];
        return next;
      });
    } catch (err) {
      notify.error({ title: 'Không giữ được bản', description: getErrorMessage(err) });
    } finally {
      setBusy(null);
      load();
    }
  };

  const header = (
    <PageHeader
      title="Cần giữ bản"
      description="Xếp theo thứ tự hàng chờ. Quét hoặc gõ mã bản sao rồi bấm Giữ bản."
      extra={
        <Button icon={<ReloadOutlined />} onClick={load}>
          Làm mới
        </Button>
      }
    />
  );

  if (error && !items) {
    return (
      <>
        {header}
        <EmptyState icon={<InboxOutlined />} title="Không tải được danh sách" hint={error} action={<Button onClick={load}>Thử lại</Button>} />
      </>
    );
  }
  if (!items) {
    return (
      <>
        {header}
        <Skeleton active paragraph={{ rows: 5 }} />
      </>
    );
  }

  return (
    <>
      {header}
      {items.length === 0 ? (
        <EmptyState icon={<InboxOutlined />} title="Chưa có việc cần giữ bản" hint="Khi sinh viên gửi yêu cầu cho đầu sách còn bản, việc giữ bản sẽ hiện ở đây." />
      ) : (
        <Table<PendingHoldItem>
          rowKey="requestId"
          dataSource={items}
          pagination={false}
          columns={[
            { title: '#', width: 48, render: (_v, _r, i) => i + 1 },
            {
              title: 'Đầu sách',
              render: (_v, r) => (
                <Flex vertical gap={2}>
                  <Typography.Text strong>{r.title.name}</Typography.Text>
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    {freeCopiesText(r)}
                  </Typography.Text>
                </Flex>
              ),
            },
            {
              title: 'Sinh viên',
              render: (_v, r) => (
                <Flex vertical gap={2}>
                  <span>{r.student.fullName}</span>
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    {r.student.studentCode ?? '—'} · vị trí #{r.position}
                  </Typography.Text>
                </Flex>
              ),
            },
            { title: 'Gửi lúc', width: 150, render: (_v, r) => formatDateTime(r.requestedAt) },
            {
              title: 'Bản sao để giữ',
              width: 320,
              render: (_v, r, index) => (
                <Flex gap={8}>
                  <AutoComplete
                    aria-label={`Mã bản sao cho ${r.student.fullName}`}
                    style={{ width: 170 }}
                    placeholder="Mã bản sao"
                    value={codeFor(r)}
                    options={r.copies.map((c) => ({ value: c.barcode, label: `${c.barcode} · ${COPY_STATUS_LABEL[c.status]}` }))}
                    onChange={(value) => setCodes((prev) => ({ ...prev, [r.requestId]: value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void assign(r);
                    }}
                  />
                  <Button type={index === 0 ? 'primary' : 'default'} loading={busy === r.requestId} disabled={busy !== null && busy !== r.requestId} onClick={() => void assign(r)}>
                    Giữ bản
                  </Button>
                </Flex>
              ),
            },
          ]}
        />
      )}
    </>
  );
}

/** "Sẵn sàng: GT1-001, GT1-004 · Chờ về kệ: GT1-002". */
function freeCopiesText(item: PendingHoldItem): React.ReactNode {
  const groups = (['SanSang', 'ChoVeKe'] as const)
    .map((status) => ({ status, codes: item.copies.filter((c) => c.status === status).map((c) => c.barcode) }))
    .filter((g) => g.codes.length > 0);
  if (groups.length === 0) return <Tag>Hết bản rảnh</Tag>;
  return groups.map((g) => `${COPY_STATUS_LABEL[g.status]}: ${g.codes.join(', ')}`).join(' · ');
}
