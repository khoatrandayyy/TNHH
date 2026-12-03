import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ChatService } from '../src/chat/chat.service';
import { createPrismaMock, createTestApp } from './create-test-app';
import { authHeader } from './jwt';

const sv = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.d@dt06.test', fullName: 'Phạm Thị D', role: 'SV', studentCode: 'SV004' };
const nv = { id: '99999999-9999-4999-8999-999999999999', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null };

describe('POST /chat/ask, GET /chat/quota (TM-04) – quyền', () => {
  let app: INestApplication;
  const answer = { answer: 'Đọc [GT1].', citations: [{ titleId: 't1', code: 'GT1', name: 'Giải tích 1' }], remainingToday: 19 };

  beforeAll(async () => {
    const prisma = createPrismaMock();
    const users = new Map([sv, nv].map((u) => [u.id, u]));
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => users.get(where.id) ?? null);
    ({ app } = await createTestApp(prisma));
    jest.spyOn(app.get(ChatService), 'ask').mockResolvedValue(answer);
    jest.spyOn(app.get(ChatService), 'quota').mockResolvedValue({ dailyLimit: 20, remainingToday: 20 });
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('requires sign-in', () => http().post('/chat/ask').send({ message: 'giải tích' }).expect(401));

  it('is for students only (staff → 403)', async () => {
    const res = await http().post('/chat/ask').set(await authHeader(nv.id)).send({ message: 'giải tích' }).expect(403);
    expect(res.body.code).toBe('AUTH_FORBIDDEN_ROLE');
  });

  it('answers the signed-in student with 200', async () => {
    const res = await http().post('/chat/ask').set(await authHeader(sv.id)).send({ message: 'giải tích' }).expect(200);
    expect(res.body).toEqual(answer);
    expect(app.get(ChatService).ask).toHaveBeenCalledWith(expect.objectContaining({ id: sv.id }), 'giải tích');
  });

  it('returns the remaining questions of today', async () => {
    const res = await http().get('/chat/quota').set(await authHeader(sv.id)).expect(200);
    expect(res.body).toEqual({ dailyLimit: 20, remainingToday: 20 });
  });
});
