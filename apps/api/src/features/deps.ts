import type { AiGateway } from '../ai/gateway.js';
import type { Logger } from '../lib/logger.js';
import type { QuotaService } from '../services/quota.js';
import type { Stores } from '../services/stores.js';

/** Phụ thuộc chung của các route /api/cv-ai và /api/cv-drafts. */
export interface FeatureDeps {
  stores: Stores;
  logger: Logger;
  /** null khi CV_AI_ENABLED=false: mọi endpoint AI trả 503 AI_DISABLED. */
  ai: AiGateway | null;
  quota: QuotaService;
  quotaLimit: number;
  cacheTtlDays: number;
  /** /parse: số trang PDF tối đa (CV_AI_PARSE_MAX_PAGES). */
  parseMaxPages: number;
  /** Đang dùng key miễn phí (CV_AI_FREE_TIER): giao diện cảnh báo không tải CV thật. */
  freeTier: boolean;
  /** CV_AI_PROVIDER=mock: mọi request được đánh dấu là dữ liệu thử nghiệm (cột is_test). */
  mockProvider: boolean;
}
