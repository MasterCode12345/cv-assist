'use client';

import {
  LIMITS,
  SKILL_CATEGORIES,
  SKILL_CATEGORY_LABELS,
  createListItem,
  type Interest,
  type Skill,
  type SkillCategory,
} from '@cv-assist/cv-schema';
import { PlusIcon, XIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ChipInput } from '../chip-input';
import { Field } from '../fields';

const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase('vi') === b.trim().toLocaleLowerCase('vi');

export function SkillsForm({
  items,
  onChange,
}: {
  items: readonly Skill[];
  onChange: (items: Skill[]) => void;
}) {
  const nameId = useId();
  const categoryId = useId();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<SkillCategory>('professional');
  const [error, setError] = useState('');

  function add() {
    const value = name.trim();
    if (!value) return;
    if (items.some((s) => sameName(s.name, value))) {
      setError(`Kỹ năng "${value}" đã có trong CV.`);
      return;
    }
    if (items.length >= LIMITS.items.skills) {
      setError(`Tối đa ${LIMITS.items.skills} kỹ năng.`);
      return;
    }
    onChange([...items, createListItem('skills', { name: value, category })]);
    setName('');
    setError('');
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end">
        <Field label="Tên kỹ năng" htmlFor={nameId} hint={error || undefined}>
          <Input
            id={nameId}
            value={name}
            maxLength={LIMITS.skillName}
            placeholder="Ví dụ: Excel nâng cao"
            onChange={(event) => {
              setName(event.target.value);
              setError('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                add();
              }
            }}
          />
        </Field>
        <Field label="Nhóm" htmlFor={categoryId}>
          <Select value={category} onValueChange={(value) => setCategory(value as SkillCategory)}>
            <SelectTrigger id={categoryId} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SKILL_CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {SKILL_CATEGORY_LABELS.vi[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Button onClick={add} disabled={!name.trim()} className={error ? 'sm:mb-5' : undefined}>
          <PlusIcon /> Thêm
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          Chưa có kỹ năng nào.
        </p>
      ) : (
        <div className="space-y-4">
          {SKILL_CATEGORIES.map((c) => {
            const group = items.filter((s) => s.category === c);
            if (group.length === 0) return null;
            return (
              <div key={c} className="space-y-2">
                <p className="text-sm font-medium">{SKILL_CATEGORY_LABELS.vi[c]}</p>
                <ul className="flex flex-wrap gap-2">
                  {group.map((skill) => (
                    <li
                      key={skill.id}
                      className="flex items-center gap-1 rounded-full border bg-secondary py-0.5 pr-1 pl-3 text-sm"
                    >
                      {skill.name}
                      <button
                        type="button"
                        onClick={() => onChange(items.filter((s) => s.id !== skill.id))}
                        className="grid size-5 place-items-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground"
                        aria-label={`Xóa kỹ năng ${skill.name}`}
                      >
                        <XIcon className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function InterestsForm({
  items,
  onChange,
}: {
  items: readonly Interest[];
  onChange: (items: Interest[]) => void;
}) {
  return (
    <ChipInput
      label="Sở thích"
      values={items.map((i) => i.name)}
      onAdd={(name) => onChange([...items, createListItem('interests', { name })])}
      onRemove={(index) => onChange(items.filter((_, i) => i !== index))}
      max={LIMITS.items.interests}
      maxLength={LIMITS.skillName}
      placeholder="Ví dụ: Đọc sách"
      hint="Nhấn Enter hoặc dấu phẩy để thêm."
    />
  );
}
