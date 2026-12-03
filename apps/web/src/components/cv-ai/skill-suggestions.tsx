'use client';

import {
  SKILL_CATEGORY_LABELS,
  type Cv,
  type SkillCategory,
  type SkillsResponse,
} from '@cv-assist/cv-schema';
import { Loader2Icon, PlusIcon, SparklesIcon, XIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAiBlocked, useCvAi } from './ai-context';
import { aiErrorMessage } from './client';

const GROUPS = ['professional', 'tools', 'soft'] as const satisfies readonly SkillCategory[];
const normalize = (s: string) =>
  s.normalize('NFC').toLocaleLowerCase('vi').trim().replace(/\s+/g, ' ');

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: SkillsResponse }
  | { status: 'error'; message: string };

/**
 * Chip gợi ý kỹ năng (/skills) trong tab Kỹ năng: bấm chip là thêm kỹ năng (có Hoàn tác).
 * Không gợi ý lại kỹ năng đã có trong CV (server lọc cả biến thể gần trùng; giao diện ẩn chip vừa thêm).
 */
export function SkillSuggestions({
  cv,
  onAdd,
  onRemove,
}: {
  cv: Cv;
  /** Thêm kỹ năng, trả về id của kỹ năng vừa thêm (để hoàn tác). */
  onAdd: (name: string, category: SkillCategory) => string;
  onRemove: (id: string) => void;
}) {
  const { client, enabled } = useCvAi();
  const blocked = useAiBlocked();
  const [state, setState] = useState<State>({ status: 'idle' });
  const { industry, specialization, yearsOfExperience } = cv.target;
  const owned = new Set(cv.skills.map((s) => normalize(s.name)));

  if (enabled !== true) return null;

  if (!industry || !specialization) {
    return (
      <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
        Chọn Ngành nghề và Chuyên môn ở bước “AI hỗ trợ tạo CV” để nhận gợi ý kỹ năng từ AI.
      </p>
    );
  }

  async function load() {
    setState({ status: 'loading' });
    try {
      const data = await client.skills({
        industry,
        specialization,
        yearsOfExperience: yearsOfExperience ?? 0,
        language: cv.language,
        existingSkills: cv.skills.map((s) => s.name),
      });
      setState({ status: 'ready', data });
    } catch (error) {
      setState({ status: 'error', message: aiErrorMessage(error) });
    }
  }

  function add(name: string, group: (typeof GROUPS)[number], index: number) {
    if (state.status !== 'ready') return;
    const id = onAdd(name, group);
    client.feedback({
      requestId: state.data.requestId,
      accepted: true,
      item: `skills.${group}.${index}`,
    });
    toast.success(`Đã thêm kỹ năng “${name}”.`, {
      action: { label: 'Hoàn tác', onClick: () => onRemove(id) },
    });
  }

  function dismiss() {
    if (state.status === 'ready')
      client.feedback({ requestId: state.data.requestId, accepted: false });
    setState({ status: 'idle' });
  }

  if (state.status === 'idle') {
    return (
      <Button variant="outline" onClick={load} disabled={blocked}>
        <SparklesIcon /> Gợi ý kỹ năng bằng AI
      </Button>
    );
  }
  if (state.status === 'loading') {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" /> AI đang gợi ý kỹ năng cho {specialization}…
      </p>
    );
  }
  if (state.status === 'error') {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"
      >
        <span className="mr-auto">{state.message}</span>
        <Button size="sm" variant="outline" onClick={load} disabled={blocked}>
          Thử lại
        </Button>
      </div>
    );
  }

  const groups = GROUPS.map((group) => ({
    group,
    items: state.data[group]
      .map((name, index) => ({ name, index }))
      .filter(({ name }) => !owned.has(normalize(name))),
  })).filter((g) => g.items.length > 0);

  return (
    <section
      aria-label="Kỹ năng AI gợi ý"
      className="space-y-3 rounded-lg border border-brand/30 bg-brand-soft/60 p-3"
    >
      <div className="flex items-center gap-2">
        <p className="mr-auto flex items-center gap-1.5 text-xs font-semibold text-brand-strong">
          <SparklesIcon className="size-3.5" /> Kỹ năng AI gợi ý: bấm để thêm vào CV
        </p>
        <Button size="icon-sm" variant="ghost" onClick={dismiss} aria-label="Bỏ gợi ý kỹ năng">
          <XIcon />
        </Button>
      </div>
      {groups.length === 0 && (
        <p className="text-sm text-muted-foreground">Bạn đã thêm hết các kỹ năng gợi ý.</p>
      )}
      {groups.map(({ group, items }) => (
        <div key={group} className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">
            {SKILL_CATEGORY_LABELS.vi[group]}
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {items.map(({ name, index }) => (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => add(name, group, index)}
                  className="flex items-center gap-1 rounded-full border border-brand/40 bg-white py-0.5 pr-3 pl-2 text-sm transition hover:border-brand hover:bg-brand-soft focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <PlusIcon className="size-3.5 text-brand" /> {name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
