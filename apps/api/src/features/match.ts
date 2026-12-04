import {
  JobRequirementsSchema,
  LIMITS,
  MATCH_MAX_SKILLS,
  MatchRequestSchema,
  MatchResponseSchema,
  cleanText,
  codeMatchSuggestions,
  containsTokens,
  cvYearsOfExperience,
  forEachTextField,
  matchCv,
  matchTokens,
  separateUnfairRequirements,
  skillMatchKey,
  statedYearsOfExperience,
  yearsBucket,
  type Cv,
  type JobInput,
  type JobRequirements,
  type JobSkill,
  type MatchResult,
  type MatchSuggestion,
} from '@cv-assist/cv-schema';
import type { RequestHandler } from 'express';
import type { StructuredResult, TokenUsage } from '../ai/gateway.js';
import { TASK_TIMEOUTS } from '../ai/timeouts.js';
import { AppError } from '../lib/errors.js';
import { sha256Hex, stableStringify } from '../lib/hash.js';
import { foldDiacritics } from '../lib/text.js';
import {
  PROMPT_VERSION,
  matchRequirementsPrompt,
  matchSummaryPrompt,
  renderReviewCv,
  type MatchRequirementsLlmOutput,
} from '../prompts/index.js';
import { normalizeKeyText, type CacheModelContext } from '../services/cache-key.js';
import {
  findUnsupportedCredentials,
  findUnsupportedWorkplaceTypes,
} from '../services/credential-guard.js';
import { collectNumberKeys, guardNumbers } from '../services/number-guard.js';
import { setQuotaHeaders } from '../services/quota.js';
import {
  fixYearsOfExperience,
  formatYears,
  joinChainedConjunctions,
  yearNumbersIn,
} from '../services/summary-guard.js';
import { recordAiRequest, requestIdOf, setModelHeaders, useModel } from './ai-request.js';
import type { FeatureDeps } from './deps.js';
import { cleanSkillName } from './skills.js';

/*
 * POST /api/cv-ai/match: so CV với tin tuyển dụng (Phase 6, xem PLAN.md).
 * 1. AI trích yêu cầu của tin (cache theo nội dung tin) → code làm sạch, bỏ từ khóa không có trong tin,
 *    tách yêu cầu không công bằng.
 * 2. CODE so với CV (matchCv). AI không chấm điểm.
 * 3. Gợi ý: bằng code (đổi thứ tự kỹ năng, chức danh) + AI viết lại mục tiêu (code kiểm lại).
 * Một lần so = 1 lượt. Không log nội dung CV hay tin tuyển dụng.
 */

// ---- Nguồn tin tuyển dụng ----------------------------------------------------------------------

export interface ResolvedJob {
  text: string;
  /** Mã băm nội dung tin (đã chuẩn hóa): khóa cache, không lưu nội dung. */
  hash: string;
}

/**
 * Lấy nội dung tin tuyển dụng. Hiện chỉ có nguồn `text` (người dùng dán vào). Sau này vnejob truyền
 * `job: { id, version }` thì thêm nguồn lấy nội dung theo mã tin tại đây; phần còn lại giữ nguyên.
 */
export function resolveJob(job: JobInput): ResolvedJob {
  const text = job.text.normalize('NFC').replace(/\r\n?/g, '\n').trim();
  return { text, hash: sha256Hex(normalizeKeyText(text)) };
}

export function matchCacheKey(
  jobHash: string,
  context: CacheModelContext,
): { key: string; params: Record<string, string> } {
  const params = {
    feature: 'match',
    job: jobHash,
    promptVersion: context.promptVersion,
    provider: context.provider,
    model: context.model,
  };
  return { key: sha256Hex(stableStringify(params)), params };
}

// ---- Bước 1: làm sạch yêu cầu do model trích ----------------------------------------------------

export interface CleanedRequirements {
  requirements: JobRequirements;
  /** Số từ khóa bị bỏ vì không có trong tin (model tự thêm). */
  ungrounded: number;
}

/** Từ khóa có trong nội dung tin không (so không dấu, theo từ). */
function groundedIn(jobTokens: readonly string[]) {
  return (name: string) => {
    const tokens = matchTokens(name);
    if (tokens.length === 0) return false;
    if (containsTokens(jobTokens, tokens)) return true;
    return tokens.every((token) => jobTokens.includes(token));
  };
}

export function cleanRequirements(
  output: MatchRequirementsLlmOutput,
  jobText: string,
): CleanedRequirements {
  const grounded = groundedIn(matchTokens(jobText));
  let ungrounded = 0;
  const seen = new Set<string>();
  const skills = (items: MatchRequirementsLlmOutput['requiredSkills']): JobSkill[] => {
    const result: JobSkill[] = [];
    for (const item of items) {
      const name = cleanSkillName(item.name);
      const key = skillMatchKey(name);
      if (!name || !key) continue;
      const aliasKeys = new Set([key]);
      const aliases: string[] = [];
      for (const raw of item.aliases) {
        const alias = cleanSkillName(raw);
        const aliasKey = skillMatchKey(alias);
        if (!alias || !aliasKey || aliasKeys.has(aliasKey) || aliases.length >= 3) continue;
        aliasKeys.add(aliasKey);
        aliases.push(alias);
      }
      if (![name, ...aliases].some(grounded)) {
        ungrounded += 1;
        continue;
      }
      if (seen.has(key) || result.length >= MATCH_MAX_SKILLS) continue;
      seen.add(key);
      result.push({ name, aliases });
    }
    return result;
  };
  const short = (value: string, max: number) => cleanText(value).slice(0, max).trim();
  const unique = (values: string[], max: number) =>
    [...new Map(values.filter(Boolean).map((v) => [foldDiacritics(v), v])).values()].slice(0, max);

  const years = Number.isFinite(output.minYearsOfExperience)
    ? Math.round(Math.min(50, Math.max(0, output.minYearsOfExperience)) * 2) / 2
    : 0;
  const requirements = separateUnfairRequirements(
    {
      jobTitle: short(output.jobTitle, 120),
      requiredSkills: skills(output.requiredSkills),
      preferredSkills: skills(output.preferredSkills),
      minYearsOfExperience: years,
      education: {
        level: output.educationLevel,
        fields: unique(output.educationFields.map((f) => short(f, 80)).filter(grounded), 6),
      },
      languages: output.languages
        .map((l) => ({ language: short(l.language, 60), level: short(l.level, 80) }))
        .filter((l) => l.language)
        .slice(0, 4),
      excluded: output.excluded
        .map((e) => ({ category: e.category, text: short(e.text, 200) }))
        .filter((e) => e.text),
    },
    jobText,
  );
  return { requirements: JobRequirementsSchema.parse(requirements), ungrounded };
}

const isEmpty = (r: JobRequirements) =>
  r.requiredSkills.length === 0 &&
  r.preferredSkills.length === 0 &&
  r.languages.length === 0 &&
  r.minYearsOfExperience === 0 &&
  r.education.level === 'none' &&
  r.education.fields.length === 0;

// ---- Bước 3: mục tiêu nghề nghiệp do AI viết -----------------------------------------------------

export type SummaryCheck =
  | {
      ok: true;
      text: string;
      replacedNumbers: number;
      fixedYears: number;
      fixedConjunctions: number;
    }
  | { ok: false; reason: 'empty' | 'missing-skill' | 'credential' | 'same' };

/**
 * Số năm kinh nghiệm đưa cho model và dùng để sửa câu: đúng số hộp thoại so khớp hiển thị
 * (`cvYearsOfExperience`: số tự viết trong mục tiêu → số tự khai ở định hướng → cộng từ ngày làm việc).
 * Không nêu (null) khi dưới 1 năm, hoặc khi số chỉ đến từ nhóm "Trên 10 năm" ở định hướng (lưu là 11):
 * đó là một khoảng, viết thành "11 năm kinh nghiệm" là bịa số.
 */
export const summaryYears = (cv: Cv, now?: Date): number | null => {
  const target = cv.target.yearsOfExperience;
  const openEnded = target !== null && yearsBucket(target) === '10+';
  if (openEnded && statedYearsOfExperience(cv.basics.summary) === null) return null;
  const years = cvYearsOfExperience(cv, now);
  return years !== null && years >= 1 ? years : null;
};

/** Các số "N năm" có trong chữ của CV (không tính định hướng). */
const cvYearNumbers = (cv: Cv): Set<number> => {
  const texts: string[] = [];
  forEachTextField(cv, (_path, value) => texts.push(value));
  return yearNumbersIn(texts);
};

/**
 * Kiểm mục tiêu nghề nghiệp do AI viết: số không có trong CV thành [X]; số năm kinh nghiệm là số của
 * CV (`years`; `[X] năm` hay số năm model tự nghĩ ra đều được sửa, số "N năm" CV có ghi thì giữ);
 * "A và B và C" thành "A, B và C"; tự thêm bằng cấp hay loại nơi làm việc thì bỏ; nhắc kỹ năng / yêu
 * cầu CV CHƯA có thì bỏ (không để người dùng tự nhận kỹ năng mình không có); trùng mục tiêu hiện tại
 * thì bỏ.
 */
export function checkMatchSummary(
  raw: string,
  context: {
    cv: Cv;
    sources: readonly string[];
    result: MatchResult;
    requirements: JobRequirements;
    years: number | null;
  },
): SummaryCheck {
  let text = cleanText(raw).slice(0, LIMITS.summary).trim();
  if (!text) return { ok: false, reason: 'empty' };
  const language = context.cv.language;
  const allowed = [...context.sources];
  if (context.years !== null) allowed.push(formatYears(context.years, language));
  const guarded = guardNumbers(text, collectNumberKeys(allowed));
  const years = fixYearsOfExperience(
    guarded.text,
    context.years,
    language,
    cvYearNumbers(context.cv),
  );
  const joined = joinChainedConjunctions(years.text, language);
  text = joined.text;
  if (
    findUnsupportedCredentials(text, context.sources).length > 0 ||
    findUnsupportedWorkplaceTypes(text, context.sources).length > 0
  ) {
    return { ok: false, reason: 'credential' };
  }
  const tokens = matchTokens(text);
  const skills = [...context.requirements.requiredSkills, ...context.requirements.preferredSkills];
  const missing = context.result.keywords.filter((k) => !k.matched && k.group !== 'languages');
  for (const keyword of missing) {
    const skill = skills.find((s) => s.name === keyword.name);
    const names = [keyword.name, ...(skill?.aliases ?? [])];
    if (names.some((name) => containsTokens(tokens, matchTokens(skillMatchKey(name))))) {
      return { ok: false, reason: 'missing-skill' };
    }
  }
  if (foldDiacritics(text) === foldDiacritics(context.cv.basics.summary)) {
    return { ok: false, reason: 'same' };
  }
  return {
    ok: true,
    text,
    replacedNumbers: guarded.replaced,
    fixedYears: years.fixed,
    fixedConjunctions: joined.fixed,
  };
}

const addUsage = (a: TokenUsage, b: TokenUsage): TokenUsage => ({
  inputTokens:
    a.inputTokens === null && b.inputTokens === null
      ? null
      : (a.inputTokens ?? 0) + (b.inputTokens ?? 0),
  outputTokens:
    a.outputTokens === null && b.outputTokens === null
      ? null
      : (a.outputTokens ?? 0) + (b.outputTokens ?? 0),
});

const SUMMARY_WARNING =
  'Chưa viết được gợi ý mục tiêu nghề nghiệp lúc này. Kết quả so khớp và các gợi ý khác vẫn dùng được.';

export function matchHandler(deps: FeatureDeps): RequestHandler {
  return async (req, res) => {
    const ai = deps.ai;
    if (!ai) throw new Error('requireAi phải chạy trước matchHandler.');
    const userId = res.locals.userId ?? '';
    const requestId = requestIdOf(res);
    const input = MatchRequestSchema.parse(req.body);
    // Ảnh không dùng để so và không bao giờ gửi cho model
    const cv: Cv = { ...input.cv, basics: { ...input.cv.basics, image: '' } };
    const job = resolveJob(input.job);
    useModel(res, ai, matchRequirementsPrompt.tier);
    const { provider, modelId } = ai.describe(matchRequirementsPrompt.tier);
    const cacheKey = matchCacheKey(job.hash, {
      promptVersion: PROMPT_VERSION,
      provider,
      model: modelId,
    });

    const reservation = await deps.quota.reserve(userId);
    setQuotaHeaders(res, reservation.limit, reservation.remaining);

    // Bước 1: yêu cầu của tin (cache theo nội dung tin)
    let requirements: JobRequirements;
    let requirementsCached = false;
    let extraction: StructuredResult<MatchRequirementsLlmOutput> | null = null;
    try {
      const cached = JobRequirementsSchema.safeParse(
        await deps.stores.cache.hit(cacheKey.key, deps.cacheTtlDays),
      );
      if (cached.success) {
        requirements = cached.data;
        requirementsCached = true;
      } else {
        extraction = await ai.generateStructured({
          tier: matchRequirementsPrompt.tier,
          thinking: matchRequirementsPrompt.thinking,
          schema: matchRequirementsPrompt.schema,
          ...TASK_TIMEOUTS['match:requirements'],
          ...matchRequirementsPrompt.build({ jobText: job.text }),
        });
        const cleaned = cleanRequirements(extraction.output, job.text);
        requirements = cleaned.requirements;
        if (isEmpty(requirements)) {
          throw new AppError(
            'VALIDATION_ERROR',
            'Không tìm thấy yêu cầu nào trong nội dung này. Hãy dán phần mô tả công việc và yêu cầu ứng viên của tin tuyển dụng.',
          );
        }
        if (cleaned.ungrounded > 0) {
          deps.logger.info('cv_ai_output_cleaned', {
            requestId,
            feature: 'match',
            droppedItems: cleaned.ungrounded,
          });
        }
        await deps.stores.cache.set({
          key: cacheKey.key,
          feature: 'match',
          params: cacheKey.params,
          result: requirements,
          promptVersion: PROMPT_VERSION,
        });
      }
    } catch (error) {
      await deps.quota.release(reservation);
      throw error;
    }

    // Bước 2: so khớp bằng code
    const result = matchCv(cv, requirements);
    const suggestions: MatchSuggestion[] = codeMatchSuggestions(cv, requirements, result);
    const warnings: string[] = [];

    // Bước 3: mục tiêu nghề nghiệp hướng tới vị trí (AI). Lỗi ở bước này không làm hỏng cả kết quả.
    const rendered = renderReviewCv(cv);
    let summaryCall: StructuredResult<{ summary: string }> | null = null;
    const hasFacts = rendered.sources.length >= 2;
    const years = summaryYears(cv);
    if (hasFacts) {
      try {
        summaryCall = await ai.generateStructured({
          tier: matchSummaryPrompt.tier,
          thinking: matchSummaryPrompt.thinking,
          schema: matchSummaryPrompt.schema,
          ...TASK_TIMEOUTS['match:summary'],
          ...matchSummaryPrompt.build({
            cvText: rendered.text,
            language: cv.language,
            jobTitle: requirements.jobTitle,
            yearsOfExperience: years,
            matched: result.keywords.filter((k) => k.matched).map((k) => k.name),
            missing: result.keywords.filter((k) => !k.matched).map((k) => k.name),
          }),
        });
        const check = checkMatchSummary(summaryCall.output.summary, {
          cv,
          sources: rendered.sources,
          result,
          requirements,
          years,
        });
        if (check.ok) {
          suggestions.unshift({
            id: 'summary',
            kind: 'set-field',
            field: 'basics.summary',
            title: requirements.jobTitle
              ? `Viết lại mục tiêu nghề nghiệp cho vị trí ${requirements.jobTitle}`
              : 'Viết lại mục tiêu nghề nghiệp theo tin tuyển dụng',
            message:
              'Nêu rõ vị trí ứng tuyển và những yêu cầu của tin mà CV đã có. Chỉ dùng dữ kiện trong CV của bạn; chỗ [ ] là phần bạn tự điền.',
            before: cv.basics.summary,
            after: check.text,
          });
        }
        if (!check.ok || check.replacedNumbers + check.fixedYears + check.fixedConjunctions > 0) {
          deps.logger.info('cv_ai_output_cleaned', {
            requestId,
            feature: 'match',
            ...(check.ok
              ? {
                  replacedNumbers: check.replacedNumbers,
                  fixedYears: check.fixedYears,
                  fixedConjunctions: check.fixedConjunctions,
                }
              : { droppedItems: 1, reason: check.reason }),
          });
        }
      } catch (error) {
        warnings.push(SUMMARY_WARNING);
        deps.logger.warn('cv_ai_match_summary_failed', {
          requestId,
          errorName: error instanceof Error ? error.name : 'unknown',
          ...(error instanceof AppError ? { errorCode: error.code } : {}),
        });
      }
    }

    const last = summaryCall ?? extraction;
    const usage = [extraction?.usage, summaryCall?.usage]
      .filter((u): u is TokenUsage => u !== undefined)
      .reduce(addUsage, { inputTokens: null, outputTokens: null });
    const model = last?.modelId ?? modelId;
    const fallbackFrom = summaryCall?.fallbackFrom ?? extraction?.fallbackFrom ?? null;
    await recordAiRequest(res, deps, {
      status: 'success',
      usage,
      attempts: (extraction?.attempts ?? 0) + (summaryCall?.attempts ?? 0),
      model,
      fallbackFrom,
    });
    setModelHeaders(res, model, fallbackFrom);
    res.json(
      MatchResponseSchema.parse({
        requestId,
        requirements,
        requirementsCached,
        match: result,
        suggestions: suggestions.slice(0, 3),
        warnings,
        model,
        fallbackFrom,
      }),
    );
  };
}
