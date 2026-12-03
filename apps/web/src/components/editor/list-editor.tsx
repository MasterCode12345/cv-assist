'use client';

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

/** Khung chung cho các mục dạng danh sách: thêm, xóa, đổi thứ tự. */
export function ListEditor<T extends { id: string }>({
  section,
  items,
  onChange,
  create,
  max,
  addLabel,
  emptyText,
  itemTitle,
  renderItem,
}: {
  /** Khóa của mục trong CV ("work", "education"…): ghi vào data-list-section để nhảy tới ô. */
  section: string;
  items: readonly T[];
  onChange: (items: T[]) => void;
  create: () => T;
  max: number;
  addLabel: string;
  emptyText: string;
  itemTitle: (item: T, index: number) => string;
  renderItem: (item: T, update: (patch: Partial<T>) => void) => ReactNode;
}) {
  const update = (id: string, patch: Partial<T>) =>
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const remove = (id: string) => onChange(items.filter((item) => item.id !== id));
  const move = (index: number, offset: -1 | 1) => {
    const target = index + offset;
    const current = items[index];
    const other = items[target];
    if (!current || !other) return;
    const next = [...items];
    next[index] = other;
    next[target] = current;
    onChange(next);
  };

  return (
    <div className="space-y-4" data-list-section={section}>
      {items.length === 0 && (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          {emptyText}
        </p>
      )}

      {items.map((item, index) => {
        const title = itemTitle(item, index);
        return (
          <div
            key={item.id}
            data-list-item={index}
            className="space-y-4 rounded-xl border bg-card p-4"
          >
            <div className="flex items-center gap-2">
              <p className="mr-auto min-w-0 truncate text-sm font-semibold">{title}</p>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => move(index, -1)}
                disabled={index === 0}
                aria-label={`Đưa "${title}" lên trên`}
                title="Đưa lên trên"
              >
                <ArrowUpIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => move(index, 1)}
                disabled={index === items.length - 1}
                aria-label={`Đưa "${title}" xuống dưới`}
                title="Đưa xuống dưới"
              >
                <ArrowDownIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => remove(item.id)}
                aria-label={`Xóa "${title}"`}
                title="Xóa"
                className="text-destructive hover:text-destructive"
              >
                <Trash2Icon />
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {renderItem(item, (patch) => update(item.id, patch))}
            </div>
          </div>
        );
      })}

      <Button
        variant="outline"
        onClick={() => onChange([...items, create()])}
        disabled={items.length >= max}
      >
        <PlusIcon /> {addLabel}
      </Button>
      {items.length >= max && (
        <p className="text-xs text-muted-foreground">Đã đạt tối đa {max} mục.</p>
      )}
    </div>
  );
}
