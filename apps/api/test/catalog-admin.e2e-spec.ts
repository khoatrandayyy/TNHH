import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createPrismaMock, createTestApp } from './create-test-app';
import { authHeader } from './jwt';

const sv = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001' };
const nv = { id: '99999999-9999-4999-8999-999999999999', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null };
const titleId = '22222222-2222-4222-8222-222222222222';

describe('/catalog (NV-06) – kiểm tra đầu vào & quyền', () => {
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
    await http().post('/catalog/titles').send({ code: 'GT1', name: 'Giải tích 1' }).expect(401);
    await http().post(`/catalog/titles/${titleId}/copies`).send({ count: 1 }).expect(401);
  });

  it('adding titles and copies is for staff only (student → 403)', async () => {
    const res = await http().post('/catalog/titles').set(await authHeader(sv.id)).send({ code: 'GT1', name: 'Giải tích 1' }).expect(403);
    expect(res.body.code).toBe('AUTH_FORBIDDEN_ROLE');
    await http().post(`/catalog/titles/${titleId}/copies`).set(await authHeader(sv.id)).send({ count: 1 }).expect(403);
    await http().get(`/catalog/titles/${titleId}/next-barcodes`).set(await authHeader(sv.id)).expect(403);
  });

  it.each([
    [{ name: 'Giải tích 1' }, 'Mã đầu sách gồm 2–10 chữ cái hoặc số, VD GT1'],
    [{ code: 'G T', name: 'Giải tích 1' }, 'Mã đầu sách gồm 2–10 chữ cái hoặc số, VD GT1'],
    [{ code: 'GT1', name: '  ' }, 'Nhập tên đầu sách (tối đa 200 ký tự)'],
    [{ code: 'GT1', name: 'Giải tích 1', author: 42 }, 'Tên tác giả tối đa 200 ký tự'],
  ])('rejects a bad title %j with 400', async (body, message) => {
    const res = await http().post('/catalog/titles').set(await authHeader(nv.id)).send(body).expect(400);
    expect(res.body).toMatchObject({ code: 'BAD_REQUEST', message });
  });

  it.each([
    [{ count: 0 }, 'Số bản thêm phải từ 1 đến 50'],
    [{ count: 51 }, 'Số bản thêm phải từ 1 đến 50'],
    [{ count: 1.5 }, 'Số bản thêm phải từ 1 đến 50'],
    [{ barcode: 'G' }, 'Mã bản sao gồm 2–30 chữ cái, số hoặc dấu gạch ngang'],
  ])('rejects a bad copy body %j with 400', async (body, message) => {
    const res = await http().post(`/catalog/titles/${titleId}/copies`).set(await authHeader(nv.id)).send(body).expect(400);
    expect(res.body).toMatchObject({ code: 'BAD_REQUEST', message });
  });

  it('404 for a malformed title id', async () => {
    const res = await http().post('/catalog/titles/abc/copies').set(await authHeader(nv.id)).send({ count: 1 }).expect(404);
    expect(res.body.code).toBe('TITLE_NOT_FOUND');
  });

  it('soft-copy endpoint enforces auth, staff role, valid http/https URL, and 404 for malformed id (TM-01)', async () => {
    await http().patch(`/catalog/titles/${titleId}/soft-copy`).send({ softCopyUrl: 'https://example.com/a.pdf' }).expect(401);
    await http().patch(`/catalog/titles/${titleId}/soft-copy`).set(await authHeader(sv.id)).send({ softCopyUrl: 'https://example.com/a.pdf' }).expect(403);
    await http().patch(`/catalog/titles/${titleId}/soft-copy`).set(await authHeader(nv.id)).send({ softCopyUrl: 'javascript:alert(1)' }).expect(400);
    await http().patch(`/catalog/titles/${titleId}/soft-copy`).set(await authHeader(nv.id)).send({ softCopyUrl: 'not-a-url' }).expect(400);
    const badId = await http().patch('/catalog/titles/abc/soft-copy').set(await authHeader(nv.id)).send({ softCopyUrl: 'https://example.com/a.pdf' }).expect(404);
    expect(badId.body.code).toBe('TITLE_NOT_FOUND');
  });
});
