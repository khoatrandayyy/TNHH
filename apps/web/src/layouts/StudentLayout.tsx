import { Link, NavLink, Outlet } from 'react-router-dom';
import { AccountMenu } from '../components/AccountMenu';
import { BrandMark } from '../components/BrandMark';
import { NotificationBell } from '../components/NotificationBell';
import { NotificationsProvider } from '../notifications/NotificationsProvider';
import { STUDENT_NAV } from './nav';
import './layouts.css';

const to = (path: string) => (path ? `/student/${path}` : '/student');

/** Cổng sinh viên: thanh điều hướng ngang; dưới 640px thành thanh tab dưới đáy. */
export function StudentLayout() {
  return (
    <NotificationsProvider>
      <a className="skip-link" href="#main">
        Bỏ qua tới nội dung
      </a>
      <header className="sv-header">
        <div className="sv-header__inner">
          <Link to="/student" aria-label="Trang chủ sinh viên" style={{ display: 'inline-flex' }}>
            <BrandMark />
          </Link>
          <nav className="sv-nav" aria-label="Điều hướng chính">
            {STUDENT_NAV.map((item) => (
              <NavLink key={item.path} to={to(item.path)} end className="sv-nav__link">
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="sv-header__right">
            <NotificationBell />
            <span>
              <AccountMenu profilePath="/student/profile" />
            </span>
          </div>
        </div>
      </header>
      <main id="main" className="sv-main">
        <Outlet />
      </main>
      <nav className="sv-tabbar" aria-label="Điều hướng chính">
        {STUDENT_NAV.map((item) => (
          <NavLink key={item.path} to={to(item.path)} end>
            {item.icon}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </NotificationsProvider>
  );
}
