import { describe, expect, it, vi } from 'vitest';
import nextConfig, { adminContentSecurityPolicy } from '../next.config';

const directives = (csp: string) =>
  Object.fromEntries(
    csp.split(';').map((part) => {
      const [name, ...values] = part.trim().split(/\s+/);
      return [name, values.join(' ')];
    }),
  );

describe('header bảo mật của /admin/*', () => {
  it('CSP cơ bản: chỉ tài nguyên của site, không nhúng iframe, không plugin', () => {
    const csp = directives(adminContentSecurityPolicy(false));
    expect(csp).toEqual({
      'default-src': "'self'",
      'script-src': "'self' 'unsafe-inline'",
      'style-src': "'self' 'unsafe-inline'",
      'img-src': "'self' blob: data:",
      'font-src': "'self'",
      'object-src': "'none'",
      'base-uri': "'self'",
      'form-action': "'self'",
      'frame-ancestors': "'none'",
    });
  });

  it("'unsafe-eval' chỉ khi phát triển", () => {
    expect(adminContentSecurityPolicy(true)).toContain(
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    );
    expect(adminContentSecurityPolicy(false)).not.toContain('unsafe-eval');
  });

  it('next.config gắn header cho /admin/:path*, bản chạy thật không có unsafe-eval', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    try {
      const rules = await nextConfig.headers!();
      expect(rules).toHaveLength(1);
      const [rule] = rules;
      expect(rule!.source).toBe('/admin/:path*');
      const headers = Object.fromEntries(rule!.headers.map((h) => [h.key, h.value]));
      expect(headers['Content-Security-Policy']).toBe(adminContentSecurityPolicy(false));
      expect(headers).toMatchObject({
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
