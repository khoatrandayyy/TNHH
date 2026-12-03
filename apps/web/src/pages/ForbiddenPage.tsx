import { ArrowLeftOutlined, LockOutlined } from '@ant-design/icons';
import { Button, Flex } from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';
import { USER_ROLE_LABEL, type UserRole } from '@dt06/shared';
import { useAuth } from '../auth/auth-context';
import { homePathFor } from '../auth/roles';
import { color } from '../theme/tokens';

/** Khu của trang đang bị chặn, theo đường dẫn. */
function audienceOf(pathname: string, role: UserRole): string {
  if (pathname.startsWith('/admin')) return 'quản trị viên';
  if (pathname.startsWith('/student')) return 'sinh viên';
  if (pathname.startsWith('/staff')) return 'nhân viên thư viện';
  return role === 'SV' ? 'nhân viên thư viện' : 'sinh viên';
}

/** 403 – theo Stitch t3-403: số 403 lớn, ổ khoá, câu giải thích theo vai trò, một nút cam. */
export function ForbiddenPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const roleHint = profile
    ? `Trang này dành cho ${audienceOf(pathname, profile.role)}. Bạn đang đăng nhập là ${USER_ROLE_LABEL[profile.role].toLowerCase()}.`
    : undefined;
  return (
    <Flex vertical align="center" justify="center" gap={12} style={{ minHeight: '80vh', padding: '48px 16px', textAlign: 'center' }}>
      <span className="num" style={{ fontSize: 72, fontWeight: 700, lineHeight: 1, color: color.accentSky }}>
        403
      </span>
      <Flex
        align="center"
        justify="center"
        aria-hidden="true"
        style={{ width: 56, height: 56, borderRadius: '50%', background: color.surfaceSky, color: color.link, fontSize: 24 }}
      >
        <LockOutlined />
      </Flex>
      <h1 style={{ margin: '8px 0 0', fontSize: 24, fontWeight: 700, color: color.text }}>Bạn không có quyền truy cập trang này</h1>
      {roleHint && <p style={{ margin: 0, maxWidth: 520, color: color.textMuted, fontSize: 16 }}>{roleHint}</p>}
      <Button
        type="primary"
        shape="round"
        size="large"
        icon={<ArrowLeftOutlined />}
        style={{ marginTop: 16 }}
        onClick={() => navigate(profile ? homePathFor(profile.role) : '/login', { replace: true })}
      >
        Về trang của tôi
      </Button>
    </Flex>
  );
}
