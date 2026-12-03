'use client';

import { createEmptyCv, type Cv } from '@cv-assist/cv-schema';
import { FileUpIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CvAiProvider, useCvAi } from '@/components/cv-ai/ai-context';
import { ParseCvDialog } from '@/components/cv-ai/parse-cv-dialog';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { createDraft } from '@/lib/drafts-client';

/** Thẻ "Up CV có sẵn" trên /tao-cv: bóc tách CV → xem lại → tạo bản nháp và mở trình soạn. */
export function UploadCvCard() {
  return (
    <CvAiProvider>
      <UploadCvCardInner />
    </CvAiProvider>
  );
}

function UploadCvCardInner() {
  const router = useRouter();
  const { enabled } = useCvAi();
  const [open, setOpen] = useState(false);
  const empty = useMemo(() => createEmptyCv(), []);

  async function createFromParsed(cv: Cv) {
    try {
      const draft = await createDraft(cv);
      setOpen(false);
      toast.success('Đã tạo CV từ file bạn tải lên. Hãy kiểm tra lại từng mục.');
      router.push(`/tao-cv/soan/${draft.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không tạo được bản nháp.');
    }
  }

  return (
    <Card className="relative">
      <CardHeader>
        <span className="mb-2 grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground">
          <FileUpIcon className="size-5" />
        </span>
        <CardTitle className="text-lg">Up CV có sẵn</CardTitle>
        <CardDescription>
          Tải lên file PDF, DOCX, TXT hoặc ảnh chụp CV. AI bóc tách thông tin để bạn xem lại và
          chỉnh sửa.
        </CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        {enabled === false
          ? 'Tính năng AI đang tạm tắt nên chưa tải CV lên được.'
          : 'Hỗ trợ file tối đa 5 MB. Bạn xem lại từng mục trước khi dùng.'}
      </CardContent>
      <CardFooter>
        <Button
          variant="outline"
          className="w-full sm:w-auto"
          disabled={enabled !== true}
          onClick={() => setOpen(true)}
        >
          Tải CV lên
        </Button>
      </CardFooter>
      <ParseCvDialog
        open={open}
        onOpenChange={setOpen}
        current={empty}
        applyLabel="Tạo CV từ dữ liệu này"
        onApply={createFromParsed}
      />
    </Card>
  );
}
