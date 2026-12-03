import { z } from 'zod';
import { RequestIdSchema } from './common.js';

/** POST /api/cv-ai/feedback: người dùng bấm Dùng (accepted = true) hay Bỏ một gợi ý. */
export const FeedbackRequestSchema = z
  .object({
    requestId: RequestIdSchema,
    accepted: z.boolean(),
    item: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[A-Za-z0-9_.:-]+$/)
      .optional()
      .meta({
        description:
          'Gợi ý cụ thể trong một response có nhiều gợi ý, ví dụ "summaries.1" hoặc "skills.professional.3".',
      }),
  })
  .meta({ id: 'FeedbackRequest' });
export type FeedbackRequest = z.output<typeof FeedbackRequestSchema>;
