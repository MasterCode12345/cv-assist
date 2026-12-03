'use client';

import type { Cv } from '@cv-assist/cv-schema';
import { createContext, useContext } from 'react';

/** CV hiện tại của trình soạn, cho các thành phần AI cần ngữ cảnh (ngôn ngữ, định hướng, CV rút gọn). */
export const EditorCvContext = createContext<Cv | null>(null);

export function useEditorCv(): Cv {
  const cv = useContext(EditorCvContext);
  if (!cv) throw new Error('useEditorCv phải nằm trong trình soạn CV.');
  return cv;
}
