'use client';

import {
  SKILL_CATEGORY_LABELS,
  languageOfCertificate,
  type AiDraftResponse,
  type Cv,
  type DraftSelection,
  type SkillCategory,
} from '@cv-assist/cv-schema';
import { Loader2Icon, SparklesIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { useCvAi } from './ai-context';
import { aiErrorMessage } from './client';
import { HighlightPlaceholders } from './suggestion-panel';

const GROUPS = ['professional', 'tools', 'soft'] as const satisfies readonly SkillCategory[];

type State =
  | { status: 'loading' }
  | { status: 'ready'; data: AiDraftResponse }
  | { status: 'error'; message: string };

/**
 * Bước đầu sau "Tiếp tục với AI": gọi /draft và cho người dùng CHỌN chức danh, một mục tiêu nghề
 * nghiệp, kỹ năng và chứng chỉ. Chỉ những gì được chọn mới được điền vào CV.
 */
export function DraftSuggestions({
  cv,
  onApply,
  onClose,
}: {
  cv: Cv;
  onApply: (selection: DraftSelection) => void;
  onClose: () => void;
}) {
  const { client, enabled } = useCvAi();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [title, setTitle] = useState<number | null>(null);
  const [summary, setSummary] = useState<number | null>(null);
  const [skills, setSkills] = useState<Set<string>>(new Set());
  const [certs, setCerts] = useState<Set<number>>(new Set());
  const requested = useRef(false);
  const { industry, specialization, yearsOfExperience } = cv.target;

  /** Gọi /draft; kết quả đặt state sau khi có phản hồi. */
  async function fetchDraft() {
    try {
      const data = await client.draft({
        industry,
        specialization,
        yearsOfExperience: yearsOfExperience ?? 0,
        template: cv.template,
        language: cv.language,
      });
      setState({ status: 'ready', data });
    } catch (error) {
      setState({ status: 'error', message: aiErrorMessage(error) });
    }
  }

  function retry() {
    setState({ status: 'loading' });
    void fetchDraft();
  }

  useEffect(() => {
    if (enabled !== true || requested.current || !industry || !specialization) return;
    requested.current = true;
    void fetchDraft();
    // Chỉ gọi /draft một lần, khi đã biết AI đang bật
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  if (enabled === false || !industry || !specialization) return null;

  function skip() {
    if (state.status === 'ready')
      client.feedback({ requestId: state.data.requestId, accepted: false });
    onClose();
  }

  function apply() {
    if (state.status !== 'ready') return;
    const { data } = state;
    const selection: DraftSelection = {
      ...(title !== null && data.titles[title] ? { title: data.titles[title] } : {}),
      ...(summary !== null && data.summaries[summary] ? { summary: data.summaries[summary] } : {}),
      skills: GROUPS.flatMap((group) =>
        data.skills[group]
          .filter((name) => skills.has(`${group}:${name}`))
          .map((name) => ({ name, category: group })),
      ),
      certificates: data.certifications.filter((_, i) => certs.has(i)),
    };
    const items = [
      ...(title !== null ? [`titles.${title}`] : []),
      ...(summary !== null ? [`summaries.${summary}`] : []),
      ...GROUPS.flatMap((g) =>
        data.skills[g].flatMap((name, i) =>
          skills.has(`${g}:${name}`) ? [`skills.${g}.${i}`] : [],
        ),
      ),
      ...[...certs].map((i) => `certifications.${i}`),
    ];
    for (const item of items) client.feedback({ requestId: data.requestId, accepted: true, item });
    onApply(selection);
  }

  const toggleSkill = (key: string) =>
    setSkills((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const selectedCount =
    (title !== null ? 1 : 0) + (summary !== null ? 1 : 0) + skills.size + certs.size;

  return (
    <section
      aria-label="Gợi ý từ AI cho CV mới"
      className="space-y-4 rounded-xl border border-brand/40 bg-brand-soft/50 p-4 sm:p-5"
    >
      <div>
        <h2 className="flex items-center gap-2 font-semibold text-brand-strong">
          <SparklesIcon className="size-4" /> Gợi ý từ AI cho {specialization}
        </h2>
        <p className="text-sm text-muted-foreground">
          Chọn những gì bạn muốn dùng. Phần không chọn sẽ không được điền vào CV; bạn vẫn sửa được
          mọi thứ sau đó.
        </p>
      </div>

      {state.status === 'loading' && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" /> AI đang chuẩn bị gợi ý (khoảng vài giây)…
        </p>
      )}
      {state.status === 'error' && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="mr-auto">{state.message}</span>
          <Button size="sm" variant="outline" onClick={retry}>
            Thử lại
          </Button>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Bỏ qua
          </Button>
        </div>
      )}

      {state.status === 'ready' && (
        <>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Chức danh</legend>
            <div className="flex flex-wrap gap-2">
              {state.data.titles.map((t, i) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={title === i}
                  onClick={() => setTitle(title === i ? null : i)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-sm transition',
                    title === i
                      ? 'border-brand bg-brand text-brand-foreground'
                      : 'bg-white hover:border-brand/60',
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Mục tiêu nghề nghiệp (chọn 1)</legend>
            <div className="grid gap-2">
              {state.data.summaries.map((s, i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={summary === i}
                  onClick={() => setSummary(summary === i ? null : i)}
                  className={cn(
                    'rounded-lg border bg-white p-3 text-left text-sm transition',
                    summary === i ? 'border-brand ring-2 ring-brand/30' : 'hover:border-brand/60',
                  )}
                >
                  <HighlightPlaceholders text={s} />
                </button>
              ))}
            </div>
            {state.data.summaries.some((s) => /\[[^\]]+\]/.test(s)) && (
              <p className="text-xs text-amber-800">
                Nhớ thay các chỗ [ ] bằng thông tin thật của bạn.
              </p>
            )}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Kỹ năng</legend>
            {GROUPS.map((group) =>
              state.data.skills[group].length ? (
                <div key={group} className="space-y-1">
                  <p className="text-xs text-muted-foreground">{SKILL_CATEGORY_LABELS.vi[group]}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {state.data.skills[group].map((name) => {
                      const key = `${group}:${name}`;
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={skills.has(key)}
                          onClick={() => toggleSkill(key)}
                          className={cn(
                            'rounded-full border px-2.5 py-0.5 text-sm transition',
                            skills.has(key)
                              ? 'border-brand bg-brand text-brand-foreground'
                              : 'bg-white hover:border-brand/60',
                          )}
                        >
                          {name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null,
            )}
          </fieldset>

          {state.data.certifications.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Chứng chỉ nên có</legend>
              {state.data.certifications.map((c, i) => (
                <label key={c.name} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={certs.has(i)}
                    onCheckedChange={(checked) =>
                      setCerts((prev) => {
                        const next = new Set(prev);
                        if (checked === true) next.add(i);
                        else next.delete(i);
                        return next;
                      })
                    }
                  />
                  {c.name}
                  {c.issuer && <span className="text-muted-foreground">· {c.issuer}</span>}
                  {languageOfCertificate(c.name) && (
                    <span className="text-xs text-brand-strong">→ mục Ngoại ngữ</span>
                  )}
                </label>
              ))}
              <p className="text-xs text-muted-foreground">
                Chứng chỉ ngoại ngữ (IELTS, TOEIC, JLPT…) được điền vào mục Ngoại ngữ ở tab Kỹ năng
                để bạn ghi điểm; chứng chỉ khác vào tab Chứng chỉ. Chỉ giữ lại những chứng chỉ bạn
                thật sự có.
              </p>
            </fieldset>
          )}

          <div className="flex flex-wrap gap-2 border-t border-brand/20 pt-3">
            <Button onClick={apply} disabled={selectedCount === 0}>
              Áp dụng lựa chọn{selectedCount ? ` (${selectedCount})` : ''}
            </Button>
            <Button variant="ghost" onClick={skip}>
              Bỏ qua
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
