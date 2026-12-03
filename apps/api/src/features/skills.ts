import {
  LIMITS,
  SKILL_SUGGESTION_MAX,
  SkillSuggestionsSchema,
  SkillsRequestSchema,
  SkillsResponseSchema,
  yearsBucket,
  type SkillSuggestions,
} from '@cv-assist/cv-schema';
import type { RequestHandler } from 'express';
import { TASK_TIMEOUTS } from '../ai/timeouts.js';
import { PROMPT_VERSION, skillsPrompt } from '../prompts/index.js';
import type { SkillsLlmOutput } from '../prompts/skills.prompt.js';
import { normalizeKeyText, skillsCacheKey } from '../services/cache-key.js';
import { setQuotaHeaders } from '../services/quota.js';
import { recordAiRequest, requestIdOf, setModelHeaders, useModel } from './ai-request.js';
import type { FeatureDeps } from './deps.js';

const GROUPS = ['professional', 'tools', 'soft'] as const;

/** Làm sạch một tên kỹ năng do model trả về; '' nếu không dùng được. */
export function cleanSkillName(raw: string): string {
  const value = raw
    .normalize('NFC')
    .replace(/^\s*(?:[-–•*·]+|\d+[.)])\s*/, '')
    .replace(/[.;,:]+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return value.length <= LIMITS.skillName ? value : '';
}

/**
 * Từ chỉ cấp độ hoặc từ đệm: hai tên kỹ năng chỉ khác nhau ở các từ này được coi là CÙNG một kỹ năng
 * ("Excel" ≈ "Excel nâng cao" ≈ "Sử dụng Excel"; "Giao tiếp" ≈ "Kỹ năng giao tiếp").
 * Tên có thêm nội dung thật sự ("Excel VBA", "Tiếng Anh giao tiếp") vẫn là kỹ năng khác.
 */
const QUALIFIERS = [
  'nâng cao',
  'cơ bản',
  'chuyên sâu',
  'chuyên nghiệp',
  'thành thạo',
  'trung cấp',
  'tốt',
  'giỏi',
  'kỹ năng',
  'khả năng',
  'sử dụng',
  'phần mềm',
  'công cụ',
  'knowledge of',
  'advanced',
  'basic',
  'intermediate',
  'proficient',
  'proficiency',
  'expert',
  'expertise',
  'in depth',
  'strong',
  'skills',
  'skill',
  'using',
  'software',
].sort((a, b) => b.length - a.length);

/** Phần lõi của tên kỹ năng (bỏ hoa thường, dấu câu và từ chỉ cấp độ) để so gần trùng. */
export function skillCore(name: string): string {
  let core = ` ${normalizeKeyText(name).replace(/[()[\],.;:/–-]+/g, ' ')} `;
  for (const word of QUALIFIERS) core = core.split(` ${word} `).join(' ');
  const result = core.replace(/\s+/g, ' ').trim();
  return result || normalizeKeyText(name);
}

/** Làm sạch, bỏ trùng và gần trùng (kể cả giữa các nhóm), giới hạn số lượng mỗi nhóm. */
export function cleanSuggestions(output: SkillsLlmOutput): SkillSuggestions {
  const seen = new Set<string>();
  const result: SkillSuggestions = { professional: [], tools: [], soft: [] };
  for (const group of GROUPS) {
    for (const raw of output[group]) {
      const name = cleanSkillName(raw);
      const key = skillCore(name);
      if (!name || seen.has(key) || result[group].length >= SKILL_SUGGESTION_MAX[group]) continue;
      seen.add(key);
      result[group].push(name);
    }
  }
  return result;
}

/**
 * Bỏ các gợi ý trùng hoặc gần trùng với kỹ năng người dùng đã có (đã có "Excel" thì bỏ
 * "Excel nâng cao"). Làm bằng code sau khi lấy cache, vì existingSkills không nằm trong prompt/khóa cache.
 */
export function excludeExisting(suggestions: SkillSuggestions, existing: readonly string[]) {
  const owned = new Set(existing.map(skillCore));
  const keep = (names: string[]) => names.filter((name) => !owned.has(skillCore(name)));
  return {
    professional: keep(suggestions.professional),
    tools: keep(suggestions.tools),
    soft: keep(suggestions.soft),
  };
}

/** POST /api/cv-ai/skills: gợi ý kỹ năng, có cache trong Postgres. */
export function skillsHandler(deps: FeatureDeps): RequestHandler {
  return async (req, res) => {
    const ai = deps.ai;
    if (!ai) throw new Error('requireAi phải chạy trước skillsHandler.');
    const userId = res.locals.userId ?? '';
    const requestId = requestIdOf(res);
    const input = SkillsRequestSchema.parse(req.body);

    useModel(res, ai, skillsPrompt.tier);
    const { provider, modelId } = ai.describe(skillsPrompt.tier);
    const { key, params } = skillsCacheKey(input, {
      promptVersion: PROMPT_VERSION,
      provider,
      model: modelId,
    });

    // 1. Cache: trúng cache thì không gọi model và không tính lượt
    const cached = SkillSuggestionsSchema.safeParse(
      await deps.stores.cache.hit(key, deps.cacheTtlDays),
    );
    if (cached.success) {
      setQuotaHeaders(res, deps.quotaLimit, await deps.quota.remaining(userId));
      // Khóa cache có model, nên kết quả trong cache luôn do đúng model này tạo ra
      setModelHeaders(res, modelId, null);
      await recordAiRequest(res, deps, { status: 'cache_hit' });
      res.json(
        SkillsResponseSchema.parse({
          requestId,
          ...excludeExisting(cached.data, input.existingSkills),
          cached: true,
          model: modelId,
          fallbackFrom: null,
        }),
      );
      return;
    }

    // 2. Giữ lượt (hết lượt → 429), gọi model; lỗi do provider thì hoàn lượt
    const reservation = await deps.quota.reserve(userId);
    setQuotaHeaders(res, reservation.limit, reservation.remaining);
    let result;
    try {
      result = await ai.generateStructured({
        tier: skillsPrompt.tier,
        thinking: skillsPrompt.thinking,
        ...TASK_TIMEOUTS.skills,
        schema: skillsPrompt.schema,
        ...skillsPrompt.build({
          industry: input.industry,
          specialization: input.specialization,
          years: yearsBucket(input.yearsOfExperience),
          language: input.language,
        }),
      });
    } catch (error) {
      await deps.quota.release(reservation);
      throw error;
    }

    const suggestions = cleanSuggestions(result.output);
    await deps.stores.cache.set({
      key,
      feature: 'skills',
      params,
      result: suggestions,
      promptVersion: PROMPT_VERSION,
    });
    await recordAiRequest(res, deps, {
      status: 'success',
      usage: result.usage,
      attempts: result.attempts,
      model: result.modelId,
      fallbackFrom: result.fallbackFrom,
    });
    setModelHeaders(res, result.modelId, result.fallbackFrom);
    res.json(
      SkillsResponseSchema.parse({
        requestId,
        ...excludeExisting(suggestions, input.existingSkills),
        cached: false,
        model: result.modelId,
        fallbackFrom: result.fallbackFrom,
      }),
    );
  };
}
