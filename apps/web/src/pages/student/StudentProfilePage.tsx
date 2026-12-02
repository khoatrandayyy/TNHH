import { useEffect, useState } from 'react';
import { Alert, Card, Descriptions, Skeleton } from 'antd';
import { useAuth } from '../../auth/auth-context';
import { PageHeader } from '../../components/PageHeader';
import { api, getErrorMessage } from '../../lib/api';

interface StudentProfile {
  id: string;
  email: string;
  fullName: string;
  studentCode: string | null;
  missedCount: number;
}

/** Hồ sơ sinh viên (mở từ menu tài khoản). */
export function StudentProfilePage() {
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
    <>
      <PageHeader title="Hồ sơ của tôi" description="Thông tin do thư viện cấp. Cần sửa, liên hệ quầy thư viện." />
      <Card>
        {error && <Alert type="error" showIcon message={error} />}
        {!student && !error && <Skeleton active />}
        {student && (
          <Descriptions column={1} size="middle" styles={{ label: { width: 220 } }}>
            <Descriptions.Item label="Họ tên">{student.fullName}</Descriptions.Item>
            <Descriptions.Item label="Mã sinh viên">
              <span className="num">{student.studentCode}</span>
            </Descriptions.Item>
            <Descriptions.Item label="Email">{student.email}</Descriptions.Item>
            <Descriptions.Item label="Số lần bỏ lỡ lượt giữ">
              <span className="num">{student.missedCount}</span>
            </Descriptions.Item>
          </Descriptions>
        )}
      </Card>
    </>
  );
}
