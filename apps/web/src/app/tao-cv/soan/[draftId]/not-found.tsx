import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function DraftNotFound() {
  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Không tìm thấy bản nháp</h1>
      <p className="text-muted-foreground">
        Bản nháp không tồn tại, đã bị xóa, hoặc được lưu trên trình duyệt khác.
      </p>
      <Button asChild>
        <Link href="/tao-cv">Tạo CV mới</Link>
      </Button>
    </main>
  );
}
