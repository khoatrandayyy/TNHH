import { useState } from 'react';
import { MenuOutlined } from '@ant-design/icons';
import { Button, Grid, Layout, Menu } from 'antd';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AccountMenu } from '../components/AccountMenu';
import { BrandMark } from '../components/BrandMark';
import { STAFF_NAV } from './nav';
import './layouts.css';

const to = (path: string) => (path ? `/staff/${path}` : '/staff');

/** Cổng nhân viên: thanh đầu navy + thanh bên trắng (mục đang chọn tô navy). */
export function StaffLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const screens = Grid.useBreakpoint();
  const isWide = screens.lg !== false;
  const [open, setOpen] = useState(false);

  const selected = STAFF_NAV.find((item) => item.path && pathname.startsWith(to(item.path)))?.path ?? '';

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <a className="skip-link" href="#main">
        Bỏ qua tới nội dung
      </a>
      <header className="nv-header on-navy">
        {!isWide && (
          <Button
            type="text"
            aria-label="Mở menu"
            aria-expanded={open}
            icon={<MenuOutlined style={{ color: '#fff', fontSize: 18 }} />}
            onClick={() => setOpen((v) => !v)}
          />
        )}
        <Link to="/staff" aria-label="Trang chủ nhân viên" style={{ display: 'inline-flex' }}>
          <BrandMark inverse suffix="Nhân viên" />
        </Link>
        <span className="nv-header__spacer" />
        <AccountMenu inverse />
      </header>
      <Layout>
        <Layout.Sider
          className="nv-sider"
          width={240}
          collapsedWidth={0}
          collapsed={!isWide && !open}
          trigger={null}
          style={isWide ? undefined : { position: 'fixed', top: 64, bottom: 0, left: 0, zIndex: 20 }}
        >
          <Menu
            className="staff-menu"
            mode="inline"
            selectedKeys={[selected]}
            items={STAFF_NAV.map((item) => ({ key: item.path, icon: item.icon, label: item.label }))}
            onClick={({ key }) => {
              navigate(to(key));
              setOpen(false);
            }}
            style={{ borderInlineEnd: 0 }}
          />
        </Layout.Sider>
        <Layout.Content id="main" className="nv-main">
          <Outlet />
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
