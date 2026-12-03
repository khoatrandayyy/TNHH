import { Layout } from 'antd';
import { Link, Outlet } from 'react-router-dom';
import { AccountMenu } from '../components/AccountMenu';
import { BrandMark } from '../components/BrandMark';
import './layouts.css';

/** Khu Quản trị viên (AD-01…AD-06): một trang quản lý tài khoản, không cần thanh bên. */
export function AdminLayout() {
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <a className="skip-link" href="#main">
        Bỏ qua tới nội dung
      </a>
      <header className="nv-header on-navy">
        <Link to="/admin" aria-label="Trang chủ quản trị" style={{ display: 'inline-flex' }}>
          <BrandMark inverse suffix="Quản trị" />
        </Link>
        <span className="nv-header__spacer" />
        <AccountMenu inverse />
      </header>
      <Layout.Content id="main" className="nv-main">
        <Outlet />
      </Layout.Content>
    </Layout>
  );
}
