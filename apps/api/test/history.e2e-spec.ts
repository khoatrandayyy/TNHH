import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createPrismaMock, createTestApp } from './create-test-app';
import { authHeader } from './jwt';

const sv = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001' };
const nv = { id: '99999999-9999-4999-8999-999999999999', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null };

describe('/history (NV-04) – kiểm tra đầu vào & quyền', () => {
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
    await http().get('/history/reconciliation').expect(401);
    await http().post(`/history/copies/${sv.id}/shelve`).expect(401);
    await http().get('/history/reconciliation').set(await authHeader(sv.id)).expect(403);
    await http().post(`/history/copies/${sv.id}/shelve`).set(await authHeader(sv.id)).expect(403);
  });

  it('400 for a bad or reversed time window', async () => {
    const bad = await http().get('/history/reconciliation?from=hom-qua').set(await authHeader(nv.id)).expect(400);
    expect(bad.body.message).toBe('Thời điểm bắt đầu không hợp lệ');
    const reversed = await http()
      .get('/history/reconciliation?from=2026-12-03T00:00:00Z&to=2026-12-02T00:00:00Z')
      .set(await authHeader(nv.id))
      .expect(400);
    expect(reversed.body.message).toBe('Thời điểm bắt đầu phải trước thời điểm kết thúc');
  });

  it('404 for a malformed copy id', async () => {
    const res = await http().post('/history/copies/abc/shelve').set(await authHeader(nv.id)).expect(404);
    expect(res.body.code).toBe('COPY_NOT_FOUND');
  });

  it('remind overdue loan: staff only, 404 for a malformed loan id (BR-20)', async () => {
    await http().post(`/history/loans/${sv.id}/remind`).expect(401);
    await http().post(`/history/loans/${sv.id}/remind`).set(await authHeader(sv.id)).expect(403);
    const res = await http().post('/history/loans/abc/remind').set(await authHeader(nv.id)).expect(404);
    expect(res.body.code).toBe('LOAN_NOT_FOUND');
  });
});
