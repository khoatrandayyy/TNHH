import { useState } from 'react';
import { MenuOutlined } from '@ant-design/icons';
import { Button, Grid, Layout, Menu } from 'antd';
import { m } from 'motion/react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AccountMenu } from '../components/AccountMenu';
import { BrandMark } from '../components/BrandMark';
import { color, motion } from '../theme/tokens';
import { STAFF_NAV } from './nav';
import { StaffCountsProvider, useStaffCounts } from './staff-counts';
import './layouts.css';

const to = (path: string) => (path ? `/staff/${path}` : '/staff');

/** Số việc tồn cạnh nhãn mục; không hiện khi null hoặc 0; nhảy nhẹ khi đổi số. */
function CountBadge({ value }: { value: number | null }) {
  if (!value) return null;
  return (
    <m.span
      key={value}
      className="nv-count num"
      initial={{ scale: 1 }}
      animate={{ scale: [1, 1.2, 1] }}
      transition={{ duration: motion.fast }}
    >
      {value}
    </m.span>
  );
}

function StaffShell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const screens = Grid.useBreakpoint();
  const counts = useStaffCounts();
  const isWide = screens.lg !== false;
  const [open, setOpen] = useState(false);

  const selected = STAFF_NAV.find((item) => item.path && pathname.startsWith(to(item.path)))?.path ?? '';
  const countOf = (path: string) => (path === '' ? counts.pending : path === 'reconcile' ? counts.reshelve : null);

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
            icon={<MenuOutlined style={{ color: color.textInverse, fontSize: 18 }} />}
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
          width={248}
          collapsedWidth={0}
          collapsed={!isWide && !open}
          trigger={null}
          style={isWide ? undefined : { position: 'fixed', top: 64, bottom: 0, left: 0, zIndex: 20 }}
        >
          <Menu
            className="staff-menu"
            mode="inline"
            selectedKeys={[selected]}
            items={STAFF_NAV.map((item) => ({
              key: item.path,
              icon: item.icon,
              label: (
                <span className="nv-item-label">
                  <span>{item.label}</span>
                  <CountBadge value={countOf(item.path)} />
                </span>
              ),
            }))}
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

/** Cổng nhân viên: thanh đầu navy + thanh bên trắng (mục đang chọn nền xanh nhạt + vạch trái) + đếm việc tồn. */
export function StaffLayout() {
  return (
    <StaffCountsProvider>
      <StaffShell />
    </StaffCountsProvider>
  );
}
