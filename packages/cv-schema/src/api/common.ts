import { z } from 'zod';

/** Header dùng giữa bên gọi (BFF / backend vnejob) và apps/api. */
export const HEADERS = {
  /** Khóa dịch vụ, bắt buộc với mọi request (trừ /admin/*). */
  apiKey: 'x-api-key',
  /** Khóa quản trị (CV_ADMIN_KEY), chỉ cho /admin/*; khác khóa dịch vụ. */
  adminKey: 'x-admin-key',
  /** Id người dùng phía bên gọi, bắt buộc với /api/*; dùng để tính hạn mức. */
  userId: 'x-user-id',
  /** Id của request AI, dùng cho /feedback. */
  requestId: 'x-cv-ai-request-id',
  quotaLimit: 'x-cv-ai-quota-limit',
  quotaRemaining: 'x-cv-ai-quota-remaining',
  /** Model thực sự đã tạo ra kết quả. */
  model: 'x-cv-ai-model',
  /** Có khi đã tự chuyển model: model ban đầu bị quá tải/hết giờ. */
  modelFallbackFrom: 'x-cv-ai-model-fallback-from',
} as const;

export const UserIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_.:-]+$/, 'x-user-id chỉ gồm chữ, số và các ký tự _ . : -')
  .meta({ description: 'Id người dùng phía bên gọi (không gửi email/SĐT vào đây).' });

/** Id của một request AI (trả về ở body và header x-cv-ai-request-id). */
export const RequestIdSchema = z.uuid().meta({ description: 'Id của request AI.' });

/** Model đã dùng, trả kèm mọi kết quả AI. */
export const ModelUsedSchema = z.string().meta({
  description: 'Model thực sự đã tạo ra kết quả (model fast nếu đã tự chuyển).',
  example: 'gemini-3.5-flash-lite',
});
export const FallbackFromSchema = z.string().nullable().meta({
  description:
    'Model ban đầu nếu hệ thống đã tự chuyển sang model khác vì model ban đầu quá tải hoặc hết giờ; null nếu không chuyển.',
});

export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'CONSENT_REQUIRED',
  'UNAUTHORIZED',
  'NOT_FOUND',
  'INPUT_TOO_LONG',
  'FILE_TOO_LARGE',
  'UNSUPPORTED_FILE',
  'FILE_UNREADABLE',
  'TOO_MANY_PAGES',
  'RATE_LIMITED',
  'AI_BUSY',
  'AI_PROVIDER_ERROR',
  'AI_OUTPUT_INVALID',
  'AI_DISABLED',
  'AI_TIMEOUT',
  'AI_INTERRUPTED',
  'INTERNAL_ERROR',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const ERROR_HTTP_STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  CONSENT_REQUIRED: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  INPUT_TOO_LONG: 413,
  FILE_TOO_LARGE: 413,
  UNSUPPORTED_FILE: 415,
  FILE_UNREADABLE: 422,
  TOO_MANY_PAGES: 422,
  RATE_LIMITED: 429,
  AI_BUSY: 503,
  AI_PROVIDER_ERROR: 502,
  AI_OUTPUT_INVALID: 502,
  AI_DISABLED: 503,
  AI_TIMEOUT: 504,
  AI_INTERRUPTED: 502,
  INTERNAL_ERROR: 500,
};

/** Thông báo mặc định (tiếng Việt), hiển thị thẳng cho người dùng được. */
export const ERROR_MESSAGES_VI: Record<ErrorCode, string> = {
  VALIDATION_ERROR: 'Dữ liệu gửi lên không hợp lệ.',
  CONSENT_REQUIRED: 'Bạn cần đồng ý cho phép xử lý dữ liệu trước khi tải CV lên.',
  UNAUTHORIZED: 'Yêu cầu không được xác thực.',
  NOT_FOUND: 'Không tìm thấy tài nguyên yêu cầu.',
  INPUT_TOO_LONG: 'Nội dung quá dài, vui lòng rút gọn rồi thử lại.',
  FILE_TOO_LARGE: 'File vượt quá 5 MB.',
  UNSUPPORTED_FILE: 'Chỉ hỗ trợ file PDF, DOCX, TXT, PNG hoặc JPG.',
  FILE_UNREADABLE: 'Không đọc được file (file bị hỏng hoặc có mật khẩu).',
  TOO_MANY_PAGES: 'CV quá dài so với số trang cho phép.',
  RATE_LIMITED: 'Bạn đã dùng hết lượt AI hôm nay. Lượt dùng được làm mới lúc 00:00.',
  AI_BUSY:
    'Dịch vụ AI đang quá tải hoặc đã chạm giới hạn số lượt mỗi phút. Vui lòng thử lại sau ít phút.',
  AI_PROVIDER_ERROR: 'Dịch vụ AI đang gặp sự cố, vui lòng thử lại.',
  AI_OUTPUT_INVALID: 'AI trả kết quả không hợp lệ, vui lòng thử lại.',
  AI_DISABLED: 'Tính năng AI đang tạm tắt.',
  AI_TIMEOUT: 'AI phản hồi quá lâu, vui lòng thử lại.',
  AI_INTERRUPTED: 'AI bị gián đoạn khi đang viết. Vui lòng bấm Thử lại.',
  INTERNAL_ERROR: 'Đã có lỗi xảy ra, vui lòng thử lại sau.',
};

/** Thông báo hết lượt trong ngày, có số lượt cụ thể. */
export function rateLimitMessageVi(limit: number): string {
  return `Bạn đã dùng hết ${limit} lượt AI hôm nay. Lượt dùng được làm mới lúc 00:00.`;
}

export const ErrorResponseSchema = z
  .object({
    error: z.object({
      code: z.enum(ERROR_CODES),
      message: z
        .string()
        .meta({ description: 'Thông báo tiếng Việt, hiển thị được cho người dùng.' }),
      details: z.record(z.string(), z.unknown()).optional(),
    }),
  })
  .meta({ id: 'ErrorResponse' });
export type ErrorResponse = z.output<typeof ErrorResponseSchema>;

export const HealthResponseSchema = z
  .object({
    status: z.enum(['ok', 'degraded']),
    db: z.enum(['ok', 'error']),
  })
  .meta({ id: 'HealthResponse' });
export type HealthResponse = z.output<typeof HealthResponseSchema>;

/** GET /api/cv-ai/status: cho bên gọi biết có nên hiện các nút AI hay không, và số lượt còn lại. */
export const AiStatusResponseSchema = z
  .object({
    aiEnabled: z.boolean(),
    quota: z
      .object({ limit: z.number().int().nonnegative(), remaining: z.number().int().nonnegative() })
      .nullable()
      .meta({
        description:
          'Số lượt AI hôm nay của x-user-id (null khi AI tắt hoặc chưa đọc được). Cũng có trong header x-cv-ai-quota-*.',
      }),
    freeTier: z.boolean().meta({
      description:
        'true khi service đang dùng key MIỄN PHÍ của provider (CV_AI_FREE_TIER): giao diện upload phải cảnh báo không tải CV thật.',
    }),
  })
  .meta({ id: 'AiStatusResponse' });
export type AiStatusResponse = z.output<typeof AiStatusResponseSchema>;
