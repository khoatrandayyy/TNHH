import { useEffect, useState } from 'react';
import { Alert, Card, Descriptions, Skeleton } from 'antd';
import { useAuth } from '../../auth/auth-context';
import { api, getErrorMessage } from '../../lib/api';

interface StudentProfile {
  id: string;
  email: string;
  fullName: string;
  studentCode: string | null;
  missedCount: number;
}

export function StudentHomePage() {
  const { profile } = useAuth();
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    api
      .get<StudentProfile>(`/students/${profile.id}/profile`)
      .then((res) => setStudent(res.data))
      .catch((err) => setError(getErrorMessage(err)));
  }, [profile]);

  return (
    <Card title={`Xin chào, ${profile?.fullName ?? ''}`}>
      {error && <Alert type="error" showIcon message={error} />}
      {!student && !error && <Skeleton active />}
      {student && (
        <Descriptions column={1} bordered size="small">
          <Descriptions.Item label="Mã sinh viên">{student.studentCode}</Descriptions.Item>
          <Descriptions.Item label="Email">{student.email}</Descriptions.Item>
          <Descriptions.Item label="Số lần bỏ lỡ lượt giữ">{student.missedCount}</Descriptions.Item>
        </Descriptions>
      )}
    </Card>
  );
}
