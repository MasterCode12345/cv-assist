'use client';

import { TEMPLATE_OPTIONS, createEmptyCv, type Template } from '@cv-assist/cv-schema';
import { CheckIcon, Loader2Icon, SparklesIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { TemplateThumbnail } from '@/components/preview/template-thumbnail';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { INDUSTRIES, YEARS_OPTIONS, type YearsOptionId } from '@/data/orientation';
import { createDraft } from '@/lib/drafts-client';
import { cn } from '@/lib/utils';

export function OrientationForm() {
  const router = useRouter();
  const [template, setTemplate] = useState<Template>('modern');
  const [industry, setIndustry] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [yearsId, setYearsId] = useState<YearsOptionId | ''>('');
  const [creating, setCreating] = useState(false);

  const specializations = INDUSTRIES.find((i) => i.name === industry)?.specializations ?? [];
  const canContinue = Boolean(industry && specialization && yearsId);

  function handleIndustryChange(value: string) {
    setIndustry(value);
    setSpecialization('');
  }

  /** Tạo bản nháp thật rồi mở trình soạn với bước gợi ý của AI (?goi-y=1). */
  async function handleContinue() {
    const years = YEARS_OPTIONS.find((o) => o.id === yearsId);
    if (!canContinue || !years || creating) return;
    setCreating(true);
    try {
      const draft = await createDraft(
        createEmptyCv({
          template,
          language: 'vi',
          target: { industry, specialization, yearsOfExperience: years.value },
        }),
      );
      router.push(`/tao-cv/soan/${draft.id}?goi-y=1`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Không tạo được bản nháp. Vui lòng thử lại.',
      );
      setCreating(false);
    }
  }

  return (
    <div className="space-y-10">
      <section className="space-y-4" aria-labelledby="template-heading">
        <h2 id="template-heading" className="text-lg font-semibold">
          1. Chọn mẫu CV
        </h2>
        <div
          role="radiogroup"
          aria-labelledby="template-heading"
          className="grid grid-cols-2 gap-4 sm:grid-cols-4"
        >
          {TEMPLATE_OPTIONS.map((option) => {
            const selected = option.id === template;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setTemplate(option.id)}
                className={cn(
                  'group relative rounded-xl border bg-card p-3 text-left transition',
                  'focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                  selected ? 'border-brand ring-2 ring-brand/30' : 'hover:border-brand/50',
                )}
              >
                {selected && (
                  <span className="absolute top-2 right-2 z-10 grid size-6 place-items-center rounded-full bg-brand text-brand-foreground">
                    <CheckIcon className="size-4" />
                  </span>
                )}
                <TemplateThumbnail template={option.id} />
                <span className="mt-3 block font-medium">{option.label}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {option.description}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-4" aria-labelledby="orientation-heading">
        <h2 id="orientation-heading" className="text-lg font-semibold">
          2. Định hướng nghề nghiệp
        </h2>
        <div className="grid gap-5 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="industry">Ngành nghề</Label>
            <Select value={industry} onValueChange={handleIndustryChange}>
              <SelectTrigger id="industry" className="w-full">
                <SelectValue placeholder="Chọn ngành nghề" />
              </SelectTrigger>
              <SelectContent>
                {INDUSTRIES.map((i) => (
                  <SelectItem key={i.name} value={i.name}>
                    {i.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="specialization">Chuyên môn</Label>
            <Select value={specialization} onValueChange={setSpecialization} disabled={!industry}>
              <SelectTrigger id="specialization" className="w-full">
                <SelectValue placeholder={industry ? 'Chọn chuyên môn' : 'Chọn ngành nghề trước'} />
              </SelectTrigger>
              <SelectContent>
                {specializations.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="years">Năm kinh nghiệm</Label>
            <Select value={yearsId} onValueChange={(value) => setYearsId(value as YearsOptionId)}>
              <SelectTrigger id="years" className="w-full">
                <SelectValue placeholder="Chọn số năm" />
              </SelectTrigger>
              <SelectContent>
                {YEARS_OPTIONS.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-3 border-t pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {canContinue
            ? 'AI sẽ gợi ý chức danh, mục tiêu nghề nghiệp, kỹ năng và chứng chỉ; bạn chọn cái nào thì mới điền cái đó.'
            : 'Chọn đủ ngành nghề, chuyên môn và năm kinh nghiệm để tiếp tục.'}
        </p>
        <Button
          size="lg"
          onClick={() => void handleContinue()}
          disabled={!canContinue || creating}
          className="shrink-0"
        >
          {creating ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
          {creating ? 'Đang tạo bản nháp…' : 'Tiếp tục với AI'}
        </Button>
      </div>
    </div>
  );
}
