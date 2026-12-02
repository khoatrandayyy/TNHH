import { useEffect, useState } from 'react';
import { Alert, Card, Result, Skeleton } from 'antd';
import { api, getErrorMessage } from '../../lib/api';

export function StaffHomePage() {
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ ok: boolean; fullName: string }>('/staff/ping')
      .then((res) => setName(res.data.fullName))
      .catch((err) => setError(getErrorMessage(err)));
  }, []);

  return (
    <Card>
      {error && <Alert type="error" showIcon message={error} />}
      {!name && !error && <Skeleton active />}
      {name && <Result status="success" title={`Xin chào, ${name}`} subTitle="Bạn đang ở cổng nhân viên thư viện." />}
    </Card>
  );
}
