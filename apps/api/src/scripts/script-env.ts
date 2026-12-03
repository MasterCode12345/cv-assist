import { PROVIDER_KEY_ENV, loadRootEnvFile, parseEnv, type Env } from '../config/env.js';

/**
 * Nạp và kiểm tra env cho các script gọi model thật. Thiếu key thì in hướng dẫn rồi thoát;
 * KHÔNG bao giờ in giá trị key.
 */
export function loadScriptEnv(scriptName: string): Env {
  loadRootEnvFile();
  const provider = process.env.CV_AI_PROVIDER || 'google';
  const keyName = PROVIDER_KEY_ENV[provider as keyof typeof PROVIDER_KEY_ENV];
  if (keyName && !process.env[keyName]) {
    console.error(
      [
        `[${scriptName}] Chưa có API key: điền ${keyName} vào file .env ở gốc repo.`,
        '  - Key Gemini phải thuộc Google Cloud project có bật thanh toán.',
        '  - Khi chưa có key trả phí: chỉ test bằng CV giả (script này chỉ dùng dữ liệu giả).',
        '  - Nhớ đặt ngân sách và cảnh báo chi phí trong Google Cloud Billing.',
      ].join('\n'),
    );
    process.exit(1);
  }
  try {
    const env = parseEnv();
    if (!env.CV_AI_ENABLED) {
      console.error(`[${scriptName}] CV_AI_ENABLED=false trong .env: đặt thành true để chạy.`);
      process.exit(1);
    }
    return env;
  } catch (error) {
    console.error(`[${scriptName}] ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
