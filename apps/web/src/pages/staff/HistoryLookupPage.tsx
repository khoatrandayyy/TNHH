import { useState } from 'react';
import { HistoryOutlined, SearchOutlined, SettingOutlined } from '@ant-design/icons';
import {
  Button,
  Card,
  Col,
  Flex,
  Input,
  Row,
  Segmented,
  Table,
  Timeline,
  Typography,
} from 'antd';
import {
  COPY_STATUS_LABEL,
  type CopyStatus,
  type HistoryCopyItem,
  type HistoryTimelineResult,
  type TitleHistoryDetail,
  type TitleSearchItem,
  type TitleSearchResult,
} from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { ListSkeleton } from '../../components/ListSkeleton';
import { StatusTag, type StatusKind } from '../../components/StatusTag';
import { PageHeader } from '../../components/PageHeader';
import { api, getErrorMessage } from '../../lib/api';
import { formatDateTime } from '../../lib/time';
import { color, radius } from '../../theme/tokens';
import './staff-pages.css';

type LookupMode = 'title' | 'copy' | 'student';

const MODE_OPTIONS = [
  { label: 'Đầu sách', value: 'title' },
  { label: 'Bản sao', value: 'copy' },
  { label: 'Sinh viên', value: 'student' },
];

const PLACEHOLDER: Record<LookupMode, string> = {
  title: 'Tên đầu sách (VD: Giải tích 1)',
  copy: 'Mã bản sao (VD: GT1-001)',
  student: 'Mã SV hoặc email (VD: SE180001)',
};

const COPY_TAG_KIND: Record<CopyStatus, StatusKind> = {
  SanSang: 'success',
  DangGiu: 'info',
  DangMuon: 'neutral',
  ChoVeKe: 'warning',
};

/** NV-05 (BR-12): tra cứu bản sao / hàng chờ theo đầu sách và dòng thời gian lịch sử. */
export function HistoryLookupPage() {
  const [mode, setMode] = useState<LookupMode>('title');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [titleMatches, setTitleMatches] = useState<TitleSearchItem[]>([]);
  const [titleDetail, setTitleDetail] = useState<TitleHistoryDetail | null>(null);
  const [selectedBarcode, setSelectedBarcode] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<HistoryTimelineResult | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);

  const loadCopyTimeline = async (barcode: string) => {
    setSelectedBarcode(barcode);
    setTimelineLoading(true);
    try {
      const res = await api.get<HistoryTimelineResult>('/history-lookup/timeline', {
        params: { mode: 'copy', q: barcode },
      });
      setTimeline(res.data);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setTimelineLoading(false);
    }
  };

  const loadTitleDetail = async (titleId: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<TitleHistoryDetail>(`/history-lookup/titles/${titleId}`);
      setTitleDetail(res.data);
      const firstBarcode = res.data.copies[0]?.barcode ?? null;
      if (firstBarcode) {
        await loadCopyTimeline(firstBarcode);
      } else {
        setSelectedBarcode(null);
        setTimeline(null);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const runSearch = async (raw: string) => {
    const q = raw.trim();
    if (!q) {
      setError('Vui lòng nhập từ khóa tra cứu');
      return;
    }
    setError(null);
    if (mode === 'title') {
      setLoading(true);
      try {
        const res = await api.get<TitleSearchResult>('/catalog/titles', { params: { q } });
        setTitleMatches(res.data.items);
        if (res.data.items.length === 0) {
          setTitleDetail(null);
          setTimeline(null);
          setSelectedBarcode(null);
        } else {
          await loadTitleDetail(res.data.items[0].id);
        }
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    setTitleMatches([]);
    setTitleDetail(null);
    setSelectedBarcode(null);
    setLoading(true);
    try {
      const res = await api.get<HistoryTimelineResult>('/history-lookup/timeline', {
        params: { mode, q },
      });
      setTimeline(res.data);
    } catch (err) {
      setTimeline(null);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const onModeChange = (next: LookupMode) => {
    setMode(next);
    setError(null);
    setTitleMatches([]);
    setTitleDetail(null);
    setSelectedBarcode(null);
    setTimeline(null);
  };

  return (
    <>
      <PageHeader
        title="Tra lịch sử"
        description="Tra theo đầu sách để xem trạng thái từng bản sao & hàng chờ, hoặc theo bản sao / sinh viên để xem nhật ký BR-12."
      />

      <Card style={{ borderRadius: radius.card, marginBottom: 16 }}>
        <Flex gap={12} wrap align="center">
          <Segmented
            value={mode}
            options={MODE_OPTIONS}
            onChange={(val) => onModeChange(val as LookupMode)}
          />
          <Input.Search
            aria-label={PLACEHOLDER[mode]}
            placeholder={PLACEHOLDER[mode]}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onSearch={(val) => void runSearch(val)}
            enterButton={
              <Button className="btn-navy" icon={<SearchOutlined />}>
                Tra cứu
              </Button>
            }
            style={{ flex: '1 1 320px', maxWidth: 520 }}
            allowClear
          />
        </Flex>

        {mode === 'title' && titleMatches.length > 1 && (
          <Flex gap={8} wrap style={{ marginTop: 12 }}>
            <Typography.Text type="secondary">Đầu sách khớp:</Typography.Text>
            {titleMatches.slice(0, 6).map((t) => (
              <Button
                key={t.id}
                size="small"
                shape="round"
                className={titleDetail?.title.id === t.id ? 'btn-navy' : undefined}
                aria-pressed={titleDetail?.title.id === t.id}
                onClick={() => void loadTitleDetail(t.id)}
              >
                {t.name} ({t.code})
              </Button>
            ))}
          </Flex>
        )}
      </Card>

      {error && <ErrorBanner message={error} />}

      {loading && <ListSkeleton variant="row" rows={4} />}

      {!loading && mode === 'title' && titleDetail && (
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={14}>
            <Card
              title={`${titleDetail.title.name} · Bản sao (${titleDetail.copies.length})`}
              size="small"
              style={{ borderRadius: radius.card, marginBottom: 16 }}
            >
              <Table<HistoryCopyItem>
                rowKey="id"
                size="small"
                pagination={false}
                dataSource={titleDetail.copies}
                className="staff-table--select"
                rowClassName={(record) => (selectedBarcode === record.barcode ? 'row-selected' : '')}
                onRow={(record) => ({
                  onClick: () => void loadCopyTimeline(record.barcode),
                  'aria-selected': selectedBarcode === record.barcode,
                  style: { cursor: 'pointer' },
                })}
                columns={[
                  {
                    title: 'Mã bản',
                    dataIndex: 'barcode',
                    render: (v: string) => <span className="num" style={{ fontWeight: 600 }}>{v}</span>,
                  },
                  {
                    title: 'Trạng thái',
                    dataIndex: 'status',
                    render: (s: CopyStatus) => (
                      <StatusTag kind={COPY_TAG_KIND[s]}>{COPY_STATUS_LABEL[s]}</StatusTag>
                    ),
                  },
                  {
                    title: 'Người liên quan',
                    render: (_, r) => {
                      if (!r.holder) return <Typography.Text type="secondary">—</Typography.Text>;
                      const label = r.holder.user.studentCode
                        ? `${r.holder.user.fullName} (${r.holder.user.studentCode})`
                        : r.holder.user.fullName;
                      return (
                        <div>
                          <div>{label}</div>
                          <Typography.Text type={r.holder.isOverdue ? 'danger' : 'secondary'} style={{ fontSize: 12 }}>
                            {r.holder.kind === 'HOLD' ? 'Hạn giữ' : 'Hạn trả'}: {formatDateTime(r.holder.until)}
                            {r.holder.isOverdue ? ' · Quá hạn trả' : ''}
                          </Typography.Text>
                        </div>
                      );
                    },
                  },
                ]}
              />
            </Card>

            <Card
              title={`Hàng chờ FIFO (${titleDetail.waitlist.length})`}
              size="small"
              style={{ borderRadius: radius.card }}
            >
              {titleDetail.waitlist.length === 0 ? (
                <Typography.Text type="secondary">Không có sinh viên nào đang chờ.</Typography.Text>
              ) : (
                <Table
                  rowKey="requestId"
                  size="small"
                  pagination={false}
                  dataSource={titleDetail.waitlist}
                  columns={[
                    { title: '#', dataIndex: 'position', width: 48, render: (p: number) => <span className="num">#{p}</span> },
                    {
                      title: 'Sinh viên',
                      render: (_, w) => (
                        <Flex gap={8} align="center" wrap>
                          <span>{w.user.studentCode ? `${w.user.fullName} · ${w.user.studentCode}` : w.user.fullName}</span>
                          {w.isStudyingRelatedCourse && <StatusTag kind="info">Đang học môn liên quan kỳ này</StatusTag>}
                        </Flex>
                      ),
                    },
                    {
                      title: 'Thời điểm gửi',
                      dataIndex: 'requestedAt',
                      render: (v: string) => <span className="num">{formatDateTime(v)}</span>,
                    },
                  ]}
                />
              )}
            </Card>
          </Col>

          <Col xs={24} lg={10}>
            <TimelineCard timeline={timeline} loading={timelineLoading} />
          </Col>
        </Row>
      )}

      {!loading && mode !== 'title' && timeline && <TimelineCard timeline={timeline} loading={false} />}

      {!loading && !error && !titleDetail && !timeline && (
        <Card style={{ borderRadius: radius.card }}>
          <EmptyState
            icon={<HistoryOutlined />}
            title="Nhập thông tin để tra cứu"
            hint="Chọn chế độ Đầu sách, Bản sao hoặc Sinh viên rồi bấm Tra cứu."
          />
        </Card>
      )}
    </>
  );
}

function TimelineCard({ timeline, loading }: { timeline: HistoryTimelineResult | null; loading: boolean }) {
  return (
    <Card
      title={timeline ? `Dòng thời gian · ${timeline.subjectLabel}` : 'Dòng thời gian'}
      extra={timeline?.subjectSub ? <Typography.Text type="secondary">{timeline.subjectSub}</Typography.Text> : null}
      size="small"
      style={{ borderRadius: radius.card }}
    >
      {loading ? (
        <ListSkeleton variant="row" rows={3} />
      ) : !timeline || timeline.events.length === 0 ? (
        <Typography.Text type="secondary">Chưa có nhật ký thay đổi trạng thái nào.</Typography.Text>
      ) : (
        <Timeline
          items={timeline.events.map((ev) => ({
            color: ev.actorType === 'SYSTEM' ? color.border : color.link,
            dot: ev.actorType === 'SYSTEM' ? <SettingOutlined style={{ color: color.accentBlue }} aria-label="Hệ thống" /> : undefined,
            children: (
              <div>
                <Typography.Text strong>
                  {ev.fromStatus && ev.toStatus
                    ? `${ev.fromStatus} → ${ev.toStatus}`
                    : ev.toStatus ?? ev.action}
                </Typography.Text>
                <div>
                  <Typography.Text>{ev.summary}</Typography.Text>
                </div>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  <span className="num">{formatDateTime(ev.createdAt)}</span> · {ev.actorName}
                </Typography.Text>
              </div>
            ),
          }))}
        />
      )}
    </Card>
  );
}
