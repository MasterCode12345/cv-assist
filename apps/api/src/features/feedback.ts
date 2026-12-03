import { FeedbackRequestSchema } from '@cv-assist/cv-schema';
import type { RequestHandler } from 'express';
import { AppError } from '../lib/errors.js';
import type { FeatureDeps } from './deps.js';

/** POST /api/cv-ai/feedback: ghi nhận người dùng bấm Dùng hay Bỏ một gợi ý. */
export function feedbackHandler(deps: FeatureDeps): RequestHandler {
  return async (req, res) => {
    const userId = res.locals.userId ?? '';
    const input = FeedbackRequestSchema.parse(req.body);
    // Chỉ nhận feedback cho request AI của chính người dùng này
    if (!(await deps.stores.requestLog.isOwnedBy(input.requestId, userId))) {
      throw new AppError('NOT_FOUND', 'Không tìm thấy gợi ý ứng với requestId này.');
    }
    await deps.stores.feedback.insert({
      requestId: input.requestId,
      userId,
      accepted: input.accepted,
      item: input.item ?? null,
    });
    res.status(204).end();
  };
}
