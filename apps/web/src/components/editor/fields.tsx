'use client';

import { LIMITS } from '@cv-assist/cv-schema';
import { useId, useRef, type ReactNode } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { PlaceholderMarks } from './placeholder-marks';

/** id của dòng gợi ý dưới ô `id`: ô nhập đặt `aria-describedby={hintId(id)}` khi có gợi ý. */
export const hintId = (id: string) => `${id}-hint`;

export function Field({
  label,
  name,
  htmlFor,
  hint,
  aside,
  className,
  children,
}: {
  label: string;
  /**
   * Đường dẫn của ô trong mục/phần tử chứa nó ("position", "location.address", "highlights"…),
   * ghi vào `data-field` để "Kiểm tra CV" và "Xuất PDF" nhảy tới đúng ô (xem jump-to-field.ts).
   */
  name?: string;
  htmlFor?: string;
  hint?: ReactNode;
  /** Nội dung bên phải nhãn: bộ đếm ký tự, nút AI (Phase 2)… */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const labelId = useId();
  return (
    <div
      className={cn('space-y-1.5', className)}
      data-field={name}
      // Không trỏ vào một ô nhập (ví dụ "Ảnh đại diện" gồm các nút): nhãn là tên của cả nhóm
      {...(htmlFor ? {} : { role: 'group', 'aria-labelledby': labelId })}
    >
      {/* flex-wrap: trên màn hẹp, nút AI và bộ đếm xuống dòng thay vì ép nhãn vỡ thành nhiều dòng. */}
      <div className="flex min-h-5 flex-wrap items-end justify-between gap-x-2 gap-y-1">
        <Label id={labelId} htmlFor={htmlFor}>
          {label}
        </Label>
        {aside && <div className="ml-auto">{aside}</div>}
      </div>
      {children}
      {hint && (
        <p id={htmlFor ? hintId(htmlFor) : undefined} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

function Counter({ value, max }: { value: number; max: number }) {
  return (
    <span
      className={cn(
        'text-xs tabular-nums',
        value > max * 0.9 ? 'text-amber-700' : 'text-muted-foreground',
      )}
    >
      {value}/{max}
    </span>
  );
}

export function TextField({
  label,
  name,
  value,
  onChange,
  maxLength,
  type = 'text',
  placeholder,
  hint,
  autoComplete,
  className,
}: {
  label: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  type?: 'text' | 'email' | 'tel' | 'url' | 'date';
  placeholder?: string;
  hint?: ReactNode;
  autoComplete?: string;
  className?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  return (
    <Field label={label} name={name} htmlFor={id} hint={hint} className={className}>
      <div className="relative">
        <Input
          ref={ref}
          id={id}
          aria-describedby={hint ? hintId(id) : undefined}
          type={type}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          autoComplete={autoComplete}
          onChange={(event) => onChange(event.target.value)}
        />
        <PlaceholderMarks value={value} target={ref} multiline={false} />
      </div>
    </Field>
  );
}

export function TextAreaField({
  label,
  name,
  value,
  onChange,
  maxLength,
  rows = 4,
  placeholder,
  hint,
  className,
  aside,
}: {
  label: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  rows?: number;
  placeholder?: string;
  hint?: ReactNode;
  className?: string;
  aside?: ReactNode;
}) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <Field
      label={label}
      name={name}
      htmlFor={id}
      hint={hint}
      className={className}
      aside={
        <span className="flex items-center gap-2">
          {aside}
          <Counter value={value.length} max={maxLength} />
        </span>
      }
    >
      <div className="relative">
        <Textarea
          ref={ref}
          id={id}
          aria-describedby={hint ? hintId(id) : undefined}
          rows={rows}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
        <PlaceholderMarks value={value} target={ref} multiline />
      </div>
    </Field>
  );
}

/**
 * Gạch đầu dòng: mỗi dòng của ô là một gạch. Dòng trống được giữ khi đang gõ
 * (để Enter xuống dòng được) và bị bỏ khi rời ô.
 */
export function HighlightsField({
  label,
  name,
  value,
  onChange,
  placeholder,
  className,
  aside,
}: {
  label: string;
  name?: string;
  value: readonly string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  className?: string;
  /** Nội dung thêm cạnh nhãn (ví dụ nút "Gợi ý bằng AI"). */
  aside?: ReactNode;
}) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const count = value.filter((line) => line.trim()).length;
  const text = value.join('\n');
  return (
    <Field
      label={label}
      name={name}
      htmlFor={id}
      className={className}
      hint={`Mỗi dòng là một gạch đầu dòng, tối đa ${LIMITS.highlightsPerItem} dòng, mỗi dòng ${LIMITS.highlight} ký tự.`}
      aside={
        <span className="flex items-center gap-2">
          {aside}
          <Counter value={count} max={LIMITS.highlightsPerItem} />
        </span>
      }
    >
      <div className="relative">
        <Textarea
          ref={ref}
          id={id}
          aria-describedby={hintId(id)}
          rows={Math.min(8, Math.max(3, value.length + 1))}
          value={text}
          placeholder={placeholder}
          onChange={(event) =>
            onChange(
              event.target.value
                .split('\n')
                .slice(0, LIMITS.highlightsPerItem)
                .map((line) => line.slice(0, LIMITS.highlight)),
            )
          }
          onBlur={() => onChange(value.map((line) => line.trim()).filter(Boolean))}
        />
        <PlaceholderMarks value={text} target={ref} multiline />
      </div>
    </Field>
  );
}

const NONE = 'none';
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

function yearOptions(): string[] {
  const latest = new Date().getFullYear() + 6;
  return Array.from({ length: latest - 1960 + 1 }, (_, i) => String(latest - i));
}

/** Chọn tháng/năm → PartialDate ("YYYY" hoặc "YYYY-MM"; '' nếu chưa chọn năm). */
export function MonthYearField({
  label,
  name,
  value,
  onChange,
  disabled = false,
  className,
}: {
  label: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  const [year = '', month = ''] = value.split('-');
  const set = (nextYear: string, nextMonth: string) =>
    onChange(nextYear ? (nextMonth ? `${nextYear}-${nextMonth}` : nextYear) : '');

  return (
    <Field label={label} name={name} htmlFor={`${id}-month`} className={className}>
      <div className="grid grid-cols-[1fr_1.2fr] gap-2">
        <Select
          value={month || NONE}
          onValueChange={(m) => set(year, m === NONE ? '' : m)}
          disabled={disabled || !year}
        >
          <SelectTrigger id={`${id}-month`} className="w-full" aria-label={`${label}: tháng`}>
            <SelectValue placeholder="Tháng" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Tháng</SelectItem>
            {MONTHS.map((m) => (
              <SelectItem key={m} value={m}>
                Tháng {Number(m)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={year || NONE}
          onValueChange={(y) => set(y === NONE ? '' : y, y === NONE ? '' : month)}
          disabled={disabled}
        >
          <SelectTrigger className="w-full" aria-label={`${label}: năm`}>
            <SelectValue placeholder="Năm" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Năm</SelectItem>
            {yearOptions().map((y) => (
              <SelectItem key={y} value={y}>
                {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </Field>
  );
}

export interface DateRangeValue {
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export function DateRangeFields({
  value,
  onChange,
  currentLabel,
}: {
  value: DateRangeValue;
  onChange: (patch: Partial<DateRangeValue>) => void;
  currentLabel: string;
}) {
  const checkboxId = useId();
  return (
    <div className="space-y-2 sm:col-span-2">
      <div className="grid gap-4 sm:grid-cols-2">
        <MonthYearField
          label="Từ"
          name="startDate"
          value={value.startDate}
          onChange={(startDate) => onChange({ startDate })}
        />
        <MonthYearField
          label="Đến"
          name="endDate"
          value={value.isCurrent ? '' : value.endDate}
          onChange={(endDate) => onChange({ endDate })}
          disabled={value.isCurrent}
        />
      </div>
      <div className="flex items-center gap-2">
        <Checkbox
          id={checkboxId}
          checked={value.isCurrent}
          onCheckedChange={(checked) =>
            onChange(checked === true ? { isCurrent: true, endDate: '' } : { isCurrent: false })
          }
        />
        <Label htmlFor={checkboxId} className="font-normal">
          {currentLabel}
        </Label>
      </div>
    </div>
  );
}
