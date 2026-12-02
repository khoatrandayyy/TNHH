import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { PortalLayout } from './layouts/PortalLayout';
import { HomeRedirect } from './pages/HomeRedirect';
import { LoginPage } from './pages/LoginPage';
import { StaffHomePage } from './pages/staff/StaffHomePage';
import { StudentHomePage } from './pages/student/StudentHomePage';
import { SystemStatusPage } from './pages/SystemStatusPage';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/status" element={<SystemStatusPage />} />

      <Route element={<ProtectedRoute role="SV" />}>
        <Route path="/student" element={<PortalLayout title="Cổng sinh viên" />}>
          <Route index element={<StudentHomePage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute role="NV" />}>
        <Route path="/staff" element={<PortalLayout title="Cổng nhân viên" />}>
          <Route index element={<StaffHomePage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
