import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createPrismaMock, createTestApp, PrismaMock } from './create-test-app';
import { authHeader } from './jwt';

const sv = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001' };

describe('GET /catalog/titles (SV-01)', () => {
  let app: INestApplication;
  let prisma: PrismaMock & { borrowRequest: { findMany: jest.Mock }; loan: { findMany: jest.Mock } };

  beforeAll(async () => {
    prisma = { ...createPrismaMock(), borrowRequest: { findMany: jest.fn().mockResolvedValue([]) }, loan: { findMany: jest.fn().mockResolvedValue([]) } };
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => (where.id === sv.id ? sv : null));
    ({ app } = await createTestApp(prisma));
  });
  afterAll(() => app.close());

  it('requires sign-in', () => request(app.getHttpServer()).get('/catalog/titles?q=giai').expect(401));

  it('returns counts as numbers in the shared response shape', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([
      { id: 't1', code: 'GT1', name: 'Giải tích 1', author: 'Nguyễn Đình Trí', score: 0.5, match_count: 1n, available: 2n, total: 5n, waiting: 0n },
    ]);
    const res = await request(app.getHttpServer())
      .get('/catalog/titles')
      .query({ q: '  giai   tich ' })
      .set(await authHeader(sv.id))
      .expect(200);
    expect(res.body).toEqual({
      query: 'giai tich',
      total: 1,
      items: [{ id: 't1', code: 'GT1', name: 'Giải tích 1', author: 'Nguyễn Đình Trí', availableCopies: 2, totalCopies: 5, waitingCount: 0, mine: { request: null, borrowing: false } }],
    });
  });
});
