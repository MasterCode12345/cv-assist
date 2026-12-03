import { z } from 'zod';
import { LANGUAGES } from '../enums.js';
import { LIMITS } from '../limits.js';
import { FallbackFromSchema, ModelUsedSchema, RequestIdSchema } from './common.js';

/** Số gợi ý tối đa trả về cho mỗi nhóm kỹ năng. */
export const SKILL_SUGGESTION_MAX = { professional: 10, tools: 8, soft: 6 } as const;

/** POST /api/cv-ai/skills */
export const SkillsRequestSchema = z
  .object({
    industry: z
      .string()
      .trim()
      .min(1)
      .max(LIMITS.shortText)
      .meta({ description: 'Ngành nghề', example: 'Kế toán – Kiểm toán' }),
    specialization: z
      .string()
      .trim()
      .min(1)
      .max(LIMITS.shortText)
      .meta({ description: 'Chuyên môn', example: 'Kế toán tổng hợp' }),
    yearsOfExperience: z
      .number()
      .min(0)
      .max(LIMITS.yearsOfExperienceMax)
      .multipleOf(0.5)
      .meta({ description: 'Số năm kinh nghiệm', example: 3 }),
    language: z.enum(LANGUAGES).meta({ description: 'Ngôn ngữ CV (ngôn ngữ của gợi ý)' }),
    existingSkills: z
      .array(z.string().max(LIMITS.skillName))
      .max(LIMITS.items.skills)
      .default([])
      .meta({ description: 'Kỹ năng đã có trong CV; sẽ bị loại khỏi gợi ý.' }),
  })
  .meta({ id: 'SkillsRequest' });
export type SkillsRequest = z.output<typeof SkillsRequestSchema>;
export type SkillsRequestInput = z.input<typeof SkillsRequestSchema>;

const SkillNameList = z.array(z.string().min(1).max(LIMITS.skillName));

export const SkillSuggestionsSchema = z
  .object({
    professional: SkillNameList.meta({ description: 'Kỹ năng chuyên môn' }),
    tools: SkillNameList.meta({ description: 'Công cụ, phần mềm' }),
    soft: SkillNameList.meta({ description: 'Kỹ năng mềm' }),
  })
  .meta({ id: 'SkillSuggestions' });
export type SkillSuggestions = z.output<typeof SkillSuggestionsSchema>;

export const SkillsResponseSchema = z
  .object({
    requestId: RequestIdSchema,
    professional: SkillNameList,
    tools: SkillNameList,
    soft: SkillNameList,
    cached: z.boolean().meta({ description: 'true nếu lấy từ cache (không tính lượt).' }),
    model: ModelUsedSchema,
    fallbackFrom: FallbackFromSchema,
  })
  .meta({ id: 'SkillsResponse' });
export type SkillsResponse = z.output<typeof SkillsResponseSchema>;
