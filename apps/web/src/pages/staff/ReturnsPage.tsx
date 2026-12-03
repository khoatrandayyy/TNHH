import { useRef, useState } from 'react';
import { Button, Flex, Input, type InputRef } from 'antd';
import { BookOutlined, InboxOutlined, RollbackOutlined, ScanOutlined } from '@ant-design/icons';
import { m } from 'motion/react';
import type { ReturnPreview, ReturnResult } from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { ListSkeleton } from '../../components/ListSkeleton';
import { StatusTag } from '../../components/StatusTag';
import { api, getErrorMessage } from '../../lib/api';
import { useNotify } from '../../lib/notify';
import { formatDateTime } from '../../lib/time';
import { motion } from '../../theme/tokens';
import './staff-pages.css';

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
        enterButton={<Button>Xem</Button>}
        prefix={<ScanOutlined aria-hidden className="scan-field__icon" />}
        size="large"
        className="scan-field"
        style={{ maxWidth: 560 }}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onSearch={(v) => void look(v)}
      />

      <div style={{ marginTop: 24, maxWidth: 720 }}>
        {looking && (
          <div className="staff-card" role="status" aria-label="Đang tìm lượt mượn" style={{ padding: 16 }}>
            <ListSkeleton variant="row" rows={3} />
          </div>
        )}

        {error && <EmptyState icon={<RollbackOutlined />} title="Không ghi nhận trả được bản này" hint={error} />}

        {preview && (
          <div className="staff-card return-preview">
            <dl className="fact-grid">
              <div>
                <dt>Bản sao</dt>
                <dd className="num staff-code">{preview.copyBarcode}</dd>
              </div>
              <div>
                <dt>Đầu sách</dt>
                <dd>{preview.title.name}</dd>
              </div>
              <div>
                <dt>Người mượn</dt>
                <dd>{studentText(preview.student)}</dd>
              </div>
              <div>
                <dt>Mượn lúc</dt>
                <dd className="num">{formatDateTime(preview.borrowedAt)}</dd>
              </div>
              <div>
                <dt>Hạn trả</dt>
                <dd>
                  <Flex gap={8} align="center" wrap>
                    <span className="num">{formatDateTime(preview.dueAt)}</span>
                    {preview.overdue && <StatusTag kind="error">Quá hạn {preview.overdueDays} ngày</StatusTag>}
                  </Flex>
                </dd>
              </div>
            </dl>
            <Flex justify="flex-end" align="center" gap={16} wrap style={{ marginTop: 16 }}>
              <span className="staff-muted">Nhấn Enter lần nữa để ghi nhận trả</span>
              <Button type="primary" shape="round" size="large" loading={busy} onClick={() => void record()}>
                Ghi nhận trả
              </Button>
            </Flex>
          </div>
        )}

        {result && (
          <m.div
            className={`return-result return-result--${result.next.kind === 'held' ? 'held' : 'shelf'}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: motion.base, ease: motion.ease }}
          >
            <Flex gap={16} align="flex-start">
              <span className="return-result__icon" aria-hidden>
                {result.next.kind === 'held' ? <InboxOutlined /> : <BookOutlined />}
              </span>
              <div style={{ minWidth: 0 }}>
                {result.next.kind === 'held' ? (
                  <>
                    <p className="return-result__title">Đặt lên kệ giữ cho {studentText(result.next.student)}</p>
                    <p className="return-result__text">
                      {`${result.copyBarcode} đã chuyển sang Đang giữ, hạn ${formatDateTime(result.next.holdExpiresAt)}. Sinh viên đã được báo.`}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="return-result__title">Đưa về kệ sách</p>
                    <p className="return-result__text">{`Không còn ai chờ “${result.title.name}”. ${result.copyBarcode} đã về Sẵn sàng.`}</p>
                  </>
                )}
                <Button className="btn-navy" shape="round" size="large" onClick={next}>
                  Ghi nhận cuốn tiếp theo
                </Button>
              </div>
            </Flex>
          </m.div>
        )}
      </div>
    </>
  );
}
