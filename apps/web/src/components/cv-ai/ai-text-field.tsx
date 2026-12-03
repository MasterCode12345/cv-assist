'use client';

import {
  IMPROVE_ACTION_LABELS,
  SUMMARY_TONES,
  SUMMARY_TONE_LABELS,
  type ImproveAction,
  type Language,
  type SummaryRequestInput,
  type SummaryTone,
} from '@cv-assist/cv-schema';
import { ChevronDownIcon, SparklesIcon, WandSparklesIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { TextAreaField } from '@/components/editor/fields';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAiBlocked, useCvAi } from './ai-context';
import { HighlightPlaceholders, SuggestionPanel } from './suggestion-panel';
import { useProposal } from './use-proposal';

const BLOCKED_TITLE = 'Bạn đã dùng hết lượt AI hôm nay hoặc AI đang tạm tắt.';

/** Menu "Cải thiện": sửa lỗi, chuyên nghiệp hơn, ngắn gọn hơn, dịch Việt ↔ Anh. */
export function ImproveMenu({
  disabled,
  onSelect,
}: {
  disabled: boolean;
  onSelect: (action: ImproveAction, target?: Language) => void;
}) {
  return (
    // modal={false}: menu modal gắn aria-hidden lên vùng chứa nút trong khi nút vẫn giữ focus
    // → Chrome báo "Blocked aria-hidden on an element because its descendant retained focus".
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button size="xs" variant="outline" disabled={disabled}>
          <WandSparklesIcon /> Cải thiện <ChevronDownIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Cải thiện bằng AI</DropdownMenuLabel>
        {(['fix', 'professional', 'shorten'] as const).map((action) => (
          <DropdownMenuItem key={action} onSelect={() => onSelect(action)}>
            {IMPROVE_ACTION_LABELS[action]}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => onSelect('translate', 'en')}>
          Dịch sang tiếng Anh
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onSelect('translate', 'vi')}>
          Dịch sang tiếng Việt
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const IMPROVE_LOADING: Record<ImproveAction, string> = {
  fix: 'AI đang sửa chính tả và ngữ pháp…',
  professional: 'AI đang viết lại cho chuyên nghiệp hơn…',
  shorten: 'AI đang rút gọn…',
  translate: 'AI đang dịch…',
};

/**
 * Ô văn bản dài có AI hỗ trợ: menu "Cải thiện" và (với mục tiêu nghề nghiệp) nút "Gợi ý bằng AI"
 * viết bằng stream. Đề xuất hiện ngay dưới ô với Dùng / Bỏ; không bao giờ tự ghi đè.
 */
export function AiTextareaField({
  label,
  name,
  value,
  onChange,
  maxLength,
  rows,
  placeholder,
  hint,
  className,
  language,
  item,
  summaryInput,
}: {
  label: string;
  /** Đường dẫn ô (data-field), xem Field. */
  name?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  rows?: number;
  placeholder?: string;
  hint?: ReactNode;
  className?: string;
  /** Ngôn ngữ CV (ngôn ngữ đầu ra của "Cải thiện"). */
  language: Language;
  /** Tên mục trong /feedback, ví dụ "basics.summary". */
  item: string;
  /** Có thì hiện nút "Gợi ý bằng AI" (stream mục tiêu nghề nghiệp). */
  summaryInput?: () => Omit<SummaryRequestInput, 'tone'>;
}) {
  const { client, enabled } = useCvAi();
  const blocked = useAiBlocked();
  const [tone, setTone] = useState<SummaryTone>('professional');
  const proposal = useProposal<string>({ current: value, apply: onChange });
  const busy = proposal.busy;

  function improve(action: ImproveAction, target?: Language) {
    proposal.start(IMPROVE_LOADING[action], async ({ signal }) => {
      const result = await client.improveText(
        { text: value, action, language: target ?? language },
        signal,
      );
      return {
        value: result.text,
        meta: { ...result, item: `${item}.${action}` },
      };
    });
  }

  function generate(withTone: SummaryTone) {
    if (!summaryInput) return;
    proposal.start('AI đang viết mục tiêu nghề nghiệp…', async ({ signal, onStream }) => {
      const result = await client.summary(
        { ...summaryInput(), tone: withTone },
        { signal, onDelta: onStream },
      );
      return {
        value: result.text.trim(),
        meta: { ...result, item: `${item}.generate` },
      };
    });
  }

  const controls =
    enabled === true ? (
      <span className="flex items-center gap-1.5" title={blocked ? BLOCKED_TITLE : undefined}>
        {summaryInput && (
          <Button
            size="xs"
            variant="outline"
            disabled={blocked || busy}
            onClick={() => generate(tone)}
          >
            <SparklesIcon /> Gợi ý bằng AI
          </Button>
        )}
        <ImproveMenu disabled={blocked || busy || !value.trim()} onSelect={improve} />
      </span>
    ) : null;

  return (
    <div className={className}>
      <TextAreaField
        label={label}
        {...(name ? { name } : {})}
        value={value}
        onChange={onChange}
        maxLength={maxLength}
        {...(rows ? { rows } : {})}
        {...(placeholder ? { placeholder } : {})}
        {...(hint ? { hint } : {})}
        aside={controls}
      />
      <div className="mt-2">
        <SuggestionPanel
          state={proposal.state}
          title="Gợi ý của AI"
          render={(text) => (
            <p className="whitespace-pre-line">
              <HighlightPlaceholders text={text} />
            </p>
          )}
          onUse={proposal.use}
          onDismiss={proposal.dismiss}
          onCancel={proposal.cancel}
          onUndo={proposal.undoApplied}
          canUndo={proposal.canUndo}
          onClose={proposal.close}
          footer={
            summaryInput &&
            proposal.state.status === 'ready' &&
            proposal.state.meta.item.endsWith('.generate') ? (
              <span className="ml-auto flex items-center gap-2">
                <Select value={tone} onValueChange={(v) => setTone(v as SummaryTone)}>
                  <SelectTrigger size="sm" className="h-7 w-36" aria-label="Giọng văn">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUMMARY_TONES.map((t) => (
                      <SelectItem key={t} value={t}>
                        Giọng {SUMMARY_TONE_LABELS[t].toLowerCase()}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={blocked}
                  onClick={() => generate(tone)}
                >
                  Viết lại
                </Button>
              </span>
            ) : null
          }
        />
      </div>
    </div>
  );
}
