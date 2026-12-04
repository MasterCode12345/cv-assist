'use client';

import {
  GENDERS,
  GENDER_LABELS,
  LIMITS,
  toCompactCv,
  type Basics,
  type Gender,
} from '@cv-assist/cv-schema';
import { ImageUpIcon, Trash2Icon } from 'lucide-react';
import { useId, useRef } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AiTextareaField } from '@/components/cv-ai/ai-text-field';
import { resizeAvatarToDataUrl } from '@/lib/image';
import { useEditorCv } from '../editor-context';
import { Field, TextField, hintId } from '../fields';

const NO_GENDER = 'none';

export function PersonalForm({
  basics,
  onChange,
}: {
  basics: Basics;
  onChange: (patch: Partial<Basics>) => void;
}) {
  const genderId = useId();
  const cv = useEditorCv();
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleImage(file: File | undefined) {
    if (!file) return;
    try {
      onChange({ image: await resizeAvatarToDataUrl(file) });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không xử lý được ảnh.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField
        name="name"
        label="Họ và tên"
        value={basics.name}
        onChange={(name) => onChange({ name })}
        maxLength={LIMITS.shortText}
        autoComplete="name"
        placeholder="Nguyễn Văn A"
      />
      <TextField
        name="label"
        label="Chức danh"
        value={basics.label}
        onChange={(label) => onChange({ label })}
        maxLength={LIMITS.shortText}
        placeholder="Ví dụ: Kế toán tổng hợp"
      />
      <TextField
        name="dateOfBirth"
        label="Ngày sinh"
        type="date"
        value={basics.dateOfBirth}
        onChange={(dateOfBirth) => onChange({ dateOfBirth })}
        maxLength={10}
        hint="Không bắt buộc. Không dùng để đánh giá CV."
      />
      <Field
        label="Giới tính"
        name="gender"
        htmlFor={genderId}
        hint="Không bắt buộc. Không dùng để đánh giá CV."
      >
        <Select
          value={basics.gender ?? NO_GENDER}
          onValueChange={(value) =>
            onChange({ gender: value === NO_GENDER ? null : (value as Gender) })
          }
        >
          <SelectTrigger id={genderId} aria-describedby={hintId(genderId)} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_GENDER}>Không hiển thị</SelectItem>
            {GENDERS.map((g) => (
              <SelectItem key={g} value={g}>
                {GENDER_LABELS.vi[g]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <TextField
        name="email"
        label="Email"
        type="email"
        value={basics.email}
        onChange={(email) => onChange({ email })}
        maxLength={LIMITS.email}
        autoComplete="email"
        placeholder="ten@example.com"
      />
      <TextField
        name="phone"
        label="Số điện thoại"
        type="tel"
        value={basics.phone}
        onChange={(phone) => onChange({ phone })}
        maxLength={LIMITS.phone}
        autoComplete="tel"
        placeholder="0912 345 678"
      />
      <TextField
        name="location.address"
        label="Địa chỉ"
        value={basics.location.address}
        onChange={(address) => onChange({ location: { ...basics.location, address } })}
        maxLength={LIMITS.address}
        autoComplete="street-address"
        placeholder="Số nhà, đường, phường/xã"
      />
      <TextField
        name="location.city"
        label="Tỉnh / Thành phố"
        value={basics.location.city}
        onChange={(city) => onChange({ location: { ...basics.location, city } })}
        maxLength={LIMITS.city}
        placeholder="Hà Nội"
      />

      <Field label="Ảnh đại diện" name="image" className="sm:col-span-2">
        <div className="flex items-center gap-4">
          {basics.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={basics.image}
              alt="Ảnh đại diện"
              className="size-16 rounded-full object-cover ring-1 ring-border"
            />
          ) : (
            <span className="grid size-16 place-items-center rounded-full bg-muted text-muted-foreground">
              <ImageUpIcon className="size-6" />
            </span>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              {basics.image ? 'Đổi ảnh' : 'Tải ảnh lên'}
            </Button>
            {basics.image && (
              <Button variant="ghost" size="sm" onClick={() => onChange({ image: '' })}>
                <Trash2Icon /> Xóa ảnh
              </Button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-label="Chọn ảnh đại diện"
            onChange={(event) => void handleImage(event.target.files?.[0])}
          />
        </div>
      </Field>

      <AiTextareaField
        name="summary"
        label="Mục tiêu nghề nghiệp"
        value={basics.summary}
        onChange={(summary) => onChange({ summary })}
        maxLength={LIMITS.summary}
        rows={5}
        className="sm:col-span-2"
        placeholder="2–4 câu: bạn là ai, thế mạnh nổi bật và mong muốn trong công việc tới."
        language={cv.language}
        item="basics.summary"
        summaryInput={() => ({
          cv: toCompactCv(cv),
          targetTitle: cv.basics.label,
          language: cv.language,
        })}
      />
    </div>
  );
}
