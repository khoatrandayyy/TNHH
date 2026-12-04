import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createPrismaMock, createTestApp } from './create-test-app';
import { authHeader } from './jwt';

const sv = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001' };
const nv = { id: '99999999-9999-4999-8999-999999999999', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null };

describe('POST /requests (SV-02) – kiểm tra đầu vào & quyền', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const prisma = createPrismaMock();
    const users = new Map([sv, nv].map((u) => [u.id, u]));
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => users.get(where.id) ?? null);
    ({ app } = await createTestApp(prisma));
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('requires sign-in', () => http().post('/requests').send({ titleId: sv.id }).expect(401));

  it('is for students only (staff → 403)', async () => {
    const res = await http().post('/requests').set(await authHeader(nv.id)).send({ titleId: sv.id }).expect(403);
    expect(res.body.code).toBe('AUTH_FORBIDDEN_ROLE');
  });

  it.each([[{}], [{ titleId: 'abc' }], [{ titleId: 42 }]])('rejects a bad body %j with 400', async (body) => {
    const res = await http().post('/requests').set(await authHeader(sv.id)).send(body).expect(400);
    expect(res.body).toMatchObject({ code: 'BAD_REQUEST', message: 'Thiếu hoặc sai mã đầu sách' });
  });
});

describe('GET /requests/me & POST /requests/:id/cancel (SV-03/SV-05) – quyền', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const prisma = createPrismaMock();
    const users = new Map([sv, nv].map((u) => [u.id, u]));
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => users.get(where.id) ?? null);
    ({ app } = await createTestApp(prisma));
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('requires sign-in', async () => {
    await http().get('/requests/me').expect(401);
    await http().post(`/requests/${sv.id}/cancel`).expect(401);
  });

  it('is for students only', async () => {
    await http().get('/requests/me').set(await authHeader(nv.id)).expect(403);
  });

  it('404 for a malformed request id', async () => {
    const res = await http().post('/requests/abc/cancel').set(await authHeader(sv.id)).expect(404);
    expect(res.body.code).toBe('REQUEST_NOT_FOUND');
  });
});
