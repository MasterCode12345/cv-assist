import {
  AI_FEATURES,
  STATS_DEFAULT_DAYS,
  STATS_MAX_DAYS,
  STATS_TIME_ZONE,
  type AdminStatsQuery,
  type AdminStatsResponse,
  type AiFeature,
  type FeatureStats,
} from '@cv-assist/cv-schema';
import { sql, type SQL } from 'drizzle-orm';
import {
  MODEL_PRICES,
  MODEL_PRICES_CHECKED_AT,
  estimateCostUsd,
  type ModelPrice,
} from '../config/model-prices.js';
import type { Database } from '../db/client.js';
import { AppError } from '../lib/errors.js';
import { addDays, vnDate, vnDayStart } from '../lib/time.js';

/*
 * Thống kê sử dụng cho trang quản trị. Chỉ đọc số liệu meta (cv_ai_requests, cv_ai_feedback);
 * không đọc nội dung CV, không trả id người dùng (chỉ đếm số id khác nhau).
 *
 * Định nghĩa:
 * - errors: status = 'error' (gồm cả lỗi validate, AI tắt…); bị chặn vì hết lượt đếm riêng (rateLimited).
 * - modelCalls: request đã gọi model (status success/error và có model); fallbackRate = fallbacks / modelCalls.
 * - latency p50/p95: chỉ request gọi model thành công (trúng cache rất nhanh, sẽ kéo số xuống).
 * - Tỉ lệ "Dùng": cv_ai_feedback accepted / tổng số lần bấm Dùng hoặc Bỏ qua, theo tính năng của request gốc.
 * - Chi phí: token × bảng giá trong config/model-prices.ts. Chỉ là ƯỚC TÍNH.
 * - Dữ liệu thử nghiệm (cột is_test: provider mock, x-user-id smoke-/eval-/e2e-) mặc định bị loại
 *   khỏi mọi số liệu, kể cả tỉ lệ "Dùng" (feedback của request thử nghiệm); includeTest = gồm cả.
 */

export interface StatsRange {
  from: string;
  to: string;
  feature: AiFeature | null;
  /** Gồm cả dữ liệu thử nghiệm (is_test). */
  includeTest: boolean;
}

export interface UsageCounts {
  requests: number;
  users: number;
  success: number;
  cacheHits: number;
  errors: number;
  rateLimited: number;
  modelCalls: number;
  fallbacks: number;
  inputTokens: number;
  outputTokens: number;
  latencyP50Ms: number | null;
  latencyP95Ms: number | null;
}

/** Số liệu thô từ database (đã đếm, chưa tính tỉ lệ và chi phí). */
export interface RawStats {
  totals: UsageCounts;
  features: Array<UsageCounts & { feature: AiFeature }>;
  /** Một dòng mỗi (ngày, tính năng) và một dòng tổng mỗi ngày (feature = null). */
  daily: Array<{ day: string; feature: AiFeature | null; requests: number; users: number }>;
  errors: Array<{ code: string; count: number }>;
  models: Array<{
    feature: AiFeature;
    model: string;
    requests: number;
    inputTokens: number;
    outputTokens: number;
  }>;
  feedback: Array<{ feature: AiFeature; total: number; accepted: number }>;
  /** Số request thử nghiệm trong khoảng ngày và tính năng đang xem (dù có gồm hay không). */
  testRequests: number;
}

export interface StatsStore {
  query(range: StatsRange): Promise<RawStats>;
}

export const EMPTY_COUNTS: UsageCounts = {
  requests: 0,
  users: 0,
  success: 0,
  cacheHits: 0,
  errors: 0,
  rateLimited: 0,
  modelCalls: 0,
  fallbacks: 0,
  inputTokens: 0,
  outputTokens: 0,
  latencyP50Ms: null,
  latencyP95Ms: null,
};

const daysBetween = (from: string, to: string) =>
  Math.round((vnDayStart(to).getTime() - vnDayStart(from).getTime()) / 86_400_000) + 1;

/**
 * Khoảng ngày cần xem (giờ Việt Nam). Mặc định 7 ngày gần nhất tính cả hôm nay.
 * Sai (từ ngày sau đến ngày, quá STATS_MAX_DAYS ngày) thì báo VALIDATION_ERROR.
 */
export function resolveStatsRange(query: Partial<AdminStatsQuery>, now: Date): StatsRange {
  const to = query.to ?? (query.from ? addDays(query.from, STATS_DEFAULT_DAYS - 1) : vnDate(now));
  const from = query.from ?? addDays(to, -(STATS_DEFAULT_DAYS - 1));
  if (from > to) {
    throw new AppError('VALIDATION_ERROR', '"Từ ngày" phải trước hoặc bằng "Đến ngày".');
  }
  if (daysBetween(from, to) > STATS_MAX_DAYS) {
    throw new AppError('VALIDATION_ERROR', `Chỉ xem được tối đa ${STATS_MAX_DAYS} ngày một lần.`);
  }
  return { from, to, feature: query.feature ?? null, includeTest: query.includeTest ?? false };
}

const rate = (part: number, whole: number) => (whole > 0 ? part / whole : null);
/** Bỏ phần lẻ do số thực (chi phí nhỏ cỡ 1e-6 USD vẫn giữ). */
const usd = (value: number) => Math.round(value * 1e8) / 1e8;

function usage(
  counts: UsageCounts,
  cost: number,
  feedback: { total: number; accepted: number },
): Omit<FeatureStats, 'feature'> {
  return {
    ...counts,
    errorRate: rate(counts.errors, counts.requests),
    fallbackRate: rate(counts.fallbacks, counts.modelCalls),
    estimatedCostUsd: usd(cost),
    feedback: { ...feedback, acceptRate: rate(feedback.accepted, feedback.total) },
  };
}

/** Tính tỉ lệ, chi phí ước tính và điền đủ các ngày (kể cả ngày không có request). */
export function buildAdminStats(
  raw: RawStats,
  range: StatsRange,
  prices: Readonly<Record<string, ModelPrice>> = MODEL_PRICES,
): AdminStatsResponse {
  const costOf = (rows: RawStats['models']) =>
    rows.reduce(
      (sum, row) =>
        sum + (estimateCostUsd(row.model, row.inputTokens, row.outputTokens, prices) ?? 0),
      0,
    );
  const feedbackOf = (rows: RawStats['feedback']) =>
    rows.reduce(
      (sum, row) => ({ total: sum.total + row.total, accepted: sum.accepted + row.accepted }),
      { total: 0, accepted: 0 },
    );

  const featureOrder = (feature: AiFeature) => AI_FEATURES.indexOf(feature);
  const features = [...raw.features]
    .sort((a, b) => featureOrder(a.feature) - featureOrder(b.feature))
    .map((row): FeatureStats => ({
      ...usage(
        row,
        costOf(raw.models.filter((m) => m.feature === row.feature)),
        feedbackOf(raw.feedback.filter((f) => f.feature === row.feature)),
      ),
      feature: row.feature,
    }));

  const daily: AdminStatsResponse['daily'] = [];
  for (let day = range.from; day <= range.to; day = addDays(day, 1)) {
    const rows = raw.daily.filter((d) => d.day === day);
    const total = rows.find((d) => d.feature === null);
    daily.push({
      day,
      requests: total?.requests ?? 0,
      users: total?.users ?? 0,
      byFeature: Object.fromEntries(
        rows.filter((d) => d.feature !== null).map((d) => [d.feature, d.requests]),
      ),
    });
  }

  const byModel = new Map<string, AdminStatsResponse['models'][number]>();
  for (const row of raw.models) {
    const current = byModel.get(row.model) ?? {
      model: row.model,
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: null,
    };
    current.requests += row.requests;
    current.inputTokens += row.inputTokens;
    current.outputTokens += row.outputTokens;
    byModel.set(row.model, current);
  }
  const models = [...byModel.values()]
    .map((m) => {
      const cost = estimateCostUsd(m.model, m.inputTokens, m.outputTokens, prices);
      return { ...m, estimatedCostUsd: cost === null ? null : usd(cost) };
    })
    .sort((a, b) => b.requests - a.requests);

  const skills = raw.features.find((f) => f.feature === 'skills');
  const hits = skills?.cacheHits ?? 0;
  const misses = skills?.success ?? 0;
  const totalCost = costOf(raw.models);

  return {
    range: { from: range.from, to: range.to, feature: range.feature, timeZone: STATS_TIME_ZONE },
    testData: { included: range.includeTest, requests: raw.testRequests },
    totals: usage(raw.totals, totalCost, feedbackOf(raw.feedback)),
    daily,
    features,
    errors: [...raw.errors]
      .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
      .map((e) => ({ ...e, share: rate(e.count, raw.totals.requests) })),
    models,
    skillsCache: { hits, misses, hitRate: rate(hits, hits + misses) },
    cost: {
      currency: 'USD',
      estimatedUsd: usd(totalCost),
      unpricedModels: models.filter((m) => m.estimatedCostUsd === null).map((m) => m.model),
      pricesCheckedAt: MODEL_PRICES_CHECKED_AT,
      note: 'Chi phí ước tính theo bảng giá trong config (config/model-prices.ts), giá có thể thay đổi. Số chính xác xem ở hóa đơn của provider.',
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Postgres

type Db = Database['db'];
type Row = Record<string, unknown>;

const num = (value: unknown) => (value === null || value === undefined ? 0 : Number(value));
const ms = (value: unknown) =>
  value === null || value === undefined ? null : Math.round(Number(value));

const USAGE_COLUMNS = sql`
  count(*) as requests,
  count(distinct user_id) as users,
  count(*) filter (where status = 'success') as success,
  count(*) filter (where status = 'cache_hit') as cache_hits,
  count(*) filter (where status = 'error') as errors,
  count(*) filter (where status = 'rate_limited') as rate_limited,
  count(*) filter (where status in ('success', 'error') and model is not null) as model_calls,
  count(*) filter (where fallback_from is not null) as fallbacks,
  coalesce(sum(input_tokens), 0) as input_tokens,
  coalesce(sum(output_tokens), 0) as output_tokens,
  percentile_cont(0.5) within group (order by latency_ms)
    filter (where status = 'success' and latency_ms is not null) as p50,
  percentile_cont(0.95) within group (order by latency_ms)
    filter (where status = 'success' and latency_ms is not null) as p95`;

const toCounts = (row: Row): UsageCounts => ({
  requests: num(row.requests),
  users: num(row.users),
  success: num(row.success),
  cacheHits: num(row.cache_hits),
  errors: num(row.errors),
  rateLimited: num(row.rate_limited),
  modelCalls: num(row.model_calls),
  fallbacks: num(row.fallbacks),
  inputTokens: num(row.input_tokens),
  outputTokens: num(row.output_tokens),
  latencyP50Ms: ms(row.p50),
  latencyP95Ms: ms(row.p95),
});

/** Truy vấn thống kê trên Postgres (6 câu lệnh chỉ đọc). */
export function createPgStatsStore(db: Db): StatsStore {
  const rows = async (query: SQL) => (await db.execute<Row>(query)).rows;

  return {
    async query(range) {
      const start = vnDayStart(range.from);
      const end = vnDayStart(addDays(range.to, 1));
      const inRange = sql`cv_ai_requests.created_at >= ${start} and cv_ai_requests.created_at < ${end}${
        range.feature ? sql` and cv_ai_requests.feature = ${range.feature}` : sql``
      }`;
      const where = () =>
        range.includeTest ? inRange : sql`${inRange} and not cv_ai_requests.is_test`;

      const [usageRows, dailyRows, errorRows, modelRows, feedbackRows, testRows] =
        await Promise.all([
          rows(sql`
          select feature, grouping(feature) as is_total, ${USAGE_COLUMNS}
          from cv_ai_requests where ${where()}
          group by grouping sets ((feature), ())`),
          rows(sql`
          select day, feature, grouping(feature) as is_total,
            count(*) as requests, count(distinct user_id) as users
          from (
            select to_char(created_at at time zone ${STATS_TIME_ZONE}, 'YYYY-MM-DD') as day,
              feature, user_id
            from cv_ai_requests where ${where()}
          ) as r
          group by grouping sets ((day, feature), (day))`),
          rows(sql`
          select coalesce(error_code, 'UNKNOWN') as code, count(*) as count
          from cv_ai_requests where ${where()} and status = 'error'
          group by 1`),
          rows(sql`
          select feature, model, count(*) as requests,
            coalesce(sum(input_tokens), 0) as input_tokens,
            coalesce(sum(output_tokens), 0) as output_tokens
          from cv_ai_requests where ${where()} and model is not null
          group by feature, model`),
          rows(sql`
          select r.feature, count(*) as total, count(*) filter (where f.accepted) as accepted
          from cv_ai_feedback f join cv_ai_requests r on r.id = f.request_id
          where f.created_at >= ${start} and f.created_at < ${end}${
            range.feature ? sql` and r.feature = ${range.feature}` : sql``
          }${range.includeTest ? sql`` : sql` and not r.is_test`}
          group by r.feature`),
          rows(sql`
          select count(*) as count from cv_ai_requests
          where ${inRange} and cv_ai_requests.is_test`),
        ]);

      const totalRow = usageRows.find((r) => num(r.is_total) === 1);
      return {
        totals: totalRow ? toCounts(totalRow) : EMPTY_COUNTS,
        features: usageRows
          .filter((r) => num(r.is_total) === 0)
          .map((r) => ({ ...toCounts(r), feature: r.feature as AiFeature })),
        daily: dailyRows.map((r) => ({
          day: String(r.day),
          feature: num(r.is_total) === 1 ? null : (r.feature as AiFeature),
          requests: num(r.requests),
          users: num(r.users),
        })),
        errors: errorRows.map((r) => ({ code: String(r.code), count: num(r.count) })),
        models: modelRows.map((r) => ({
          feature: r.feature as AiFeature,
          model: String(r.model),
          requests: num(r.requests),
          inputTokens: num(r.input_tokens),
          outputTokens: num(r.output_tokens),
        })),
        feedback: feedbackRows.map((r) => ({
          feature: r.feature as AiFeature,
          total: num(r.total),
          accepted: num(r.accepted),
        })),
        testRequests: num(testRows[0]?.count),
      };
    },
  };
}
