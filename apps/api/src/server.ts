import { createApp } from './app.js';
import { loadRootEnvFile, parseEnv, type Env } from './config/env.js';
import { createContainer } from './container.js';
import { createLogger } from './lib/logger.js';

function loadEnvOrExit(): Env {
  loadRootEnvFile();
  try {
    return parseEnv();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

const env = loadEnvOrExit();
const logger = createLogger();
const { database, stores, stats, ai } = createContainer(env, logger);
const app = createApp({ env, logger, stores, stats, ai, checkDb: () => database.ping() });

const server = app.listen(env.API_PORT, () => {
  logger.info('server_started', {
    port: env.API_PORT,
    status: ai ? 'ai_enabled' : 'ai_disabled',
    ...(ai ? { provider: env.CV_AI_PROVIDER } : {}),
  });
});

server.on('error', (error: NodeJS.ErrnoException) => {
  logger.error('server_error', { errorName: error.code ?? error.name, port: env.API_PORT });
  process.exit(1);
});

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close(() => {
    void database.close().finally(() => process.exit(0));
  });
  // Không đợi quá 10 giây
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
