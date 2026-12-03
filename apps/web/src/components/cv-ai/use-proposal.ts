'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { aiErrorMessage, CvAiError } from './client';
import { useCvAi } from './ai-context';

/** Thông tin đi kèm một đề xuất của AI. */
export interface ProposalMeta {
  requestId: string;
  model: string;
  fallbackFrom: string | null;
  /** Mục cụ thể ghi vào /feedback, ví dụ "text", "summary", "bullets". */
  item: string;
}

export type ProposalState<T> =
  | { status: 'idle' }
  | { status: 'loading'; label: string }
  | { status: 'streaming'; text: string }
  | { status: 'ready'; value: T; meta: ProposalMeta }
  | { status: 'error'; message: string; retry: () => void }
  | { status: 'applied'; previous: T; applied: T; meta: ProposalMeta };

/**
 * Vòng đời một đề xuất của AI cho MỘT ô: tải → đề xuất → Dùng / Bỏ → (Hoàn tác).
 * AI không bao giờ tự ghi đè: chỉ khi người dùng bấm Dùng thì `apply` mới đổi nội dung.
 * Mỗi lần Dùng hoặc Bỏ đều gửi /feedback.
 */
export function useProposal<T>(options: {
  /** Giá trị hiện tại của ô (để hoàn tác đúng và biết người dùng đã sửa tiếp hay chưa). */
  current: T;
  apply: (value: T) => void;
  equals?: (a: T, b: T) => boolean;
}) {
  const { client } = useCvAi();
  const [state, setState] = useState<ProposalState<T>>({ status: 'idle' });
  const controllerRef = useRef<AbortController | null>(null);
  const equals = options.equals ?? Object.is;
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => () => controllerRef.current?.abort(), []);

  const start = useCallback(
    (
      label: string,
      task: (helpers: {
        signal: AbortSignal;
        onStream: (text: string) => void;
      }) => Promise<{ value: T; meta: ProposalMeta }>,
    ) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      const run = async () => {
        setState({ status: 'loading', label });
        try {
          const result = await task({
            signal: controller.signal,
            onStream: (text) => setState({ status: 'streaming', text }),
          });
          if (!controller.signal.aborted) setState({ status: 'ready', ...result });
        } catch (error) {
          if (
            controller.signal.aborted ||
            (error instanceof CvAiError && error.code === 'CANCELLED')
          ) {
            setState({ status: 'idle' });
            return;
          }
          setState({ status: 'error', message: aiErrorMessage(error), retry: () => void run() });
        }
      };
      void run();
    },
    [],
  );

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    setState({ status: 'idle' });
  }, []);

  const undo = useCallback(
    (previous: T, applied: T, meta?: ProposalMeta) => {
      if (!equals(latest.current.current, applied)) {
        toast.info('Nội dung đã thay đổi sau khi dùng gợi ý nên không hoàn tác được.');
        return;
      }
      latest.current.apply(previous);
      setState({ status: 'idle' });
      if (meta)
        client.feedback({ requestId: meta.requestId, accepted: false, item: `${meta.item}.undo` });
      toast.success('Đã hoàn tác.');
    },
    [client, equals],
  );

  const use = useCallback(() => {
    if (state.status !== 'ready') return;
    const previous = latest.current.current;
    const { value, meta } = state;
    latest.current.apply(value);
    setState({ status: 'applied', previous, applied: value, meta });
    client.feedback({ requestId: meta.requestId, accepted: true, item: meta.item });
    toast.success('Đã dùng gợi ý của AI.', {
      action: { label: 'Hoàn tác', onClick: () => undo(previous, value, meta) },
    });
  }, [client, state, undo]);

  const dismiss = useCallback(() => {
    if (state.status === 'ready') {
      client.feedback({ requestId: state.meta.requestId, accepted: false, item: state.meta.item });
    }
    controllerRef.current?.abort();
    setState({ status: 'idle' });
  }, [client, state]);

  /** Hoàn tác chỉ còn ý nghĩa khi người dùng chưa sửa tiếp nội dung vừa dùng. */
  const canUndo = state.status === 'applied' && equals(options.current, state.applied);

  return {
    state,
    start,
    cancel,
    use,
    dismiss,
    canUndo,
    undoApplied: () =>
      state.status === 'applied' && undo(state.previous, state.applied, state.meta),
    close: () => setState({ status: 'idle' }),
    busy: state.status === 'loading' || state.status === 'streaming',
  };
}
