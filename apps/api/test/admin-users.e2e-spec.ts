import request from 'supertest';
import { authHeader } from './jwt';
import { createTestApp } from './create-test-app';
import { AdminUsersService } from '../src/admin/admin-users.service';

const profile = (role: string) => ({ id: 'u-1', email: 'x@dt06.test', fullName: 'X', role, studentCode: null, disabledAt: null });

it.each(['SV', 'NV'])('forbids %s from every admin route', async (role) => {
  const { app, prisma } = await createTestApp();
  prisma.user.findUnique.mockResolvedValue(profile(role));
  const h = await authHeader('u-1');
  const server = app.getHttpServer();
  for (const res of [
    await request(server).get('/admin/users').set(h),
    await request(server).post('/admin/users').set(h).send({}),
    await request(server).post('/admin/users/00000000-0000-0000-0000-000000000001/disable').set(h),
    await request(server).post('/admin/users/import/preview').set(h).send({ csv: '' }),
  ]) expect(res.status).toBe(403);
  await app.close();
});

it('lets an admin list users and validates the uuid', async () => {
  const { app, prisma } = await createTestApp();
  prisma.user.findUnique.mockResolvedValue(profile('AD'));
  jest.spyOn(app.get(AdminUsersService), 'list').mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
  const h = await authHeader('u-1');
  expect((await request(app.getHttpServer()).get('/admin/users?role=SV').set(h)).status).toBe(200);
  expect((await request(app.getHttpServer()).post('/admin/users/khong-phai-uuid/disable').set(h)).status).toBe(400);
  await app.close();
});
