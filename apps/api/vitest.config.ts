import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Test tích hợp dùng chung một database: chạy tuần tự cho dễ đoán
    fileParallelism: false,
  },
});
