import type { Metadata } from 'next';
import { OrientationForm } from '@/components/create/orientation-form';

export const metadata: Metadata = { title: 'AI hỗ trợ tạo CV · cv-assist (bản demo)' };

export default function AiCreatePage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
      <div className="mb-8 max-w-2xl space-y-2">
        <h1 className="text-2xl font-bold sm:text-3xl">AI hỗ trợ tạo CV</h1>
        <p className="text-muted-foreground">
          Chọn mẫu CV và định hướng nghề nghiệp. Thông tin này giúp AI gợi ý nội dung phù hợp hơn.
        </p>
      </div>
      <OrientationForm />
    </main>
  );
}
