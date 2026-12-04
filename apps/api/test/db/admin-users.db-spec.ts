import { randomUUID } from 'node:crypto';
import { AdminUsersService } from '../../src/admin/admin-users.service';
import { EmailTakenError } from '../../src/admin/auth-admin.gateway';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { createStudent, createTestPrisma, resetDb } from './db-helpers';

describe('AD – quản lý tài khoản (CSDL thật)', () => {
  let prisma: PrismaService;
  let service: AdminUsersService;
  const gateway = { createUser: jest.fn(), recoveryLink: jest.fn(), setBanned: jest.fn() };
  const links = { send: jest.fn() };
  let adminId: string;

  beforeEach(async () => {
    prisma ??= createTestPrisma();
    await resetDb(prisma);
    jest.clearAllMocks();
    gateway.createUser.mockImplementation(async () => randomUUID());
    links.send.mockResolvedValue(undefined);
    service = new AdminUsersService(prisma, gateway as never, links as never);
    adminId = (await prisma.user.create({ data: { id: randomUUID(), email: 'admin@dt06.test', fullName: 'Admin', role: 'AD' } })).id;
    await prisma.major.create({ data: { code: 'SE', name: 'Kỹ thuật phần mềm' } });
    await prisma.major.create({ data: { code: 'SS', name: 'Truyền thông đa phương tiện' } });
  });
  afterAll(() => prisma.$disconnect());

  it('creates a student with major, lower-cases the email, mails the link and logs it', async () => {
    const { user, mailSent } = await service.create(
      { email: ' SV.New@dt06.test ', fullName: 'Sinh viên Mới', role: 'SV', studentCode: ' se180901 ', majorCode: 'SE' },
      adminId,
    );
    expect(mailSent).toBe(true);
    expect(user).toMatchObject({ email: 'sv.new@dt06.test', role: 'SV', studentCode: 'SE180901', major: { code: 'SE' }, disabled: false });
    expect(gateway.createUser).toHaveBeenCalledWith('sv.new@dt06.test', 'Sinh viên Mới');
    expect(links.send).toHaveBeenCalledWith({ email: 'sv.new@dt06.test', fullName: 'Sinh viên Mới' });
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: user.id } });
    expect(log).toMatchObject({ entityType: 'User', action: 'USER_CREATED', actorType: 'USER', actorId: adminId });
  });

  it('keeps the account when the mail fails and reports mailSent = false', async () => {
    links.send.mockRejectedValueOnce(new Error('smtp down'));
    const { mailSent } = await service.create({ email: 'nv.new@dt06.test', fullName: 'NV', role: 'NV' }, adminId);
    expect(mailSent).toBe(false);
    expect(await prisma.user.count({ where: { email: 'nv.new@dt06.test' } })).toBe(1);
  });

  it.each([
    ['a student without code', { email: 'a@dt06.test', fullName: 'A', role: 'SV' }, 'BAD_REQUEST'],
    ['an unknown major', { email: 'b@dt06.test', fullName: 'B', role: 'SV', studentCode: 'ZZ000001', majorCode: 'ZZ' }, 'MAJOR_NOT_FOUND'],
    ['a student without major', { email: 'e@dt06.test', fullName: 'E', role: 'SV', studentCode: 'SE000001' }, 'BAD_REQUEST'],
    ['a code not matching the major', { email: 'f@dt06.test', fullName: 'F', role: 'SV', studentCode: 'SS000001', majorCode: 'SE' }, 'BAD_REQUEST'],
    ['a code without 6 digits', { email: 'g@dt06.test', fullName: 'G', role: 'SV', studentCode: 'SE001', majorCode: 'SE' }, 'BAD_REQUEST'],
    ['a staff with a major', { email: 'c@dt06.test', fullName: 'C', role: 'NV', majorCode: 'SE' }, 'BAD_REQUEST'],
    ['the AD role', { email: 'd@dt06.test', fullName: 'D', role: 'AD' }, 'BAD_REQUEST'],
  ])('rejects %s before touching Supabase', async (_c, input, code) => {
    await expect(service.create(input as never, adminId)).rejects.toMatchObject({ response: { code } });
    expect(gateway.createUser).not.toHaveBeenCalled();
  });

  it('rejects a duplicate email or student code', async () => {
    const sv = await createStudent(prisma, 'Cũ');
    await expect(service.create({ email: sv.email, fullName: 'X', role: 'SV', studentCode: 'SE999999', majorCode: 'SE' }, adminId)).rejects.toMatchObject({
      response: { code: 'USER_EMAIL_DUPLICATE' },
    });
    await prisma.user.update({ where: { id: sv.id }, data: { studentCode: 'SE123456' } });
    await expect(service.create({ email: 'x@dt06.test', fullName: 'X', role: 'SV', studentCode: 'se123456', majorCode: 'SE' }, adminId)).rejects.toMatchObject({
      response: { code: 'USER_STUDENT_CODE_DUPLICATE' },
    });
    gateway.createUser.mockRejectedValueOnce(new EmailTakenError('y@dt06.test'));
    await expect(service.create({ email: 'y@dt06.test', fullName: 'Y', role: 'NV' }, adminId)).rejects.toMatchObject({
      response: { code: 'USER_EMAIL_DUPLICATE' },
    });
  });

  it('lists, searches without accents and filters by role, major and status', async () => {
    await service.create({ email: 'tran.binh@dt06.test', fullName: 'Trần Bình', role: 'SV', studentCode: 'SE100001', majorCode: 'SE' }, adminId);
    await service.create({ email: 'nv.2@dt06.test', fullName: 'Lê Thủ Thư', role: 'NV' }, adminId);
    expect((await service.list({ q: 'tran binh' })).items.map((u) => u.email)).toEqual(['tran.binh@dt06.test']);
    expect((await service.list({ q: 'SE100001' })).total).toBe(1);
    expect((await service.list({ role: 'NV' })).items.map((u) => u.email)).toEqual(['nv.2@dt06.test']);
    expect((await service.list({ major: 'SE' })).total).toBe(1);
    expect((await service.list({ status: 'disabled' })).total).toBe(0);
    expect((await service.list({})).total).toBe(3);
  });

  it('updates name, code and major together, keeping the code prefix equal to the major', async () => {
    const { user } = await service.create({ email: 'u@dt06.test', fullName: 'U', role: 'SV', studentCode: 'SE000001', majorCode: 'SE' }, adminId);
    expect(await service.update(user.id, { fullName: 'U Mới' }, adminId)).toMatchObject({ fullName: 'U Mới', studentCode: 'SE000001' });
    for (const input of [{ majorCode: 'SS' }, { studentCode: 'SS000001' }, { studentCode: 'SE01' }, { majorCode: null }, { majorCode: '' }]) {
      await expect(service.update(user.id, input, adminId)).rejects.toMatchObject({ response: { code: 'BAD_REQUEST' } });
    }
    expect(await service.update(user.id, { studentCode: 'ss000001', majorCode: 'SS' }, adminId)).toMatchObject({ studentCode: 'SS000001', major: { code: 'SS' } });
  });

  it('lets an old student without major keep their code until code or major is edited', async () => {
    const old = await createStudent(prisma, 'Cũ');
    expect((await service.update(old.id, { fullName: 'Cũ Mới' }, adminId)).fullName).toBe('Cũ Mới');
    await expect(service.update(old.id, { majorCode: 'SE' }, adminId)).rejects.toMatchObject({ response: { code: 'BAD_REQUEST' } });
    expect(await service.update(old.id, { majorCode: 'SE', studentCode: 'SE000777' }, adminId)).toMatchObject({ studentCode: 'SE000777' });
  });

  it('stores the current semester of a student with a major, and rejects it without a major or out of range', async () => {
    const { user } = await service.create({ email: 'k@dt06.test', fullName: 'K', role: 'SV', studentCode: 'SE000011', majorCode: 'SE', currentSemester: 2 }, adminId);
    expect(user.currentSemester).toBe(2);
    await expect(service.create({ email: 'l@dt06.test', fullName: 'L', role: 'SV', studentCode: 'SE000012', currentSemester: 2 }, adminId)).rejects.toMatchObject({ response: { code: 'BAD_REQUEST' } });
    await expect(service.update(user.id, { currentSemester: 10 }, adminId)).rejects.toMatchObject({ response: { code: 'BAD_REQUEST' } });
    expect((await service.update(user.id, { currentSemester: 3 }, adminId)).currentSemester).toBe(3);
  });

  it('leaves the semester alone unless it is sent, and never keeps one without a major', async () => {
    const { user } = await service.create({ email: 'm@dt06.test', fullName: 'M', role: 'SV', studentCode: 'SE000021', majorCode: 'SE', currentSemester: 0 }, adminId);
    expect((await service.update(user.id, { fullName: 'M Mới' }, adminId)).currentSemester).toBe(0);
    expect(await service.update(user.id, { majorCode: 'SS', studentCode: 'SS000021' }, adminId)).toMatchObject({ major: { code: 'SS' }, currentSemester: 0 });
    expect((await service.update(user.id, { currentSemester: null }, adminId)).currentSemester).toBeNull();
    expect(await service.update(user.id, { currentSemester: 5 }, adminId)).toMatchObject({ major: { code: 'SS' }, currentSemester: 5 });
    const old = await createStudent(prisma, 'Chưa có ngành');
    await expect(service.update(old.id, { currentSemester: 4 }, adminId)).rejects.toMatchObject({ response: { code: 'BAD_REQUEST' } });
  });

  it('rejects a semester for staff and values that are not a whole number', async () => {
    await expect(service.create({ email: 's@dt06.test', fullName: 'S', role: 'NV', currentSemester: 1 }, adminId)).rejects.toMatchObject({ response: { code: 'BAD_REQUEST' } });
    const { user: staff } = await service.create({ email: 't@dt06.test', fullName: 'T', role: 'NV', currentSemester: null }, adminId);
    await expect(service.update(staff.id, { currentSemester: 1 }, adminId)).rejects.toMatchObject({ response: { code: 'BAD_REQUEST' } });
    const { user } = await service.create({ email: 'v@dt06.test', fullName: 'V', role: 'SV', studentCode: 'SE000031', majorCode: 'SE' }, adminId);
    for (const value of [-1, 2.5, '  ', true, [], 'hai']) {
      await expect(service.update(user.id, { currentSemester: value as never }, adminId)).rejects.toMatchObject({ response: { code: 'BAD_REQUEST' } });
    }
  });

  it('disables and enables on both sides, but never the admin themselves', async () => {
    const { user } = await service.create({ email: 'k@dt06.test', fullName: 'K', role: 'SV', studentCode: 'SE000041', majorCode: 'SE' }, adminId);
    expect((await service.setDisabled(user.id, true, adminId)).disabled).toBe(true);
    expect(gateway.setBanned).toHaveBeenLastCalledWith(user.id, true);
    expect((await service.setDisabled(user.id, false, adminId)).disabled).toBe(false);
    expect(gateway.setBanned).toHaveBeenLastCalledWith(user.id, false);
    await expect(service.setDisabled(adminId, true, adminId)).rejects.toMatchObject({ response: { code: 'USER_CANNOT_DISABLE_SELF' } });
  });

  it('resends the link to an active account only', async () => {
    const { user } = await service.create({ email: 'r@dt06.test', fullName: 'R', role: 'NV' }, adminId);
    links.send.mockClear();
    await service.resendLink(user.id, adminId);
    expect(links.send).toHaveBeenCalledTimes(1);
    await service.setDisabled(user.id, true, adminId);
    await expect(service.resendLink(user.id, adminId)).rejects.toMatchObject({ response: { code: 'AUTH_ACCOUNT_DISABLED' } });
    await expect(service.resendLink(randomUUID(), adminId)).rejects.toMatchObject({ response: { code: 'USER_NOT_FOUND' } });
  });


describe('AD-03 – nhập CSV', () => {
  const H = 'email,ho_ten,vai_tro,ma_sv,nganh';

  it('previews database problems and counts existing emails without blocking', async () => {
    const old = await createStudent(prisma, 'Cũ');
    await prisma.user.update({ where: { id: old.id }, data: { studentCode: 'SE123456' } });
    const preview = await service.previewImport(
      `${H}\n${old.email},Cũ,SV,SE123456,SE\nmoi@dt06.test,Mới,SV,SE123456,SE\nx@dt06.test,X,SV,ZZ000001,ZZ\nok@dt06.test,Ok,SV,SE000051,SE`,
    );
    expect(preview).toMatchObject({ valid: 1, invalid: 2, existing: 1 });
    expect(preview.rows[1].errors).toEqual(['Mã sinh viên trùng dòng 2', 'Mã sinh viên đã có tài khoản']);
    expect(preview.rows[2].errors).toEqual(['Không có ngành ZZ']);
    expect(gateway.createUser).not.toHaveBeenCalled();
  });

  it('refuses to import a file with errors', async () => {
    await expect(service.importUsers(`${H}\nx@dt06.test,X,SV,,`, adminId)).rejects.toMatchObject({ response: { code: 'USER_IMPORT_INVALID' } });
    expect(gateway.createUser).not.toHaveBeenCalled();
  });

  it('creates new rows, skips existing ones, reports mail failures, and is safe to run again', async () => {
    const csv = `${H}\na@dt06.test,A,SV,SE000061,SE\nb@dt06.test,B,NV,,`;
    links.send.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('smtp'));
    const first = await service.importUsers(csv, adminId);
    expect(first).toMatchObject({ created: 2, skipped: 0, failed: 0 });
    expect(first.rows.map((r) => r.mailSent)).toEqual([true, false]);
    const again = await service.importUsers(csv, adminId);
    expect(again).toMatchObject({ created: 0, skipped: 2, failed: 0 });
    expect(await prisma.auditLog.count({ where: { action: 'USER_IMPORTED' } })).toBe(2);
  });

  it('imports the optional current semester', async () => {
    const result = await service.importUsers(`${H},ky_hien_tai\ne@dt06.test,E,SV,SE000071,SE,0\nf@dt06.test,F,SV,SE000072,SE,\ng@dt06.test,G,NV,,,`, adminId);
    expect(result).toMatchObject({ created: 3, failed: 0 });
    const users = await prisma.user.findMany({ where: { email: { in: ['e@dt06.test', 'f@dt06.test', 'g@dt06.test'] } }, orderBy: { email: 'asc' } });
    expect(users.map((u) => u.currentSemester)).toEqual([0, null, null]);
  });

  it('keeps going when Supabase rejects one row and reports it', async () => {
    gateway.createUser.mockImplementationOnce(async () => randomUUID()).mockRejectedValueOnce(new Error('rate limit'));
    const result = await service.importUsers(`${H}\nc@dt06.test,C,NV,,\nd@dt06.test,D,NV,,`, adminId);
    expect(result).toMatchObject({ created: 1, failed: 1 });
    expect(result.rows[1]).toMatchObject({ outcome: 'failed', message: 'Không tạo được tài khoản, hãy tải lại file để thử lại' });
  });
});
});
