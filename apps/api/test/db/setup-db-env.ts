import { TEST_DATABASE_URL } from './test-db-url';

process.env.TZ = 'Asia/Ho_Chi_Minh';
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.DIRECT_URL = TEST_DATABASE_URL;
