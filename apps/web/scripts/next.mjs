// Chạy `next dev` / `next start` với cổng lấy từ WEB_PORT trong .env ở gốc repo.
// (Next.js không đọc được cổng từ .env vì server khởi động trước khi nạp env.)
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const rootEnv = fileURLToPath(new URL('../../../.env', import.meta.url));
const inheritedNodeEnv = process.env.NODE_ENV;
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
// NODE_ENV trong .env là của api. Next tự đặt: development khi `next dev`, production khi
// `next build` / `next start` (đặt development cho `next start` sẽ chạy React ở chế độ dev).
if (inheritedNodeEnv === undefined) delete process.env.NODE_ENV;

const [command = 'dev', ...rest] = process.argv.slice(2);
const port = process.env.WEB_PORT || '3001';

const child = spawn('next', [command, '-p', port, ...rest], { stdio: 'inherit' });
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 0);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}
