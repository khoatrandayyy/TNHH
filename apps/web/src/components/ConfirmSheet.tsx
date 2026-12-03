import { Button, Drawer, Flex, Grid, Modal } from 'antd';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { color, radius } from '../theme/tokens';

type Tone = 'primary' | 'navy' | 'danger';

export interface ConfirmSheetProps {
  open: boolean;
  title: ReactNode;
  children?: ReactNode;
  okText: string;
  cancelText: string;
  onOk: () => void | Promise<void>;
  onCancel: () => void;
  tone: Tone;
}

/** Hộp xác nhận: Modal trên màn hình rộng, ngăn kéo từ dưới trên điện thoại. */
export function ConfirmSheet({ open, title, children, okText, cancelText, onOk, onCancel, tone }: ConfirmSheetProps) {
  const screens = Grid.useBreakpoint();
  const wide = screens.sm !== false;
  const [loading, setLoading] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  // Nút an toàn được focus sẵn khi hộp mở (sau khi Ant Design đặt focus vào hộp).
  useEffect(() => {
    if (!open || tone !== 'danger') return;
    const t = window.setTimeout(() => cancelRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [open, tone, wide]);

  const handleOk = async () => {
    setLoading(true);
    try {
      await onOk();
    } finally {
      setLoading(false);
    }
  };

  const okButton =
    tone === 'danger' ? (
      <Button shape="round" size="large" loading={loading} onClick={handleOk} block={!wide}
        style={{ background: '#B42318', borderColor: '#B42318', color: '#fff' }}>
        {okText}
      </Button>
    ) : tone === 'navy' ? (
      <Button className="btn-navy" shape="round" size="large" loading={loading} onClick={handleOk} block={!wide}>
        {okText}
      </Button>
    ) : (
      <Button type="primary" shape="round" size="large" loading={loading} onClick={handleOk} block={!wide}>
        {okText}
      </Button>
    );

  const cancelButton = (
    <Button
      ref={cancelRef}
      className="btn-navy"
      shape="round"
      size="large"
      onClick={onCancel}
      block={!wide}
    >
      {cancelText}
    </Button>
  );
  // Nút huỷ navy chỉ là "nút an toàn" khi danger; ở các tone khác nó là nút phụ dạng ghost.
  const cancelNode =
    tone === 'danger' ? (
      cancelButton
    ) : (
      <Button ref={cancelRef} shape="round" size="large" onClick={onCancel} block={!wide}>
        {cancelText}
      </Button>
    );

  if (wide) {
    return (
      <Modal
        open={open}
        title={title}
        onCancel={onCancel}
        width={460}
        centered
        destroyOnHidden
        styles={{ container: { borderRadius: radius.dialog }, content: { borderRadius: radius.dialog } } as never}
        footer={
          <Flex justify="flex-end" gap={8}>
            {cancelNode}
            {okButton}
          </Flex>
        }
      >
        {children}
      </Modal>
    );
  }

  return (
    <Drawer
      open={open}
      placement="bottom"
      title={title}
      onClose={onCancel}
      height="auto"
      zIndex={1100}
      destroyOnHidden
      styles={{
        wrapper: { borderRadius: `${radius.dialog}px ${radius.dialog}px 0 0`, overflow: 'hidden' },
        body: { background: color.surface },
      } as never}
      footer={
        <Flex vertical gap={8}>
          {okButton}
          {cancelNode}
        </Flex>
      }
    >
      {children}
    </Drawer>
  );
}
