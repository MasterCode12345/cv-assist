'use client';

import type { Language } from '@cv-assist/cv-schema';
import { ListChecksIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { useAiBlocked, useCvAi } from './ai-context';
import { HighlightPlaceholders, SuggestionPanel } from './suggestion-panel';
import { useProposal } from './use-proposal';

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * "Gợi ý bằng AI" cho mô tả kinh nghiệm / dự án: viết lại thành gạch đầu dòng (động từ + việc + kết quả).
 * Con số không có trong mô tả được thay bằng [ ] (chặn ở server); bấm Dùng mới thay danh sách gạch.
 * Dùng dạng render-prop: `button` đặt cạnh nhãn ô gạch đầu dòng, `panel` đặt ngay dưới ô.
 */
export function AiBulletsAssist({
  section,
  title,
  organization,
  description,
  highlights,
  onChange,
  language,
  item,
  children,
}: {
  section: 'experience' | 'project';
  title: string;
  organization: string;
  description: string;
  highlights: string[];
  onChange: (highlights: string[]) => void;
  language: Language;
  item: string;
  children: (parts: { button: ReactNode; panel: ReactNode }) => ReactNode;
}) {
  const { client, enabled } = useCvAi();
  const blocked = useAiBlocked();
  const proposal = useProposal<string[]>({
    current: highlights,
    apply: onChange,
    equals: sameList,
  });
  const source = [description.trim(), ...highlights.map((h) => h.trim()).filter(Boolean)]
    .filter(Boolean)
    .join('\n');

  function run() {
    proposal.start('AI đang viết lại thành gạch đầu dòng…', async ({ signal }) => {
      const result = await client.rewriteBullets(
        { section, title, organization, text: source.slice(0, 3000), language },
        signal,
      );
      return { value: result.bullets, meta: { ...result, item } };
    });
  }

  const button =
    enabled === true ? (
      <Button
        size="xs"
        variant="outline"
        disabled={blocked || proposal.busy || !source}
        title={!source ? 'Nhập mô tả công việc trước' : undefined}
        onClick={run}
      >
        <ListChecksIcon /> Gợi ý bằng AI
      </Button>
    ) : null;

  const hasPlaceholders =
    proposal.state.status === 'ready' && proposal.state.value.some((b) => /\[[^\]]+\]/.test(b));

  const panel = (
    <SuggestionPanel
      state={proposal.state}
      title="Gạch đầu dòng đề xuất"
      render={(bullets) => (
        <div className="space-y-1.5">
          <ul className="list-disc space-y-1 pl-5">
            {bullets.map((b, i) => (
              <li key={i}>
                <HighlightPlaceholders text={b} />
              </li>
            ))}
          </ul>
          {hasPlaceholders && (
            <p className="text-xs text-amber-800">
              Có chỗ <mark className="rounded bg-amber-100 px-0.5">[ ]</mark> cần bạn tự điền số
              liệu thật. AI không tự thêm số liệu.
            </p>
          )}
        </div>
      )}
      onUse={proposal.use}
      onDismiss={proposal.dismiss}
      onCancel={proposal.cancel}
      onUndo={proposal.undoApplied}
      canUndo={proposal.canUndo}
      onClose={proposal.close}
    />
  );

  return <>{children({ button, panel })}</>;
}
