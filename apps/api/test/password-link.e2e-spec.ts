import request from 'supertest';
import { PASSWORD_LINK_SENT_MESSAGE } from '@dt06/shared';
import { PasswordLinkService } from '../src/admin/password-link.service';
import { createTestApp } from './create-test-app';

describe('TK-01 – POST /auth/password-link', () => {
  it('is public, always answers the same and rejects a malformed email', async () => {
    const { app } = await createTestApp();
    const reset = jest.spyOn(app.get(PasswordLinkService), 'requestReset').mockResolvedValue();
    for (const email of ['sv.a@dt06.test', 'khong-co@dt06.test']) {
      const res = await request(app.getHttpServer()).post('/auth/password-link').send({ email });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ message: PASSWORD_LINK_SENT_MESSAGE });
    }
    expect(reset).toHaveBeenCalledTimes(2);
    expect((await request(app.getHttpServer()).post('/auth/password-link').send({ email: 'không phải email' })).status).toBe(400);
    expect(reset).toHaveBeenCalledTimes(2);
    await app.close();
  });
});
