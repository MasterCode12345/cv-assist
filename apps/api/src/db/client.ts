import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import type { Logger } from '../lib/logger.js';
import * as schema from './schema.js';

export interface Database {
  db: ReturnType<typeof drizzle<typeof schema>>;
  /** SELECT 1, có giới hạn thời gian; true nếu database phản hồi. */
  ping(timeoutMs?: number): Promise<boolean>;
  close(): Promise<void>;
}

export function createDatabase(databaseUrl: string, logger?: Logger): Database {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 10 });
  // Lỗi của client nhàn rỗi không được làm sập process; chỉ log tên lỗi
  pool.on('error', (error) => logger?.error('db_pool_error', { errorName: error.name }));
  const db = drizzle({ client: pool, schema });

  return {
    db,
    async ping(timeoutMs = 2000) {
      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), timeoutMs);
      });
      const query = db
        .execute(sql`select 1`)
        .then(() => true)
        .catch(() => false);
      try {
        return await Promise.race([query, timeout]);
      } finally {
        clearTimeout(timer);
      }
    },
    close: () => pool.end(),
  };
}
