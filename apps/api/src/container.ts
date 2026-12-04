import { createAiGateway, type AiGateway } from './ai/gateway.js';
import { createModelRegistry } from './ai/providers.js';
import type { Env } from './config/env.js';
import { createDatabase, type Database } from './db/client.js';
import type { Logger } from './lib/logger.js';
import { createPgStores } from './services/pg-stores.js';
import { createPgStatsStore, type StatsStore } from './services/stats.js';
import type { Stores } from './services/stores.js';

export interface Container {
  database: Database;
  stores: Stores;
  stats: StatsStore;
  ai: AiGateway | null;
}

/** Dựng các phụ thuộc thật từ env (dùng cho server và các script). */
export function createContainer(env: Env, logger: Logger): Container {
  const database = createDatabase(env.DATABASE_URL, logger);
  return {
    database,
    stores: createPgStores(database.db),
    stats: createPgStatsStore(database.db),
    ai: env.CV_AI_ENABLED ? createAiGateway(createModelRegistry(env), { logger }) : null,
  };
}
