'use client';

import {
  LANGUAGE_LABELS,
  PARSE_SECTIONS,
  PARSE_SECTION_LABELS,
  TRANSLATE_MAX_CHARS,
  TRANSLATE_MAX_FIELDS,
  applyTranslation,
  collectTranslatableFields,
  describeFieldPath,
  translatableLength,
  type Cv,
  type Language,
  type ParseSection,
  type TranslateCvResponse,
  type TranslateItem,
} from '@cv-assist/cv-schema';
import { AlertTriangleIcon, LanguagesIcon, Loader2Icon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useAiBlocked, useCvAi } from './ai-context';
import { aiErrorMessage } from './client';
import { ChoiceToggle, ReviewSection } from './review-section';
import { HighlightPlaceholders } from './suggestion-panel';

/*
 * "Dịch toàn bộ CV bằng AI": xác nhận → /translate-cv → xem lại theo mục (Dùng / Bỏ). Không ghi gì
 * vào CV cho tới khi bấm "Áp dụng bản dịch"; trình soạn hiện thông báo kèm Hoàn tác sau đó.
 * Không gửi họ tên, liên hệ, tên công ty / trường; ô nào bản dịch không qua kiểm tra (đổi số, mất
 * chỗ trống [ ], đổi tên riêng) thì giữ bản gốc và ghi lý do.
 */

type Step =
  | { name: 'confirm'; error?: string }
  | { name: 'loading' }
  | { name: 'review'; data: TranslateCvResponse };

type SectionChoice = 'use' | 'skip';
const CHOICES = [
  { value: 'use', label: 'Dùng' },
  { value: 'skip', label: 'Bỏ' },
] as const;

export interface TranslateCvDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cv: Cv;
  /** Ngôn ngữ đích (ngôn ngữ CV hiện tại). */
  to: Language;
  onApply: (next: Cv, applied: number) => void;
}

export function TranslateCvDialog(props: TranslateCvDialogProps) {
  // Chỉ dựng khi mở: đóng là bỏ kết quả và hủy lượt đang gửi
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && <TranslateFlow {...props} />}
    </Dialog>
  );
}

function TranslateFlow({ onOpenChange, cv, to, onApply }: TranslateCvDialogProps) {
  const { client, quota } = useCvAi();
  const blocked = useAiBlocked();
  const [step, setStep] = useState<Step>({ name: 'confirm' });
  const controllerRef = useRef<AbortController | null>(null);
  /** Kết quả chưa áp dụng: đóng hộp thoại thì gửi feedback "không dùng". */
  const unusedRef = useRef<string | null>(null);

  const fields = useMemo(() => collectTranslatableFields(cv, to), [cv, to]);
  const chars = translatableLength(fields);
  const tooLong = fields.length > TRANSLATE_MAX_FIELDS || chars > TRANSLATE_MAX_CHARS;

  useEffect(
    () => () => {
      controllerRef.current?.abort();
      if (unusedRef.current) client.feedback({ requestId: unusedRef.current, accepted: false });
    },
    [client],
  );

  async function submit() {
    const controller = new AbortController();
    controllerRef.current = controller;
    setStep({ name: 'loading' });
    try {
      const data = await client.translateCv(cv, to, controller.signal);
      if (controller.signal.aborted) return;
      if (data.items.some((i) => i.status === 'translated')) unusedRef.current = data.requestId;
      setStep({ name: 'review', data });
    } catch (error) {
      if (controller.signal.aborted) return;
      setStep({ name: 'confirm', error: aiErrorMessage(error) });
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }

  function stop() {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setStep({ name: 'confirm' });
  }

  const reviewing = step.name === 'review';
  return (
    <DialogContent
      className={cn(
        'max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden',
        reviewing ? 'sm:max-w-3xl' : 'sm:max-w-lg',
      )}
      onInteractOutside={(event) => step.name !== 'confirm' && event.preventDefault()}
      data-translate-step={step.name}
    >
      {step.name === 'review' ? (
        <ReviewStep
          data={step.data}
          cv={cv}
          to={to}
          onCancel={() => onOpenChange(false)}
          onApply={(next, applied) => {
            unusedRef.current = null;
            client.feedback({ requestId: step.data.requestId, accepted: applied > 0 });
            onApply(next, applied);
          }}
        />
      ) : (
        <>
          <DialogHeader>
            <DialogTitle>Dịch toàn bộ CV sang {LANGUAGE_LABELS[to]}</DialogTitle>
            <DialogDescription>
              AI dịch các ô nội dung còn viết bằng ngôn ngữ khác. Tên công ty, trường, sản phẩm,
              thuật ngữ và mọi con số được giữ nguyên. Bạn xem lại từng mục trước khi áp dụng.
            </DialogDescription>
          </DialogHeader>
          <div className="-mx-4 min-h-0 space-y-3 overflow-y-auto px-4 pb-1 text-sm">
            {fields.length === 0 ? (
              <p className="rounded-lg border bg-muted/50 px-3 py-2" data-translate-nothing>
                Không thấy ô nào cần dịch: nội dung CV đã viết bằng {LANGUAGE_LABELS[to]}.
              </p>
            ) : (
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                <li>
                  <span className="text-foreground tabular-nums" data-translate-count>
                    {fields.length} ô
                  </span>{' '}
                  sẽ được gửi đi dịch (chức danh, mục tiêu, kinh nghiệm, học vấn, kỹ năng…).
                </li>
                <li>Không gửi họ tên, email, số điện thoại, địa chỉ, ngày tháng hay ảnh.</li>
                <li>
                  Dùng 1 lượt AI
                  {quota ? ` (còn ${quota.remaining}/${quota.limit} lượt hôm nay)` : ''}.
                </li>
              </ul>
            )}
            {tooLong && (
              <p className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
                <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
                CV quá dài để dịch một lần (tối đa {TRANSLATE_MAX_CHARS.toLocaleString('vi-VN')} ký
                tự nội dung). Hãy dịch từng ô bằng nút Cải thiện → Dịch.
              </p>
            )}
            {step.name === 'confirm' && step.error && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2"
              >
                {step.error}
              </p>
            )}
            {step.name === 'loading' && (
              <p className="flex items-center gap-2 text-muted-foreground" data-translate-loading>
                <Loader2Icon className="size-4 animate-spin" /> AI đang dịch {fields.length} ô…
              </p>
            )}
          </div>
          <DialogFooter>
            {step.name === 'loading' ? (
              <Button variant="outline" onClick={stop}>
                Dừng
              </Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                  Hủy
                </Button>
                <Button
                  onClick={() => void submit()}
                  disabled={blocked || fields.length === 0 || tooLong}
                  data-translate-submit
                >
                  <LanguagesIcon />{' '}
                  {step.name === 'confirm' && step.error ? 'Thử lại' : 'Dịch bằng AI'}
                </Button>
              </>
            )}
          </DialogFooter>
        </>
      )}
    </DialogContent>
  );
}

function ReviewStep({
  data,
  cv,
  to,
  onCancel,
  onApply,
}: {
  data: TranslateCvResponse;
  cv: Cv;
  to: Language;
  onCancel: () => void;
  onApply: (next: Cv, applied: number) => void;
}) {
  const bySection = useMemo(() => {
    const groups = new Map<ParseSection, TranslateItem[]>();
    for (const item of data.items)
      groups.set(item.section, [...(groups.get(item.section) ?? []), item]);
    return PARSE_SECTIONS.filter((s) => groups.has(s)).map((s) => [s, groups.get(s)!] as const);
  }, [data.items]);
  const changing = bySection.filter(([, items]) => items.some((i) => i.status === 'translated'));
  const [choices, setChoices] = useState<Record<string, SectionChoice>>(() =>
    Object.fromEntries(changing.map(([section]) => [section, 'use'])),
  );
  const chosen = new Set(changing.filter(([s]) => choices[s] === 'use').map(([s]) => s));
  const count = changing
    .filter(([s]) => chosen.has(s))
    .reduce((sum, [, items]) => sum + items.filter((i) => i.status === 'translated').length, 0);
  const kept = data.items.filter((i) => i.status === 'kept').length;

  function apply() {
    const { cv: next, applied } = applyTranslation(cv, data.items, { to, sections: chosen });
    onApply(next, applied);
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Xem lại bản dịch</DialogTitle>
        <DialogDescription>
          Chọn <strong>Dùng</strong> hoặc <strong>Bỏ</strong> cho từng mục. Chưa có gì được ghi vào
          CV cho tới khi bạn bấm “Áp dụng bản dịch”.
        </DialogDescription>
      </DialogHeader>

      <div className="-mx-4 min-h-0 space-y-4 overflow-y-auto px-4 pb-1" data-translate-review>
        {changing.length === 0 && (
          <p className="rounded-lg border bg-muted/50 px-3 py-2 text-sm">
            Không có ô nào cần đổi: nội dung CV đã viết bằng {LANGUAGE_LABELS[to]}.
          </p>
        )}
        {kept > 0 && (
          <p className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
            {kept} ô giữ bản gốc vì bản dịch chưa đạt (lý do ghi ở từng ô). Bạn có thể dịch lại các
            ô đó bằng nút Cải thiện → Dịch.
          </p>
        )}
        {bySection.map(([section, items]) => {
          const hasChange = items.some((i) => i.status === 'translated');
          const choice = choices[section] ?? 'skip';
          return (
            <ReviewSection
              key={section}
              title={PARSE_SECTION_LABELS[section]}
              dimmed={hasChange && choice === 'skip'}
              data-translate-section={section}
              aria-label={PARSE_SECTION_LABELS[section]}
              bodyClassName="space-y-3"
              actions={
                hasChange ? (
                  <ChoiceToggle
                    name={`translate-choice-${section}`}
                    label={`Dùng bản dịch mục ${PARSE_SECTION_LABELS[section]}`}
                    options={CHOICES}
                    value={choice}
                    onChange={(value) => setChoices((prev) => ({ ...prev, [section]: value }))}
                  />
                ) : (
                  <span className="text-xs text-muted-foreground">Không đổi</span>
                )
              }
            >
              {items.map((item) => (
                <ItemRow key={item.field} item={item} />
              ))}
            </ReviewSection>
          );
        })}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Hủy, không dùng
        </Button>
        <Button onClick={apply} disabled={count === 0} data-translate-apply>
          Áp dụng bản dịch{count > 0 ? ` (${count} ô)` : ''}
        </Button>
      </DialogFooter>
    </>
  );
}

function ItemRow({ item }: { item: TranslateItem }) {
  return (
    <div
      className="min-w-0 space-y-1 text-sm"
      data-translate-item={item.field}
      data-status={item.status}
    >
      <p className="text-xs font-medium text-muted-foreground">{describeFieldPath(item.field)}</p>
      {item.status === 'translated' ? (
        <div className="grid gap-1.5 sm:grid-cols-2">
          <p className="min-w-0 rounded-md border bg-muted/30 px-2 py-1.5 break-words whitespace-pre-line text-muted-foreground">
            {item.original}
          </p>
          <p className="min-w-0 rounded-md border border-brand/40 bg-white px-2 py-1.5 break-words whitespace-pre-line">
            <HighlightPlaceholders text={item.translated} />
          </p>
        </div>
      ) : (
        <>
          <p className="min-w-0 rounded-md border bg-muted/30 px-2 py-1.5 break-words whitespace-pre-line">
            {item.original}
          </p>
          <p
            className={cn(
              'text-xs',
              item.status === 'kept' ? 'text-amber-800' : 'text-muted-foreground',
            )}
          >
            {item.status === 'kept' ? item.reason : 'Giữ nguyên (tên riêng hoặc đã đúng ngôn ngữ).'}
          </p>
        </>
      )}
    </div>
  );
}
