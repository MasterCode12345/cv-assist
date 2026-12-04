'use client';

import { PlusIcon, XIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field, hintId } from './fields';

/** Nhập danh sách ngắn dạng chip: gõ rồi nhấn Enter hoặc dấu phẩy để thêm. */
export function ChipInput({
  label,
  name,
  values,
  onAdd,
  onRemove,
  max,
  maxLength,
  placeholder,
  hint,
  className,
}: {
  label: string;
  name?: string;
  values: readonly string[];
  onAdd: (value: string) => void;
  onRemove: (index: number) => void;
  max: number;
  maxLength: number;
  placeholder?: string;
  hint?: string;
  className?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  function commit() {
    const value = draft.trim().replace(/,$/, '').trim();
    if (!value) return;
    if (values.some((v) => v.toLocaleLowerCase('vi') === value.toLocaleLowerCase('vi'))) {
      setError(`"${value}" đã có trong danh sách.`);
      return;
    }
    if (values.length >= max) {
      setError(`Tối đa ${max} mục.`);
      return;
    }
    onAdd(value);
    setDraft('');
    setError('');
  }

  return (
    <Field label={label} name={name} htmlFor={id} hint={error || hint} className={className}>
      <div className="flex gap-2">
        <Input
          id={id}
          aria-describedby={error || hint ? hintId(id) : undefined}
          value={draft}
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(event) => {
            setDraft(event.target.value);
            setError('');
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ',') {
              event.preventDefault();
              commit();
            }
          }}
        />
        <Button type="button" variant="outline" onClick={commit} disabled={!draft.trim()}>
          <PlusIcon /> Thêm
        </Button>
      </div>
      {values.length > 0 && (
        <ul className="flex flex-wrap gap-2 pt-1">
          {values.map((value, index) => (
            <li
              key={`${value}-${index}`}
              className="flex items-center gap-1 rounded-full border bg-secondary py-0.5 pr-1 pl-3 text-sm"
            >
              {value}
              <button
                type="button"
                onClick={() => onRemove(index)}
                className="grid size-5 place-items-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground"
                aria-label={`Xóa ${value}`}
              >
                <XIcon className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Field>
  );
}
