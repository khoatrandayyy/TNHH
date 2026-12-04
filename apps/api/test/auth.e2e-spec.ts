import { INestApplication } from '@nestjs/common';
import { SignJWT } from 'jose';
import request from 'supertest';
import { createPrismaMock, createTestApp, PrismaMock } from './create-test-app';

const SECRET = new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET);
const ISSUER = `${process.env.SUPABASE_URL}/auth/v1`;

const svA = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001', missedCount: 0, currentSemester: 2, major: { code: 'SE', name: 'Kỹ thuật phần mềm' } };
const svB = { id: '22222222-2222-4222-8222-222222222222', email: 'sv.b@dt06.test', fullName: 'Trần Thị B', role: 'SV', studentCode: 'SS180002', missedCount: 0, currentSemester: null, major: null };
const nv = { id: '99999999-9999-4999-8999-999999999999', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null, missedCount: 0 };
const ghost = '33333333-3333-4333-8333-333333333333'; // có tài khoản Auth nhưng chưa có hồ sơ users

async function token(sub: string, opts: { exp?: string | number; aud?: string; secret?: Uint8Array; metadataRole?: string } = {}) {
  return new SignJWT({ role: 'authenticated', user_metadata: opts.metadataRole ? { role: opts.metadataRole } : {} })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(sub)
    .setIssuer(ISSUER)
    .setAudience(opts.aud ?? 'authenticated')
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? '1h')
    .sign(opts.secret ?? SECRET);
}
const bearer = async (sub: string, opts?: Parameters<typeof token>[1]) => ({ Authorization: `Bearer ${await token(sub, opts)}` });

describe('AUTH-01 – xác thực & phân quyền', () => {
  let app: INestApplication;
  let prisma: PrismaMock;

  beforeAll(async () => {
    prisma = createPrismaMock();
    const users = new Map([svA, svB, nv].map((u) => [u.id, u]));
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => users.get(where.id) ?? null);
    ({ app } = await createTestApp(prisma));
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  describe('401 – thiếu hoặc sai token', () => {
    it('no token → 401', async () => {
      const res = await http().get('/auth/me').expect(401);
      expect(res.body).toMatchObject({ code: 'AUTH_UNAUTHORIZED', message: 'Bạn cần đăng nhập để tiếp tục' });
    });
    it('malformed header → 401', () => http().get('/auth/me').set('Authorization', 'Token abc').expect(401));
    it('bad signature → 401', async () =>
      http().get('/auth/me').set(await bearer(svA.id, { secret: new TextEncoder().encode('x'.repeat(40)) })).expect(401));
    it('expired token → 401', async () =>
      http().get('/auth/me').set(await bearer(svA.id, { exp: Math.floor(Date.now() / 1000) - 60 })).expect(401));
    it('wrong audience → 401', async () => http().get('/auth/me').set(await bearer(svA.id, { aud: 'anon' })).expect(401));
    it('valid token but no users profile → 401 AUTH_PROFILE_NOT_FOUND', async () => {
      const res = await http().get('/auth/me').set(await bearer(ghost)).expect(401);
      expect(res.body.code).toBe('AUTH_PROFILE_NOT_FOUND');
    });
  });

  describe('GET /auth/me', () => {
    it('returns the profile from the users table', async () => {
      const res = await http().get('/auth/me').set(await bearer(svA.id)).expect(200);
      expect(res.body).toEqual({ id: svA.id, email: svA.email, fullName: svA.fullName, role: 'SV', studentCode: 'SE180001' });
    });
  });

  describe('403 – sai vai trò / không phải chủ sở hữu', () => {
    it('SV calling staff API → 403', async () => {
      const res = await http().get('/staff/ping').set(await bearer(svA.id)).expect(403);
      expect(res.body).toMatchObject({ code: 'AUTH_FORBIDDEN_ROLE', message: 'Bạn không có quyền thực hiện thao tác này' });
    });
    it('SV A reading SV B data → 403', async () => {
      const res = await http().get(`/students/${svB.id}/profile`).set(await bearer(svA.id)).expect(403);
      expect(res.body).toMatchObject({ code: 'AUTH_FORBIDDEN_OWNER', message: 'Bạn chỉ được xem dữ liệu của chính mình' });
    });
    it('role in JWT metadata is ignored – SV claiming NV is still 403', async () =>
      http().get('/staff/ping').set(await bearer(svA.id, { metadataRole: 'NV' })).expect(403));
  });

  describe('200 – đúng quyền', () => {
    it('NV calling staff API → 200', async () => {
      const res = await http().get('/staff/ping').set(await bearer(nv.id)).expect(200);
      expect(res.body).toMatchObject({ ok: true, role: 'NV' });
    });
    it('SV reading own data → 200', async () => {
      const res = await http().get(`/students/${svA.id}/profile`).set(await bearer(svA.id)).expect(200);
      expect(res.body).toEqual({
        id: svA.id, email: svA.email, fullName: svA.fullName, studentCode: 'SE180001', missedCount: 0,
        major: { code: 'SE', name: 'Kỹ thuật phần mềm' }, currentSemester: 2,
      });
    });
    it('NV reading any student → 200', async () => http().get(`/students/${svB.id}/profile`).set(await bearer(nv.id)).expect(200));
    it('NV reading a missing student → 404 in Vietnamese', async () => {
      const res = await http().get(`/students/${ghost}/profile`).set(await bearer(nv.id)).expect(404);
      expect(res.body).toMatchObject({ code: 'NOT_FOUND', message: 'Không tìm thấy sinh viên' });
    });
    it('NV reading a staff account as student → 404', async () => http().get(`/students/${nv.id}/profile`).set(await bearer(nv.id)).expect(404));
    it('invalid id → 400 in Vietnamese', async () => {
      const res = await http().get('/students/abc/profile').set(await bearer(nv.id)).expect(400);
      expect(res.body.message).toBe('Dữ liệu gửi lên không hợp lệ');
    });
  });

  describe('public routes', () => {
    it('/health needs no token', () => http().get('/health').expect(200));
  });

});

describe('AD-05 – tài khoản bị khoá', () => {
  it('rejects a disabled account with 403 AUTH_ACCOUNT_DISABLED', async () => {
    const prisma = createPrismaMock();
    prisma.user.findUnique.mockResolvedValue({ ...svA, disabledAt: new Date() });
    const { app } = await createTestApp(prisma);
    const res = await request(app.getHttpServer()).get('/auth/me').set(await bearer(svA.id));
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: 'AUTH_ACCOUNT_DISABLED', message: 'Tài khoản đã bị khoá, vui lòng liên hệ thư viện' });
    await app.close();
  });
});
