'use client';

import {
  EDITOR_TABS,
  describeFieldPath,
  reviewFirstSteps,
  reviewGain,
  type Cv,
  type ReviewCheck,
  type ReviewResponse,
  type ReviewResult,
} from '@cv-assist/cv-schema';
import {
  AlertCircleIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  CircleDashedIcon,
  LanguagesIcon,
  ListTodoIcon,
  Loader2Icon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAiBlocked, useCvAi } from './ai-context';
import { aiErrorMessage } from './client';
import { HighlightPlaceholders } from './suggestion-panel';

/*
 * Panel "Kiểm tra CV": điểm và các mục kiểm tra (bằng code, `reviewCv`, cập nhật khi gõ, không tốn
 * lượt) + khu "Góp ý từ AI" (/review, 1 lượt mỗi lần bấm). Bấm một việc cần sửa hay một góp ý là
 * nhảy tới đúng tab và ô (onJump).
 */

type AiReviewState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      data: ReviewResponse;
      /** CV lúc gửi đi (để báo khi CV đã đổi sau lần góp ý này). */
      cvJson: string;
      dismissed: ReadonlySet<number>;
    };

export interface AiReview {
  state: AiReviewState;
  request: () => void;
  cancel: () => void;
  /** Người dùng bấm "Tới ô này" (feedback: dùng). */
  used: (index: number) => void;
  /** Người dùng bấm "Bỏ qua" (feedback: không dùng). */
  dismiss: (index: number) => void;
  /** CV đã thay đổi sau lần góp ý gần nhất. */
  stale: boolean;
}

const feedbackItem = (field: string) => `review:${field}`.slice(0, 50);

/** Trạng thái góp ý của AI, giữ ở trình soạn để không mất khi đổi giữa khung bên phải và tab Xem trước. */
export function useAiReview(cv: Cv, cvJson: string): AiReview {
  const { client } = useCvAi();
  const [state, setState] = useState<AiReviewState>({ status: 'idle' });
  const controllerRef = useRef<AbortController | null>(null);
  const sentRef = useRef(new Set<string>());

  useEffect(() => () => controllerRef.current?.abort(), []);

  const request = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const sentJson = cvJson;
    setState({ status: 'loading' });
    client
      .review(cv, controller.signal)
      .then((data) => {
        sentRef.current.clear();
        setState({ status: 'ready', data, cvJson: sentJson, dismissed: new Set() });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: 'error', message: aiErrorMessage(error) });
      });
  }, [client, cv, cvJson]);

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    setState({ status: 'idle' });
  }, []);

  const send = useCallback(
    (index: number, accepted: boolean) => {
      if (state.status !== 'ready') return;
      const suggestion = state.data.suggestions[index];
      const key = `${index}:${accepted}`;
      if (!suggestion || sentRef.current.has(key)) return;
      sentRef.current.add(key);
      client.feedback({
        requestId: state.data.requestId,
        accepted,
        item: feedbackItem(suggestion.field),
      });
    },
    [client, state],
  );

  const used = useCallback((index: number) => send(index, true), [send]);
  const dismiss = useCallback(
    (index: number) => {
      send(index, false);
      setState((s) =>
        s.status === 'ready' ? { ...s, dismissed: new Set([...s.dismissed, index]) } : s,
      );
    },
    [send],
  );

  return {
    state,
    request,
    cancel,
    used,
    dismiss,
    stale: state.status === 'ready' && state.cvJson !== cvJson,
  };
}

/** Màu theo điểm: ≥ 80 tốt, ≥ 50 khá, còn lại cần sửa nhiều. */
export function scoreTone(score: number): 'good' | 'fair' | 'poor' {
  return score >= 80 ? 'good' : score >= 50 ? 'fair' : 'poor';
}

const TONE_TEXT = {
  good: 'text-emerald-700',
  fair: 'text-amber-700',
  poor: 'text-red-700',
} as const;
const TONE_BAR = { good: 'bg-emerald-600', fair: 'bg-amber-500', poor: 'bg-red-600' } as const;
const VERDICT = {
  good: 'CV đã khá hoàn chỉnh',
  fair: 'Còn vài chỗ nên sửa',
  poor: 'Cần bổ sung thêm',
} as const;

const tabLabel = (id: string) => EDITOR_TABS.find((t) => t.id === id)?.label ?? '';

/** Thẻ "Cần sửa" chỉ hiện chừng này chỗ đầu, còn lại sau nút "Xem thêm N chỗ". */
const ISSUES_SHOWN = 2;

export function CvReviewPanel({
  review,
  ai,
  onJump,
  onTranslate,
  onClose,
  className,
}: {
  review: ReviewResult;
  ai: AiReview;
  onJump: (field: string) => void;
  /** Mở "Dịch toàn bộ CV bằng AI" (ở thẻ "Nội dung đúng ngôn ngữ CV"). */
  onTranslate?: () => void;
  onClose?: () => void;
  className?: string;
}) {
  const tone = scoreTone(review.score);
  const failed = review.checks.filter((c) => c.applicable && !c.passed);
  const passed = review.checks.filter((c) => c.passed);
  const notApplicable = review.checks.filter((c) => !c.applicable);

  if (!review.ready) {
    return (
      <EmptyCvReview review={review} onJump={onJump} onClose={onClose} className={className} />
    );
  }

  return (
    <section
      aria-label="Kiểm tra CV"
      data-cv-review
      className={cn('space-y-4 rounded-xl border bg-card p-4', className)}
    >
      <header className="flex items-start gap-3">
        <p
          className={cn('text-3xl leading-none font-bold tabular-nums', TONE_TEXT[tone])}
          data-review-score={review.score}
        >
          {review.score}
          <span className="text-base font-medium text-muted-foreground">/100</span>
        </p>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Kiểm tra CV</h2>
          <p className="text-sm text-muted-foreground">{VERDICT[tone]}</p>
        </div>
        {onClose && (
          <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label="Đóng Kiểm tra CV">
            <XIcon />
          </Button>
        )}
      </header>
      <div
        className="h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Điểm CV"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={review.score}
      >
        <div
          className={cn('h-full rounded-full transition-[width]', TONE_BAR[tone])}
          style={{ width: `${review.score}%` }}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Điểm tính tự động theo các quy tắc bên dưới và cập nhật ngay khi bạn sửa. Không dùng tuổi,
        giới tính hay ảnh để chấm.
      </p>

      {failed.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Cần sửa ({failed.length})</h3>
          <ul className="space-y-2">
            {failed.map((check) => (
              <FailedCheck
                key={check.id}
                check={check}
                gain={reviewGain(review, check.id)}
                onJump={onJump}
                {...(check.id === 'text.language' && onTranslate ? { onTranslate } : {})}
              />
            ))}
          </ul>
        </div>
      )}

      {passed.length > 0 && (
        <details className="group rounded-lg border px-3 py-2">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            <CheckCircle2Icon className="size-4 text-emerald-600" />
            Đã đạt ({passed.length})
            <ChevronDownIcon className="ml-auto size-4 text-muted-foreground transition group-open:rotate-180" />
          </summary>
          <ul className="mt-2 space-y-1.5" data-review-passed>
            {passed.map((check) => (
              <li key={check.id} className="flex items-start gap-2 text-sm">
                <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <span className="min-w-0">
                  {check.label}
                  <span className="text-muted-foreground"> · {check.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {notApplicable.length > 0 && (
        <details className="group rounded-lg border px-3 py-2" data-review-na>
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            <CircleDashedIcon className="size-4 text-muted-foreground" />
            Chưa kiểm ({notApplicable.length})
            <ChevronDownIcon className="ml-auto size-4 text-muted-foreground transition group-open:rotate-180" />
          </summary>
          <p className="mt-1 text-xs text-muted-foreground">
            Chưa có gì để kiểm nên không tính vào điểm. Các mục này tự được chấm khi bạn điền thêm.
          </p>
          <ul className="mt-2 space-y-1.5">
            {notApplicable.map((check) => (
              <li key={check.id} className="flex items-start gap-2 text-sm">
                <CircleDashedIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  {check.label}
                  <span className="text-muted-foreground"> · {check.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <AiSuggestions ai={ai} onJump={onJump} />
    </section>
  );
}

/** CV gần như trống: chưa hiện điểm, chỉ gợi ý vài việc nên làm trước. */
function EmptyCvReview({
  review,
  onJump,
  onClose,
  className,
}: {
  review: ReviewResult;
  onJump: (field: string) => void;
  onClose?: () => void;
  className?: string;
}) {
  const steps = reviewFirstSteps(review);
  return (
    <section
      aria-label="Kiểm tra CV"
      data-cv-review
      data-review-empty
      className={cn('space-y-4 rounded-xl border bg-card p-4', className)}
    >
      <header className="flex items-start gap-3">
        <ListTodoIcon className="mt-0.5 size-6 shrink-0 text-brand" />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">Kiểm tra CV</h2>
          <p className="text-sm text-muted-foreground">Điền vài thông tin để xem điểm CV.</p>
        </div>
        {onClose && (
          <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label="Đóng Kiểm tra CV">
            <XIcon />
          </Button>
        )}
      </header>
      {steps.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Nên làm trước</h3>
          <ol className="space-y-1.5" data-review-first-steps>
            {steps.map((step, index) => (
              <li key={step.field ?? index}>
                <button
                  type="button"
                  data-review-issue={step.field}
                  onClick={() => step.field && onJump(step.field)}
                  className="group/step flex w-full min-w-0 items-start gap-2.5 rounded-lg border px-3 py-2 text-left text-sm hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-strong tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    {step.message}
                    <span className="mt-0.5 flex items-center gap-1 text-xs font-medium text-brand-strong group-hover/step:underline">
                      Tới ô này <ArrowRightIcon className="size-3" />
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Điểm và góp ý sẽ hiện khi CV đã có họ tên hoặc một mục nội dung. Điểm tính tự động, không
        dùng tuổi, giới tính hay ảnh để chấm.
      </p>
    </section>
  );
}

function FailedCheck({
  check,
  gain,
  onJump,
  onTranslate,
}: {
  check: ReviewCheck;
  /** Điểm được cộng nếu sửa đạt mục này (theo tổng trọng số đang áp dụng). */
  gain: number;
  onJump: (field: string) => void;
  onTranslate?: () => void;
}) {
  const { enabled } = useCvAi();
  const [expanded, setExpanded] = useState(false);
  const hidden = Math.max(0, check.issueCount - ISSUES_SHOWN);
  const issues = expanded ? check.issues : check.issues.slice(0, ISSUES_SHOWN);
  return (
    <li
      className="rounded-lg border border-amber-200 bg-amber-50/60 p-3"
      data-review-check={check.id}
    >
      <div className="flex items-start gap-2">
        <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-amber-600" />
        <p className="min-w-0 flex-1 text-sm font-medium">{check.label}</p>
        {gain > 0 && (
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">+{gain} điểm</span>
        )}
      </div>
      <p className="mt-0.5 pl-6 text-xs text-muted-foreground">{check.detail}</p>
      {issues.length > 0 && (
        <ul className="mt-2 space-y-1 pl-6">
          {issues.map((issue, index) => {
            const body = (
              <>
                {issue.field && (
                  <span className="font-medium text-foreground">
                    {describeFieldPath(issue.field)}:{' '}
                  </span>
                )}
                {issue.message}
                {issue.excerpt && (
                  <span className="mt-0.5 block truncate text-muted-foreground italic">
                    “{issue.excerpt}”
                  </span>
                )}
              </>
            );
            return (
              <li key={index} className="text-sm">
                {issue.field ? (
                  <button
                    type="button"
                    data-review-issue={issue.field}
                    onClick={() => onJump(issue.field!)}
                    className="group/issue -mx-1.5 block w-[calc(100%+0.75rem)] min-w-0 rounded-md px-1.5 py-1 text-left hover:bg-amber-100/70 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {body}
                    <span className="mt-0.5 flex items-center gap-1 text-xs font-medium text-brand-strong group-hover/issue:underline">
                      Tới ô này <ArrowRightIcon className="size-3" />
                    </span>
                  </button>
                ) : (
                  <p className="py-1">{body}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {hidden > 0 && (
        <button
          type="button"
          data-review-more={check.id}
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 ml-6 flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-brand-strong hover:bg-amber-100/70 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {expanded ? 'Thu gọn' : `Xem thêm ${hidden} chỗ`}
          <ChevronDownIcon className={cn('size-3.5 transition', expanded && 'rotate-180')} />
        </button>
      )}
      {onTranslate && enabled === true && (
        <div className="mt-2 pl-6">
          <Button size="sm" variant="outline" onClick={onTranslate} data-review-translate>
            <LanguagesIcon /> Dịch toàn bộ CV bằng AI
          </Button>
        </div>
      )}
    </li>
  );
}

function AiSuggestions({ ai, onJump }: { ai: AiReview; onJump: (field: string) => void }) {
  const { enabled, quota } = useCvAi();
  const blocked = useAiBlocked();
  const { state } = ai;

  if (enabled === false) {
    return (
      <p className="rounded-lg border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
        Góp ý từ AI đang tạm tắt.
      </p>
    );
  }

  const button = (label: string) => (
    <Button
      variant={state.status === 'ready' ? 'outline' : 'default'}
      onClick={ai.request}
      disabled={blocked || state.status === 'loading'}
      className="w-full sm:w-auto"
    >
      <SparklesIcon /> {label}
    </Button>
  );

  return (
    <div className="space-y-3 border-t pt-4" data-review-ai>
      <div>
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <SparklesIcon className="size-4 text-brand" /> Góp ý từ AI
        </h3>
        <p className="text-xs text-muted-foreground">
          3–5 góp ý cụ thể về nội dung. Mỗi lần bấm dùng 1 lượt AI
          {quota ? ` (còn ${quota.remaining}/${quota.limit} lượt hôm nay)` : ''}. AI không chấm điểm
          và không nhận họ tên, ngày sinh, giới tính, liên hệ hay ảnh của bạn.
        </p>
      </div>

      {state.status === 'idle' && button('Nhận góp ý từ AI')}

      {state.status === 'loading' && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" /> AI đang đọc CV của bạn…
          <Button size="sm" variant="ghost" onClick={ai.cancel}>
            Dừng
          </Button>
        </div>
      )}

      {state.status === 'error' && (
        <div
          role="alert"
          className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"
        >
          <p>{state.message}</p>
          <Button size="sm" variant="outline" onClick={ai.request} disabled={blocked}>
            Thử lại
          </Button>
        </div>
      )}

      {state.status === 'ready' && (
        <>
          {ai.stale && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              CV đã thay đổi sau lần góp ý này. Bấm “Nhận góp ý mới” nếu muốn AI xem lại (dùng 1
              lượt).
            </p>
          )}
          <ol className="space-y-2" data-review-suggestions>
            {state.data.suggestions.map((s, index) =>
              state.dismissed.has(index) ? null : (
                <li
                  key={index}
                  data-review-suggestion={s.field}
                  className="space-y-1.5 rounded-lg border border-brand/30 bg-brand-soft/50 p-3 text-sm"
                >
                  <p className="text-xs font-medium text-brand-strong">
                    {describeFieldPath(s.field)}
                    {!describeFieldPath(s.field).startsWith(tabLabel(s.section)) &&
                      ` (tab ${tabLabel(s.section)})`}
                  </p>
                  <p>{s.message}</p>
                  {s.example && (
                    <p className="rounded-md border bg-white px-2 py-1.5">
                      <span className="text-xs font-medium text-muted-foreground">Ví dụ: </span>
                      <HighlightPlaceholders text={s.example} />
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        ai.used(index);
                        onJump(s.field);
                      }}
                    >
                      Tới ô này <ArrowRightIcon />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => ai.dismiss(index)}>
                      Bỏ qua
                    </Button>
                  </div>
                </li>
              ),
            )}
          </ol>
          {state.dismissed.size === state.data.suggestions.length && (
            <p className="text-sm text-muted-foreground">Bạn đã xem hết các góp ý.</p>
          )}
          {state.data.suggestions.some((s) => /\[[^\]]+\]/.test(s.example)) && (
            <p className="text-xs text-muted-foreground">
              Phần tô vàng [ ] là chỗ bạn tự điền số liệu thật; AI không tự đặt số.
            </p>
          )}
          {button('Nhận góp ý mới')}
        </>
      )}
    </div>
  );
}
