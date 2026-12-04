'use client';

import {
  EXCLUDED_CATEGORY_LABELS,
  JOB_TEXT_MAX,
  JOB_TEXT_MIN,
  MATCH_GROUP_LABELS,
  applyMatchSuggestion,
  describeFieldPath,
  getAtPath,
  matchCv,
  setAtPath,
  type Cv,
  type MatchKeyword,
  type MatchResponse,
  type MatchSuggestion,
} from '@cv-assist/cv-schema';
import {
  ArrowRightIcon,
  BriefcaseBusinessIcon,
  CheckIcon,
  InfoIcon,
  Loader2Icon,
  ShieldOffIcon,
  Undo2Icon,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useAiBlocked, useCvAi } from './ai-context';
import { aiErrorMessage } from './client';
import { HighlightPlaceholders } from './suggestion-panel';

/*
 * "So với tin tuyển dụng": dán tin → /match → kết quả. Tỉ lệ khớp do CODE tính (matchCv) và được
 * tính lại ngay khi CV đổi; AI chỉ đọc yêu cầu của tin và viết gợi ý. Không có gì được ghi vào CV
 * cho tới khi người dùng bấm "Dùng" ở một gợi ý (có Hoàn tác). Kết quả được giữ khi đóng hộp thoại
 * (để bấm một từ khóa, tới ô đó trong CV rồi mở lại xem tiếp).
 */

type State =
  { name: 'paste'; error?: string } | { name: 'loading' } | { name: 'result'; data: MatchResponse };

type SuggestionStatus = 'used' | 'dismissed';

const URL_ONLY = /^\s*https?:\/\/\S+\s*$/i;
const formatCount = (n: number) => n.toLocaleString('vi-VN');

export interface JobMatchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cv: Cv;
  /** Ghi CV mới (khi bấm Dùng / Hoàn tác một gợi ý). */
  onChange: (next: Cv) => void;
  /** Tới ô trong CV (hộp thoại tự đóng trước). */
  onJump: (field: string) => void;
}

export function JobMatchDialog({ open, onOpenChange, cv, onChange, onJump }: JobMatchDialogProps) {
  const { client, quota } = useCvAi();
  const blocked = useAiBlocked();
  const [text, setText] = useState('');
  const [state, setState] = useState<State>({ name: 'paste' });
  const [statuses, setStatuses] = useState<Record<string, SuggestionStatus>>({});
  /** Giá trị trước khi Dùng (để Hoàn tác đúng gợi ý đó, không đụng các gợi ý khác). */
  const undoRef = useRef<Record<string, () => void>>({});
  const controllerRef = useRef<AbortController | null>(null);
  const inputId = useId();
  // CV mới nhất cho Hoàn tác (người dùng có thể đã dùng gợi ý khác sau đó)
  const latestCv = useRef(cv);
  useEffect(() => {
    latestCv.current = cv;
  }, [cv]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  async function submit() {
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ name: 'loading' });
    try {
      const data = await client.match(cv, { text }, controller.signal);
      if (controller.signal.aborted) return;
      setStatuses({});
      undoRef.current = {};
      setState({ name: 'result', data });
    } catch (error) {
      if (controller.signal.aborted) return;
      setState({ name: 'paste', error: aiErrorMessage(error) });
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }

  function stop() {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setState({ name: 'paste' });
  }

  function startOver() {
    setText('');
    setStatuses({});
    undoRef.current = {};
    setState({ name: 'paste' });
  }

  function feedback(data: MatchResponse, suggestion: MatchSuggestion, accepted: boolean) {
    client.feedback({ requestId: data.requestId, accepted, item: `match:${suggestion.id}` });
  }

  function use(data: MatchResponse, suggestion: MatchSuggestion) {
    if (suggestion.kind === 'reorder-skills') {
      const previousOrder = cv.skills.map((s) => s.id);
      undoRef.current[suggestion.id] = () =>
        onChange(applyMatchSuggestion(latestCv.current, { ...suggestion, order: previousOrder }));
    } else {
      const previous = String(getAtPath(cv, suggestion.field) ?? '');
      undoRef.current[suggestion.id] = () => {
        // Người dùng đã sửa tiếp ô này thì giữ bản đã sửa
        if (getAtPath(latestCv.current, suggestion.field) !== suggestion.after) return;
        onChange(setAtPath(latestCv.current, suggestion.field, previous));
      };
    }
    onChange(applyMatchSuggestion(cv, suggestion));
    setStatuses((s) => ({ ...s, [suggestion.id]: 'used' }));
    feedback(data, suggestion, true);
  }

  function undo(suggestion: MatchSuggestion) {
    undoRef.current[suggestion.id]?.();
    delete undoRef.current[suggestion.id];
    setStatuses((s) => {
      const next = { ...s };
      delete next[suggestion.id];
      return next;
    });
  }

  function dismiss(data: MatchResponse, suggestion: MatchSuggestion) {
    setStatuses((s) => ({ ...s, [suggestion.id]: 'dismissed' }));
    feedback(data, suggestion, false);
  }

  const length = text.trim().length;
  const tooShort = length < JOB_TEXT_MIN;
  const tooLong = text.length > JOB_TEXT_MAX;
  const urlOnly = URL_ONLY.test(text);
  const showingResult = state.name === 'result';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent
          className={cn(
            'max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden',
            showingResult ? 'sm:max-w-2xl' : 'sm:max-w-lg',
          )}
          onInteractOutside={(event) => state.name !== 'paste' && event.preventDefault()}
          data-match-step={state.name}
        >
          {state.name === 'result' ? (
            <MatchResult
              data={state.data}
              cv={cv}
              statuses={statuses}
              onUse={(s) => use(state.data, s)}
              onUndo={undo}
              onDismiss={(s) => dismiss(state.data, s)}
              onJump={(field) => {
                onOpenChange(false);
                onJump(field);
              }}
              onStartOver={startOver}
              onClose={() => onOpenChange(false)}
            />
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>So với tin tuyển dụng</DialogTitle>
                <DialogDescription>
                  Dán nội dung tin tuyển dụng (mô tả công việc và yêu cầu ứng viên). AI chỉ đọc yêu
                  cầu của tin; mức khớp do hệ thống tự tính, AI không chấm điểm CV.
                </DialogDescription>
              </DialogHeader>
              <div className="-mx-4 min-h-0 space-y-2 overflow-y-auto px-4 pb-1">
                <label htmlFor={inputId} className="text-sm font-medium">
                  Nội dung tin tuyển dụng
                </label>
                <Textarea
                  id={inputId}
                  data-match-input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  disabled={state.name === 'loading'}
                  placeholder={
                    'Ví dụ:\nVị trí: Kế toán tổng hợp\nYêu cầu: Tốt nghiệp Cao đẳng chuyên ngành Kế toán, có 2 năm kinh nghiệm, thành thạo Excel, MISA…'
                  }
                  className="max-h-[45dvh] min-h-40 [field-sizing:fixed] resize-y"
                  aria-invalid={tooLong || urlOnly || undefined}
                  aria-describedby={`${inputId}-hint`}
                />
                <p
                  id={`${inputId}-hint`}
                  className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground"
                >
                  <span className={cn((tooLong || urlOnly) && 'font-medium text-destructive')}>
                    {urlOnly
                      ? 'Hệ thống không tự tải tin từ đường link. Hãy mở tin, chép phần nội dung rồi dán vào đây.'
                      : tooLong
                        ? `Tin quá dài, hãy bớt phần giới thiệu công ty hoặc quyền lợi (tối đa ${formatCount(JOB_TEXT_MAX)} ký tự).`
                        : 'Chỉ cần phần mô tả công việc và yêu cầu ứng viên.'}
                  </span>
                  <span className="tabular-nums" data-match-count>
                    {formatCount(text.length)}/{formatCount(JOB_TEXT_MAX)} ký tự
                  </span>
                </p>
                {state.name === 'paste' && state.error && (
                  <p
                    role="alert"
                    className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"
                  >
                    {state.error}
                  </p>
                )}
                {state.name === 'loading' && (
                  <p
                    className="flex items-center gap-2 text-sm text-muted-foreground"
                    data-match-loading
                  >
                    <Loader2Icon className="size-4 animate-spin" /> AI đang đọc yêu cầu của tin…
                  </p>
                )}
              </div>
              <DialogFooter>
                {state.name === 'loading' ? (
                  <Button variant="outline" onClick={stop}>
                    Dừng
                  </Button>
                ) : (
                  <>
                    <p className="text-xs text-muted-foreground sm:mr-auto sm:self-center">
                      Mỗi lần so dùng 1 lượt AI
                      {quota ? ` (còn ${quota.remaining}/${quota.limit})` : ''}.
                    </p>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                      Hủy
                    </Button>
                    <Button
                      onClick={() => void submit()}
                      disabled={blocked || tooShort || tooLong || urlOnly}
                      data-match-submit
                      {...(tooShort && !urlOnly
                        ? { title: `Cần ít nhất ${JOB_TEXT_MIN} ký tự nội dung tin.` }
                        : {})}
                    >
                      <BriefcaseBusinessIcon /> So với CV
                    </Button>
                  </>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}

function MatchResult({
  data,
  cv,
  statuses,
  onUse,
  onUndo,
  onDismiss,
  onJump,
  onStartOver,
  onClose,
}: {
  data: MatchResponse;
  cv: Cv;
  statuses: Record<string, SuggestionStatus>;
  onUse: (s: MatchSuggestion) => void;
  onUndo: (s: MatchSuggestion) => void;
  onDismiss: (s: MatchSuggestion) => void;
  onJump: (field: string) => void;
  onStartOver: () => void;
  onClose: () => void;
}) {
  const { requirements } = data;
  // Tính lại bằng code mỗi khi CV đổi (dùng gợi ý, sửa CV rồi mở lại): không tốn lượt
  const result = useMemo(() => matchCv(cv, requirements), [cv, requirements]);
  const applicable = result.groups.filter((g) => g.applicable);
  const notStated = result.groups.filter((g) => !g.applicable);
  const matched = result.keywords.filter((k) => k.matched);
  const missing = result.keywords.filter((k) => !k.matched);
  const visible = data.suggestions.filter((s) => statuses[s.id] !== 'dismissed');

  return (
    <>
      <DialogHeader>
        <DialogTitle>Kết quả so với tin tuyển dụng</DialogTitle>
        <DialogDescription>
          {requirements.jobTitle ? (
            <>
              Vị trí: <strong className="text-foreground">{requirements.jobTitle}</strong>.{' '}
            </>
          ) : null}
          Mức khớp tính tự động theo các yêu cầu đọc được từ tin và cập nhật khi bạn sửa CV.
        </DialogDescription>
      </DialogHeader>

      <div className="-mx-4 min-h-0 space-y-5 overflow-y-auto px-4 pb-1" data-match-result>
        <section className="flex items-start gap-4" aria-label="Mức khớp chung">
          <p
            className="text-4xl leading-none font-bold text-brand-strong tabular-nums"
            data-match-score={result.score ?? ''}
          >
            {result.score === null ? '–' : `${result.score}%`}
          </p>
          <p className="min-w-0 text-sm text-muted-foreground">
            {result.score === null
              ? 'Tin không nêu yêu cầu nào để so.'
              : 'Mức khớp chung, theo trọng số: kỹ năng bắt buộc, kinh nghiệm, ngoại ngữ, học vấn, kỹ năng ưu tiên.'}{' '}
            Không dùng tuổi, giới tính, ngoại hình hay tình trạng hôn nhân.
          </p>
        </section>

        <ul className="space-y-3" aria-label="Mức khớp từng nhóm" data-match-groups>
          {applicable.map((group) => {
            const percent = Math.round(group.ratio * 100);
            return (
              <li key={group.id} data-match-group={group.id}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium">{MATCH_GROUP_LABELS[group.id]}</span>
                  <span className="shrink-0 tabular-nums">{percent}%</span>
                </div>
                <div
                  className="mt-1 h-2 overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-label={MATCH_GROUP_LABELS[group.id]}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                >
                  <div
                    className="h-full rounded-full bg-brand transition-[width]"
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{group.detail}</p>
              </li>
            );
          })}
          {notStated.length > 0 && (
            <li className="text-xs text-muted-foreground">
              Tin không nêu:{' '}
              {notStated.map((g) => MATCH_GROUP_LABELS[g.id].toLowerCase()).join(', ')}.
            </li>
          )}
        </ul>

        {matched.length > 0 && (
          <section className="space-y-2" aria-label="CV đã có" data-match-matched>
            <h3 className="text-sm font-semibold">CV đã có ({matched.length})</h3>
            <p className="text-xs text-muted-foreground">Bấm để tới chỗ CV thể hiện yêu cầu đó.</p>
            <ul className="flex flex-wrap gap-1.5">
              {matched.map((k) => (
                <li key={`${k.group}:${k.name}`}>
                  <button
                    type="button"
                    data-match-keyword={k.name}
                    data-matched="true"
                    onClick={() => k.field && onJump(k.field)}
                    title={k.field ? `Tới ô: ${describeFieldPath(k.field)}` : undefined}
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-900 hover:bg-emerald-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <CheckIcon className="size-3 shrink-0" />
                    <KeywordLabel keyword={k} />
                    <ArrowRightIcon className="size-3 shrink-0 opacity-60" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {missing.length > 0 && (
          <section className="space-y-2" aria-label="CV chưa thể hiện" data-match-missing>
            <h3 className="text-sm font-semibold">CV chưa thể hiện ({missing.length})</h3>
            <p className="flex gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
              <InfoIcon className="mt-px size-3.5 shrink-0" />
              Chỉ thêm nếu bạn thật sự có kỹ năng này. Hệ thống không tự thêm kỹ năng vào CV.
            </p>
            <ul className="flex flex-wrap gap-1.5">
              {missing.map((k) => (
                <li
                  key={`${k.group}:${k.name}`}
                  data-match-keyword={k.name}
                  data-matched="false"
                  className="inline-flex max-w-full items-center rounded-full border bg-muted px-2.5 py-1 text-xs text-muted-foreground"
                >
                  <KeywordLabel keyword={k} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {requirements.excluded.length > 0 && (
          <section
            className="space-y-1.5 rounded-lg border bg-muted/40 px-3 py-2"
            aria-label="Yêu cầu không dùng để so khớp"
            data-match-excluded
          >
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <ShieldOffIcon className="size-4 text-muted-foreground" /> Yêu cầu không được dùng để
              so khớp
            </h3>
            <ul className="space-y-1 text-sm">
              {requirements.excluded.map((e) => (
                <li key={`${e.category}:${e.text}`} className="min-w-0">
                  <span className="text-muted-foreground">
                    {EXCLUDED_CATEGORY_LABELS[e.category]}:{' '}
                  </span>
                  “{e.text}”{' '}
                  <span className="text-xs text-muted-foreground">
                    · Yêu cầu này không được dùng để so khớp.
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {data.warnings.map((w) => (
          <p
            key={w}
            className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
          >
            {w}
          </p>
        ))}

        {data.suggestions.length > 0 && (
          <section className="space-y-2" aria-label="Gợi ý chỉnh CV" data-match-suggestions>
            <h3 className="text-sm font-semibold">Gợi ý chỉnh CV cho tin này</h3>
            {visible.length === 0 && (
              <p className="text-sm text-muted-foreground">Bạn đã xem hết các gợi ý.</p>
            )}
            <ol className="space-y-2">
              {visible.map((s) => (
                <SuggestionCard
                  key={s.id}
                  suggestion={s}
                  used={statuses[s.id] === 'used'}
                  onUse={() => onUse(s)}
                  onUndo={() => onUndo(s)}
                  onDismiss={() => onDismiss(s)}
                />
              ))}
            </ol>
          </section>
        )}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onStartOver} data-match-again>
          So với tin khác
        </Button>
        <Button onClick={onClose}>Xong</Button>
      </DialogFooter>
    </>
  );
}

function KeywordLabel({ keyword }: { keyword: MatchKeyword }) {
  return (
    <span className="min-w-0 truncate">
      {keyword.name}
      {keyword.group === 'preferredSkills' && <span className="opacity-70"> · nên có</span>}
    </span>
  );
}

function SuggestionCard({
  suggestion,
  used,
  onUse,
  onUndo,
  onDismiss,
}: {
  suggestion: MatchSuggestion;
  used: boolean;
  onUse: () => void;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  return (
    <li
      data-match-suggestion={suggestion.id}
      className={cn(
        'space-y-2 rounded-lg border p-3 text-sm',
        used ? 'border-emerald-300 bg-emerald-50/60' : 'border-brand/30 bg-brand-soft/50',
      )}
    >
      <p className="font-medium">{suggestion.title}</p>
      <p className="text-muted-foreground">{suggestion.message}</p>
      <div className="grid gap-1.5 sm:grid-cols-2">
        <div className="min-w-0 rounded-md border bg-white px-2 py-1.5">
          <p className="text-xs font-medium text-muted-foreground">Hiện tại</p>
          <p className="break-words whitespace-pre-line">
            {suggestion.before || <span className="italic text-muted-foreground">(trống)</span>}
          </p>
        </div>
        <div className="min-w-0 rounded-md border border-brand/40 bg-white px-2 py-1.5">
          <p className="text-xs font-medium text-brand-strong">Gợi ý</p>
          <p className="break-words whitespace-pre-line">
            <HighlightPlaceholders text={suggestion.after} />
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {used ? (
          <>
            <span className="flex items-center gap-1 text-xs font-medium text-emerald-800">
              <CheckIcon className="size-3.5" /> Đã dùng
            </span>
            <Button size="sm" variant="outline" onClick={onUndo} data-match-undo>
              <Undo2Icon /> Hoàn tác
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" onClick={onUse} data-match-use>
              Dùng
            </Button>
            <Button size="sm" variant="ghost" onClick={onDismiss} data-match-dismiss>
              Bỏ
            </Button>
          </>
        )}
      </div>
    </li>
  );
}
