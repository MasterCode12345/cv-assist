import { z } from 'zod';
import { CvSchema } from '../cv.js';
import { LANGUAGES, TEMPLATES } from '../enums.js';

/*
 * /api/cv-drafts: chỉ phục vụ bản demo (vnejob có hệ lưu trữ riêng).
 * Bảng cv_drafts CÓ chứa nội dung CV.
 */

export const DRAFTS_PER_USER_MAX = 20;
export const DRAFT_TITLE_MAX = 100;

export const DraftIdSchema = z.uuid();

export const DraftInputSchema = z
  .object({
    title: z.string().trim().max(DRAFT_TITLE_MAX).default(''),
    cv: CvSchema,
  })
  .meta({ id: 'DraftInput' });
export type DraftInput = z.output<typeof DraftInputSchema>;

export const DraftSchema = z
  .object({
    id: DraftIdSchema,
    title: z.string(),
    cv: CvSchema,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'Draft' });
export type Draft = z.output<typeof DraftSchema>;

export const DraftSummarySchema = z
  .object({
    id: DraftIdSchema,
    title: z.string(),
    language: z.enum(LANGUAGES),
    template: z.enum(TEMPLATES),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'DraftSummary' });
export type DraftSummary = z.output<typeof DraftSummarySchema>;

export const DraftListResponseSchema = z
  .object({ drafts: z.array(DraftSummarySchema) })
  .meta({ id: 'DraftListResponse' });
export type DraftListResponse = z.output<typeof DraftListResponseSchema>;
