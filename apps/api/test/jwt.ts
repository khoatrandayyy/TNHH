import { SignJWT } from 'jose';

/** Token HS256 giống Supabase, ký bằng secret của test (setup-env.ts). */
export async function testToken(sub: string): Promise<string> {
  return new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(sub)
    .setIssuer(`${process.env.SUPABASE_URL}/auth/v1`)
    .setAudience('authenticated')
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET));
}

export const authHeader = async (sub: string) => ({ Authorization: `Bearer ${await testToken(sub)}` });
