// Chạy `next dev` / `next start` với cổng lấy từ WEB_PORT trong .env ở gốc repo.
// (Next.js không đọc được cổng từ .env vì server khởi động trước khi nạp env.)
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const rootEnv = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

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
