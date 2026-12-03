'use client';

import {
  FLUENCY_LABELS,
  LANGUAGES,
  LANGUAGE_LABELS,
  PARSE_ACCEPT,
  PARSE_CHOICES,
  PARSE_CHOICE_LABELS,
  PARSE_SECTIONS,
  PARSE_SECTION_LABELS,
  applyParsedCv,
  checkParseFile,
  defaultParseChoices,
  fieldPathToParseSection,
  formatDateRange,
  languageDisplayName,
  formatPartialDate,
  formatPhone,
  getAtPath,
  parseSectionHasData,
  type Cv,
  type Language,
  type ParseChoice,
  type ParseResponse,
  type ParseSection,
  type ParseWarning,
  type UncertainField,
} from '@cv-assist/cv-schema';
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  FileTextIcon,
  Loader2Icon,
  UploadCloudIcon,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useCvAi } from './ai-context';
import { aiErrorMessage, type ParseProgress } from './client';

/*
 * "Up CV có sẵn": chọn file → đồng ý xử lý dữ liệu → /parse → màn xem lại từng mục
 * (Ghi đè / Gộp / Bỏ qua). KHÔNG ghi gì vào CV cho tới khi người dùng bấm nút xác nhận.
 */

/** Câu xin đồng ý: bản tạm, chờ bộ phận pháp lý duyệt. */
const CONSENT_TEXT =
  'Tôi đồng ý để hệ thống xử lý nội dung CV này nhằm bóc tách thông tin vào trình soạn. File chỉ được đọc trong bộ nhớ, không được lưu lại sau khi xử lý.';

const KIND_LABELS: Record<ParseResponse['source']['kind'], string> = {
  pdf: 'PDF',
  docx: 'DOCX',
  txt: 'TXT',
  png: 'Ảnh PNG',
  jpeg: 'Ảnh JPG',
};

const BASIC_ROWS: ReadonlyArray<{ path: string; label: string }> = [
  { path: 'name', label: 'Họ tên' },
  { path: 'label', label: 'Chức danh' },
  { path: 'email', label: 'Email' },
  { path: 'phone', label: 'Số điện thoại' },
  { path: 'dateOfBirth', label: 'Ngày sinh' },
  { path: 'location.address', label: 'Địa chỉ' },
  { path: 'location.city', label: 'Tỉnh/Thành phố' },
  { path: 'url', label: 'Website' },
];

/**
 * Cách hiển thị ở màn xem lại (chỉ hiển thị, dữ liệu lưu giữ nguyên): ngày sinh dd/mm/yyyy,
 * SĐT nhóm số như bản xem trước CV.
 */
function displayValue(path: string, value: string, language: Language): string {
  if (path === 'basics.dateOfBirth') return formatPartialDate(value, 'vi');
  if (path === 'basics.phone') return formatPhone(value, language);
  return value;
}

/** Nhãn trường con của một phần tử danh sách (hiện cạnh lý do "chưa chắc"). */
const ITEM_FIELD_LABELS: Record<string, string> = {
  name: 'Tên',
  position: 'Vị trí',
  institution: 'Trường',
  area: 'Chuyên ngành',
  studyType: 'Bằng cấp',
  startDate: 'Bắt đầu',
  endDate: 'Kết thúc',
  language: 'Ngoại ngữ',
  certificate: 'Chứng chỉ',
  issuer: 'Đơn vị cấp',
  title: 'Tên',
  organization: 'Tổ chức',
};

const formatBytes = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;

type Step =
  | { name: 'upload' }
  | { name: 'busy'; progress: ParseProgress }
  | { name: 'review'; result: ParseResponse };

export interface ParseCvDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** CV đang soạn (trên trang /tao-cv: CV trống). */
  current: Cv;
  /** Người dùng đã xác nhận ở màn xem lại: CV mới (chưa lưu). */
  onApply: (next: Cv, result: ParseResponse) => void | Promise<void>;
  /** Nhãn nút xác nhận, ví dụ "Áp dụng vào CV" hoặc "Tạo CV từ dữ liệu này". */
  applyLabel: string;
}

export function ParseCvDialog(props: ParseCvDialogProps) {
  // Nội dung chỉ được dựng khi đang mở: đóng là bỏ hết trạng thái (file, kết quả) và hủy lượt đang gửi
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && <ParseCvFlow {...props} />}
    </Dialog>
  );
}

function ParseCvFlow({ onOpenChange, current, onApply, applyLabel }: ParseCvDialogProps) {
  const { client, enabled, freeTier, quota } = useCvAi();
  const [step, setStep] = useState<Step>({ name: 'upload' });
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  /** Kết quả đang xem lại mà chưa áp dụng: đóng hộp thoại (mọi cách) thì gửi feedback "không dùng". */
  const unusedResultRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      controllerRef.current?.abort();
      if (unusedResultRef.current) {
        client.feedback({ requestId: unusedResultRef.current, accepted: false });
      }
    },
    [client],
  );

  function pickFile(next: File | null | undefined) {
    setError(null);
    if (!next) return;
    const problem = checkParseFile(next);
    setFileError(problem);
    setFile(problem ? null : next);
  }

  async function submit() {
    if (!file || !consent) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setError(null);
    setStep({ name: 'busy', progress: { phase: 'upload', percent: 0 } });
    try {
      const result = await client.parse(file, {
        consent,
        signal: controller.signal,
        onProgress: (progress) => !controller.signal.aborted && setStep({ name: 'busy', progress }),
      });
      if (controller.signal.aborted) return;
      unusedResultRef.current = result.requestId;
      setStep({ name: 'review', result });
    } catch (e) {
      if (controller.signal.aborted) return;
      setStep({ name: 'upload' });
      setError(aiErrorMessage(e));
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }

  function cancelUpload() {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setStep({ name: 'upload' });
  }

  const close = () => onOpenChange(false);

  const reviewing = step.name === 'review';
  return (
    <DialogContent
      className={cn(
        'max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden',
        reviewing ? 'sm:max-w-3xl' : 'sm:max-w-lg',
      )}
      // Giữ hộp thoại khi bấm ra ngoài lúc đang xem lại (tránh mất lựa chọn vì bấm nhầm)
      onInteractOutside={(event) => reviewing && event.preventDefault()}
      data-parse-step={step.name}
    >
      {step.name === 'review' ? (
        <ReviewStep
          key={step.result.requestId}
          result={step.result}
          current={current}
          applyLabel={applyLabel}
          onCancel={close}
          onApply={async (next) => {
            unusedResultRef.current = null;
            client.feedback({ requestId: step.result.requestId, accepted: true });
            await onApply(next, step.result);
          }}
        />
      ) : (
        <>
          <DialogHeader>
            <DialogTitle>Tải CV có sẵn lên</DialogTitle>
            <DialogDescription>
              AI đọc CV của bạn và đề xuất nội dung cho từng mục. Bạn xem lại trước khi áp dụng;
              chưa có gì được ghi vào CV cho tới khi bạn xác nhận.
            </DialogDescription>
          </DialogHeader>

          <div className="-mx-4 min-h-0 space-y-4 overflow-y-auto px-4">
            {freeTier && (
              <p
                role="note"
                data-free-tier-warning
                className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900"
              >
                <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
                <span>
                  <strong>Bản demo đang dùng key miễn phí — không tải CV thật.</strong> Hãy thử với
                  CV giả (ví dụ các file trong thư mục <code>fixtures/cv-samples</code>).
                </span>
              </p>
            )}

            <DropZone
              file={file}
              disabled={step.name === 'busy'}
              onFile={pickFile}
              onClear={() => setFile(null)}
            />
            {fileError && (
              <p role="alert" className="flex gap-2 text-sm text-destructive">
                <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
                {fileError}
              </p>
            )}

            <label className="flex items-start gap-2.5 rounded-lg border bg-muted/40 px-3 py-2.5 text-sm leading-snug">
              <Checkbox
                className="mt-0.5"
                checked={consent}
                disabled={step.name === 'busy'}
                onCheckedChange={(checked) => setConsent(checked === true)}
                aria-describedby="parse-consent-note"
              />
              <span>
                {CONSENT_TEXT}
                <span id="parse-consent-note" className="mt-1 block text-xs text-muted-foreground">
                  (Nội dung tạm, chờ bộ phận pháp lý duyệt.)
                </span>
              </span>
            </label>

            {step.name === 'busy' && <UploadProgress progress={step.progress} />}
            {error && (
              <p
                role="alert"
                className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"
              >
                <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
                {error}
              </p>
            )}
            {enabled === false && (
              <p className="text-sm text-muted-foreground">
                Tính năng AI đang tạm tắt nên chưa bóc tách được CV.
              </p>
            )}
          </div>

          <DialogFooter className="items-center">
            <span className="mr-auto text-xs text-muted-foreground">
              {quota
                ? `Dùng 1 lượt AI · còn ${quota.remaining}/${quota.limit} lượt hôm nay`
                : 'Dùng 1 lượt AI'}
            </span>
            {step.name === 'busy' ? (
              <Button variant="outline" onClick={cancelUpload}>
                Dừng
              </Button>
            ) : (
              <Button variant="outline" onClick={close}>
                Hủy
              </Button>
            )}
            <Button
              onClick={() => void submit()}
              disabled={
                !file ||
                !consent ||
                step.name === 'busy' ||
                enabled !== true ||
                quota?.remaining === 0
              }
            >
              {step.name === 'busy' && <Loader2Icon className="animate-spin" />}
              Phân tích CV
            </Button>
          </DialogFooter>
        </>
      )}
    </DialogContent>
  );
}

// ---- Chọn file ------------------------------------------------------------------------------

function DropZone({
  file,
  disabled,
  onFile,
  onClear,
}: {
  file: File | null;
  disabled: boolean;
  onFile: (file: File | null | undefined) => void;
  onClear: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const hintId = useId();

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-lg border px-3 py-2.5" data-selected-file>
        <FileTextIcon className="size-5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{file.name}</span>
          <span className="text-xs text-muted-foreground">{formatBytes(file.size)}</span>
        </span>
        <Button size="sm" variant="ghost" disabled={disabled} onClick={onClear}>
          Đổi file
        </Button>
      </div>
    );
  }

  return (
    <div
      data-dropzone
      data-dragging={dragging}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!disabled) onFile(event.dataTransfer.files[0]);
      }}
      className="flex flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors data-[dragging=true]:border-brand data-[dragging=true]:bg-brand-soft/60"
    >
      <UploadCloudIcon className="size-8 text-muted-foreground" />
      <p className="font-medium">Kéo thả file CV vào đây</p>
      <p className="text-xs text-muted-foreground" id={hintId}>
        PDF, DOCX, TXT, PNG hoặc JPG · tối đa 5 MB
      </p>
      <Button
        size="sm"
        variant="outline"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        aria-describedby={hintId}
      >
        Chọn file từ máy
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept={PARSE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="Chọn file CV"
        data-parse-file-input
        onChange={(event) => {
          onFile(event.target.files?.[0]);
          // Cho phép chọn lại đúng file đó sau khi đã bỏ
          event.target.value = '';
        }}
      />
    </div>
  );
}

function UploadProgress({ progress }: { progress: ParseProgress }) {
  const uploading = progress.phase === 'upload';
  const label = uploading
    ? `Đang tải file lên… ${progress.percent ?? 0}%`
    : 'Đang phân tích CV của bạn (có thể mất tới 1 phút)…';
  return (
    <div className="space-y-1.5" aria-live="polite">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        {...(uploading ? { 'aria-valuenow': progress.percent ?? 0 } : {})}
        className="relative h-2 overflow-hidden rounded-full bg-muted"
      >
        {uploading ? (
          <div
            className="h-full rounded-full bg-brand transition-[width]"
            style={{ width: `${progress.percent ?? 0}%` }}
          />
        ) : (
          <div className="parse-indeterminate absolute inset-y-0 w-1/3 rounded-full bg-brand" />
        )}
      </div>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        {label}
      </p>
    </div>
  );
}

// ---- Màn xem lại ----------------------------------------------------------------------------

function ReviewStep({
  result,
  current,
  applyLabel,
  onCancel,
  onApply,
}: {
  result: ParseResponse;
  current: Cv;
  applyLabel: string;
  onCancel: () => void;
  onApply: (next: Cv) => Promise<void>;
}) {
  const parsed = result.cv;
  const [choices, setChoices] = useState<Record<ParseSection, ParseChoice>>(() =>
    defaultParseChoices(current, parsed),
  );
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  const [language, setLanguage] = useState<Language>(result.detectedLanguage);
  const [applying, setApplying] = useState(false);

  const uncertainByField = useMemo(
    () => new Map(result.uncertainFields.map((u) => [u.field, u])),
    [result.uncertainFields],
  );
  const withheld = result.uncertainFields.filter((u) => !u.applied);
  const sectionOf = (field: string | undefined) => (field ? fieldPathToParseSection(field) : null);

  // Cảnh báo chung (không gắn với trường nào) hiện ở đầu; cảnh báo theo trường hiện trong mục
  const generalWarnings = result.warnings.filter((w) => !sectionOf(w.field));
  const sections = PARSE_SECTIONS.filter(
    (s) => parseSectionHasData(parsed, s) || withheld.some((u) => sectionOf(u.field) === s),
  );
  const missing = PARSE_SECTIONS.filter((s) => !sections.includes(s));
  const needsCheck = result.uncertainFields.length;

  function toggleAccepted(field: UncertainField, on: boolean) {
    setAccepted((prev) => {
      const next = new Set(prev);
      if (on) next.add(field.field);
      else next.delete(field.field);
      return next;
    });
    // Tick "Vẫn dùng" ở mục đang Bỏ qua thì chuyển mục đó sang Ghi đè/Gộp để giá trị được dùng
    const section = sectionOf(field.field);
    if (on && section && choices[section] === 'skip') {
      setChoices((prev) => ({
        ...prev,
        [section]: parseSectionHasData(current, section) ? 'merge' : 'overwrite',
      }));
    }
  }

  async function apply() {
    setApplying(true);
    try {
      const next = applyParsedCv(current, parsed, {
        choices,
        language,
        acceptedUncertain: withheld
          .filter((u) => accepted.has(u.field))
          .map(({ field, value }) => ({ field, value })),
      });
      await onApply(next);
    } finally {
      setApplying(false);
    }
  }

  const { source } = result;
  return (
    <>
      <DialogHeader>
        <DialogTitle>Xem lại thông tin từ CV</DialogTitle>
        <DialogDescription>
          Chọn <strong>Ghi đè</strong>, <strong>Gộp</strong> hoặc <strong>Bỏ qua</strong> cho từng
          mục. Chưa có gì được ghi vào CV cho tới khi bạn bấm “{applyLabel}”.
        </DialogDescription>
      </DialogHeader>

      <div className="-mx-4 min-h-0 space-y-4 overflow-y-auto px-4 pb-1" data-parse-review>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="text-muted-foreground">
            File: {KIND_LABELS[source.kind]}
            {source.pages ? ` · ${source.pages} trang` : ''}
          </span>
          <span className="flex items-center gap-2">
            <span className="text-muted-foreground">Ngôn ngữ CV:</span>
            <Select value={language} onValueChange={(v) => setLanguage(v as Language)}>
              <SelectTrigger size="sm" className="h-8 w-32" aria-label="Ngôn ngữ CV">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l} value={l}>
                    {LANGUAGE_LABELS[l]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-xs text-muted-foreground">
              (nhận diện: {LANGUAGE_LABELS[result.detectedLanguage]})
            </span>
          </span>
        </div>

        {(generalWarnings.length > 0 || needsCheck > 0) && (
          <div className="space-y-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {generalWarnings.map((w) => (
              <p key={w.code} className="flex gap-2">
                <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
                {w.message}
              </p>
            ))}
            {needsCheck > 0 && (
              <p className="flex gap-2">
                <span className="mt-1 size-3 shrink-0 rounded-sm bg-amber-200 ring-1 ring-amber-400" />
                <span>
                  {needsCheck} trường được tô vàng cần bạn kiểm tra. Trường bị để trống chỉ được
                  dùng khi bạn tick “Vẫn dùng”.
                </span>
              </p>
            )}
          </div>
        )}

        {sections.map((section) => (
          <SectionCard
            key={section}
            section={section}
            choice={choices[section]}
            onChoice={(c) => setChoices((prev) => ({ ...prev, [section]: c }))}
            current={current}
            parsed={parsed}
            language={language}
            uncertain={uncertainByField}
            warnings={result.warnings.filter(
              (w) => sectionOf(w.field) === section && !uncertainByField.has(w.field ?? ''),
            )}
            accepted={accepted}
            onAccept={toggleAccepted}
          />
        ))}

        {missing.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Không thấy trong file: {missing.map((s) => PARSE_SECTION_LABELS[s]).join(', ')}.
          </p>
        )}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={applying}>
          Hủy, không dùng
        </Button>
        <Button onClick={() => void apply()} disabled={applying}>
          {applying && <Loader2Icon className="animate-spin" />}
          {applyLabel}
        </Button>
      </DialogFooter>
    </>
  );
}

function ChoiceGroup({
  section,
  value,
  onChange,
  canMerge,
}: {
  section: ParseSection;
  value: ParseChoice;
  onChange: (choice: ParseChoice) => void;
  canMerge: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={`Cách dùng mục ${PARSE_SECTION_LABELS[section]}`}
      className="inline-flex shrink-0 rounded-lg border bg-background p-0.5"
    >
      {PARSE_CHOICES.map((choice) => {
        const disabled = choice === 'merge' && !canMerge;
        return (
          <label
            key={choice}
            title={disabled ? 'CV hiện tại chưa có mục này: Gộp giống Ghi đè.' : undefined}
            className={cn(
              'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors select-none has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring/50',
              disabled && 'cursor-not-allowed opacity-50',
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={`parse-choice-${section}`}
              value={choice}
              checked={value === choice}
              disabled={disabled}
              onChange={() => onChange(choice)}
            />
            {PARSE_CHOICE_LABELS[choice]}
          </label>
        );
      })}
    </div>
  );
}

function SectionCard({
  section,
  choice,
  onChoice,
  current,
  parsed,
  language,
  uncertain,
  warnings,
  accepted,
  onAccept,
}: {
  section: ParseSection;
  choice: ParseChoice;
  onChoice: (choice: ParseChoice) => void;
  current: Cv;
  parsed: Cv;
  language: Language;
  uncertain: Map<string, UncertainField>;
  warnings: ParseWarning[];
  accepted: Set<string>;
  onAccept: (field: UncertainField, on: boolean) => void;
}) {
  const hasCurrent = parseSectionHasData(current, section);
  return (
    <section
      className={cn('rounded-lg border', choice === 'skip' && 'bg-muted/30')}
      data-parse-section={section}
      aria-label={PARSE_SECTION_LABELS[section]}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
        <h3 className="font-medium">{PARSE_SECTION_LABELS[section]}</h3>
        <ChoiceGroup section={section} value={choice} onChange={onChoice} canMerge={hasCurrent} />
      </header>
      <div className={cn('grid gap-3 p-3 sm:grid-cols-2', choice === 'skip' && 'opacity-60')}>
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Hiện tại
          </p>
          {hasCurrent ? (
            <SectionContent section={section} cv={current} language={language} />
          ) : (
            <p className="text-sm text-muted-foreground italic">(trống)</p>
          )}
        </div>
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Từ file
          </p>
          <SectionContent
            section={section}
            cv={parsed}
            language={language}
            uncertain={uncertain}
            accepted={accepted}
            onAccept={onAccept}
          />
        </div>
      </div>
      {warnings.length > 0 && (
        <ul className="space-y-1 border-t px-3 py-2 text-xs text-amber-800">
          {warnings.map((w, i) => (
            <li key={`${w.code}-${w.field ?? i}`} className="flex gap-1.5">
              <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" />
              {w.message}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Ô "chưa chắc": tô vàng kèm lý do; giá trị bị giữ lại thì có ô "Vẫn dùng". */
function Flagged({
  flag,
  language,
  accepted,
  onAccept,
  children,
}: {
  flag: UncertainField;
  language: Language;
  accepted: boolean;
  onAccept?: ((field: UncertainField, on: boolean) => void) | undefined;
  children: ReactNode;
}) {
  return (
    <div
      className="rounded-md bg-amber-100/80 px-2 py-1 ring-1 ring-amber-300"
      data-uncertain-field={flag.field}
      data-applied={flag.applied}
    >
      {flag.applied ? (
        children
      ) : (
        <label className="flex cursor-pointer items-start gap-2">
          <Checkbox
            className="mt-0.5 bg-white"
            checked={accepted}
            onCheckedChange={(checked) => onAccept?.(flag, checked === true)}
            aria-label={`Vẫn dùng: ${displayValue(flag.field, flag.value, language)}`}
          />
          <span className="min-w-0">
            <span className={cn('break-words', !accepted && 'text-muted-foreground line-through')}>
              {displayValue(flag.field, flag.value, language)}
            </span>
            <span className="block text-xs font-medium text-amber-900">Vẫn dùng</span>
          </span>
        </label>
      )}
      <p className="mt-0.5 text-xs text-amber-900">{flag.reason}</p>
    </div>
  );
}

function SectionContent({
  section,
  cv,
  language,
  uncertain,
  accepted,
  onAccept,
}: {
  section: ParseSection;
  cv: Cv;
  language: Language;
  uncertain?: Map<string, UncertainField>;
  accepted?: Set<string>;
  onAccept?: (field: UncertainField, on: boolean) => void;
}) {
  const flagged = (path: string, content: ReactNode) => {
    const flag = uncertain?.get(path);
    if (!flag) return content;
    return (
      <Flagged
        flag={flag}
        language={language}
        accepted={accepted?.has(path) ?? false}
        onAccept={onAccept}
      >
        {content}
      </Flagged>
    );
  };

  if (section === 'basics') {
    const rows = BASIC_ROWS.filter(
      (row) =>
        String(getAtPath(cv.basics, row.path) ?? '').trim() || uncertain?.has(`basics.${row.path}`),
    );
    if (rows.length === 0) return <Empty />;
    return (
      <dl className="space-y-1.5 text-sm">
        {rows.map((row) => (
          <div key={row.path}>
            <dt className="text-xs text-muted-foreground">{row.label}</dt>
            <dd className="break-words">
              {flagged(
                `basics.${row.path}`,
                displayValue(
                  `basics.${row.path}`,
                  String(getAtPath(cv.basics, row.path) ?? ''),
                  language,
                ) || <Empty />,
              )}
            </dd>
          </div>
        ))}
      </dl>
    );
  }

  if (section === 'summary') {
    return flagged(
      'basics.summary',
      cv.basics.summary ? (
        <p className="line-clamp-6 text-sm whitespace-pre-line">{cv.basics.summary}</p>
      ) : (
        <Empty />
      ),
    );
  }

  if (section === 'skills' || section === 'interests') {
    const names = cv[section].map((item) => item.name);
    if (names.length === 0) return <Empty />;
    return (
      <ul className="flex flex-wrap gap-1.5 text-sm">
        {names.map((name, i) => (
          <li key={`${name}-${i}`} className="rounded-md border bg-background px-2 py-0.5">
            {name}
          </li>
        ))}
      </ul>
    );
  }

  const lines = listLines(section, cv, language);
  if (lines.length === 0) return <Empty />;
  return (
    <ol className="space-y-1.5 text-sm">
      {lines.map((line, index) => {
        const flags = [...(uncertain?.values() ?? [])].filter((u) =>
          u.field.startsWith(`${section}.${index}.`),
        );
        return (
          <li
            key={index}
            className={cn(
              'rounded-md',
              flags.length > 0 && 'bg-amber-100/80 px-2 py-1 ring-1 ring-amber-300',
            )}
            {...(flags.length > 0 ? { 'data-uncertain-field': flags[0]!.field } : {})}
          >
            <span className="block font-medium break-words">{line.title}</span>
            {line.detail && (
              <span className="block text-xs text-muted-foreground">{line.detail}</span>
            )}
            {flags.map((f) => (
              <span key={f.field} className="block text-xs text-amber-900">
                {ITEM_FIELD_LABELS[f.field.split('.').at(-1) ?? ''] ?? 'Trường'}: {f.reason}
              </span>
            ))}
          </li>
        );
      })}
    </ol>
  );
}

const Empty = () => <span className="text-sm text-muted-foreground italic">(không có)</span>;

function listLines(
  section: Exclude<ParseSection, 'basics' | 'summary' | 'skills' | 'interests'>,
  cv: Cv,
  language: Language,
): Array<{ title: string; detail: string }> {
  const join = (...parts: string[]) => parts.filter((p) => p.trim()).join(' · ');
  const range = (item: { startDate: string; endDate: string; isCurrent: boolean }) =>
    formatDateRange(item, language);
  switch (section) {
    case 'work':
      return cv.work.map((w) => ({
        title: join(w.position, w.name) || '(chưa có tên)',
        detail: join(range(w), w.highlights.length ? `${w.highlights.length} gạch đầu dòng` : ''),
      }));
    case 'education':
      return cv.education.map((e) => ({
        title: e.institution || '(chưa có tên trường)',
        detail: join(e.studyType, e.area, range(e)),
      }));
    case 'languages':
      return cv.languages.map((l) => ({
        title: languageDisplayName(l.language, language) || '(chưa có tên)',
        detail: join(l.fluency ? FLUENCY_LABELS.vi[l.fluency] : '', l.certificate),
      }));
    case 'certificates':
      return cv.certificates.map((c) => ({ title: c.name, detail: c.issuer }));
    case 'awards':
      return cv.awards.map((a) => ({ title: a.title, detail: a.awarder }));
    case 'projects':
      return cv.projects.map((p) => ({ title: p.name, detail: join(p.role, range(p)) }));
    case 'activities':
      return cv.activities.map((a) => ({
        title: join(a.position, a.organization),
        detail: range(a),
      }));
  }
}
