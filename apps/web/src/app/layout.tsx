import type { Metadata } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import { SiteHeader } from '@/components/site-header';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import './globals.css';

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Tạo CV · cv-assist (bản demo)',
  description:
    'Bản demo mô phỏng trình tạo CV, dùng để phát triển và kiểm thử module AI cv-assist.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={cn('font-sans', beVietnamPro.variable)}>
      <body className="min-h-dvh">
        <TooltipProvider delayDuration={200}>
          <SiteHeader />
          {children}
          {/* Toast ở mép dưới: ở mép trên nó đè lên thanh công cụ của trình soạn (⋯, Lưu bản nháp,
              Xuất PDF), và khi chuột nằm trên toast thì toast dừng đếm giờ, che nút lâu hơn */}
          <Toaster richColors position="bottom-center" />
        </TooltipProvider>
      </body>
    </html>
  );
}
