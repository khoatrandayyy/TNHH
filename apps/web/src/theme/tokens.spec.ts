import { antdTheme } from './antd-theme';
import { color, status } from './tokens';
it('CTA cam, chữ navy', () => {
  expect(color.cta).toBe('#F2A541');
  expect(antdTheme.components?.Button?.colorPrimary).toBe('#F2A541');
  expect(antdTheme.components?.Button?.primaryColor).toBe('#243C4C');
});
it('màu chính cho link/focus là #2E6F96, nền trang #F4FCFB', () => {
  expect(antdTheme.token?.colorPrimary).toBe('#2E6F96');
  expect(antdTheme.token?.colorBgLayout).toBe('#F4FCFB');
  expect(antdTheme.token?.colorText).toBe('#243C4C');
});
it('bảng trạng thái đúng file ràng buộc', () => {
  expect(status.success).toEqual({ fg: '#1E7A4F', bg: '#E8F5EE' });
  expect(status.warning).toEqual({ fg: '#A15C07', bg: '#FEF3E2' });
  expect(status.info).toEqual({ fg: '#2E6F96', bg: '#DCEBF5' });
  expect(status.error).toEqual({ fg: '#B42318', bg: '#FDECEA' });
  expect(status.neutral).toEqual({ fg: '#243C4C', bg: '#EEF3F6' });
});

it('focus ring is 3px #2E6F96 on antd controls (not the derived light border)', () => {
  expect(antdTheme.token?.colorPrimaryBorder).toBe('#2E6F96');
  expect(antdTheme.token?.lineWidthFocus).toBe(3);
  expect(String(antdTheme.components?.Input?.activeShadow)).toContain('#2E6F96');
});
