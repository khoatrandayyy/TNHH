import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmSheet, SHEET_Z_INDEX } from './ConfirmSheet';

const base = { open: true, title: 'Hủy yêu cầu?', okText: 'Hủy yêu cầu', cancelText: 'Giữ yêu cầu', tone: 'danger' as const };

describe('ConfirmSheet', () => {
  const original = window.matchMedia;
  afterEach(() => {
    window.matchMedia = original;
  });

  it('desktop: dialog, cancel focused, cancel calls onCancel', async () => {
    const onCancel = vi.fn();
    render(<ConfirmSheet {...base} onOk={() => undefined} onCancel={onCancel} />);
    await screen.findByRole('dialog');
    const keep = screen.getByRole('button', { name: 'Giữ yêu cầu' });
    await waitFor(() => expect(document.activeElement).toBe(keep));
    fireEvent.click(keep);
    expect(onCancel).toHaveBeenCalled();
  });

  it('desktop: Escape calls onCancel', async () => {
    const onCancel = vi.fn();
    render(<ConfirmSheet {...base} onOk={() => undefined} onCancel={onCancel} />);
    const dialog = await screen.findByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'Escape', code: 'Escape', keyCode: 27 });
    expect(onCancel).toHaveBeenCalled();
  });

  it('mobile: renders in bottom drawer', async () => {
    window.matchMedia = ((q: string) =>
      ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }) as unknown as MediaQueryList) as typeof window.matchMedia;
    render(<ConfirmSheet {...base} onOk={() => undefined} onCancel={() => undefined} />);
    const dialog = await screen.findByRole('dialog');
    expect(dialog.closest('.ant-drawer-bottom')).not.toBeNull();
    const root = dialog.closest('.ant-drawer') as HTMLElement;
    const z = Number(root.style.zIndex);
    expect(z).toBe(SHEET_Z_INDEX);
    expect(z).toBeGreaterThan(10); // .sv-tabbar z-index
  });

  it('pending onOk shows loading', async () => {
    render(<ConfirmSheet {...base} onOk={() => new Promise<void>(() => undefined)} onCancel={() => undefined} />);
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Hủy yêu cầu' }));
    expect(await screen.findByRole('button', { name: /Hủy yêu cầu/ })).toHaveClass('ant-btn-loading');
  });

  it('wraps a very long title (no horizontal scroll in the sheet)', async () => {
    const long = 'GiaiTichNangCaoChoSinhVienNamNhatKhoaCongNgheThongTin2026';
    render(<ConfirmSheet open title={`Hủy yêu cầu “${long}”?`} okText="OK" cancelText="Thôi" tone="navy" onOk={() => undefined} onCancel={() => undefined} />);
    expect(await screen.findByText(`Hủy yêu cầu “${long}”?`)).toHaveClass('sheet-title');
  });
});
