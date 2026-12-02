/** CSDL Postgres tạm cho test nghiệp vụ – KHÔNG bao giờ trỏ tới Supabase. */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgresql://dt06:dt06@localhost:54329/dt06_test';
