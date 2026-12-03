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
}
