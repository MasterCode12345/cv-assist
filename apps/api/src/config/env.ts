import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/** .env ở gốc repo; cùng độ sâu cho cả src/config (tsx) lẫn dist/config (node). */
export const ROOT_ENV_PATH = fileURLToPath(new URL('../../../../.env', import.meta.url));

/** Nạp .env ở gốc repo nếu có. Biến đã có sẵn trong môi trường không bị ghi đè. */
export function loadRootEnvFile(path: string = ROOT_ENV_PATH): void {
  if (existsSync(path)) process.loadEnvFile(path);
}

/**
 * google | openai | anthropic: provider thật.
 * mock: model GIẢ LẬP trả nội dung mẫu, không gọi mạng, không cần key. Chỉ dùng để phát triển
 * giao diện và chạy thử trọn luồng trên trình duyệt; bị chặn khi NODE_ENV=production.
 */
export const AI_PROVIDERS = ['google', 'openai', 'anthropic', 'mock'] as const;
export type AiProviderName = (typeof AI_PROVIDERS)[number];
type RealProvider = Exclude<AiProviderName, 'mock'>;

/** Tên biến môi trường chứa API key của từng provider (đúng tên mà AI SDK dùng). */
export const PROVIDER_KEY_ENV: Record<RealProvider, ProviderKeyEnvName> = {
  google: 'GOOGLE_GENERATIVE_AI_API_KEY',
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
};
type ProviderKeyEnvName = 'GOOGLE_GENERATIVE_AI_API_KEY' | 'OPENAI_API_KEY' | 'ANTHROPIC_API_KEY';

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

/** Tên model: chỉ chữ, số và . _ : / - (bắt lỗi gõ như "CV_AI_MODEL=CV_AI_MODEL=..."). */
const ModelIdSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(
    /^[A-Za-z0-9._:/-]+$/,
    'Tên model chỉ gồm chữ, số và các ký tự . _ : / - (kiểm tra lỗi gõ).',
  );

export const EnvSchema = z
  .object({
    /**
     * Bắt buộc (v0.1.1): không có giá trị mặc định, để môi trường thật không thể vô tình chạy như môi
     * trường phát triển (cho dùng provider "mock", in stack lỗi).
     */
    NODE_ENV: z.enum(['development', 'test', 'production'], {
      error: (issue) =>
        issue.input === undefined
          ? 'Bắt buộc. Môi trường thật: NODE_ENV=production. Khi phát triển: NODE_ENV=development (thêm vào .env, xem .env.example).'
          : 'Chỉ nhận development, test hoặc production.',
    }),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'Phải là URL postgres://…' }),
    CV_AI_SERVICE_API_KEY: z
      .string()
      .min(24, 'Phải dài ít nhất 24 ký tự (tạo nhanh: openssl rand -hex 32)'),
    CV_AI_ENABLED: booleanString.default(false),
    CV_AI_PROVIDER: z.enum(AI_PROVIDERS).default('google'),
    CV_AI_MODEL: ModelIdSchema.optional(),
    CV_AI_MODEL_FAST: ModelIdSchema.optional(),
    GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(1).optional(),
    OPENAI_API_KEY: z.string().min(1).optional(),
    ANTHROPIC_API_KEY: z.string().min(1).optional(),
    CV_AI_DAILY_LIMIT_PER_USER: z.coerce.number().int().min(0).max(10_000).default(30),
    CV_AI_CACHE_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
    CV_AI_PARSE_MAX_PAGES: z.coerce.number().int().min(1).max(50).default(5),
    /**
     * true khi đang dùng key MIỄN PHÍ của provider (nội dung gửi lên có thể bị dùng để cải thiện
     * sản phẩm): giao diện upload hiện cảnh báo "không tải CV thật". Trả qua GET /status.
     */
    CV_AI_FREE_TIER: booleanString.default(false),
    /**
     * Khóa cho /admin/* (thống kê sử dụng), gửi qua header x-admin-key. Khác CV_AI_SERVICE_API_KEY.
     * Không đặt thì /admin/* trả 404.
     */
    CV_ADMIN_KEY: z
      .string()
      .min(24, 'Phải dài ít nhất 24 ký tự (tạo nhanh: openssl rand -hex 32)')
      .optional(),
    /** Số ngày giữ cv_ai_requests và cv_ai_feedback (`npm run db:prune`). */
    CV_AI_LOG_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(90),
    /** Số ngày giữ bản nháp CV của bản demo (cv_drafts), tính từ lần sửa cuối. */
    CV_DRAFT_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(30),
  })
  .superRefine((env, ctx) => {
    if (env.CV_ADMIN_KEY && env.CV_ADMIN_KEY === env.CV_AI_SERVICE_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['CV_ADMIN_KEY'],
        message: 'Phải khác CV_AI_SERVICE_API_KEY (khóa quản trị và khóa dịch vụ tách riêng).',
      });
    }
    if (env.CV_AI_PROVIDER === 'mock' && env.NODE_ENV === 'production') {
      ctx.addIssue({
        code: 'custom',
        path: ['CV_AI_PROVIDER'],
        message: 'Không được dùng provider "mock" (giả lập) khi NODE_ENV=production.',
      });
    }
    if (!env.CV_AI_ENABLED || env.CV_AI_PROVIDER === 'mock') return;
    for (const name of ['CV_AI_MODEL', 'CV_AI_MODEL_FAST'] as const) {
      if (!env[name]) {
        ctx.addIssue({
          code: 'custom',
          path: [name],
          message: 'Bắt buộc khi CV_AI_ENABLED=true (tra tên model trong docs của provider).',
        });
      }
    }
    const keyName = PROVIDER_KEY_ENV[env.CV_AI_PROVIDER];
    if (!env[keyName]) {
      ctx.addIssue({
        code: 'custom',
        path: [keyName],
        message: `Bắt buộc khi CV_AI_ENABLED=true và CV_AI_PROVIDER=${env.CV_AI_PROVIDER}. Điền key vào .env hoặc đặt CV_AI_ENABLED=false.`,
      });
    }
  });
export type Env = z.output<typeof EnvSchema>;

/**
 * Đọc và kiểm tra biến môi trường. Sai thì dừng ngay với thông báo rõ ràng,
 * KHÔNG in giá trị của biến (có thể là khóa bí mật).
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

/** API key của provider đang chọn (chỉ dùng để khởi tạo provider; không bao giờ log). */
export function providerApiKey(env: Env): string | undefined {
  return env.CV_AI_PROVIDER === 'mock' ? undefined : env[PROVIDER_KEY_ENV[env.CV_AI_PROVIDER]];
}
