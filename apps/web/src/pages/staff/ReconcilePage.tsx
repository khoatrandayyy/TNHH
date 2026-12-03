import { useCallback, useEffect, useState } from 'react';
import { Button, DatePicker, Skeleton, Table, Tabs, Tag, Typography } from 'antd';
import { AuditOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import {
  BORROW_REQUEST_STATUS_LABEL,
  type EndedHoldItem,
  type OverdueLoanItem,
  type ReconciliationReport,
  type ReshelveItem,
  type ShelveResult,
  type StaffStudentRef,
} from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { api, getErrorMessage } from '../../lib/api';
import { useNotify } from '../../lib/notify';
import { dayjs, formatDateTime } from '../../lib/time';

const studentText = (s: StaffStudentRef) => `${s.fullName} · ${s.studentCode ?? '—'}`;

/** NV-04: đối chiếu lượt giữ kết thúc, bản chờ về kệ và lượt mượn quá hạn trả. Mặc định 24 giờ gần nhất. */
export function ReconcilePage() {
  const notify = useNotify();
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
    } catch (err) {
      notify.error({ title: `Không cất được ${item.barcode} về kệ`, description: getErrorMessage(err) });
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
        <EmptyState icon={<AuditOutlined />} title="Không tải được dữ liệu đối chiếu" hint={error} action={<Button onClick={load}>Thử lại</Button>} />
      </>
    );
  }
  if (!report) {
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
      <Tabs
        items={[
          {
            key: 'reshelve',
            label: `Chờ về kệ (${report.reshelve.length})`,
            children: report.reshelve.length ? (
              <Table<ReshelveItem>
                rowKey="copyId"
                dataSource={report.reshelve}
                pagination={false}
                columns={[
                  { title: 'Bản sao', render: (_v, r) => <Typography.Text strong>{r.barcode}</Typography.Text> },
                  { title: 'Đầu sách', render: (_v, r) => r.title.name },
                  {
                    title: 'Lý do',
                    render: (_v, r) =>
                      r.lastEnded ? `${BORROW_REQUEST_STATUS_LABEL[r.lastEnded.status]} · ${r.lastEnded.student.fullName}` : '—',
                  },
                  { title: 'Lúc', render: (_v, r) => (r.lastEnded ? formatDateTime(r.lastEnded.closedAt) : '—') },
                  {
                    title: '',
                    width: 160,
                    render: (_v, r) => (
                      <Button loading={busy === r.copyId} disabled={busy !== null && busy !== r.copyId} onClick={() => void shelve(r)}>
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
                rowKey="requestId"
                dataSource={report.endedHolds}
                pagination={false}
                columns={[
                  { title: 'Bản sao', render: (_v, r) => r.copyBarcode },
                  { title: 'Đầu sách', render: (_v, r) => r.title.name },
                  { title: 'Sinh viên', render: (_v, r) => studentText(r.student) },
                  {
                    title: 'Kết thúc',
                    render: (_v, r) => <Tag color={r.status === 'QuaHanNhan' ? 'error' : undefined}>{BORROW_REQUEST_STATUS_LABEL[r.status]}</Tag>,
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
                rowKey="loanId"
                dataSource={report.overdueLoans}
                pagination={false}
                columns={[
                  { title: 'Bản sao', render: (_v, r) => r.copyBarcode },
                  { title: 'Đầu sách', render: (_v, r) => r.title.name },
                  { title: 'Người mượn', render: (_v, r) => studentText(r.student) },
                  { title: 'Hạn trả', render: (_v, r) => formatDateTime(r.dueAt) },
                  { title: 'Trễ', render: (_v, r) => <Tag color="error">{r.overdueDays} ngày</Tag> },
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
