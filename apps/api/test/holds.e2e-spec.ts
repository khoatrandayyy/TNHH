import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createPrismaMock, createTestApp } from './create-test-app';
import { authHeader } from './jwt';

const sv = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001' };
const nv = { id: '99999999-9999-4999-8999-999999999999', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null };

describe('GET /holds/pending & POST /holds/assign (NV-01) – kiểm tra đầu vào & quyền', () => {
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
    await http().get('/holds/pending').expect(401);
    await http().post('/holds/assign').send({ requestId: sv.id, barcode: 'GT1-001' }).expect(401);
  });

  it('is for staff only (student → 403)', async () => {
    const res = await http().get('/holds/pending').set(await authHeader(sv.id)).expect(403);
    expect(res.body.code).toBe('AUTH_FORBIDDEN_ROLE');
    await http().post('/holds/assign').set(await authHeader(sv.id)).send({ requestId: sv.id, barcode: 'GT1-001' }).expect(403);
  });

  it.each([
    [{}, 'Thiếu hoặc sai mã yêu cầu'],
    [{ requestId: 'abc', barcode: 'GT1-001' }, 'Thiếu hoặc sai mã yêu cầu'],
    [{ requestId: sv.id }, 'Nhập hoặc quét mã bản sao'],
    [{ requestId: sv.id, barcode: '   ' }, 'Nhập hoặc quét mã bản sao'],
  ])('rejects a bad body %j with 400', async (body, message) => {
    const res = await http().post('/holds/assign').set(await authHeader(nv.id)).send(body).expect(400);
    expect(res.body).toMatchObject({ code: 'BAD_REQUEST', message });
  });
});
