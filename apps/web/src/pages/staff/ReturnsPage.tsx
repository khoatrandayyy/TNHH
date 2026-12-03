import { useRef, useState } from 'react';
import { Alert, Button, Card, Descriptions, Flex, Input, Skeleton, Tag, Typography, type InputRef } from 'antd';
import { RollbackOutlined } from '@ant-design/icons';
import type { ReturnPreview, ReturnResult } from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { api, getErrorMessage } from '../../lib/api';
import { useNotify } from '../../lib/notify';
import { formatDateTime } from '../../lib/time';
import { color, radius } from '../../theme/tokens';

const studentText = (s: { fullName: string; studentCode: string | null }) => `${s.fullName} · ${s.studentCode ?? '—'}`;

/**
 * NV-03: ghi nhận trả theo mã bản sao. Quét → xem trước (BR-11) → Ghi nhận trả → chỉ dẫn
 * "Đặt lên kệ giữ cho …" (BR-03) hoặc "Đưa về kệ sách".
 */
export function ReturnsPage() {
  const notify = useNotify();
  const inputRef = useRef<InputRef>(null);
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<ReturnPreview | null>(null);
  const [result, setResult] = useState<ReturnResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [looking, setLooking] = useState(false);
  /** Mã đang tra và số thứ tự lượt tra mới nhất. */
  const pendingRef = useRef<string | null>(null);
  const latestRef = useRef(0);

  const look = async (value: string) => {
    const barcode = value.trim();
    if (!barcode) return;
    // Enter lần hai trên cùng mã = Ghi nhận trả.
    if (preview && preview.copyBarcode === barcode.toUpperCase()) {
      await record();
      return;
    }
    // Nhấn Enter hai lần khi chưa có kết quả: không tra lại.
    const key = barcode.toUpperCase();
    if (key === pendingRef.current) return;
    pendingRef.current = key;
    const seq = ++latestRef.current;
    setLooking(true);
    // Bỏ thẻ cũ để Enter trong lúc chờ không ghi nhận trả cuốn đang bị che.
    setPreview(null);
    setError(null);
    setResult(null);
    try {
      const { data } = await api.get<ReturnPreview>('/loans/return-lookup', { params: { barcode } });
      if (seq !== latestRef.current) return;
      setPreview(data);
      setError(null);
    } catch (err) {
      if (seq !== latestRef.current) return;
      setError(getErrorMessage(err));
    } finally {
      if (seq === latestRef.current) {
        pendingRef.current = null;
        setLooking(false);
      }
    }
  };

  const record = async () => {
    if (!preview) return;
    setBusy(true);
    try {
      const { data } = await api.post<ReturnResult>('/loans/return', { barcode: preview.copyBarcode });
      setResult(data);
      setPreview(null);
      setError(null);
      notify.success({
        title: data.isOverdue ? `Đã ghi nhận trả, quá hạn ${data.overdueDays} ngày` : 'Đã ghi nhận trả',
        description: `${data.copyBarcode} · ${data.student.fullName}`,
      });
    } catch (err) {
      notify.error({ title: 'Không ghi nhận trả được', description: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    setCode('');
    setResult(null);
    setPreview(null);
    setError(null);
    inputRef.current?.focus();
  };

  return (
    <>
      <PageHeader title="Ghi nhận trả" description="Quét mã bản sao." />
      <Input.Search
        ref={inputRef}
        autoFocus
        aria-label="Mã bản sao"
        placeholder="Mã bản sao, VD GT1-001"
        enterButton="Xem"
        size="large"
        style={{ maxWidth: 420 }}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onSearch={(v) => void look(v)}
      />

      <div style={{ marginTop: 24, maxWidth: 720 }}>
        {looking && (
          <Card role="status" aria-label="Đang tìm lượt mượn" style={{ borderRadius: radius.card, borderColor: color.line }}>
            <Skeleton active paragraph={{ rows: 4 }} />
          </Card>
        )}

        {error && <EmptyState icon={<RollbackOutlined />} title="Không ghi nhận trả được bản này" hint={error} />}

        {preview && (
          <Card style={{ borderRadius: radius.card, borderColor: color.line }}>
            <Descriptions column={1} size="small" labelStyle={{ width: 140 }}>
              <Descriptions.Item label="Bản sao">{preview.copyBarcode}</Descriptions.Item>
              <Descriptions.Item label="Đầu sách">{preview.title.name}</Descriptions.Item>
              <Descriptions.Item label="Người mượn">{studentText(preview.student)}</Descriptions.Item>
              <Descriptions.Item label="Mượn lúc">{formatDateTime(preview.borrowedAt)}</Descriptions.Item>
              <Descriptions.Item label="Hạn trả">
                <Flex gap={8} align="center">
                  {formatDateTime(preview.dueAt)}
                  {preview.overdue && <Tag color="error">Quá hạn {preview.overdueDays} ngày</Tag>}
                </Flex>
              </Descriptions.Item>
            </Descriptions>
            <Flex justify="flex-end" align="center" gap={16} wrap style={{ marginTop: 16 }}>
              <Typography.Text type="secondary">Nhấn Enter lần nữa để ghi nhận trả</Typography.Text>
              <Button type="primary" loading={busy} onClick={() => void record()}>
                Ghi nhận trả
              </Button>
            </Flex>
          </Card>
        )}

        {result && (
          <Flex vertical gap={16}>
            {result.next.kind === 'held' ? (
              <Alert
                type="warning"
                showIcon
                message={
                  <Typography.Text strong style={{ fontSize: 18 }}>
                    Đặt lên kệ giữ cho {studentText(result.next.student)}
                  </Typography.Text>
                }
                description={`${result.copyBarcode} đã chuyển sang Đang giữ, hạn ${formatDateTime(result.next.holdExpiresAt)}. Sinh viên đã được báo.`}
              />
            ) : (
              <Alert
                type="success"
                showIcon
                message={
                  <Typography.Text strong style={{ fontSize: 18 }}>
                    Đưa về kệ sách
                  </Typography.Text>
                }
                description={`Không còn ai chờ “${result.title.name}”. ${result.copyBarcode} đã về Sẵn sàng.`}
              />
            )}
            <div>
              <Button onClick={next}>Ghi nhận cuốn tiếp theo</Button>
            </div>
          </Flex>
        )}
      </div>
    </>
  );
}
