import Link from 'next/link';

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b bg-white/90 backdrop-blur print:hidden">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
        <Link href="/tao-cv" className="flex items-center gap-2 font-semibold">
          <span
            aria-hidden
            className="grid size-8 place-items-center rounded-lg bg-brand text-sm font-bold text-brand-foreground"
          >
            CV
          </span>
          <span>cv-assist</span>
        </Link>
        <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand-strong">
          Bản demo
        </span>
        <span className="ml-auto hidden text-sm text-muted-foreground sm:block">
          Mô phỏng trình tạo CV để phát triển module AI
        </span>
      </div>
    </header>
  );
}
