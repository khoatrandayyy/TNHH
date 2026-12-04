import { useEffect, useState } from 'react';
import { Card, Descriptions } from 'antd';
import { useAuth } from '../../auth/auth-context';
import { ErrorBanner } from '../../components/ErrorBanner';
import { ListSkeleton } from '../../components/ListSkeleton';
import { PageHeader } from '../../components/PageHeader';
import { api, getErrorMessage } from '../../lib/api';

interface StudentProfile {
  id: string;
  email: string;
  fullName: string;
  studentCode: string | null;
  missedCount: number;
  major: { code: string; name: string } | null;
  currentSemester: number | null;
}

const semesterText = (n: number | null) => (n === null ? 'Chưa khai, liên hệ thư viện' : n === 0 ? 'Kỳ 0 (dự bị)' : `Kỳ ${n}`);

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
        {error && <ErrorBanner message={error} />}
        {!student && !error && <ListSkeleton variant="row" rows={3} />}
        {student && (
          <Descriptions column={1} size="middle" styles={{ label: { width: 220 } }}>
            <Descriptions.Item label="Họ tên">{student.fullName}</Descriptions.Item>
            <Descriptions.Item label="Mã sinh viên">
              <span className="num">{student.studentCode}</span>
            </Descriptions.Item>
            <Descriptions.Item label="Ngành">{student.major ? `${student.major.code} · ${student.major.name}` : 'Chưa có ngành'}</Descriptions.Item>
            <Descriptions.Item label="Kỳ hiện tại">{semesterText(student.currentSemester)}</Descriptions.Item>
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
