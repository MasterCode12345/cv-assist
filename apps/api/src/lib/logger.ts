/**
 * Logger JSON chỉ ghi các trường META nằm trong danh sách cho phép.
 * Không bao giờ ghi body, nội dung CV, email, SĐT, user id hay object lỗi thô
 * (lỗi của AI SDK chứa cả prompt). Trường lạ bị bỏ lúc chạy, kể cả khi bị ép kiểu.
 */
export const LOG_FIELDS = [
  'requestId',
  'method',
  'route',
  'httpStatus',
  'latencyMs',
  'feature',
  'provider',
  'model',
  'fallbackFrom',
  'promptVersion',
  'inputTokens',
  'outputTokens',
  'status',
  'errorCode',
  'errorName',
  'providerStatus',
  'attempt',
  'attempts',
  'delayMs',
  'replacedNumbers',
  'droppedItems',
  'restoredApproximations',
  // /review: số câu ví dụ bị bỏ vì tự thêm bằng cấp / loại nơi làm việc
  'droppedExamples',
  // /parse: chỉ loại file và các con số đếm, không bao giờ có nội dung CV
  'fileKind',
  'fileBytes',
  'pages',
  'hasTextLayer',
  'removedCharacters',
  'unwrappedFields',
  'withheldFields',
  'warnings',
  // Request do mock provider / smoke / e2e tạo (không tính vào thống kê)
  'isTest',
  // Mã lý do bỏ kết quả (ví dụ "missing-skill"), không bao giờ là nội dung
  'reason',
  // /translate-cv: số ô giữ bản gốc và mã lý do dạng "numbers:1,names:2"
  'keptItems',
  'keptReasons',
  // /match: số chỗ code sửa số năm kinh nghiệm / gộp chuỗi "và… và…" trong mục tiêu do AI viết
  'fixedYears',
  'fixedConjunctions',
  'port',
] as const;
export type LogField = (typeof LOG_FIELDS)[number];
export type LogValue = string | number | boolean | null;
export type LogMeta = Partial<Record<LogField, LogValue>>;
export type LogLevel = 'info' | 'warn' | 'error';

export interface Logger {
  info(event: string, meta?: LogMeta): void;
  warn(event: string, meta?: LogMeta): void;
  error(event: string, meta?: LogMeta): void;
}

const MAX_STRING_LENGTH = 200;

export function sanitizeLogMeta(meta: LogMeta): Record<string, LogValue> {
  const safe: Record<string, LogValue> = {};
  for (const field of LOG_FIELDS) {
    const value: unknown = meta[field];
    if (value === undefined) continue;
    if (typeof value === 'string') safe[field] = value.slice(0, MAX_STRING_LENGTH);
    else if (typeof value === 'number' || typeof value === 'boolean' || value === null)
      safe[field] = value;
  }
  return safe;
}

export interface LoggerOptions {
  /** Nơi ghi một dòng log; mặc định stdout. */
  write?: (line: string) => void;
  silent?: boolean;
}

export function createLogger(options: LoggerOptions = {}): Logger {
  const write = options.write ?? ((line: string) => process.stdout.write(`${line}\n`));
  const log = (level: LogLevel, event: string, meta: LogMeta = {}) => {
    if (options.silent) return;
    write(
      JSON.stringify({
        time: new Date().toISOString(),
        level,
        event: event.slice(0, 100),
        ...sanitizeLogMeta(meta),
      }),
    );
  };
  return {
    info: (event, meta) => log('info', event, meta),
    warn: (event, meta) => log('warn', event, meta),
    error: (event, meta) => log('error', event, meta),
  };
}
