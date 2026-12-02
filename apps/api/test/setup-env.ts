// Biến môi trường cố định cho test e2e – không cần Supabase thật.
process.env.TZ = 'Asia/Ho_Chi_Minh';
process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'http://supabase.test';
process.env.SUPABASE_JWT_SECRET = 'test-jwt-secret-at-least-32-characters-long';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
process.env.DIRECT_URL = 'postgresql://test:test@localhost:5432/test';
process.env.SMTP_HOST = 'localhost';
process.env.SMTP_PORT = '1025';
