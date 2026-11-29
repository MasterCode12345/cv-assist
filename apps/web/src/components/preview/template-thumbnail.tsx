import type { Template } from '@cv-assist/cv-schema';
import { cn } from '@/lib/utils';

/** Hình minh họa nhỏ cho thẻ chọn mẫu CV (chỉ là khung, không phải dữ liệu thật). */
export function TemplateThumbnail({ template }: { template: Template }) {
  const line = (width: string, tone = 'bg-neutral-200') => (
    <span className={cn('block h-1.5 rounded-full', tone, width)} />
  );
  const block = (
    <span className="block space-y-1.5">
      {line('w-11/12')}
      {line('w-9/12')}
      {line('w-10/12')}
    </span>
  );

  return (
    <span
      aria-hidden
      className="block aspect-[210/297] w-full overflow-hidden rounded-md bg-white ring-1 ring-black/10"
    >
      {template === 'modern' && (
        <span className="grid h-full grid-cols-[34%_1fr]">
          <span className="space-y-2 bg-brand-soft p-2">
            <span className="mx-auto block size-6 rounded-full bg-brand/40" />
            {line('w-10/12', 'bg-brand/30')}
            {line('w-8/12', 'bg-brand/30')}
          </span>
          <span className="space-y-3 p-2">
            {line('w-8/12', 'bg-neutral-700')}
            {block}
            {block}
          </span>
        </span>
      )}
      {template === 'creative' && (
        <span className="block h-full">
          <span className="flex items-center gap-1.5 bg-brand p-2">
            <span className="block size-6 shrink-0 rounded-full bg-white/50" />
            {line('w-7/12', 'bg-white/80')}
          </span>
          <span className="grid grid-cols-[1fr_35%] gap-2 p-2">
            <span className="space-y-3">
              {block}
              {block}
            </span>
            <span className="space-y-1.5 border-l pl-1.5">
              {line('w-full', 'bg-brand/30')}
              {line('w-9/12', 'bg-brand/30')}
            </span>
          </span>
        </span>
      )}
      {template === 'professional' && (
        <span className="block space-y-3 p-2.5">
          <span className="flex items-start justify-between gap-2 border-b pb-2">
            <span className="block w-7/12 space-y-1">
              {line('w-full', 'bg-neutral-700')}
              {line('w-8/12', 'bg-brand/60')}
            </span>
            <span className="block size-6 rounded bg-neutral-200" />
          </span>
          {line('w-5/12', 'bg-brand')}
          {block}
          {line('w-5/12', 'bg-brand')}
          {block}
        </span>
      )}
      {template === 'ats' && (
        <span className="block space-y-3 p-2.5">
          <span className="mx-auto block w-7/12 space-y-1">
            {line('w-full', 'bg-neutral-800')}
            {line('w-10/12 mx-auto')}
          </span>
          {line('w-full', 'bg-neutral-800')}
          {block}
          {line('w-full', 'bg-neutral-800')}
          {block}
        </span>
      )}
    </span>
  );
}
