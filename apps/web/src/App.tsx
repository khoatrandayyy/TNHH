import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { STAFF_NAV, STUDENT_NAV } from './layouts/nav';
import { StaffLayout } from './layouts/StaffLayout';
import { StudentLayout } from './layouts/StudentLayout';
import { HomeRedirect } from './pages/HomeRedirect';
import { LoginPage } from './pages/LoginPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { HistoryLookupPage } from './pages/staff/HistoryLookupPage';
import { MyRequestsPage } from './pages/student/MyRequestsPage';
import { NotificationsPage } from './pages/student/NotificationsPage';
import { StudentSearchPage } from './pages/student/StudentSearchPage';
import { StudentProfilePage } from './pages/student/StudentProfilePage';
import { SystemStatusPage } from './pages/SystemStatusPage';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/status" element={<SystemStatusPage />} />

      <Route element={<ProtectedRoute role="SV" />}>
        <Route path="/student" element={<StudentLayout />}>
          {/* Trang thật của từng user story thay PlaceholderPage tại đây. */}
          {STUDENT_NAV.map((item) =>
            item.path ? (
              <Route
                key={item.path}
                path={item.path}
                element={
                  item.path === 'requests' ? (
                    <MyRequestsPage />
                  ) : item.path === 'notifications' ? (
                    <NotificationsPage />
                  ) : (
                    <PlaceholderPage item={item} />
                  )
                }
              />
            ) : (
              <Route key="index" index element={<StudentSearchPage />} />
            ),
          )}
          <Route path="profile" element={<StudentProfilePage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute role="NV" />}>
        <Route path="/staff" element={<StaffLayout />}>
          {STAFF_NAV.map((item) =>
            item.path ? (
              <Route
                key={item.path}
                path={item.path}
                element={item.path === 'history' ? <HistoryLookupPage /> : <PlaceholderPage item={item} />}
              />
            ) : (
              <Route key="index" index element={<PlaceholderPage item={item} />} />
            ),
          )}
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
