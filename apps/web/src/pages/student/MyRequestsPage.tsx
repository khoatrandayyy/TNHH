import { useCallback, useEffect, useState } from 'react';
import { Button, Flex, Tabs, Typography } from 'antd';
import { BookOutlined, InboxOutlined, ReadOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { MyLoan, MyRequest, MyRequestsOverview } from '@dt06/shared';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { ListSkeleton } from '../../components/ListSkeleton';
import { AnimatedItem, AnimatedList } from '../../components/MotionList';
import { StatusTag, type StatusKind } from '../../components/StatusTag';
import { PageHeader } from '../../components/PageHeader';
import { PickupCode } from '../../components/PickupCode';
import { api, getErrorMessage } from '../../lib/api';
import { useNotify } from '../../lib/notify';
import { color, status } from '../../theme/tokens';
import './my-requests.css';

const ACTIVE = new Set(['DangCho', 'DuocGiu']);
const ENDED_LABEL: Record<string, { text: string; kind: StatusKind }> = {
  DaNhan: { text: 'Đã nhận sách', kind: 'success' },
  DaHuy: { text: 'Đã hủy', kind: 'neutral' },
  QuaHanNhan: { text: 'Quá hạn nhận', kind: 'error' },
};
const SOON_MS = 4 * 3600e3;

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** "Còn 1 ngày 23 giờ" / "Còn 45 phút" / "Đã hết hạn". */
export function formatRemaining(ms: number): string {
  if (ms <= 0) return 'Đã hết hạn';
  const minutes = Math.floor(ms / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return `Còn ${days} ngày ${hours} giờ`;
  if (hours > 0) return `Còn ${hours} giờ ${minutes % 60} phút`;
  return `Còn ${minutes} phút`;
}

function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** SV-03 + SV-05: yêu cầu, bản đang giữ, lượt mượn của tôi; hủy yêu cầu. */
export function MyRequestsPage() {
  const notify = useNotify();
  const navigate = useNavigate();
  const now = useNow();
  const [data, setData] = useState<MyRequestsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<MyRequest | null>(null);

  const load = useCallback(() => {
    api
      .get<MyRequestsOverview>('/requests/me')
      .then((res) => {
        setData(res.data);
        setError(null);
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, []);
  useEffect(load, [load]);

  const confirmCancel = async (r: MyRequest) => {
    try {
      await api.post(`/requests/${r.id}/cancel`);
      notify.success({ title: 'Đã hủy yêu cầu', description: r.title.name });
    } catch (err) {
      notify.error({ title: 'Không hủy được yêu cầu', description: getErrorMessage(err) });
    } finally {
      setCancelling(null);
      load();
    }
  };
  const cancel = (r: MyRequest) => setCancelling(r);
  const held = cancelling?.status === 'DuocGiu';
  const cancelSheet = (
    <ConfirmSheet
      open={cancelling !== null}
      tone="danger"
      title={cancelling ? (held ? `Hủy giữ bản “${cancelling.title.name}”?` : `Hủy yêu cầu “${cancelling.title.name}”?`) : ''}
      okText="Hủy yêu cầu"
      cancelText="Giữ yêu cầu"
      onCancel={() => setCancelling(null)}
      onOk={() => (cancelling ? confirmCancel(cancelling) : undefined)}
    >
      {cancelling && (
        <Typography.Paragraph style={{ marginTop: 8 }}>
          {held
            ? `Bản ${cancelling.copyBarcode} sẽ được chuyển ngay cho người kế tiếp trong hàng chờ. Không hoàn tác được.`
            : 'Bạn sẽ rời hàng chờ; muốn mượn lại phải gửi yêu cầu mới và xếp cuối hàng.'}
        </Typography.Paragraph>
      )}
    </ConfirmSheet>
  );

  const header = <PageHeader title="Yêu cầu của tôi" description="Yêu cầu đang chờ, bản đang giữ cho bạn và sách đang mượn." />;
  if (error && !data) {
    return (
      <>
        {header}
        <ErrorBanner message={`Không tải được yêu cầu. ${error}`} onRetry={load} />
      </>
    );
  }
  if (!data) {
    return (
      <>
        {header}
        <ListSkeleton variant="card" />
      </>
    );
  }

  // Được giữ lên đầu (việc cần làm ngay), rồi Đang chờ theo thời điểm gửi.
  const active = data.requests
    .filter((r) => ACTIVE.has(r.status))
    .sort((x, y) => (x.status === y.status ? x.requestedAt.localeCompare(y.requestedAt) : x.status === 'DuocGiu' ? -1 : 1));
  const borrowing = data.loans.filter((l) => l.status === 'DangMuon');
  const ended = data.requests.filter((r) => !ACTIVE.has(r.status));
  const searchButton = (
    <Button type="primary" onClick={() => navigate('/student')}>
      Tìm học liệu
    </Button>
  );

  return (
    <>
      {header}
      <Tabs
        className="seg-tabs"
        items={[
          {
            key: 'active',
            label: `Đang hoạt động (${active.length})`,
            children: active.length ? (
              <List>
                {active.map((r) => (
                  <AnimatedItem key={r.id}>
                    {r.status === 'DuocGiu' ? (
                      <HeldCard r={r} now={now} pickupLocation={data.pickupLocation} onCancel={() => cancel(r)} />
                    ) : (
                      <WaitingCard r={r} onCancel={() => cancel(r)} />
                    )}
                  </AnimatedItem>
                ))}
              </List>
            ) : (
              <EmptyState icon={<BookOutlined />} title="Bạn chưa có yêu cầu nào đang hoạt động" hint="Tìm học liệu rồi gửi yêu cầu hoặc xếp hàng chờ." action={searchButton} />
            ),
          },
          {
            key: 'loans',
            label: `Đang mượn (${borrowing.length})`,
            children: borrowing.length ? (
              <List>
                {borrowing.map((l) => (
                  <LoanCard key={l.id} l={l} now={now} />
                ))}
              </List>
            ) : (
              <EmptyState icon={<ReadOutlined />} title="Bạn không mượn cuốn nào" hint="Sách đã nhận tại quầy sẽ hiện ở đây kèm hạn trả." />
            ),
          },
          {
            key: 'ended',
            label: 'Đã kết thúc',
            children: ended.length ? (
              <List>
                {ended.map((r) => (
                  <EndedCard key={r.id} r={r} />
                ))}
              </List>
            ) : (
              <EmptyState icon={<InboxOutlined />} title="Chưa có yêu cầu nào kết thúc" />
            ),
          },
        ]}
      />
      {cancelSheet}
    </>
  );
}

function List({ children }: { children: React.ReactNode }) {
  return (
    <Flex vertical gap={12} style={{ maxWidth: 860 }}>
      <AnimatedList>{children}</AnimatedList>
    </Flex>
  );
}

function RowCard({ lead, children, action, variant }: { lead?: React.ReactNode; children: React.ReactNode; action?: React.ReactNode; variant?: 'held' | 'soon' | 'overdue' }) {
  return (
    <div className={`request-card${variant ? ` request-card--${variant}` : ''}${variant === 'soon' ? ' request-card--held' : ''}`}>
      <div className="request-card__body">{children}</div>
      {(lead || action) && (
        <Flex align="center" gap={16} className="request-card__side">
          {lead}
          {action}
        </Flex>
      )}
    </div>
  );
}

function CancelButton({ onClick }: { onClick: () => void }) {
  return (
    <Button className="btn-danger-soft" shape="round" onClick={onClick}>
      Hủy yêu cầu
    </Button>
  );
}

function Title({ text, extra }: { text: string; extra?: React.ReactNode }) {
  return (
    <>
      {extra && (
        <Flex gap={8} align="center" wrap className="request-card__tags">
          {extra}
        </Flex>
      )}
      <span className="request-card__title">{text}</span>
    </>
  );
}

function HeldCard({ r, now, pickupLocation, onCancel }: { r: MyRequest; now: number; pickupLocation: string; onCancel: () => void }) {
  const left = r.holdExpiresAt ? new Date(r.holdExpiresAt).getTime() - now : 0;
  const soon = left < SOON_MS;
  return (
    <RowCard variant={soon ? 'soon' : 'held'} action={<CancelButton onClick={onCancel} />}>
      <Title text={r.title.name} extra={<StatusTag kind="info">Được giữ</StatusTag>} />
      <span className="request-card__meta">Bản {r.copyBarcode}</span>
      <div style={{ marginTop: 6 }}>
        Đến lấy tại <strong>{pickupLocation}</strong>
        {r.holdExpiresAt && <> trước <strong className="num">{formatDateTime(r.holdExpiresAt)}</strong></>}
        {' · '}
        <Typography.Text strong style={{ color: soon ? status.warning.fg : color.text }}>
          {soon && left > 0 ? `Sắp hết hạn · ${formatRemaining(left).toLowerCase()}` : formatRemaining(left)}
        </Typography.Text>
      </div>
      {r.pickupCode && (
        <div style={{ marginTop: 12 }}>
          <PickupCode code={r.pickupCode} />
        </div>
      )}
    </RowCard>
  );
}

function WaitingCard({ r, onCancel }: { r: MyRequest; onCancel: () => void }) {
  const position = r.position ?? 1;
  return (
    <RowCard
      lead={
        <Flex vertical align="center" style={{ width: 56 }} aria-label={`Vị trí ${position}`}>
          <span className="num" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1, color: color.link }}>
            #{position}
          </span>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            vị trí
          </Typography.Text>
        </Flex>
      }
      action={<CancelButton onClick={onCancel} />}
    >
      <Title text={r.title.name} extra={<StatusTag kind="warning">Đang chờ</StatusTag>} />
      <Typography.Text className="request-card__meta">
        {r.awaitingHold ? 'Đang chờ thư viện giữ bản' : position > 1 ? `${position - 1} người đứng trước bạn` : 'Bạn đứng đầu hàng, chờ có bản trả về'}
        {' · gửi lúc '}
        <span className="num">{formatDateTime(r.requestedAt)}</span>
      </Typography.Text>
    </RowCard>
  );
}

function LoanCard({ l, now }: { l: MyLoan; now: number }) {
  const overdue = l.isOverdue || new Date(l.dueAt).getTime() < now;
  return (
    <RowCard variant={overdue ? 'overdue' : undefined}>
      <Title text={l.title.name} extra={overdue ? <StatusTag kind="error">Quá hạn trả</StatusTag> : <StatusTag kind="neutral">Đang mượn</StatusTag>} />
      <Typography.Text className="request-card__meta">
        Bản {l.copyBarcode} · hạn trả <strong className="num">{formatDateTime(l.dueAt)}</strong>
      </Typography.Text>
    </RowCard>
  );
}

function EndedCard({ r }: { r: MyRequest }) {
  const label = ENDED_LABEL[r.status] ?? { text: r.status, kind: 'neutral' as const };
  return (
    <RowCard>
      <Title text={r.title.name} extra={<StatusTag kind={label.kind}>{label.text}</StatusTag>} />
      <Typography.Text className="request-card__meta">
        Gửi lúc <span className="num">{formatDateTime(r.requestedAt)}</span>
        {r.closedAt && (
          <>
            {' · kết thúc '}
            <span className="num">{formatDateTime(r.closedAt)}</span>
          </>
        )}
      </Typography.Text>
    </RowCard>
  );
}
