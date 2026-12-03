import { useCallback, useEffect, useRef, useState } from 'react';
import { AutoComplete, Button, Flex, Table, Typography } from 'antd';
import { ExclamationCircleOutlined, InboxOutlined, ReloadOutlined } from '@ant-design/icons';
import { COPY_STATUS_LABEL, type AssignHoldResult, type PendingHoldItem } from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { ListSkeleton } from '../../components/ListSkeleton';
import { animatedTableComponents } from '../../components/MotionList';
import { PageHeader } from '../../components/PageHeader';
import { StatusTag } from '../../components/StatusTag';
import { useStaffCounts } from '../../layouts/staff-counts';
import { api, getErrorMessage } from '../../lib/api';
import { useNotify } from '../../lib/notify';
import { formatDateTime } from '../../lib/time';
import './staff-pages.css';

type Focusable = { focus: () => void };

/** NV-01: "Cần giữ bản" – trang chủ nhân viên. Xếp theo thứ tự hàng chờ (BR-04). Hàng đầu là việc đang làm. */
export function PendingHoldsPage() {
  const notify = useNotify();
  const { refresh } = useStaffCounts();
  const [items, setItems] = useState<PendingHoldItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ requestId: string; message: string } | null>(null);
  const inputs = useRef<Record<string, Focusable | null>>({});
  const focusFirstAfterLoad = useRef(false);

  /** Tải lại danh sách; trả về danh sách mới (null nếu lỗi) để người gọi quyết định tiếp. */
  const load = useCallback(
    () =>
      api
        .get<PendingHoldItem[]>('/holds/pending')
        .then((res) => {
          setItems(res.data);
          setError(null);
          return res.data;
        })
        .catch((err) => {
          setError(getErrorMessage(err));
          return null;
        }),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  // Quầy quét liên tục: sau khi giữ xong, ô mã của hàng kế tiếp (nay là hàng đầu) nhận focus.
  useEffect(() => {
    if (!focusFirstAfterLoad.current || !items?.length) return;
    focusFirstAfterLoad.current = false;
    inputs.current[items[0].requestId]?.focus();
  }, [items]);

  const codeFor = (item: PendingHoldItem) => codes[item.requestId] ?? item.copies[0]?.barcode ?? '';

  const assign = async (item: PendingHoldItem) => {
    const barcode = codeFor(item).trim();
    if (!barcode) {
      notify.warning({ title: 'Chưa có mã bản sao', description: 'Quét hoặc gõ mã bản sao rồi bấm Giữ bản.' });
      return;
    }
    setBusy(item.requestId);
    setConflict(null);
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
      focusFirstAfterLoad.current = true;
      refresh();
      setBusy(null);
      void load();
    } catch (err) {
      const message = getErrorMessage(err);
      const fresh = await load();
      setBusy(null);
      // Hàng lỗi còn trong danh sách: báo tại chỗ. Hàng đã biến mất (SV hủy / người khác giữ): thông báo nổi để không mất lý do.
      if (fresh && !fresh.some((i) => i.requestId === item.requestId)) {
        notify.error({ title: 'Không giữ được bản', description: message });
      } else {
        setConflict({ requestId: item.requestId, message });
      }
    }
  };

  const header = (
    <PageHeader
      title="Cần giữ bản"
      description="Xếp theo thứ tự hàng chờ. Quét hoặc gõ mã bản sao rồi bấm Giữ bản."
      extra={
        <Button shape="round" icon={<ReloadOutlined />} onClick={() => void load()}>
          Làm mới
        </Button>
      }
    />
  );

  if (error && !items) {
    return (
      <>
        {header}
        <ErrorBanner message={`Không tải được danh sách. ${error}`} onRetry={() => void load()} />
      </>
    );
  }
  if (!items) {
    return (
      <>
        {header}
        <ListSkeleton variant="row" rows={4} />
      </>
    );
  }

  return (
    <>
      {header}
      {items.length === 0 ? (
        <div className="staff-card">
          <EmptyState icon={<InboxOutlined />} title="Chưa có việc cần giữ bản" hint="Khi sinh viên gửi yêu cầu cho đầu sách còn bản, việc giữ bản sẽ hiện ở đây." />
        </div>
      ) : (
        <Table<PendingHoldItem>
          className="staff-table"
          rowKey="requestId"
          dataSource={items}
          pagination={false}
          components={animatedTableComponents}
          rowClassName={(_r, index) => (index === 0 ? 'row-current' : '')}
          expandable={{
            showExpandColumn: false,
            expandedRowKeys: conflict ? [conflict.requestId] : [],
            rowExpandable: (r) => conflict?.requestId === r.requestId,
            expandedRowRender: () =>
              conflict && (
                <Flex role="alert" align="center" gap={8} className="row-alert">
                  <ExclamationCircleOutlined aria-hidden />
                  <strong>Không giữ được bản</strong>
                  <span>{conflict.message}</span>
                </Flex>
              ),
          }}
          columns={[
            { title: '#', width: 48, render: (_v, _r, i) => <span className="num">{i + 1}</span> },
            {
              title: 'Đầu sách',
              render: (_v, r) => (
                <Flex vertical gap={4}>
                  <Typography.Text strong>{r.title.name}</Typography.Text>
                  <FreeCopies item={r} />
                </Flex>
              ),
            },
            {
              title: 'Sinh viên',
              render: (_v, r) => (
                <Flex vertical gap={2}>
                  <span>{r.student.fullName}</span>
                  <span className="staff-muted num">
                    {r.student.studentCode ?? '—'} · vị trí #{r.position}
                  </span>
                </Flex>
              ),
            },
            { title: 'Gửi lúc', width: 150, render: (_v, r) => <span className="num">{formatDateTime(r.requestedAt)}</span> },
            {
              title: 'Bản sao để giữ',
              width: 320,
              render: (_v, r, index) => (
                <Flex gap={8}>
                  <AutoComplete
                    ref={(el) => {
                      inputs.current[r.requestId] = el as Focusable | null;
                    }}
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
                  <Button
                    type={index === 0 ? 'primary' : 'default'}
                    shape="round"
                    loading={busy === r.requestId}
                    disabled={busy !== null && busy !== r.requestId}
                    onClick={() => void assign(r)}
                  >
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

/** "Sẵn sàng: GT1-001, GT1-004 · Chờ về kệ: GT1-002" – giữ nguyên câu chữ; màu theo nhóm đầu tiên. */
function FreeCopies({ item }: { item: PendingHoldItem }) {
  const groups = (['SanSang', 'ChoVeKe'] as const)
    .map((s) => ({ status: s, codes: item.copies.filter((c) => c.status === s).map((c) => c.barcode) }))
    .filter((g) => g.codes.length > 0);
  if (groups.length === 0) return <StatusTag kind="neutral">Hết bản rảnh</StatusTag>;
  return (
    <StatusTag wrap kind={groups[0].status === 'SanSang' ? 'success' : 'warning'}>
      {groups.map((g) => `${COPY_STATUS_LABEL[g.status]}: ${g.codes.join(', ')}`).join(' · ')}
    </StatusTag>
  );
}
