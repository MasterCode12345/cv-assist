import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { loadRootEnvFile } from '../../src/config/env.js';
import { createDatabase, type Database } from '../../src/db/client.js';

const MIGRATIONS = fileURLToPath(new URL('../../drizzle', import.meta.url));

/** Mở database test (DATABASE_URL_TEST) và chạy migration. */
export async function openTestDatabase(): Promise<Database> {
  loadRootEnvFile();
  const url = process.env.DATABASE_URL_TEST;
  if (!url) {
    throw new Error(
      'Thiếu DATABASE_URL_TEST. Chạy `cp .env.example .env` và `npm run db:up` ở gốc repo.',
    );
  }
  const database = createDatabase(url);
  await migrate(database.db, { migrationsFolder: MIGRATIONS });
  return database;
}

export async function resetTables(database: Database): Promise<void> {
  await database.db.execute(
    sql`truncate table cv_ai_feedback, cv_ai_requests, cv_ai_cache, cv_ai_usage_daily, cv_drafts`,
  );
}
