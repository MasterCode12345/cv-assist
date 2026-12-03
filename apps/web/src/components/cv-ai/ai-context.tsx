'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createCvAiClient, type CvAiClient } from './client';

interface CvAiContextValue {
  client: CvAiClient;
  /** null = đang kiểm tra; false = AI đang tắt (ẩn mọi nút AI). */
  enabled: boolean | null;
  quota: { remaining: number; limit: number } | null;
}

const CvAiContext = createContext<CvAiContextValue | null>(null);

/** Bọc trình soạn: kiểm tra /api/cv-ai/status một lần và theo dõi số lượt AI còn lại. */
export function CvAiProvider({ children, baseUrl }: { children: ReactNode; baseUrl?: string }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [quota, setQuota] = useState<CvAiContextValue['quota']>(null);
  const client = useMemo(
    () =>
      createCvAiClient({
        ...(baseUrl ? { baseUrl } : {}),
        onQuota: (remaining, limit) => setQuota({ remaining, limit }),
      }),
    [baseUrl],
  );

  useEffect(() => {
    let active = true;
    client
      .status()
      .then((status) => active && setEnabled(status.aiEnabled))
      .catch(() => active && setEnabled(false));
    return () => {
      active = false;
    };
  }, [client]);

  return <CvAiContext.Provider value={{ client, enabled, quota }}>{children}</CvAiContext.Provider>;
}

export function useCvAi(): CvAiContextValue {
  const value = useContext(CvAiContext);
  if (!value) throw new Error('useCvAi phải nằm trong <CvAiProvider>.');
  return value;
}

/** Hết lượt trong ngày: khóa các nút AI để người dùng không bấm vô ích. */
export function useAiBlocked(): boolean {
  const { enabled, quota } = useCvAi();
  return enabled !== true || quota?.remaining === 0;
}
