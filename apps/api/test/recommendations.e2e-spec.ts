import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { RecommendationsService } from '../src/recommendations/recommendations.service';
import { createPrismaMock, createTestApp } from './create-test-app';
import { authHeader } from './jwt';

const sv = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.d@dt06.test', fullName: 'Phạm Thị D', role: 'SV', studentCode: 'SE180004' };
const nv = { id: '99999999-9999-4999-8999-999999999999', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null };

describe('GET /recommendations/next-term (TM-02) – quyền', () => {
  let app: INestApplication;
  const payload = { hasUpcoming: false, reviewThreshold: 6.5, groups: [] };

  beforeAll(async () => {
    const prisma = createPrismaMock();
    const users = new Map([sv, nv].map((u) => [u.id, u]));
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => users.get(where.id) ?? null);
    ({ app } = await createTestApp(prisma));
    jest.spyOn(app.get(RecommendationsService), 'nextTerm').mockResolvedValue(payload);
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('requires sign-in', () => http().get('/recommendations/next-term').expect(401));

  it('is for students only (staff → 403)', async () => {
    const res = await http().get('/recommendations/next-term').set(await authHeader(nv.id)).expect(403);
    expect(res.body.code).toBe('AUTH_FORBIDDEN_ROLE');
  });

  it('returns the suggestions of the signed-in student', async () => {
    const res = await http().get('/recommendations/next-term').set(await authHeader(sv.id)).expect(200);
    expect(res.body).toEqual(payload);
    expect(app.get(RecommendationsService).nextTerm).toHaveBeenCalledWith(sv.id);
  });
});
