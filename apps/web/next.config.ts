import type { NextConfig } from 'next';

/**
 * CSP cơ bản cho trang quản trị /admin/* (theo mục "Without Nonces" trong hướng dẫn CSP của Next.js):
 * chỉ tải tài nguyên từ chính site, không cho nhúng trang vào iframe, form chỉ gửi về chính site.
 * 'unsafe-inline' cần cho script khởi tạo của Next.js khi không dùng nonce; 'unsafe-eval' chỉ khi
 * phát triển (React dùng eval để dựng lại stack lỗi). Không có upgrade-insecure-requests vì bản demo
 * chạy http://localhost; khi chạy thật sau HTTPS, đặt HSTS ở proxy.
 */
export function adminContentSecurityPolicy(isDev: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function adminSecurityHeaders(isDev: boolean): Array<{ key: string; value: string }> {
  return [
    { key: 'Content-Security-Policy', value: adminContentSecurityPolicy(isDev) },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'no-referrer' },
  ];
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/admin/:path*',
        headers: adminSecurityHeaders(process.env.NODE_ENV === 'development'),
      },
    ];
  },
};

export default nextConfig;
