import { useCallback, useEffect, useState } from 'react';
import { Button, DatePicker, Table, Tabs, Typography } from 'antd';
import { AuditOutlined, WarningOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import {
  BORROW_REQUEST_STATUS_LABEL,
  type EndedHoldItem,
  type OverdueLoanItem,
  type ReconciliationReport,
  type RemindOverdueResult,
  type ReshelveItem,
  type ShelveResult,
  type StaffStudentRef,
} from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { ListSkeleton } from '../../components/ListSkeleton';
import { animatedTableComponents } from '../../components/MotionList';
import { StatusTag } from '../../components/StatusTag';
import { useStaffCounts } from '../../layouts/staff-counts';
import { PageHeader } from '../../components/PageHeader';
import { api, getErrorMessage } from '../../lib/api';
import { useNotify } from '../../lib/notify';
import { dayjs, formatDateTime } from '../../lib/time';
import { status } from '../../theme/tokens';
import './staff-pages.css';

const studentText = (s: StaffStudentRef) => `${s.fullName} · ${s.studentCode ?? '—'}`;

/** NV-04: đối chiếu lượt giữ kết thúc, bản chờ về kệ và lượt mượn quá hạn trả. Mặc định 24 giờ gần nhất. */
export function ReconcilePage() {
  const notify = useNotify();
  const { refresh } = useStaffCounts();
  const [range, setRange] = useState<[Dayjs, Dayjs]>(() => [dayjs().subtract(24, 'hour'), dayjs()]);
  const [report, setReport] = useState<ReconciliationReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .get<ReconciliationReport>('/history/reconciliation', { params: { from: range[0].toISOString(), to: range[1].toISOString() } })
      .then((res) => {
        setReport(res.data);
        setError(null);
      })
      .catch((err) => setError(getErrorMessage(err)));
  }, [range]);
  useEffect(load, [load]);

  const shelve = async (item: ReshelveItem) => {
    setBusy(item.copyId);
    try {
      const { data } = await api.post<ShelveResult>(`/history/copies/${item.copyId}/shelve`);
      notify.success({ title: `Đã cất ${data.barcode} về kệ`, description: `${item.title.name} · Sẵn sàng` });
      refresh();
    } catch (err) {
      notify.error({ title: `Không cất được ${item.barcode} về kệ`, description: getErrorMessage(err) });
    } finally {
      setBusy(null);
      load();
    }
  };

  const remind = async (item: OverdueLoanItem) => {
    setBusy(item.loanId);
    try {
      await api.post<RemindOverdueResult>(`/history/loans/${item.loanId}/remind`);
      notify.success({ title: `Đã nhắc ${item.student.fullName} trả ${item.copyBarcode}`, description: item.title.name });
    } catch (err) {
      notify.error({ title: `Không nhắc được ${item.copyBarcode}`, description: getErrorMessage(err) });
    } finally {
      setBusy(null);
      load();
    }
  };

  const header = (
    <PageHeader
      title="Đối chiếu"
      description="Lượt giữ vừa kết thúc, bản chờ về kệ và lượt mượn quá hạn trả."
      extra={
        <DatePicker.RangePicker
          aria-label="Khoảng thời gian"
          showTime={{ format: 'HH:mm' }}
          format="DD/MM/YYYY HH:mm"
          allowClear={false}
          value={range}
          onChange={(v) => {
            if (v?.[0] && v[1]) setRange([v[0], v[1]]);
          }}
        />
      }
    />
  );

  if (error && !report) {
    return (
      <>
        {header}
        <ErrorBanner message={`Không tải được dữ liệu đối chiếu. ${error}`} onRetry={load} />
      </>
    );
  }
  if (!report) {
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
      <Tabs
        className="seg-tabs"
        items={[
          {
            key: 'reshelve',
            label: `Chờ về kệ (${report.reshelve.length})`,
            children: report.reshelve.length ? (
              <Table<ReshelveItem>
                className="staff-table"
                components={animatedTableComponents}
                rowKey="copyId"
                dataSource={report.reshelve}
                pagination={false}
                columns={[
                  { title: 'Bản sao', render: (_v, r) => <Typography.Text strong>{r.barcode}</Typography.Text> },
                  { title: 'Đầu sách', render: (_v, r) => r.title.name },
                  {
                    title: 'Lý do',
                    render: (_v, r) =>
                      r.lastEnded ? (
                        <span className="reason">
                          <WarningOutlined aria-hidden style={{ color: r.lastEnded.status === 'QuaHanNhan' ? status.warning.fg : status.neutral.fg }} />
                          <span>{`${BORROW_REQUEST_STATUS_LABEL[r.lastEnded.status]} · ${r.lastEnded.student.fullName}`}</span>
                        </span>
                      ) : (
                        '—'
                      ),
                  },
                  { title: 'Lúc', render: (_v, r) => <span className="num">{r.lastEnded ? formatDateTime(r.lastEnded.closedAt) : '—'}</span> },
                  {
                    title: '',
                    width: 160,
                    render: (_v, r) => (
                      <Button shape="round" loading={busy === r.copyId} disabled={busy !== null && busy !== r.copyId} onClick={() => void shelve(r)}>
                        Đã cất về kệ
                      </Button>
                    ),
                  },
                ]}
              />
            ) : (
              <EmptyState icon={<AuditOutlined />} title="Không có bản nào chờ về kệ" />
            ),
          },
          {
            key: 'ended',
            label: `Giữ đã kết thúc (${report.endedHolds.length})`,
            children: report.endedHolds.length ? (
              <Table<EndedHoldItem>
                className="staff-table"
                rowKey="requestId"
                dataSource={report.endedHolds}
                pagination={false}
                columns={[
                  { title: 'Bản sao', render: (_v, r) => r.copyBarcode },
                  { title: 'Đầu sách', render: (_v, r) => r.title.name },
                  { title: 'Sinh viên', render: (_v, r) => studentText(r.student) },
                  {
                    title: 'Kết thúc',
                    render: (_v, r) => (
                      <StatusTag kind={r.status === 'QuaHanNhan' ? 'warning' : 'neutral'}>{BORROW_REQUEST_STATUS_LABEL[r.status]}</StatusTag>
                    ),
                  },
                  { title: 'Lúc', render: (_v, r) => formatDateTime(r.closedAt) },
                  { title: 'Hệ thống đã làm', render: (_v, r) => outcomeText(r.outcome) },
                ]}
              />
            ) : (
              <EmptyState icon={<AuditOutlined />} title="Không có lượt giữ nào kết thúc trong khoảng này" hint="Đổi khoảng thời gian ở góc phải để xem thêm." />
            ),
          },
          {
            key: 'overdue',
            label: `Quá hạn trả (${report.overdueLoans.length})`,
            children: report.overdueLoans.length ? (
              <Table<OverdueLoanItem>
                className="staff-table"
                rowKey="loanId"
                dataSource={report.overdueLoans}
                pagination={false}
                columns={[
                  { title: 'Bản sao', render: (_v, r) => r.copyBarcode },
                  { title: 'Đầu sách', render: (_v, r) => r.title.name },
                  { title: 'Người mượn', render: (_v, r) => studentText(r.student) },
                  { title: 'Hạn trả', render: (_v, r) => formatDateTime(r.dueAt) },
                  { title: 'Trễ', render: (_v, r) => <StatusTag kind="error">{r.overdueDays} ngày</StatusTag> },
                  { title: 'Nhắc gần nhất', render: (_v, r) => <span className="num">{r.lastRemindedAt ? formatDateTime(r.lastRemindedAt) : 'Chưa nhắc'}</span> },
                  {
                    title: '',
                    width: 140,
                    render: (_v, r) => (
                      <Button
                        shape="round"
                        aria-label={`Nhắc trả ${r.copyBarcode}`}
                        loading={busy === r.loanId}
                        disabled={busy !== null && busy !== r.loanId}
                        onClick={() => void remind(r)}
                      >
                        Nhắc trả
                      </Button>
                    ),
                  },
                ]}
              />
            ) : (
              <EmptyState icon={<AuditOutlined />} title="Không có lượt mượn nào quá hạn trả" />
            ),
          },
        ]}
      />
    </>
  );
}

function outcomeText(outcome: EndedHoldItem['outcome']): string {
  if (outcome.kind === 'held') return `Đã chuyển cho ${studentText(outcome.student)}`;
  if (outcome.kind === 'shelf') return 'Chờ về kệ';
  return '—';
}
