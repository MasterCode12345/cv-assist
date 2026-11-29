import { FileUpIcon, SparklesIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export const metadata: Metadata = { title: 'Tạo CV · cv-assist (bản demo)' };

export default function CreateCvPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
      <div className="mb-8 max-w-2xl space-y-2">
        <h1 className="text-2xl font-bold sm:text-3xl">Tạo CV của bạn</h1>
        <p className="text-muted-foreground">
          Chọn một cách để bắt đầu. Bạn luôn có thể chỉnh sửa mọi thông tin trong trình soạn CV.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="relative">
          <CardHeader>
            <span className="mb-2 grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground">
              <FileUpIcon className="size-5" />
            </span>
            <CardTitle className="flex items-center gap-2 text-lg">
              Up CV có sẵn <Badge variant="secondary">Sắp có</Badge>
            </CardTitle>
            <CardDescription>
              Tải lên file PDF, DOCX, TXT hoặc ảnh chụp CV. Hệ thống tự bóc tách thông tin để bạn
              xem lại và chỉnh sửa.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Hỗ trợ file tối đa 5 MB.
          </CardContent>
          <CardFooter>
            <Button variant="outline" disabled className="w-full sm:w-auto">
              Tải CV lên
            </Button>
          </CardFooter>
        </Card>

        <Card className="relative border-brand/40 ring-1 ring-brand/20">
          <CardHeader>
            <span className="mb-2 grid size-11 place-items-center rounded-xl bg-brand-soft text-brand">
              <SparklesIcon className="size-5" />
            </span>
            <CardTitle className="text-lg">AI hỗ trợ tạo CV</CardTitle>
            <CardDescription>
              Chọn mẫu CV, ngành nghề, chuyên môn và số năm kinh nghiệm. AI gợi ý nội dung, bạn chọn
              cái phù hợp để điền vào CV.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            4 mẫu: Hiện đại, Chuyên nghiệp, Sáng tạo, Tiêu chuẩn ATS.
          </CardContent>
          <CardFooter>
            <Button asChild className="w-full sm:w-auto">
              <Link href="/tao-cv/ai">Bắt đầu</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    </main>
  );
}
