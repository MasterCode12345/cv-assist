import type { z } from 'zod';
import type { Reservation } from '../services/quota.js';
import type { FeatureDeps } from './deps.js';

/**
 * Response không khớp schema: lỗi trong code của api, không phải dữ liệu người gửi sai. Error handler
 * trả 500 INTERNAL_ERROR (không bao giờ 400 VALIDATION_ERROR như ZodError của request). Message cố
 * định, không chứa dữ liệu; `paths` chỉ là đường dẫn trường, không được ghi vào log.
 */
export class ResponseSchemaError extends Error {
  override readonly name = 'ResponseSchemaError';

  constructor(readonly paths: readonly string[]) {
    super('Response không khớp schema.');
  }
}

/**
 * Kiểm dữ liệu phía server (đọc từ database, sắp trả cho client) theo schema. Sai schema thì ném
 * `ResponseSchemaError` (500).
 */
export function checkServerData<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ResponseSchemaError(result.error.issues.map((issue) => issue.path.join('.')));
  }
  return result.data;
}

/** Kiểm response trước khi gửi (có kiểm kiểu lúc biên dịch). Sai schema thì 500. */
export const checkResponse = <S extends z.ZodType>(schema: S, value: z.input<S>): z.output<S> =>
  checkServerData(schema, value);

/**
 * Như `checkResponse`, cho request đã giữ lượt: sai schema thì hoàn lượt rồi mới báo lỗi. Gọi TRƯỚC
 * `recordAiRequest(… 'success' …)`, để dòng cv_ai_requests ghi đúng là lỗi.
 */
export async function checkChargedResponse<S extends z.ZodType>(
  deps: Pick<FeatureDeps, 'quota'>,
  reservation: Reservation,
  schema: S,
  value: z.input<S>,
): Promise<z.output<S>> {
  try {
    return checkResponse(schema, value);
  } catch (error) {
    await deps.quota.release(reservation);
    throw error;
  }
}
