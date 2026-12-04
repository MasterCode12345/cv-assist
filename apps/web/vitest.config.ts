import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // 'server-only' chỉ ném lỗi khi bị import từ client component; trong test (Node) thay bằng
      // bản rỗng có sẵn trong Next.js
      'server-only': fileURLToPath(
        new URL('../../node_modules/next/dist/compiled/server-only/empty.js', import.meta.url),
      ),
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});
