import { useEffect, useRef, useState } from 'react';
import { Alert, Avatar, Button, Checkbox, Flex, Input, Table, Typography, type InputRef } from 'antd';
import { CalendarOutlined, ScanOutlined, SwapOutlined } from '@ant-design/icons';
import type { HandoverHold, HandoverLookup, HandoverResult } from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { ListSkeleton } from '../../components/ListSkeleton';
import { StatusTag } from '../../components/StatusTag';
import { api, getErrorMessage } from '../../lib/api';
import { useNotify } from '../../lib/notify';
import { formatDateTime } from '../../lib/time';
import './staff-pages.css';

/** NV-02: bàn giao bản đang giữ khi SV đến nhận (BR-10). Một ô nhận cả mã SV lẫn mã bản sao. */
export function HandoverPage() {
  const notify = useNotify();
  const inputRef = useRef<InputRef>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  /** Từ khóa đang tra và số thứ tự lượt tra mới nhất. */
  const pendingRef = useRef<string | null>(null);
  const latestRef = useRef(0);
  const [query, setQuery] = useState('');
  const [lookup, setLookup] = useState<HandoverLookup | null>(null);
  const [searched, setSearched] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Quét mã nhận → đưa focus sang nút Bàn giao để NV lấy sách rồi chỉ cần nhấn Enter.
  useEffect(() => {
    if (!loading && lookup?.matchedBy === 'pickupCode') confirmRef.current?.focus();
  }, [lookup, loading]);

  const search = async (value: string) => {
    const q = value.trim();
    // Máy quét hoặc người dùng nhấn Enter hai lần khi chưa có kết quả: không tra lại.
    if (!q || q === pendingRef.current) return;
    pendingRef.current = q;
    const seq = ++latestRef.current;
    setLoading(true);
    try {
      const { data } = await api.get<HandoverLookup>('/loans/holds-lookup', { params: { q } });
      if (seq !== latestRef.current) return;
      setLookup(data);
      setSearched(q);
      setLookupError(null);
      setSelected(data.holds.filter((h) => !h.expired).map((h) => h.requestId));
    } catch (err) {
      if (seq !== latestRef.current) return;
      setLookup(null);
      setLookupError(getErrorMessage(err));
    } finally {
      if (seq === latestRef.current) {
        pendingRef.current = null;
        setLoading(false);
      }
    }
  };

  const reset = () => {
    setQuery('');
    setLookup(null);
    setSelected([]);
    inputRef.current?.focus();
  };

  const handOver = async () => {
    if (!lookup) return;
    const holds = lookup.holds.filter((h) => selected.includes(h.requestId));
    setSubmitting(true);
    const done: HandoverResult[] = [];
    for (const h of holds) {
      try {
        const { data } = await api.post<HandoverResult>('/loans/handover', {
          requestId: h.requestId,
          studentId: lookup.student.id,
          barcode: h.copyBarcode,
          ...(lookup.matchedBy === 'pickupCode' ? { via: 'pickupCode' } : {}),
        });
        done.push(data);
      } catch (err) {
        notify.error({ title: `Không bàn giao được ${h.copyBarcode}`, description: getErrorMessage(err) });
      }
    }
    setSubmitting(false);
    if (done.length > 0) {
      notify.success({
        title: `Đã bàn giao ${done.map((d) => d.copyBarcode).join(', ')} cho ${lookup.student.fullName}`,
        description: `Hạn trả ${formatDateTime(done[0].dueAt)}`,
      });
    }
    if (done.length === holds.length) reset();
    else void search(query);
  };

  const count = selected.length;

  return (
    <>
      <PageHeader title="Bàn giao" description="Quét mã nhận sách trên điện thoại sinh viên, thẻ sinh viên hoặc mã bản sao." />
      <Input.Search
        ref={inputRef}
        autoFocus
        aria-label="Mã nhận sách, mã sinh viên hoặc mã bản sao"
        placeholder="Mã nhận sách, mã sinh viên hoặc mã bản sao"
        enterButton={<Button>Tìm</Button>}
        prefix={<ScanOutlined aria-hidden className="scan-field__icon" />}
        size="large"
        className="scan-field"
        style={{ maxWidth: 560 }}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onSearch={(v) => void search(v)}
      />

      <div style={{ marginTop: 24, maxWidth: 860 }}>
        {loading && (
          <div className="staff-card" role="status" aria-label="Đang tìm lượt giữ" style={{ padding: 16 }}>
            <ListSkeleton variant="row" rows={3} />
          </div>
        )}
        {!loading && lookupError && <EmptyState icon={<SwapOutlined />} title="Không tìm thấy" hint={lookupError} />}
        {!loading && lookup && (
          <div className="staff-card handover-card">
            <Flex align="center" gap={12} className="handover-card__student">
              <Avatar size={44} className="handover-card__avatar" aria-hidden>
                {lookup.student.fullName.split(' ').pop()?.charAt(0)}
              </Avatar>
              <div>
                <Typography.Text strong style={{ fontSize: 18, display: 'block' }}>
                  {lookup.student.fullName} · {lookup.student.studentCode ?? '—'}
                </Typography.Text>
                <span className="staff-muted">{lookup.student.email}</span>
              </div>
            </Flex>
            {lookup.matchedBy === 'pickupCode' && lookup.holds[0] && (
              <Alert
                type="success"
                showIcon
                style={{ margin: '0 20px 16px', borderRadius: 12 }}
                message={`Mã ${searched} khớp – lấy bản ${lookup.holds[0].copyBarcode} trên kệ giữ rồi nhấn Enter`}
              />
            )}

            {lookup.holds.length === 0 ? (
              <EmptyState icon={<SwapOutlined />} title="Sinh viên này không có bản nào đang giữ" />
            ) : (
              <>
                <Table<HandoverHold>
                  className="staff-table staff-table--flat"
                  rowKey="requestId"
                  rowClassName={(h) => (h.expired ? 'row-locked' : '')}
                  dataSource={lookup.holds}
                  pagination={false}
                  columns={[
                    {
                      title: '',
                      width: 48,
                      render: (_v, h) => (
                        <Checkbox
                          aria-label={`Chọn ${h.copyBarcode}`}
                          disabled={h.expired}
                          checked={selected.includes(h.requestId)}
                          onChange={(e) =>
                            setSelected((prev) => (e.target.checked ? [...prev, h.requestId] : prev.filter((id) => id !== h.requestId)))
                          }
                        />
                      ),
                    },
                    { title: 'Đầu sách', render: (_v, h) => h.title.name },
                    { title: 'Bản sao', render: (_v, h) => <span className="num staff-code">{h.copyBarcode}</span> },
                    {
                      title: 'Hạn giữ',
                      render: (_v, h) =>
                        h.expired ? (
                          <Flex gap={8} align="center" wrap>
                            <StatusTag kind="error">Quá hạn giữ</StatusTag>
                            <span className="row-locked__reason">Không bàn giao được (BR-10)</span>
                          </Flex>
                        ) : (
                          <span className="num">{formatDateTime(h.holdExpiresAt)}</span>
                        ),
                    },
                  ]}
                />
                <Flex justify="space-between" align="center" gap={16} wrap className="handover-card__footer">
                  <span className="staff-muted" style={{ fontSize: 15 }}>
                    <CalendarOutlined aria-hidden /> Hạn trả sẽ là <strong className="num">{formatDateTime(lookup.dueAtIfNow)}</strong>
                  </span>
                  <Button ref={confirmRef} type="primary" shape="round" size="large" disabled={count === 0} loading={submitting} onClick={() => void handOver()}>
                    Bàn giao {count} cuốn
                  </Button>
                </Flex>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
