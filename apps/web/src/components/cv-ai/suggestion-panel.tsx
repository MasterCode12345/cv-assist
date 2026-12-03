'use client';

import {
  AlertCircleIcon,
  CheckIcon,
  Loader2Icon,
  SparklesIcon,
  Undo2Icon,
  XIcon,
} from 'lucide-react';
import { splitPlaceholders } from '@cv-assist/cv-schema';
import { Fragment, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ProposalMeta, ProposalState } from './use-proposal';

/** Tô màu các placeholder [ ] để người dùng thấy chỗ cần tự điền. */
export function HighlightPlaceholders({ text }: { text: string }) {
  return (
    <>
      {splitPlaceholders(text).map((part, i) =>
        part.placeholder ? (
          <mark key={i} className="rounded bg-amber-100 px-0.5 text-amber-900">
            {part.text}
          </mark>
        ) : (
          <Fragment key={i}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

function FallbackNote({ meta }: { meta: ProposalMeta }) {
  if (!meta.fallbackFrom) return null;
  return (
    <span className="font-normal text-muted-foreground">
      · model dự phòng (model chính đang quá tải)
    </span>
  );
}

/**
 * Khung hiển thị đề xuất của AI ngay dưới ô nhập: đang tải, chữ hiện dần, lỗi kèm Thử lại,
 * đề xuất kèm Dùng / Bỏ, và thanh Hoàn tác sau khi đã Dùng.
 */
export function SuggestionPanel<T>({
  state,
  title,
  render,
  onUse,
  onDismiss,
  onCancel,
  onUndo,
  canUndo,
  onClose,
  footer,
}: {
  state: ProposalState<T>;
  title: string;
  render: (value: T) => ReactNode;
  onUse: () => void;
  onDismiss: () => void;
  onCancel: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onClose: () => void;
  footer?: ReactNode;
}) {
  if (state.status === 'idle') return null;

  if (state.status === 'applied') {
    return (
      <div
        data-ai-applied
        className="flex flex-wrap items-center gap-2 rounded-lg border border-brand/20 bg-brand-soft/50 px-3 py-1.5 text-sm"
      >
        <CheckIcon className="size-4 text-brand" />
        <span className="mr-auto text-brand-strong">Đã dùng gợi ý của AI.</span>
        {/* Luôn có nút Hoàn tác trên thanh (không chỉ trong toast). Người dùng đã sửa tiếp nội dung
            thì bấm sẽ được giải thích vì sao không hoàn tác (không xóa phần tự sửa). */}
        <Button
          size="sm"
          variant="ghost"
          onClick={onUndo}
          aria-disabled={!canUndo}
          className={cn(!canUndo && 'text-muted-foreground')}
          {...(canUndo
            ? {}
            : { title: 'Nội dung đã sửa sau khi dùng gợi ý nên không hoàn tác được' })}
        >
          <Undo2Icon /> Hoàn tác
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label="Đóng">
          <XIcon />
        </Button>
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"
      >
        <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
        <span className="mr-auto min-w-0 flex-1">{state.message}</span>
        <Button size="sm" variant="outline" onClick={state.retry}>
          Thử lại
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label="Đóng">
          <XIcon />
        </Button>
      </div>
    );
  }

  const busy = state.status === 'loading' || state.status === 'streaming';
  return (
    <div
      role="region"
      aria-label="Gợi ý của AI"
      aria-busy={busy}
      className="space-y-2 rounded-lg border border-brand/30 bg-brand-soft/60 p-3 text-sm"
    >
      <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-strong">
        <SparklesIcon className="size-3.5" />
        {title}
        {state.status === 'ready' && <FallbackNote meta={state.meta} />}
      </p>

      {state.status === 'loading' && (
        <p className="flex items-center gap-2 text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" /> {state.label}
        </p>
      )}
      {state.status === 'streaming' && (
        <p className="whitespace-pre-line text-foreground">
          <HighlightPlaceholders text={state.text} />
          <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-brand align-text-bottom" />
        </p>
      )}
      {state.status === 'ready' && <div className="text-foreground">{render(state.value)}</div>}

      <div className={cn('flex flex-wrap items-center gap-2', busy && 'pt-1')}>
        {state.status === 'ready' ? (
          <>
            <Button size="sm" onClick={onUse}>
              Dùng
            </Button>
            <Button size="sm" variant="ghost" onClick={onDismiss}>
              Bỏ
            </Button>
          </>
        ) : (
          <Button size="sm" variant="ghost" onClick={onCancel}>
            Dừng
          </Button>
        )}
        {footer}
      </div>
    </div>
  );
}
