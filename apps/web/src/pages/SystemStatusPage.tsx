import { useEffect, useState } from 'react';
import { Card, Descriptions } from 'antd';
import { Link } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { ErrorBanner } from '../components/ErrorBanner';
import { PageHeader } from '../components/PageHeader';
import { StatusTag } from '../components/StatusTag';
import { isAxiosError } from 'axios';
import { api, getErrorMessage } from '../lib/api';
import { formatDateTime } from '../lib/time';

interface HealthResponse {
  status: string;
  db: string;
  time: string;
  timezone: string;
}

/** Trang kiểm tra nhanh API + CSDL + giờ Việt Nam (SETUP-01). */
export function SystemStatusPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  // API có phản hồi (kể cả 503 do CSDL) nghĩa là máy chủ API vẫn chạy.
  const [apiReachable, setApiReachable] = useState<boolean | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    api
      .get<HealthResponse>('/health')
      .then((res) => {
        setHealth(res.data);
        setApiReachable(true);
      })
      .catch((err) => {
        setError(getErrorMessage(err));
        setApiReachable(isAxiosError(err) && Boolean(err.response));
      });
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: '32px 24px 64px' }}>
      <Link to="/" style={{ display: 'inline-flex', marginBottom: 48 }} aria-label="Về trang chủ">
        <BrandMark />
      </Link>
      <PageHeader title="Tình trạng hệ thống" description="Kiểm tra nhanh máy chủ API, cơ sở dữ liệu và giờ Việt Nam." />
      <Card>
        {error && <ErrorBanner message={error} />}
        <Descriptions column={1} size="middle" styles={{ label: { width: 220 } }}>
          <Descriptions.Item label="Máy chủ API">
            {apiReachable === null ? (
              <StatusTag kind="neutral">Đang kiểm tra…</StatusTag>
            ) : apiReachable ? (
              <StatusTag kind="success">Hoạt động</StatusTag>
            ) : (
              <StatusTag kind="error">Không kết nối được</StatusTag>
            )}
          </Descriptions.Item>
          <Descriptions.Item label="Cơ sở dữ liệu">
            {health?.db === 'up' ? <StatusTag kind="success">Kết nối tốt</StatusTag> : <StatusTag kind="error">Chưa kết nối</StatusTag>}
          </Descriptions.Item>
          <Descriptions.Item label="Giờ hiện tại (Việt Nam)">
            <span className="num">{formatDateTime(now)}</span>
          </Descriptions.Item>
          <Descriptions.Item label="Giờ máy chủ">
            <span className="num">{health ? formatDateTime(health.time) : '—'}</span>
          </Descriptions.Item>
        </Descriptions>
      </Card>
    </div>
  );
}
