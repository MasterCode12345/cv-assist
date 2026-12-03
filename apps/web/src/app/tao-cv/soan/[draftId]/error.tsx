'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';

/** Lỗi khi mở trình soạn (ví dụ không kết nối được dịch vụ lưu bản nháp). */
export default function EditorError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Không mở được bản nháp</h1>
      <p className="text-muted-foreground">
        Có lỗi khi tải dữ liệu từ máy chủ. Vui lòng thử lại sau ít phút.
      </p>
      <div className="flex justify-center gap-2">
        <Button onClick={reset}>Thử lại</Button>
        <Button variant="outline" asChild>
          <Link href="/tao-cv">Về trang tạo CV</Link>
        </Button>
      </div>
    </main>
  );
}
