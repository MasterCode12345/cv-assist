import { z } from 'zod';

/** Header dùng giữa bên gọi (BFF / backend vnejob) và apps/api. */
export const HEADERS = {
  /** Khóa dịch vụ, bắt buộc với mọi request. */
  apiKey: 'x-api-key',
  /** Id người dùng phía bên gọi, bắt buộc với /api/*; dùng để tính hạn mức. */
  userId: 'x-user-id',
  /** Id của request AI, dùng cho /feedback. */
  requestId: 'x-cv-ai-request-id',
  quotaLimit: 'x-cv-ai-quota-limit',
  quotaRemaining: 'x-cv-ai-quota-remaining',
} as const;

export const UserIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_.:-]+$/, 'x-user-id chỉ gồm chữ, số và các ký tự _ . : -');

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
  'AI_PROVIDER_ERROR',
  'AI_OUTPUT_INVALID',
  'AI_DISABLED',
  'AI_TIMEOUT',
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
  AI_PROVIDER_ERROR: 502,
  AI_OUTPUT_INVALID: 502,
  AI_DISABLED: 503,
  AI_TIMEOUT: 504,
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
  AI_PROVIDER_ERROR: 'Dịch vụ AI đang gặp sự cố, vui lòng thử lại.',
  AI_OUTPUT_INVALID: 'AI trả kết quả không hợp lệ, vui lòng thử lại.',
  AI_DISABLED: 'Tính năng AI đang tạm tắt.',
  AI_TIMEOUT: 'AI phản hồi quá lâu, vui lòng thử lại.',
  INTERNAL_ERROR: 'Đã có lỗi xảy ra, vui lòng thử lại sau.',
};

export const ErrorResponseSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    message: z.string(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});
export type ErrorResponse = z.output<typeof ErrorResponseSchema>;

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  db: z.enum(['ok', 'error']),
});
export type HealthResponse = z.output<typeof HealthResponseSchema>;

/** GET /api/cv-ai/status: cho bên gọi biết có nên hiện các nút AI hay không. */
export const AiStatusResponseSchema = z.object({
  aiEnabled: z.boolean(),
});
export type AiStatusResponse = z.output<typeof AiStatusResponseSchema>;
