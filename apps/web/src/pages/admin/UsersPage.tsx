import { useCallback, useEffect, useState } from 'react';
import { EditOutlined, LockOutlined, MailOutlined, PlusOutlined, UnlockOutlined, UploadOutlined } from '@ant-design/icons';
import { Button, Flex, Input, Select, Table, Tooltip, Typography } from 'antd';
import {
  USER_ROLE_LABEL,
  UserRole,
  type AdminUserList,
  type AdminUserRow,
  type CreateUserResult,
  type MajorOption,
} from '@dt06/shared';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { ErrorBanner } from '../../components/ErrorBanner';
import { ListSkeleton } from '../../components/ListSkeleton';
import { PageHeader } from '../../components/PageHeader';
import { StatusTag } from '../../components/StatusTag';
import { api, getErrorMessage } from '../../lib/api';
import { useNotify } from '../../lib/notify';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import { ImportUsersModal } from './ImportUsersModal';
import { UserFormModal } from './UserFormModal';
import '../staff/staff-pages.css';
import './admin-pages.css';

type Status = 'active' | 'disabled';

/** AD-01…AD-06: danh sách tài khoản và các thao tác quản lý. */
export function UsersPage() {
  const [importing, setImporting] = useState(false);
  const notify = useNotify();
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<UserRole | undefined>();
  const [major, setMajor] = useState<string | undefined>();
  const [status, setStatus] = useState<Status | undefined>();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminUserList | null>(null);
  const [majors, setMajors] = useState<MajorOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [form, setForm] = useState<{ open: boolean; user: AdminUserRow | null }>({ open: false, user: null });
  const [locking, setLocking] = useState<AdminUserRow | null>(null);
  const q = useDebouncedValue(query.trim(), 300);

  useEffect(() => {
    let active = true;
    api
      .get<AdminUserList>('/admin/users', { params: { q: q || undefined, role, major, status, page } })
      .then((res) => {
        if (!active) return;
        setData(res.data);
        setError(null);
      })
      .catch((err) => active && setError(getErrorMessage(err)));
    return () => {
      active = false;
    };
  }, [q, role, major, status, page, version]);

  useEffect(() => {
    let active = true;
    api
      .get<MajorOption[]>('/admin/majors')
      .then((res) => active && setMajors(res.data))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const reload = useCallback(() => {
    setPage(1);
    setVersion((v) => v + 1);
  }, []);

  const replace = (user: AdminUserRow) => setData((d) => d && { ...d, items: d.items.map((u) => (u.id === user.id ? user : u)) });
  const filtered = (apply: () => void) => {
    apply();
    setPage(1);
  };

  const onCreated = ({ user, mailSent }: CreateUserResult) => {
    setForm({ open: false, user: null });
    if (mailSent) notify.success({ title: `Đã tạo tài khoản và gửi link đặt mật khẩu tới ${user.email}` });
    else notify.warning({ title: `Đã tạo tài khoản ${user.email} nhưng chưa gửi được link`, description: 'Bấm Gửi lại link sau.' });
    reload();
  };

  const setDisabled = async (user: AdminUserRow, disabled: boolean) => {
    try {
      replace((await api.post<AdminUserRow>(`/admin/users/${user.id}/${disabled ? 'disable' : 'enable'}`)).data);
      notify.success({ title: disabled ? `Đã khoá tài khoản ${user.email}` : `Đã mở khoá tài khoản ${user.email}` });
    } catch (err) {
      notify.error({ title: 'Không đổi được trạng thái tài khoản', description: getErrorMessage(err) });
    }
  };

  const resend = async (user: AdminUserRow) => {
    try {
      await api.post(`/admin/users/${user.id}/password-link`);
      notify.success({ title: `Đã gửi link tới ${user.email}` });
    } catch (err) {
      notify.error({ title: 'Không gửi được link', description: getErrorMessage(err) });
    }
  };

  const actions = (user: AdminUserRow) => {
    if (user.role === 'AD') return <Typography.Text className="staff-muted">—</Typography.Text>;
    const lockLabel = user.disabled ? 'Mở khoá' : 'Khoá';
    return (
      <Flex gap={8} className="admin-actions">
        <Tooltip title="Sửa">
          <Button shape="circle" icon={<EditOutlined />} aria-label={`Sửa ${user.fullName}`} onClick={() => setForm({ open: true, user })} />
        </Tooltip>
        <Tooltip title={lockLabel}>
          <Button
            shape="circle"
            icon={user.disabled ? <UnlockOutlined /> : <LockOutlined />}
            aria-label={`${lockLabel} ${user.fullName}`}
            onClick={() => (user.disabled ? void setDisabled(user, false) : setLocking(user))}
          />
        </Tooltip>
        <Tooltip title="Gửi lại link đặt mật khẩu">
          <Button
            shape="circle"
            icon={<MailOutlined />}
            aria-label={`Gửi lại link cho ${user.fullName}`}
            disabled={user.disabled}
            onClick={() => void resend(user)}
          />
        </Tooltip>
      </Flex>
    );
  };

  return (
    <>
      <PageHeader
        title="Tài khoản"
        description="Tạo tài khoản cho sinh viên, nhân viên. Người dùng tự đặt mật khẩu qua link gửi email."
        extra={
          <Flex gap={8} wrap>
            <Button shape="round" icon={<UploadOutlined aria-hidden="true" />} onClick={() => setImporting(true)}>
              Nhập CSV
            </Button>
            <Button type="primary" shape="round" icon={<PlusOutlined aria-hidden="true" />} onClick={() => setForm({ open: true, user: null })}>
              Thêm tài khoản
            </Button>
          </Flex>
        }
      />

      <Flex gap={12} wrap className="admin-filters">
        <Input
          type="search"
          className="admin-filters__search"
          aria-label="Tìm người dùng"
          placeholder="Tên, email hoặc mã sinh viên"
          allowClear
          value={query}
          onChange={(e) => filtered(() => setQuery(e.target.value))}
        />
        <Select
          aria-label="Lọc theo vai trò"
          allowClear
          placeholder="Mọi vai trò"
          value={role}
          options={Object.values(UserRole).map((r) => ({ value: r, label: USER_ROLE_LABEL[r] }))}
          onChange={(v?: UserRole) => filtered(() => setRole(v))}
        />
        <Select
          aria-label="Lọc theo ngành"
          allowClear
          placeholder="Mọi ngành"
          value={major}
          options={majors.map((m) => ({ value: m.code, label: `${m.code} – ${m.name}` }))}
          onChange={(v?: string) => filtered(() => setMajor(v))}
        />
        <Select
          aria-label="Lọc theo trạng thái"
          allowClear
          placeholder="Mọi trạng thái"
          value={status}
          options={[
            { value: 'active', label: 'Đang hoạt động' },
            { value: 'disabled', label: 'Đã khoá' },
          ]}
          onChange={(v?: Status) => filtered(() => setStatus(v))}
        />
      </Flex>

      {error && <ErrorBanner message={`Không tải được danh sách: ${error}`} onRetry={() => setVersion((v) => v + 1)} />}
      {!data && !error && <ListSkeleton variant="row" />}
      {data && (
        <Table<AdminUserRow>
          className="staff-table"
          rowKey="id"
          dataSource={data.items}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: 'Không có tài khoản nào khớp' }}
          pagination={{ current: data.page, pageSize: data.pageSize, total: data.total, onChange: setPage, showSizeChanger: false, hideOnSinglePage: true }}
          columns={[
            { title: 'Họ tên', dataIndex: 'fullName' },
            { title: 'Email', dataIndex: 'email' },
            { title: 'Vai trò', render: (_, u) => USER_ROLE_LABEL[u.role] },
            { title: 'Mã SV', render: (_, u) => <span className="num">{u.studentCode ?? '—'}</span> },
            {
              title: 'Ngành',
              render: (_, u) =>
                u.major ? <span title={u.major.name}>{`${u.major.code}${u.currentSemester !== null ? ` · kỳ ${u.currentSemester}` : ''}`}</span> : '—',
            },
            {
              title: 'Trạng thái',
              render: (_, u) => <StatusTag kind={u.disabled ? 'error' : 'success'}>{u.disabled ? 'Đã khoá' : 'Đang hoạt động'}</StatusTag>,
            },
            { title: 'Thao tác', render: (_, u) => actions(u) },
          ]}
        />
      )}

      <UserFormModal
        key={form.user?.id ?? 'new'}
        open={form.open}
        user={form.user}
        majors={majors}
        onClose={() => setForm((f) => ({ ...f, open: false }))}
        onCreated={onCreated}
        onUpdated={(user) => {
          setForm((f) => ({ ...f, open: false }));
          replace(user);
          notify.success({ title: `Đã lưu thông tin ${user.email}` });
        }}
      />

      <ImportUsersModal open={importing} onClose={() => setImporting(false)} onImported={reload} />

      <ConfirmSheet
        open={locking !== null}
        title={`Khoá tài khoản ${locking?.fullName ?? ''}?`}
        okText="Khoá tài khoản"
        cancelText="Hủy"
        tone="danger"
        onCancel={() => setLocking(null)}
        onOk={async () => {
          if (locking) await setDisabled(locking, true);
          setLocking(null);
        }}
      >
        Người này sẽ không đăng nhập được cho đến khi được mở khoá.
      </ConfirmSheet>
    </>
  );
}
