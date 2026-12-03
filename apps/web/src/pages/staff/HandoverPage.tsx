import { useRef, useState } from 'react';
import { Button, Card, Checkbox, Flex, Input, Table, Tag, Typography, type InputRef } from 'antd';
import { SwapOutlined } from '@ant-design/icons';
import type { HandoverHold, HandoverLookup, HandoverResult } from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { api, getErrorMessage } from '../../lib/api';
import { useNotify } from '../../lib/notify';
import { formatDateTime } from '../../lib/time';
import { color, radius } from '../../theme/tokens';

/** NV-02: bàn giao bản đang giữ khi SV đến nhận (BR-10). Một ô nhận cả mã SV lẫn mã bản sao. */
export function HandoverPage() {
  const notify = useNotify();
  const inputRef = useRef<InputRef>(null);
  const [query, setQuery] = useState('');
  const [lookup, setLookup] = useState<HandoverLookup | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const search = async (value: string) => {
    const q = value.trim();
    if (!q) return;
    setLoading(true);
    try {
      const { data } = await api.get<HandoverLookup>('/loans/holds-lookup', { params: { q } });
      setLookup(data);
      setLookupError(null);
      setSelected(data.holds.filter((h) => !h.expired).map((h) => h.requestId));
    } catch (err) {
      setLookup(null);
      setLookupError(getErrorMessage(err));
    } finally {
      setLoading(false);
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
      <PageHeader title="Bàn giao" description="Quét thẻ sinh viên hoặc mã bản sao trên kệ giữ." />
      <Input.Search
        ref={inputRef}
        autoFocus
        aria-label="Mã sinh viên hoặc mã bản sao"
        placeholder="Mã sinh viên hoặc mã bản sao"
        enterButton="Tìm"
        size="large"
        style={{ maxWidth: 480 }}
        value={query}
        loading={loading}
        onChange={(e) => setQuery(e.target.value)}
        onSearch={(v) => void search(v)}
      />

      <div style={{ marginTop: 24, maxWidth: 860 }}>
        {lookupError && <EmptyState icon={<SwapOutlined />} title="Không tìm thấy" hint={lookupError} />}
        {lookup && (
          <Card style={{ borderRadius: radius.card, borderColor: color.line }}>
            <Typography.Text strong style={{ fontSize: 16 }}>
              {lookup.student.fullName} · {lookup.student.studentCode ?? '—'}
            </Typography.Text>
            <div>
              <Typography.Text type="secondary">{lookup.student.email}</Typography.Text>
            </div>

            {lookup.holds.length === 0 ? (
              <EmptyState icon={<SwapOutlined />} title="Sinh viên này không có bản nào đang giữ" />
            ) : (
              <>
                <Table<HandoverHold>
                  style={{ marginTop: 16 }}
                  rowKey="requestId"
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
                    { title: 'Bản sao', render: (_v, h) => h.copyBarcode },
                    {
                      title: 'Hạn giữ',
                      render: (_v, h) =>
                        h.expired ? (
                          <Flex gap={8} align="center" wrap>
                            <Tag color="error">Quá hạn giữ</Tag>
                            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                              Không bàn giao được (BR-10)
                            </Typography.Text>
                          </Flex>
                        ) : (
                          formatDateTime(h.holdExpiresAt)
                        ),
                    },
                  ]}
                />
                <Flex justify="flex-end" align="center" gap={16} wrap style={{ marginTop: 16 }}>
                  <Typography.Text type="secondary">Hạn trả sẽ là {formatDateTime(lookup.dueAtIfNow)}</Typography.Text>
                  <Button type="primary" disabled={count === 0} loading={submitting} onClick={() => void handOver()}>
                    Bàn giao {count} cuốn
                  </Button>
                </Flex>
              </>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
