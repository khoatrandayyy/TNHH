import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createPrismaMock, createTestApp } from './create-test-app';
import { authHeader } from './jwt';

const sv = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001' };
const nv = { id: '99999999-9999-4999-8999-999999999999', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null };

describe('/history-lookup (NV-05) – quyền & kiểm tra đầu vào', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const prisma = createPrismaMock();
    const users = new Map([sv, nv].map((u) => [u.id, u]));
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => users.get(where.id) ?? null);
    ({ app } = await createTestApp(prisma));
  });

  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('requires authentication and NV role (SV -> 403)', async () => {
    await http().get(`/history-lookup/titles/${sv.id}`).expect(401);
    await http().get('/history-lookup/timeline?mode=copy&q=GT1-001').expect(401);
    await http().get(`/history-lookup/titles/${sv.id}`).set(await authHeader(sv.id)).expect(403);
    await http().get('/history-lookup/timeline?mode=copy&q=GT1-001').set(await authHeader(sv.id)).expect(403);
  });

  it('validates UUID and query params for staff', async () => {
    await http().get('/history-lookup/titles/bad-id').set(await authHeader(nv.id)).expect(404);
    await http().get('/history-lookup/timeline?mode=invalid&q=abc').set(await authHeader(nv.id)).expect(400);
    await http().get('/history-lookup/timeline?mode=copy&q=').set(await authHeader(nv.id)).expect(400);
  });
});
