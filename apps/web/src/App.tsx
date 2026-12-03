import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { AdminLayout } from './layouts/AdminLayout';
import { STAFF_NAV, STUDENT_NOTIFICATIONS_PATH } from './layouts/nav';
import { StaffLayout } from './layouts/StaffLayout';
import { StudentLayout } from './layouts/StudentLayout';
import { UsersPage } from './pages/admin/UsersPage';
import { HomeRedirect } from './pages/HomeRedirect';
import { LoginPage } from './pages/LoginPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { SetPasswordPage } from './pages/SetPasswordPage';
import { CatalogPage } from './pages/staff/CatalogPage';
import { HandoverPage } from './pages/staff/HandoverPage';
import { HistoryLookupPage } from './pages/staff/HistoryLookupPage';
import { PendingHoldsPage } from './pages/staff/PendingHoldsPage';
import { ReconcilePage } from './pages/staff/ReconcilePage';
import { ReturnsPage } from './pages/staff/ReturnsPage';
import { ChatPage } from './pages/student/ChatPage';
import { KnowledgeMapPage } from './pages/student/KnowledgeMapPage';
import { MyRequestsPage } from './pages/student/MyRequestsPage';
import { NotificationsPage } from './pages/student/NotificationsPage';
import { StudentSearchPage } from './pages/student/StudentSearchPage';
import { StudentProfilePage } from './pages/student/StudentProfilePage';
import { SystemStatusPage } from './pages/SystemStatusPage';

/** Trang thật của cổng nhân viên, theo đường dẫn con trong STAFF_NAV ('' = trang chủ). */
const STAFF_PAGES: Record<string, ReactNode> = {
  '': <PendingHoldsPage />,
  handover: <HandoverPage />,
  returns: <ReturnsPage />,
  reconcile: <ReconcilePage />,
  history: <HistoryLookupPage />,
  catalog: <CatalogPage />,
};

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/set-password" element={<SetPasswordPage />} />
      <Route path="/status" element={<SystemStatusPage />} />

      <Route element={<ProtectedRoute role="SV" />}>
        <Route path="/student" element={<StudentLayout />}>
          <Route index element={<StudentSearchPage />} />
          <Route path="requests" element={<MyRequestsPage />} />
          <Route path="map" element={<KnowledgeMapPage />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path={STUDENT_NOTIFICATIONS_PATH} element={<NotificationsPage />} />
          <Route path="profile" element={<StudentProfilePage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute role="NV" />}>
        <Route path="/staff" element={<StaffLayout />}>
          {STAFF_NAV.map((item) => {
            const element = STAFF_PAGES[item.path] ?? <PlaceholderPage item={item} />;
            return item.path ? (
              <Route key={item.path} path={item.path} element={element} />
            ) : (
              <Route key="index" index element={element} />
            );
          })}
        </Route>
      </Route>

      <Route element={<ProtectedRoute role="AD" />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<UsersPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
