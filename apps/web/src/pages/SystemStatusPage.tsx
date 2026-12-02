import { useEffect, useState } from 'react';
import { Alert, Card, Descriptions, Space, Tag, Typography } from 'antd';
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
    <Space direction="vertical" size="large" style={{ width: '100%', maxWidth: 720, margin: '48px auto', display: 'flex' }}>
      <Typography.Title level={2}>Thư viện – Mượn &amp; xếp hàng chờ học liệu</Typography.Title>
      <Card title="Tình trạng hệ thống">
        {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
        <Descriptions column={1} bordered size="small">
          <Descriptions.Item label="Máy chủ API">
            {apiReachable === null ? (
              <Tag>Đang kiểm tra…</Tag>
            ) : apiReachable ? (
              <Tag color="green">Hoạt động</Tag>
            ) : (
              <Tag color="red">Không kết nối được</Tag>
            )}
          </Descriptions.Item>
          <Descriptions.Item label="Cơ sở dữ liệu">
            {health?.db === 'up' ? <Tag color="green">Kết nối tốt</Tag> : <Tag color="red">Chưa kết nối</Tag>}
          </Descriptions.Item>
          <Descriptions.Item label="Giờ hiện tại (Việt Nam)">{formatDateTime(now)}</Descriptions.Item>
          <Descriptions.Item label="Giờ máy chủ">{health ? formatDateTime(health.time) : '—'}</Descriptions.Item>
        </Descriptions>
      </Card>
    </Space>
  );
}
