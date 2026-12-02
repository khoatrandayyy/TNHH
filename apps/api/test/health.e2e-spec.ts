import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, PrismaMock } from './create-test-app';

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
  it('sends a test email through MailService', async () => {
    const { app, mail } = await createTestApp();
    const res = await request(app.getHttpServer()).post('/dev/mail/test').send({ to: 'sv.a@dt06.test' }).expect(201);
    expect(res.body).toEqual({ messageId: 'test-message-id', to: 'sv.a@dt06.test' });
    expect(mail.send).toHaveBeenCalledWith(expect.objectContaining({ to: 'sv.a@dt06.test' }));
    await app.close();
  });
});
