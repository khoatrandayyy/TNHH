import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ChatService } from '../src/chat/chat.service';
import { createPrismaMock, createTestApp } from './create-test-app';
import { authHeader } from './jwt';

const sv = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.d@dt06.test', fullName: 'Phạm Thị D', role: 'SV', studentCode: 'SE180004' };
const nv = { id: '99999999-9999-4999-8999-999999999999', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null };
const titleId = '22222222-2222-4222-8222-222222222222';

describe('/chat (TM-04) – quyền và tham số', () => {
  let app: INestApplication;
  const context = { major: null, currentSemester: null, dailyLimit: 20, remainingToday: 20 };
  const understood = { intent: 'next-term' as const, titleId: null, query: null, usedAi: false, remainingToday: 20 };
  const picks = { source: 'none' as const, semester: null, books: [], coursesWithoutBook: 0, nextOffset: null };
  const detail = {
    titleId, code: 'GT1', name: 'Giải tích 1', author: null, course: null, isElective: false,
    availableCopies: 1, totalCopies: 2, waitingCount: 0, mine: null, summary: 'Tóm tắt', summaryAiDrafted: false,
  };

  beforeAll(async () => {
    const prisma = createPrismaMock();
    const users = new Map([sv, nv].map((u) => [u.id, u]));
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => users.get(where.id) ?? null);
    ({ app } = await createTestApp(prisma));
    const chat = app.get(ChatService);
    jest.spyOn(chat, 'context').mockResolvedValue(context);
    jest.spyOn(chat, 'understand').mockResolvedValue(understood);
    jest.spyOn(chat, 'nextTermPicks').mockResolvedValue(picks);
    jest.spyOn(chat, 'book').mockResolvedValue(detail);
    jest.spyOn(chat, 'summary').mockResolvedValue(detail);
    jest.spyOn(chat, 'search').mockResolvedValue([]);
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());
  const body = { message: 'gợi ý sách kỳ tới', candidates: [] };

  it('requires sign-in', () => http().post('/chat/understand').send(body).expect(401));

  it('is for students only (staff → 403)', async () => {
    const res = await http().get('/chat/context').set(await authHeader(nv.id)).expect(403);
    expect(res.body.code).toBe('AUTH_FORBIDDEN_ROLE');
    await http().post('/chat/understand').set(await authHeader(nv.id)).send(body).expect(403);
  });

  it('gives the signed-in student the context', async () => {
    const res = await http().get('/chat/context').set(await authHeader(sv.id)).expect(200);
    expect(res.body).toEqual(context);
    expect(app.get(ChatService).context).toHaveBeenCalledWith(sv.id);
  });

  it('passes the message and shown books to understand', async () => {
    const res = await http().post('/chat/understand').set(await authHeader(sv.id)).send(body).expect(200);
    expect(res.body).toEqual(understood);
    expect(app.get(ChatService).understand).toHaveBeenCalledWith(expect.objectContaining({ id: sv.id }), body);
  });

  it('passes the offset and the search words', async () => {
    await http().get('/chat/next-term?offset=3').set(await authHeader(sv.id)).expect(200);
    expect(app.get(ChatService).nextTermPicks).toHaveBeenCalledWith(sv.id, 3);
    await http().get('/chat/search?q=JPD113').set(await authHeader(sv.id)).expect(200);
    expect(app.get(ChatService).search).toHaveBeenCalledWith(sv.id, 'JPD113');
  });

  it('serves a book and its summary with 200', async () => {
    await http().get(`/chat/books/${titleId}`).set(await authHeader(sv.id)).expect(200);
    expect(app.get(ChatService).book).toHaveBeenCalledWith(sv.id, titleId);
    const res = await http().post(`/chat/books/${titleId}/summary`).set(await authHeader(sv.id)).expect(200);
    expect(res.body).toEqual(detail);
    expect(app.get(ChatService).summary).toHaveBeenCalledWith(expect.objectContaining({ id: sv.id }), titleId);
  });

  it('rejects a book id that is not a UUID', async () => {
    await http().get('/chat/books/not-a-uuid').set(await authHeader(sv.id)).expect(400);
    await http().post('/chat/books/not-a-uuid/summary').set(await authHeader(sv.id)).expect(400);
  });
});
