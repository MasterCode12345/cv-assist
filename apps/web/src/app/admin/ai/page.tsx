import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { LockKeyholeIcon } from 'lucide-react';
import { AiStatsDashboard } from '@/components/admin/ai-stats';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ADMIN_COOKIE, adminConfig, fetchAdminStats, verifyAdminSession } from '@/lib/server/admin';
import { adminLoginLimiter } from '@/lib/server/login-limit';

export const metadata: Metadata = {
  title: 'Thống kê AI · cv-assist (bản demo)',
  robots: { index: false, follow: false },
};

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? '';

/**
 * /admin/ai: thống kê sử dụng module AI (chỉ số liệu meta). Hỏi mật khẩu (ADMIN_PASSWORD) trước;
 * số liệu lấy từ apps/api ở phía server bằng CV_ADMIN_KEY. Bộ lọc là form GET
 * (?from=&to=&feature=&includeTest=true); mặc định không gồm dữ liệu thử nghiệm.
 */
export default async function AdminAiPage({ searchParams }: PageProps<'/admin/ai'>) {
  const config = adminConfig();
  if (!config) return <AdminDisabled />;

  const query = await searchParams;
  const session = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!verifyAdminSession(session, config)) {
    const lockedMs = adminLoginLimiter.blockedFor();
    const error =
      lockedMs > 0
        ? `Nhập sai quá nhiều lần. Thử lại sau ${Math.ceil(lockedMs / 60_000)} phút.`
        : first(query.loi) === '1'
          ? 'Mật khẩu không đúng.'
          : null;
    return <AdminLogin error={error} />;
  }

  const filters = {
    from: first(query.from),
    to: first(query.to),
    feature: first(query.feature),
    includeTest: first(query.includeTest) === 'true',
  };
  const result = await fetchAdminStats(config, filters);
  return <AiStatsDashboard filters={filters} result={result} />;
}

function AdminLogin({ error }: { error: string | null }) {
  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <form
        method="post"
        action="/admin/ai/dang-nhap"
        className="space-y-4 rounded-xl border bg-card p-6"
        data-admin-login
      >
        <div className="space-y-1">
          <span className="mb-3 grid size-10 place-items-center rounded-xl bg-brand-soft text-brand">
            <LockKeyholeIcon className="size-5" />
          </span>
          <h1 className="text-lg font-semibold">Thống kê AI</h1>
          <p className="text-sm text-muted-foreground">
            Trang dành cho quản trị. Nhập mật khẩu để xem.
          </p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="admin-password" className="text-sm font-medium">
            Mật khẩu
          </label>
          <Input
            id="admin-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            autoFocus
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'admin-password-error' : undefined}
          />
          {error && (
            <p id="admin-password-error" role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <Button type="submit" className="w-full">
          Vào trang thống kê
        </Button>
      </form>
    </main>
  );
}

function AdminDisabled() {
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <div className="space-y-2 rounded-xl border bg-card p-6" data-admin-disabled>
        <h1 className="text-lg font-semibold">Trang thống kê chưa bật</h1>
        <p className="text-sm text-muted-foreground">
          Đặt <code>CV_ADMIN_KEY</code> (giống nhau cho apps/api và web) và{' '}
          <code>ADMIN_PASSWORD</code> (ít nhất 8 ký tự) trong <code>.env</code> ở gốc repo, rồi khởi
          động lại <code>npm run dev</code>. Xem README, mục “Trang thống kê”.
        </p>
      </div>
    </main>
  );
}
