import { loadRootEnvFile, parseEnv } from '../config/env.js';
import { createDatabase } from '../db/client.js';
import { pruneDatabase } from '../services/prune.js';

/*
 * npm run db:prune [-- --dry-run]
 * Xóa log AI, feedback, bộ đếm lượt, bản nháp demo và cache đã quá hạn giữ (xem services/prune.ts).
 * Chỉ in số dòng, không in nội dung. Nên chạy mỗi ngày bằng cron (xem README).
 */

loadRootEnvFile();
let env;
try {
  env = parseEnv();
} catch (error) {
  console.error(`[db:prune] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

const dryRun = process.argv.includes('--dry-run');
const database = createDatabase(env.DATABASE_URL);
try {
  const result = await pruneDatabase(database.db, {
    logRetentionDays: env.CV_AI_LOG_RETENTION_DAYS,
    draftRetentionDays: env.CV_DRAFT_RETENTION_DAYS,
    cacheTtlDays: env.CV_AI_CACHE_TTL_DAYS,
    dryRun,
  });
  const verb = dryRun ? 'Sẽ xóa' : 'Đã xóa';
  const at = (date: Date) => date.toISOString();
  console.log(
    [
      `[db:prune] ${dryRun ? 'Chạy thử (--dry-run), chưa xóa gì.' : 'Xong.'}`,
      `  ${verb} ${result.requests} dòng cv_ai_requests và ${result.feedback} dòng cv_ai_feedback (trước ${at(result.cutoffs.logs)}, giữ ${env.CV_AI_LOG_RETENTION_DAYS} ngày)`,
      `  ${verb} ${result.usageDaily} dòng cv_ai_usage_daily (cùng hạn với log)`,
      `  ${verb} ${result.drafts} bản nháp cv_drafts (không sửa từ ${at(result.cutoffs.drafts)}, giữ ${env.CV_DRAFT_RETENTION_DAYS} ngày)`,
      `  ${verb} ${result.cache} dòng cv_ai_cache hết hạn (trước ${at(result.cutoffs.cache)}, CV_AI_CACHE_TTL_DAYS=${env.CV_AI_CACHE_TTL_DAYS})`,
    ].join('\n'),
  );
} catch (error) {
  // Chỉ in tên lỗi và mã (không in câu lệnh hay dữ liệu)
  const code = (error as { code?: string }).code;
  console.error(
    `[db:prune] Lỗi: ${error instanceof Error ? error.name : 'Error'}${code ? ` (${code})` : ''}`,
  );
  process.exitCode = 1;
} finally {
  await database.close();
}
