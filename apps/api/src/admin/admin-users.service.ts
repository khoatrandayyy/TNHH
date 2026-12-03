import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ADMIN_PAGE_SIZE, EMAIL_PATTERN, ErrorCode,
  type AdminUserList, type AdminUserQuery, type AdminUserRow, type CreateUserInput, type CreateUserResult,
  type MajorOption, type UpdateUserInput,
} from '@dt06/shared';
import { writeAudit } from '../audit/audit';
import { escapeLike } from '../catalog/search-query';
import { AppException } from '../common/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { AUTH_ADMIN, EmailTakenError, type AuthAdminGateway } from './auth-admin.gateway';
import { PasswordLinkService } from './password-link.service';

const bad = (message: string) => new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, message);
const notFound = () => new AppException(HttpStatus.NOT_FOUND, ErrorCode.USER_NOT_FOUND, 'Không tìm thấy tài khoản');
const emailTaken = () => new AppException(HttpStatus.CONFLICT, ErrorCode.USER_EMAIL_DUPLICATE, 'Email đã có tài khoản');
const codeTaken = () => new AppException(HttpStatus.CONFLICT, ErrorCode.USER_STUDENT_CODE_DUPLICATE, 'Mã sinh viên đã có tài khoản');

const SELECT = {
  id: true, email: true, fullName: true, role: true, studentCode: true, disabledAt: true, createdAt: true,
  major: { select: { code: true, name: true } },
} satisfies Prisma.UserSelect;
type Row = Prisma.UserGetPayload<{ select: typeof SELECT }>;
const toRow = ({ disabledAt, createdAt, ...u }: Row): AdminUserRow => ({ ...u, disabled: disabledAt !== null, createdAt: createdAt.toISOString() });

/** Dữ liệu đã chuẩn hoá, dùng chung cho tạo từng tài khoản và nhập CSV. */
export interface NewUser { email: string; fullName: string; role: 'SV' | 'NV'; studentCode: string | null; majorId: string | null }

@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger(AdminUsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUTH_ADMIN) private readonly gateway: AuthAdminGateway,
    private readonly links: PasswordLinkService,
  ) {}

  /** AD-01. Tìm không dấu theo tên (unaccent đã bật ở migration extensions), email, mã SV. */
  async list(query: AdminUserQuery): Promise<AdminUserList> {
    const page = Math.max(1, query.page ?? 1);
    const q = query.q?.trim();
    const like = q ? `%${escapeLike(q)}%` : '';
    const ids = q
      ? (
          await this.prisma.$queryRaw<{ id: string }[]>`
            SELECT id FROM users
            WHERE lower(public.immutable_unaccent(full_name)) LIKE lower(public.immutable_unaccent(${like})) ESCAPE '\\'
              OR lower(email) LIKE lower(${like}) ESCAPE '\\'
              OR lower(coalesce(student_code, '')) LIKE lower(${like}) ESCAPE '\\'`
        ).map((r) => r.id)
      : undefined;
    const where: Prisma.UserWhereInput = {
      ...(ids && { id: { in: ids } }),
      ...(query.role && { role: query.role }),
      ...(query.major && { major: { code: query.major } }),
      ...(query.status && { disabledAt: query.status === 'disabled' ? { not: null } : null }),
    };
    const [total, rows] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({ where, select: SELECT, orderBy: [{ role: 'asc' }, { fullName: 'asc' }], skip: (page - 1) * ADMIN_PAGE_SIZE, take: ADMIN_PAGE_SIZE }),
    ]);
    return { items: rows.map(toRow), total, page, pageSize: ADMIN_PAGE_SIZE };
  }

  majors(): Promise<MajorOption[]> {
    return this.prisma.major.findMany({ select: { code: true, name: true }, orderBy: { code: 'asc' } });
  }

  /** Chuẩn hoá và kiểm tra một tài khoản mới; không ghi gì. */
  async normalize(input: CreateUserInput): Promise<NewUser> {
    const email = String(input.email ?? '').trim().toLowerCase();
    const fullName = String(input.fullName ?? '').trim();
    const studentCode = input.studentCode ? String(input.studentCode).trim() : null;
    if (!EMAIL_PATTERN.test(email) || email.length > 200) throw bad('Email không hợp lệ');
    if (!fullName || fullName.length > 120) throw bad('Họ tên phải có từ 1 đến 120 ký tự');
    if (input.role !== 'SV' && input.role !== 'NV') throw bad('Vai trò chỉ được là SV hoặc NV');
    if (input.role === 'SV' && !studentCode) throw bad('Sinh viên phải có mã sinh viên');
    if (input.role === 'NV' && (studentCode || input.majorCode)) throw bad('Nhân viên không có mã sinh viên hay ngành');
    const majorId = await this.majorIdOf(input.majorCode);
    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) throw emailTaken();
    if (studentCode && (await this.prisma.user.findUnique({ where: { studentCode }, select: { id: true } }))) throw codeTaken();
    return { email, fullName, role: input.role, studentCode, majorId };
  }

  /** Tạo trên Supabase Auth rồi tạo hồ sơ cùng id; ghi nhật ký. Không gửi mail. */
  async createProfile(user: NewUser, actorId: string, action = 'USER_CREATED'): Promise<Row> {
    let id: string;
    try {
      id = await this.gateway.createUser(user.email, user.fullName);
    } catch (err) {
      if (err instanceof EmailTakenError) throw emailTaken();
      throw err;
    }
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.user.create({ data: { id, ...user }, select: SELECT });
      await writeAudit(tx, { entityType: 'User', entityId: id, action, actorId, metadata: { role: user.role } });
      return row;
    });
  }

  /** AD-02. */
  async create(input: CreateUserInput, actorId: string): Promise<CreateUserResult> {
    const row = await this.createProfile(await this.normalize(input), actorId);
    return { user: toRow(row), mailSent: await this.trySend(row) };
  }

  /** Gửi link; lỗi thì ghi log (không kèm link) và trả false. */
  async trySend(row: { email: string; fullName: string }): Promise<boolean> {
    try {
      await this.links.send({ email: row.email, fullName: row.fullName });
      return true;
    } catch (err) {
      this.logger.warn(`Không gửi được link đặt mật khẩu cho ${row.email}: ${(err as Error).message}`);
      return false;
    }
  }

  /** AD-04. */
  async update(id: string, input: UpdateUserInput, actorId: string): Promise<AdminUserRow> {
    const current = await this.prisma.user.findUnique({ where: { id }, select: { role: true, studentCode: true } });
    if (!current) throw notFound();
    const data: Prisma.UserUncheckedUpdateInput = {};
    if (input.fullName !== undefined) {
      const fullName = String(input.fullName).trim();
      if (!fullName || fullName.length > 120) throw bad('Họ tên phải có từ 1 đến 120 ký tự');
      data.fullName = fullName;
    }
    if (current.role === 'SV') {
      if (input.studentCode !== undefined) {
        const code = String(input.studentCode ?? '').trim();
        if (!code) throw bad('Sinh viên phải có mã sinh viên');
        const other = await this.prisma.user.findUnique({ where: { studentCode: code }, select: { id: true } });
        if (other && other.id !== id) throw codeTaken();
        data.studentCode = code;
      }
      if (input.majorCode !== undefined) data.majorId = await this.majorIdOf(input.majorCode);
    } else if (input.studentCode || input.majorCode) {
      throw bad('Chỉ sinh viên mới có mã sinh viên và ngành');
    }
    return toRow(
      await this.prisma.$transaction(async (tx) => {
        const row = await tx.user.update({ where: { id }, data, select: SELECT });
        await writeAudit(tx, { entityType: 'User', entityId: id, action: 'USER_UPDATED', actorId, metadata: { fields: Object.keys(data) } });
        return row;
      }),
    );
  }

  /** AD-05: khoá ở Supabase Auth trước, rồi mới ghi hồ sơ. */
  async setDisabled(id: string, disabled: boolean, actorId: string): Promise<AdminUserRow> {
    if (id === actorId && disabled) {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.USER_CANNOT_DISABLE_SELF, 'Không thể tự khoá tài khoản của mình');
    }
    if (!(await this.prisma.user.findUnique({ where: { id }, select: { id: true } }))) throw notFound();
    await this.gateway.setBanned(id, disabled);
    return toRow(
      await this.prisma.$transaction(async (tx) => {
        const row = await tx.user.update({ where: { id }, data: { disabledAt: disabled ? new Date() : null }, select: SELECT });
        await writeAudit(tx, { entityType: 'User', entityId: id, action: disabled ? 'USER_DISABLED' : 'USER_ENABLED', actorId });
        return row;
      }),
    );
  }

  /** AD-06. */
  async resendLink(id: string, actorId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { email: true, fullName: true, disabledAt: true } });
    if (!user) throw notFound();
    if (user.disabledAt) throw new AppException(HttpStatus.CONFLICT, ErrorCode.AUTH_ACCOUNT_DISABLED, 'Tài khoản đang bị khoá');
    await this.links.send(user);
    await writeAudit(this.prisma, { entityType: 'User', entityId: id, action: 'PASSWORD_LINK_SENT', actorId });
  }

  private async majorIdOf(code: string | null | undefined): Promise<string | null> {
    if (!code) return null;
    const major = await this.prisma.major.findUnique({ where: { code: String(code).trim() }, select: { id: true } });
    if (!major) throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.MAJOR_NOT_FOUND, `Không có ngành ${code}`);
    return major.id;
  }
}
