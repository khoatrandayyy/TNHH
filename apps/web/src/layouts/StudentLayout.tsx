import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AssistantBubble } from '../assistant/AssistantBubble';
import { AccountMenu } from '../components/AccountMenu';
import { BrandMark } from '../components/BrandMark';
import { NotificationBell } from '../components/NotificationBell';
import { NotificationsProvider } from '../notifications/NotificationsProvider';
import { m } from 'motion/react';
import { motion } from '../theme/tokens';
import { STUDENT_NAV } from './nav';
import './layouts.css';

const to = (path: string) => (path ? `/student/${path}` : '/student');

/** Cổng sinh viên: thanh đầu navy với điều hướng ngang; dưới 640px thành thanh tab dưới đáy. */
export function StudentLayout() {
  const { pathname } = useLocation();
  return (
    <NotificationsProvider>
      <a className="skip-link" href="#main">
        Bỏ qua tới nội dung
      </a>
      <header className="sv-header on-navy">
        <div className="sv-header__inner">
          <Link to="/student" aria-label="Trang chủ sinh viên" style={{ display: 'inline-flex' }}>
            <span className="sv-brand--full">
              <BrandMark inverse />
            </span>
            <span className="sv-brand--compact">
              <BrandMark inverse compact />
            </span>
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
              <AccountMenu profilePath="/student/profile" inverse />
            </span>
          </div>
        </div>
      </header>
      <main id="main" className="sv-main">
        <m.div key={pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: motion.fast }}>
          <Outlet />
        </m.div>
      </main>
      <nav className="sv-tabbar" aria-label="Điều hướng chính">
        {STUDENT_NAV.map((item) => (
          <NavLink key={item.path} to={to(item.path)} end className="sv-tab">
            <span className="sv-tab__icon">{item.icon}</span>
            <span>{item.shortLabel ?? item.label}</span>
          </NavLink>
        ))}
      </nav>
      <AssistantBubble />
    </NotificationsProvider>
  );
}
