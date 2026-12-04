import { useState } from 'react';
import { Alert, Form, Input, InputNumber, Modal, Radio, Select, Typography } from 'antd';
import { EMAIL_PATTERN, majorFromStudentCode, normalizeStudentCode, SEMESTER_MAX, SEMESTER_MIN, studentCodeError, USER_ROLE_LABEL, type AdminUserRow, type CreateUserResult, type ManagedRole, type MajorOption } from '@dt06/shared';
import { api, getErrorMessage } from '../../lib/api';

interface UserForm {
  role: ManagedRole;
  email: string;
  fullName: string;
  studentCode?: string;
  majorCode?: string;
  currentSemester?: number | null;
}

interface Props {
  open: boolean;
  /** null = tạo mới. */
  user: AdminUserRow | null;
  majors: MajorOption[];
  onClose: () => void;
  onCreated: (result: CreateUserResult) => void;
  onUpdated: (user: AdminUserRow) => void;
}

/** AD-02 tạo tài khoản, AD-04 sửa thông tin. Email và vai trò không đổi được sau khi tạo. */
export function UserFormModal({ open, user, majors, onClose, onCreated, onUpdated }: Props) {
  const [form] = Form.useForm<UserForm>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const role = (Form.useWatch('role', form) ?? user?.role ?? 'SV') as ManagedRole;

  const close = () => {
    setError(null);
    onClose();
  };

  const submit = async (values: UserForm) => {
    setSaving(true);
    setError(null);
    const isStudent = (user?.role ?? values.role) === 'SV';
    const details = {
      fullName: values.fullName.trim(),
      studentCode: isStudent ? normalizeStudentCode(values.studentCode) : null,
      majorCode: isStudent ? (values.majorCode || null) : null,
      currentSemester: isStudent && values.majorCode ? (values.currentSemester ?? null) : null,
    };
    try {
      if (user) {
        const body = isStudent ? details : { fullName: details.fullName };
        onUpdated((await api.patch<AdminUserRow>(`/admin/users/${user.id}`, body)).data);
      } else {
        onCreated((await api.post<CreateUserResult>('/admin/users', { email: values.email.trim(), role: values.role, ...details })).data);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={user ? 'Sửa tài khoản' : 'Thêm tài khoản'}
      open={open}
      okText={user ? 'Lưu' : 'Tạo và gửi link'}
      cancelText="Hủy"
      confirmLoading={saving}
      onOk={() => form.submit()}
      onCancel={close}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        preserve={false}
        initialValues={
          user
            ? { role: user.role, fullName: user.fullName, studentCode: user.studentCode ?? '', majorCode: user.major?.code, currentSemester: user.currentSemester }
            : { role: 'SV' }
        }
        onFinish={(values) => void submit(values)}
        onValuesChange={(changed: Partial<UserForm>) => {
          if (changed.studentCode === undefined) return;
          // Gõ mã SV là tự chọn ngành theo tiền tố (SE180728 → SE); không khớp ngành nào thì giữ nguyên.
          const major = majorFromStudentCode(normalizeStudentCode(changed.studentCode), majors.map((m) => m.code));
          if (major && major !== form.getFieldValue('majorCode')) {
            form.setFieldsValue({ majorCode: major });
            void form.validateFields(['studentCode']);
          }
        }}
      >
        {user ? (
          <Typography.Paragraph>
            {user.email} · {USER_ROLE_LABEL[user.role]}
          </Typography.Paragraph>
        ) : (
          <>
            <Form.Item name="role" label="Vai trò">
              <Radio.Group>
                <Radio value="SV">Sinh viên</Radio>
                <Radio value="NV">Nhân viên</Radio>
              </Radio.Group>
            </Form.Item>
            <Form.Item name="email" label="Email" rules={[{ required: true, pattern: EMAIL_PATTERN, message: 'Nhập email hợp lệ' }]}>
              <Input type="email" maxLength={200} autoComplete="off" />
            </Form.Item>
          </>
        )}
        <Form.Item name="fullName" label="Họ tên" rules={[{ required: true, whitespace: true, message: 'Nhập họ tên' }]}>
          <Input maxLength={120} autoComplete="off" />
        </Form.Item>
        {role === 'SV' && (
          <>
            <Form.Item
              name="studentCode"
              label="Mã sinh viên"
              extra="Mã ngành + 6 chữ số, ví dụ SE180728."
              dependencies={['majorCode']}
              rules={[
                { required: true, whitespace: true, message: 'Sinh viên phải có mã sinh viên' },
                ({ getFieldValue }) => ({
                  validator: (_r, value: string | undefined) => {
                    const code = normalizeStudentCode(value);
                    const reason = code ? studentCodeError(code, getFieldValue('majorCode')) : null;
                    return reason ? Promise.reject(new Error(reason)) : Promise.resolve();
                  },
                }),
              ]}
            >
              <Input maxLength={30} autoComplete="off" />
            </Form.Item>
            <Form.Item name="majorCode" label="Ngành" extra="Tự chọn theo tiền tố mã sinh viên.">
              <Select
                placeholder="Chọn ngành"
                options={majors.map((m) => ({ value: m.code, label: `${m.code} – ${m.name}` }))}
              />
            </Form.Item>
            <Form.Item noStyle dependencies={['majorCode']}>
              {({ getFieldValue }) => (
                <Form.Item name="currentSemester" label="Kỳ hiện tại" extra="0 = kỳ dự bị. Cần chọn ngành trước.">
                  <InputNumber min={SEMESTER_MIN} max={SEMESTER_MAX} precision={0} disabled={!getFieldValue('majorCode')} style={{ width: 120 }} />
                </Form.Item>
              )}
            </Form.Item>
          </>
        )}
      </Form>
      {error && <Alert type="error" showIcon message={error} />}
    </Modal>
  );
}
