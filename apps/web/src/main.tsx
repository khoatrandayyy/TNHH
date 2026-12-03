import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App as AntApp, ConfigProvider } from 'antd';
import '@ant-design/v5-patch-for-react-19'; // antd v5 + React 19
import viVN from 'antd/locale/vi_VN';
import './lib/time'; // cấu hình dayjs: tiếng Việt + Asia/Ho_Chi_Minh
import './theme/global.css';
import { App } from './App';
import { AuthProvider } from './auth/AuthProvider';
import { antdTheme } from './theme/antd-theme';
import { MotionProvider } from './theme/MotionProvider';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider locale={viVN} theme={antdTheme}>
      <MotionProvider>
        <AntApp notification={{ placement: 'bottomRight', stack: { threshold: 3 } }}>
          <BrowserRouter>
            <AuthProvider>
              <App />
            </AuthProvider>
          </BrowserRouter>
        </AntApp>
      </MotionProvider>
    </ConfigProvider>
  </StrictMode>,
);
