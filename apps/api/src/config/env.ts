import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/** .env ở gốc repo; cùng độ sâu cho cả src/config (tsx) lẫn dist/config (node). */
export const ROOT_ENV_PATH = fileURLToPath(new URL('../../../../.env', import.meta.url));

/** Nạp .env ở gốc repo nếu có. Biến đã có sẵn trong môi trường không bị ghi đè. */
export function loadRootEnvFile(path: string = ROOT_ENV_PATH): void {
  if (existsSync(path)) process.loadEnvFile(path);
}

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'Phải là URL postgres://…' }),
  CV_AI_SERVICE_API_KEY: z
    .string()
    .min(24, 'Phải dài ít nhất 24 ký tự (tạo nhanh: openssl rand -hex 32)'),
  CV_AI_ENABLED: booleanString.default(false),
});
export type Env = z.output<typeof EnvSchema>;

/**
 * Đọc và kiểm tra biến môi trường. Sai thì dừng ngay với thông báo rõ ràng,
 * không in giá trị của biến (có thể là khóa bí mật).
 */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // `KEY=` trong .env cho ra chuỗi rỗng: coi như chưa đặt để dùng giá trị mặc định
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
  const result = EnvSchema.safeParse(cleaned);
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `  - ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Cấu hình môi trường không hợp lệ:\n${lines.join('\n')}`);
  }
  return result.data;
}
