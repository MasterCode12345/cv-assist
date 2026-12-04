'use client';

import {
  COMMON_LANGUAGES,
  FLUENCY_LABELS,
  FLUENCY_LEVELS,
  LIMITS,
  SKILL_CATEGORIES,
  SKILL_CATEGORY_LABELS,
  createListItem,
  type FluencyLevel,
  type Interest,
  type LanguageItem,
  type Skill,
  type SkillCategory,
} from '@cv-assist/cv-schema';
import { PlusIcon, Trash2Icon, XIcon } from 'lucide-react';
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
import { SkillSuggestions } from '@/components/cv-ai/skill-suggestions';
import { ChipInput } from '../chip-input';
import { useEditorCv } from '../editor-context';
import { Field, hintId } from '../fields';

const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase('vi') === b.trim().toLocaleLowerCase('vi');

export function SkillsForm({
  items,
  onChange,
  onSuggestAdd,
  onSuggestRemove,
}: {
  items: readonly Skill[];
  onChange: (items: Skill[]) => void;
  /** Thêm kỹ năng từ chip gợi ý của AI; trả về id để hoàn tác. */
  onSuggestAdd: (name: string, category: SkillCategory) => string;
  onSuggestRemove: (id: string) => void;
}) {
  const cv = useEditorCv();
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
    <div className="space-y-6" data-list-section="skills">
      <SkillSuggestions cv={cv} onAdd={onSuggestAdd} onRemove={onSuggestRemove} />
      <div className="grid gap-3 sm:grid-cols-[1fr_200px_auto] sm:items-end">
        <Field label="Tên kỹ năng" name="new" htmlFor={nameId} hint={error || undefined}>
          <Input
            id={nameId}
            aria-describedby={error ? hintId(nameId) : undefined}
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
                      data-list-item={items.indexOf(skill)}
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
      name="interests"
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

const NO_FLUENCY = 'none';

/** Khối "Ngoại ngữ" trong tab Kỹ năng: tên ngoại ngữ, trình độ (5 mức), chứng chỉ kèm điểm. */
export function LanguagesForm({
  items,
  onChange,
}: {
  items: readonly LanguageItem[];
  onChange: (items: LanguageItem[]) => void;
}) {
  const listId = useId();
  const { language: cvLanguage } = useEditorCv();
  const otherLanguage = cvLanguage === 'vi' ? 'en' : 'vi';
  const update = (id: string, patch: Partial<LanguageItem>) =>
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  return (
    <section
      aria-labelledby={`${listId}-title`}
      data-list-section="languages"
      className="space-y-3 border-t pt-5"
    >
      <div>
        <h3 id={`${listId}-title`} className="font-semibold">
          Ngoại ngữ
        </h3>
        <p className="text-sm text-muted-foreground">
          Ghi chứng chỉ kèm điểm ở đây (ví dụ IELTS 7.0, TOEIC 850, JLPT N2), không cần nhập lại ở
          tab Chứng chỉ.
        </p>
      </div>
      {/* Gợi ý theo ngôn ngữ CV (kèm tên ở ngôn ngữ kia); vẫn gõ tự do được. Bản xem trước và PDF
          tự đổi tên phổ biến theo ngôn ngữ CV (languageDisplayName). */}
      <datalist id={`${listId}-names`}>
        {COMMON_LANGUAGES.map((l) => (
          <option key={l.id} value={l.name[cvLanguage]} label={l.name[otherLanguage]} />
        ))}
      </datalist>

      {items.map((item, index) => (
        <div
          key={item.id}
          data-list-item={index}
          className="grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-[1fr_170px_1fr_auto] sm:items-end"
        >
          <Field label="Ngoại ngữ" name="language" htmlFor={`${item.id}-language`}>
            <Input
              id={`${item.id}-language`}
              list={`${listId}-names`}
              value={item.language}
              maxLength={LIMITS.languageName}
              placeholder={COMMON_LANGUAGES[0]!.name[cvLanguage]}
              onChange={(event) => update(item.id, { language: event.target.value })}
            />
          </Field>
          <Field label="Trình độ" name="fluency" htmlFor={`${item.id}-fluency`}>
            <Select
              value={item.fluency ?? NO_FLUENCY}
              onValueChange={(value) =>
                update(item.id, { fluency: value === NO_FLUENCY ? null : (value as FluencyLevel) })
              }
            >
              <SelectTrigger id={`${item.id}-fluency`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_FLUENCY}>Chưa chọn</SelectItem>
                {FLUENCY_LEVELS.map((level) => (
                  <SelectItem key={level} value={level}>
                    {FLUENCY_LABELS.vi[level]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Chứng chỉ (nếu có)" name="certificate" htmlFor={`${item.id}-certificate`}>
            <Input
              id={`${item.id}-certificate`}
              value={item.certificate}
              maxLength={LIMITS.languageCertificate}
              placeholder="IELTS 7.0"
              onChange={(event) => update(item.id, { certificate: event.target.value })}
            />
          </Field>
          <Button
            variant="ghost"
            size="icon"
            className="text-destructive hover:text-destructive"
            aria-label={`Xóa ngoại ngữ ${item.language || index + 1}`}
            onClick={() => onChange(items.filter((other) => other.id !== item.id))}
          >
            <Trash2Icon />
          </Button>
        </div>
      ))}

      <Button
        variant="outline"
        onClick={() => onChange([...items, createListItem('languages')])}
        disabled={items.length >= LIMITS.items.languages}
      >
        <PlusIcon /> Thêm ngoại ngữ
      </Button>
    </section>
  );
}
