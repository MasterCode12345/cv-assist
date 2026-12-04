'use client';

import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/*
 * Khung xem lại theo mục, dùng chung cho màn bóc tách CV (Ghi đè / Gộp / Bỏ qua) và màn dịch toàn bộ
 * CV (Dùng / Bỏ): tiêu đề mục + nhóm nút chọn, nội dung, chú thích cuối.
 */

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
  title?: string;
}

/** Nhóm nút chọn một (radio ẩn, nhãn dạng nút bấm). */
export function ChoiceToggle<T extends string>({
  name,
  label,
  options,
  value,
  onChange,
}: {
  /** Thuộc tính name của các ô radio (test e2e chọn theo name). */
  name: string;
  /** aria-label của nhóm. */
  label: string;
  options: ReadonlyArray<ChoiceOption<T>>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex shrink-0 rounded-lg border bg-background p-0.5"
    >
      {options.map((option) => (
        <label
          key={option.value}
          title={option.title}
          className={cn(
            'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors select-none has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring/50',
            option.disabled && 'cursor-not-allowed opacity-50',
          )}
        >
          <input
            type="radio"
            className="sr-only"
            name={name}
            value={option.value}
            checked={value === option.value}
            disabled={option.disabled}
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}

/** Một mục trong màn xem lại. `dimmed`: mục đang bị bỏ qua (nền xám, nội dung mờ). */
export function ReviewSection({
  title,
  dimmed = false,
  actions,
  footer,
  children,
  className,
  bodyClassName,
  ...attributes
}: {
  title: ReactNode;
  dimmed?: boolean;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  bodyClassName?: string;
} & Omit<HTMLAttributes<HTMLElement>, 'title'> & { [key: `data-${string}`]: string }) {
  return (
    <section
      className={cn('rounded-lg border', dimmed && 'bg-muted/30', className)}
      {...attributes}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
        <h3 className="font-medium">{title}</h3>
        {actions}
      </header>
      <div className={cn('p-3', dimmed && 'opacity-60', bodyClassName)}>{children}</div>
      {footer}
    </section>
  );
}
