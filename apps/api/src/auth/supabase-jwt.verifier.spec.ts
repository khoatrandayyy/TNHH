import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type KeyLike } from 'jose';
import { SupabaseJwtVerifier } from './supabase-jwt.verifier';

const ISSUER = 'https://demo.supabase.co/auth/v1';

describe('SupabaseJwtVerifier', () => {
  let es256Private: KeyLike;
  let verifier: SupabaseJwtVerifier;

  beforeAll(async () => {
    const { privateKey, publicKey } = await generateKeyPair('ES256');
    es256Private = privateKey;
    const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'ES256' };
    verifier = new SupabaseJwtVerifier({ issuer: ISSUER, jwks: createLocalJWKSet({ keys: [jwk] }) });
  });

  const sign = (alg: 'ES256' | 'HS256', key: KeyLike | Uint8Array, claims: { iss?: string } = {}) =>
    new SignJWT({ role: 'authenticated' })
      .setProtectedHeader({ alg, kid: 'k1' })
      .setSubject('user-1')
      .setIssuer(claims.iss ?? ISSUER)
      .setAudience('authenticated')
      .setExpirationTime('1h')
      .sign(key);

  it('accepts an ES256 token verified through JWKS (Supabase JWT signing keys)', async () => {
    await expect(verifier.verify(await sign('ES256', es256Private))).resolves.toEqual({ sub: 'user-1' });
  });

  it('rejects a token from another issuer', async () => {
    await expect(verifier.verify(await sign('ES256', es256Private, { iss: 'https://evil.example/auth/v1' }))).rejects.toThrow();
  });

  it('rejects HS256 when no legacy secret is configured', async () => {
    await expect(verifier.verify(await sign('HS256', new TextEncoder().encode('s'.repeat(40))))).rejects.toThrow();
  });

  it('accepts HS256 when the legacy secret is configured', async () => {
    const secret = 's'.repeat(40);
    const legacy = new SupabaseJwtVerifier({ issuer: ISSUER, secret });
    await expect(legacy.verify(await sign('HS256', new TextEncoder().encode(secret)))).resolves.toEqual({ sub: 'user-1' });
  });

  it('rejects unsigned tokens (alg none)', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: 'user-1', aud: 'authenticated', iss: ISSUER })).toString('base64url');
    await expect(verifier.verify(`${header}.${payload}.`)).rejects.toThrow();
  });

  it('rejects garbage', async () => {
    await expect(verifier.verify('not-a-jwt')).rejects.toThrow();
  });
});
