import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadRootEnvFile } from '../../src/config/env.js';
import { createDatabase, type Database } from '../../src/db/client.js';
import { authHeaders, createTestApp, withServer } from '../helpers/app.js';

loadRootEnvFile();
const databaseUrl = process.env.DATABASE_URL_TEST;

describe('tích hợp: /health với Postgres thật', () => {
  let database: Database;

  beforeAll(() => {
    if (!databaseUrl) {
      throw new Error(
        'Thiếu DATABASE_URL_TEST. Chạy `cp .env.example .env` và `npm run db:up` ở gốc repo.',
      );
    }
    database = createDatabase(databaseUrl);
  });

  afterAll(async () => {
    await database?.close();
  });

  it('database chạy → /health trả db: ok', async () => {
    const app = createTestApp({ checkDb: () => database.ping() });
    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/health`, { headers: authHeaders() });
      expect(await res.json()).toEqual({ status: 'ok', db: 'ok' });
      expect(res.status).toBe(200);
    });
  });

  it('sai địa chỉ database → ping trả false trong thời gian giới hạn', async () => {
    const broken = createDatabase('postgres://nobody:wrong@127.0.0.1:1/none');
    const startedAt = Date.now();
    expect(await broken.ping(1000)).toBe(false);
    expect(Date.now() - startedAt).toBeLessThan(3000);
    await broken.close();
  });
});
