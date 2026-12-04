import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorHandler, stackWithoutMessage } from '../../src/middleware/error-handler.js';
import { createMemoryLogger, withServer } from '../helpers/app.js';

// Giống lỗi query của drizzle: message chứa cả tham số, tức nội dung CV (dữ liệu giả)
const SECRET = 'Nguyễn Minh Anh, minhanh.nguyen@example.com, +84912000111';
const queryError = () =>
  Object.assign(new Error(`Failed query: insert into "cv_drafts" ...\nparams: ${SECRET}`), {
    name: 'DrizzleQueryError',
  });

function appWith(printUnexpectedStack: boolean) {
  const { logger, lines } = createMemoryLogger();
  const app = express();
  app.get('/boom', () => {
    throw queryError();
  });
  app.get('/stream', (_req, res, next) => {
    res.writeHead(200, { 'content-type': 'application/x-ndjson' });
    res.write('{"type":"delta","text":"Xin chào"}\n');
    next(queryError());
  });
  app.use(errorHandler({ logger, printUnexpectedStack }));
  return { app, lines };
}

describe('error handler: không in dữ liệu người dùng', () => {
  afterEach(() => vi.restoreAllMocks());

  it('stackWithoutMessage chỉ giữ tên lỗi và các dòng "at …"', () => {
    const stack = stackWithoutMessage(queryError());
    expect(stack.startsWith('DrizzleQueryError\n')).toBe(true);
    expect(stack).toMatch(/\n\s+at /u);
    expect(stack).not.toContain('minhanh');
    expect(stack).not.toContain('Failed query');
  });

  it('lỗi không lường trước (dev): stderr chỉ có stack không kèm message; response 500 chung', async () => {
    const printed = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { app, lines } = appWith(true);
    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/boom`);
      expect(res.status).toBe(500);
      expect(JSON.stringify(await res.json())).not.toContain('minhanh');
    });
    expect(printed).toHaveBeenCalledTimes(1);
    expect(String(printed.mock.calls[0]![0])).not.toContain('minhanh');
    expect(lines.join('\n')).not.toContain('minhanh');
    expect(lines.join('\n')).toContain('"errorName":"DrizzleQueryError"');
  });

  it('lỗi sau khi đã gửi header (đang stream): chỉ log meta, đóng kết nối, không in object lỗi', async () => {
    const printed = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { app, lines } = appWith(true);
    await withServer(app, async (baseUrl) => {
      // Kết nối bị đóng giữa chừng: client thấy stream bị cắt (hoặc lỗi socket), không thấy lỗi
      const body = await fetch(`${baseUrl}/stream`)
        .then((res) => res.text())
        .catch(() => 'socket closed');
      expect(body).not.toContain('minhanh');
    });
    expect(printed).not.toHaveBeenCalled();
    const log = lines.join('\n');
    expect(log).toContain('request_failed_after_headers');
    expect(log).not.toContain('minhanh');
  });
});
