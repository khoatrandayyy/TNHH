/// <reference types="vitest/config" />
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import dotenv from 'dotenv';
import { defineConfig } from 'vite';

const rootDir = fileURLToPath(new URL('../..', import.meta.url));

/**
 * Đọc biến VITE_* từ file env ở thư mục gốc: `.env` (Supabase chính) hoặc
 * DT06_ENV_FILE=.env.backup (Supabase dự phòng) – cùng file với API.
 */
function rootEnvDefines(): Record<string, string> {
  const envName = process.env.DT06_ENV_FILE || '.env';
  const envPath = `${rootDir}${envName}`;
  if (!existsSync(envPath)) return {};
  const parsed = dotenv.parse(readFileSync(envPath));
  return Object.fromEntries(
    Object.entries(parsed)
      .filter(([key]) => key.startsWith('VITE_'))
      .map(([key, value]) => [`import.meta.env.${key}`, JSON.stringify(value)]),
  );
}

export default defineConfig({
  plugins: [react()],
  define: rootEnvDefines(),
  resolve: {
    alias: { '@dt06/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)) },
  },
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    // Render Ant Design trong jsdom chậm khi nhiều file test chạy song song; 5 giây mặc định không đủ.
    testTimeout: 20_000,
  },
});
