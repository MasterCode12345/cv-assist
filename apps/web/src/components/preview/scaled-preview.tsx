'use client';

import type { Cv } from '@cv-assist/cv-schema';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { CvPreview } from './cv-preview';

/** 210mm ở 96 dpi. */
const A4_WIDTH_PX = 794;

/** Thu nhỏ trang A4 cho vừa chiều rộng khung chứa, giữ đúng tỉ lệ. */
export function ScaledPreview({ cv, className }: { cv: Cv; className?: string }) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ scale: 1, height: 0 });

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    // ResizeObserver gọi callback ngay khi bắt đầu quan sát, nên không cần đo thủ công
    const observer = new ResizeObserver(() => {
      const scale = Math.min(1, outer.clientWidth / A4_WIDTH_PX);
      setSize({ scale, height: inner.offsetHeight * scale });
    });
    observer.observe(outer);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={outerRef}
      className={cn('w-full overflow-hidden', className)}
      style={{ height: size.height || undefined }}
    >
      <div
        ref={innerRef}
        style={{
          width: A4_WIDTH_PX,
          transform: `scale(${size.scale})`,
          transformOrigin: 'top left',
        }}
      >
        <CvPreview cv={cv} className="shadow-md ring-1 ring-black/5" highlightPlaceholders />
      </div>
    </div>
  );
}
