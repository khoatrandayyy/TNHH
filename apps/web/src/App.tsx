import { Navigate, Route, Routes } from 'react-router-dom';
import { SystemStatusPage } from './pages/SystemStatusPage';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<SystemStatusPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
