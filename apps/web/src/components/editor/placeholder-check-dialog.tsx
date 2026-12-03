'use client';

import { describeFieldPath, splitPlaceholders, type PlaceholderHit } from '@cv-assist/cv-schema';
import { ChevronRightIcon, FileDownIcon } from 'lucide-react';
import { Fragment, useRef } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/**
 * Trước khi xuất PDF: CV còn placeholder [ ] thì liệt kê từng chỗ; bấm một chỗ để tới đúng tab và
 * ô đó (chọn sẵn placeholder để gõ đè). Vẫn cho xuất PDF nếu người dùng muốn.
 */
export function PlaceholderCheckDialog({
  hits,
  onOpenChange,
  onJump,
  onExport,
}: {
  /** null = đóng. */
  hits: PlaceholderHit[] | null;
  onOpenChange: (open: boolean) => void;
  /** Gọi SAU khi hộp thoại đã đóng hẳn (để focus không bị trả về nút "Xuất PDF"). */
  onJump: (hit: PlaceholderHit) => void;
  onExport: () => void;
}) {
  const pending = useRef<{ type: 'jump'; hit: PlaceholderHit } | { type: 'export' } | null>(null);

  function finish(action: NonNullable<typeof pending.current>) {
    pending.current = action;
    onOpenChange(false);
  }

  return (
    <Dialog open={hits !== null} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden sm:max-w-lg"
        data-placeholder-check
        onCloseAutoFocus={(event) => {
          const action = pending.current;
          pending.current = null;
          if (!action) return;
          event.preventDefault();
          // Chờ hộp thoại rời khỏi trang rồi mới in / chuyển ô
          setTimeout(() => (action.type === 'export' ? onExport() : onJump(action.hit)), 0);
        }}
      >
        <DialogHeader>
          <DialogTitle>CV còn {hits?.length ?? 0} chỗ cần điền</DialogTitle>
          <DialogDescription>
            Phần trong ngoặc vuông [ ] là chỗ AI để lại cho bạn tự điền (số liệu, tên công ty…). Bấm
            vào từng chỗ để sửa, hoặc vẫn xuất PDF nếu bạn muốn.
          </DialogDescription>
        </DialogHeader>
        <ol className="-mx-4 min-h-0 space-y-1.5 overflow-y-auto px-4">
          {(hits ?? []).map((hit, index) => (
            <li key={`${hit.field}-${index}`}>
              <button
                type="button"
                data-placeholder-hit={hit.field}
                onClick={() => finish({ type: 'jump', hit })}
                className="flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium text-muted-foreground">
                    {describeFieldPath(hit.field)}
                  </span>
                  <span className="block break-words">
                    {splitPlaceholders(hit.context).map((part, i) =>
                      part.placeholder ? (
                        <mark key={i} className="rounded bg-amber-200 px-0.5 text-amber-950">
                          {part.text}
                        </mark>
                      ) : (
                        <Fragment key={i}>{part.text}</Fragment>
                      ),
                    )}
                  </span>
                </span>
                <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ol>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Quay lại sửa
          </Button>
          <Button onClick={() => finish({ type: 'export' })}>
            <FileDownIcon /> Vẫn xuất PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
