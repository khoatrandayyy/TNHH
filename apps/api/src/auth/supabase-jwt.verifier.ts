import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify, type JWTVerifyGetKey } from 'jose';

export interface SupabaseJwtVerifierOptions {
  /** `<SUPABASE_URL>/auth/v1` – kiểm tra claim iss. */
  issuer: string;
  /** Khóa công khai (JWT Signing Keys: ES256/RS256). */
  jwks?: JWTVerifyGetKey;
  /** Legacy JWT secret (HS256) – chỉ khi dự án còn dùng khóa kiểu cũ. */
  secret?: string;
}

const ASYMMETRIC_ALGS = ['ES256', 'RS256', 'EdDSA'];
export const SUPABASE_AUDIENCE = 'authenticated';

/**
 * Xác thực access token của Supabase Auth: chữ ký, exp, aud=authenticated, iss.
 * Chọn khóa theo thuật toán trong header: HS256 → secret; ES256/RS256 → JWKS.
 * Ném lỗi nếu không hợp lệ.
 */
export class SupabaseJwtVerifier {
  private readonly secretKey?: Uint8Array;

  constructor(private readonly options: SupabaseJwtVerifierOptions) {
    if (options.secret) this.secretKey = new TextEncoder().encode(options.secret);
  }

  static fromEnv(): SupabaseJwtVerifier {
    const url = process.env.SUPABASE_URL;
    if (!url) throw new Error('Thiếu SUPABASE_URL');
    const base = url.replace(/\/+$/, '');
    return new SupabaseJwtVerifier({
      issuer: `${base}/auth/v1`,
      jwks: createRemoteJWKSet(new URL(`${base}/auth/v1/.well-known/jwks.json`)),
      secret: process.env.SUPABASE_JWT_SECRET || undefined,
    });
  }

  async verify(token: string): Promise<{ sub: string }> {
    const { alg } = decodeProtectedHeader(token);
    const common = { audience: SUPABASE_AUDIENCE, issuer: this.options.issuer };

    let payload;
    if (alg === 'HS256') {
      if (!this.secretKey) throw new Error('Token HS256 nhưng chưa cấu hình SUPABASE_JWT_SECRET');
      ({ payload } = await jwtVerify(token, this.secretKey, { ...common, algorithms: ['HS256'] }));
    } else if (alg && ASYMMETRIC_ALGS.includes(alg)) {
      if (!this.options.jwks) throw new Error('Chưa cấu hình JWKS');
      ({ payload } = await jwtVerify(token, this.options.jwks, { ...common, algorithms: ASYMMETRIC_ALGS }));
    } else {
      throw new Error(`Thuật toán ký không được hỗ trợ: ${alg}`);
    }

    if (!payload.sub) throw new Error('Token thiếu sub');
    return { sub: payload.sub };
  }
}
