import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createPrismaMock, createTestApp, PrismaMock } from './create-test-app';
import { authHeader } from './jwt';

describe('GET /health', () => {
  let app: INestApplication;
  let prisma: PrismaMock;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  afterAll(() => app.close());

  it('returns 200 with db up and Vietnam timezone', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'up', timezone: 'Asia/Ho_Chi_Minh' });
    expect(typeof res.body.localTime).toBe('string');
  });

  it('returns 503 in the common Vietnamese error format when the database is down', async () => {
    prisma.$queryRaw.mockRejectedValueOnce(new Error('connection refused'));
    const res = await request(app.getHttpServer()).get('/health').expect(503);
    expect(res.body).toMatchObject({
      statusCode: 503,
      code: 'HEALTH_DB_DOWN',
      message: 'Không kết nối được cơ sở dữ liệu',
      path: '/health',
    });
    expect(res.body.timestamp).toBeDefined();
  });

  it('returns 404 in Vietnamese for unknown routes', async () => {
    const res = await request(app.getHttpServer()).get('/khong-ton-tai').expect(404);
    expect(res.body).toMatchObject({ statusCode: 404, code: 'NOT_FOUND', message: 'Không tìm thấy' });
  });
});

describe('POST /dev/mail/test', () => {
  const sv = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001' };
  const nv = { id: '99999999-9999-4999-8999-999999999999', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null };
  const appWithUsers = () => {
    const prisma = createPrismaMock();
    const users = new Map([sv, nv].map((u) => [u.id, u]));
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => users.get(where.id) ?? null);
    return createTestApp(prisma);
  };

  it('rejects anonymous callers and students without sending anything', async () => {
    const { app, mail } = await appWithUsers();
    await request(app.getHttpServer()).post('/dev/mail/test').expect(401);
    await request(app.getHttpServer()).post('/dev/mail/test').set(await authHeader(sv.id)).expect(403);
    expect(mail.send).not.toHaveBeenCalled();
    await app.close();
  });

  it('sends a test email through MailService for signed-in staff', async () => {
    const { app, mail } = await appWithUsers();
    const res = await request(app.getHttpServer())
      .post('/dev/mail/test')
      .set(await authHeader(nv.id))
      .send({ to: 'sv.a@dt06.test' })
      .expect(201);
    expect(res.body).toEqual({ messageId: 'test-message-id', to: 'sv.a@dt06.test' });
    expect(mail.send).toHaveBeenCalledWith(expect.objectContaining({ to: 'sv.a@dt06.test' }));
    await app.close();
  });
});
