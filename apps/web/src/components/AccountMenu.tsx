import { DownOutlined, LogoutOutlined, UserOutlined } from '@ant-design/icons';
import { Avatar, Dropdown, type MenuProps } from 'antd';
import { useNavigate } from 'react-router-dom';
import { USER_ROLE_LABEL } from '@dt06/shared';
import { useAuth } from '../auth/auth-context';
import { color } from '../theme/tokens';

/** Tên tài khoản + menu (hồ sơ, đăng xuất). `inverse` khi đặt trên nền navy. */
export function AccountMenu({ profilePath, inverse = false }: { profilePath?: string; inverse?: boolean }) {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  if (!profile) return null;

  const items: MenuProps['items'] = [
    ...(profilePath ? [{ key: 'profile', icon: <UserOutlined />, label: 'Hồ sơ của tôi' }] : []),
    { key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất' },
  ];

  const onClick: MenuProps['onClick'] = async ({ key }) => {
    if (key === 'profile' && profilePath) navigate(profilePath);
    if (key === 'logout') {
      await signOut();
      navigate('/login', { replace: true });
    }
  };

  const ink = inverse ? color.textInverse : color.text;
  const code = profile.studentCode ?? USER_ROLE_LABEL[profile.role];
  return (
    <Dropdown menu={{ items, onClick }} trigger={['click']} placement="bottomRight">
      <button
        type="button"
        aria-label={`Tài khoản ${profile.fullName}`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          height: 44,
          padding: '0 8px 0 4px',
          border: 0,
          borderRadius: 999,
          background: 'transparent',
          color: ink,
          font: 'inherit',
          cursor: 'pointer',
        }}
      >
        <Avatar size={32} style={{ background: inverse ? color.accentSky : color.text, color: inverse ? color.text : color.surface, fontWeight: 600 }}>
          {profile.fullName.trim().split(/\s+/).pop()?.[0] ?? '?'}
        </Avatar>
        <span className="account-name" style={{ fontWeight: 500 }}>
          {profile.fullName} <span style={{ opacity: 0.7 }}>· {code}</span>
        </span>
        <DownOutlined className="account-name" style={{ fontSize: 11 }} />
      </button>
    </Dropdown>
  );
}
