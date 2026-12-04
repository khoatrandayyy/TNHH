import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createPrismaMock, createTestApp } from './create-test-app';
import { authHeader } from './jwt';

const sv = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001' };

describe('/notifications (SV-04) – quyền & kiểm tra đầu vào', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const prisma = createPrismaMock();
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => (where.id === sv.id ? sv : null));
    ({ app } = await createTestApp(prisma));
  });

  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('requires authentication', async () => {
    await http().get('/notifications').expect(401);
    await http().patch('/notifications/read-all').expect(401);
    await http().patch(`/notifications/${sv.id}/read`).expect(401);
  });

  it('returns 404 NOTIFICATION_NOT_FOUND for malformed id', async () => {
    const res = await http().patch('/notifications/not-a-uuid/read').set(await authHeader(sv.id)).expect(404);
    expect(res.body.code).toBe('NOTIFICATION_NOT_FOUND');
  });
});
