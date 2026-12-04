import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createPrismaMock, createTestApp } from './create-test-app';
import { authHeader } from './jwt';

const sv = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001' };
const nv = { id: '99999999-9999-4999-8999-999999999999', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null };

describe('/loans (NV-02) – kiểm tra đầu vào & quyền', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const prisma = createPrismaMock();
    const users = new Map([sv, nv].map((u) => [u.id, u]));
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => users.get(where.id) ?? null);
    ({ app } = await createTestApp(prisma));
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());
  const body = { requestId: sv.id, studentId: sv.id, barcode: 'GT1-001' };

  it('requires sign-in', async () => {
    await http().get('/loans/holds-lookup?q=SE180001').expect(401);
    await http().post('/loans/handover').send(body).expect(401);
  });

  it('is for staff only (student → 403)', async () => {
    await http().get('/loans/holds-lookup?q=SE180001').set(await authHeader(sv.id)).expect(403);
    await http().post('/loans/handover').set(await authHeader(sv.id)).send(body).expect(403);
  });

  it('400 for an empty lookup', async () => {
    const res = await http().get('/loans/holds-lookup?q=%20').set(await authHeader(nv.id)).expect(400);
    expect(res.body.message).toBe('Quét thẻ sinh viên hoặc mã bản sao');
  });

  it.each([
    [{ ...body, requestId: 'x' }, 'Thiếu hoặc sai mã yêu cầu'],
    [{ ...body, studentId: undefined }, 'Thiếu hoặc sai mã sinh viên'],
    [{ ...body, barcode: '' }, 'Thiếu mã bản sao'],
  ])('rejects a bad handover body %j with 400', async (b, message) => {
    const res = await http().post('/loans/handover').set(await authHeader(nv.id)).send(b).expect(400);
    expect(res.body).toMatchObject({ code: 'BAD_REQUEST', message });
  });
});

describe('/loans/return (NV-03) – kiểm tra đầu vào & quyền', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const prisma = createPrismaMock();
    const users = new Map([sv, nv].map((u) => [u.id, u]));
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => users.get(where.id) ?? null);
    ({ app } = await createTestApp(prisma));
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('requires sign-in and staff role', async () => {
    await http().get('/loans/return-lookup?barcode=GT1-001').expect(401);
    await http().post('/loans/return').send({ barcode: 'GT1-001' }).expect(401);
    await http().get('/loans/return-lookup?barcode=GT1-001').set(await authHeader(sv.id)).expect(403);
    await http().post('/loans/return').set(await authHeader(sv.id)).send({ barcode: 'GT1-001' }).expect(403);
  });

  it('400 without a copy code', async () => {
    const lookup = await http().get('/loans/return-lookup').set(await authHeader(nv.id)).expect(400);
    expect(lookup.body.message).toBe('Quét hoặc gõ mã bản sao');
    const ret = await http().post('/loans/return').set(await authHeader(nv.id)).send({ barcode: ' ' }).expect(400);
    expect(ret.body.message).toBe('Quét hoặc gõ mã bản sao');
  });
});
