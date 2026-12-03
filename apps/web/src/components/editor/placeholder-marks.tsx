'use client';

import { hasPlaceholder, splitPlaceholders } from '@cv-assist/cv-schema';
import { Fragment, useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';

/*
 * Tô vàng placeholder [ ] NGAY TRONG ô nhập (input/textarea không tô màu một phần chữ được).
 * Một lớp chữ trong suốt nằm đè lên ô, cùng phông chữ, lề, cỡ, vị trí cuộn với ô; chỉ phần
 * placeholder có nền vàng. mix-blend-multiply giữ chữ đen của ô hiện rõ trên nền vàng.
 * Lớp này không nhận chuột/bàn phím (pointer-events-none, aria-hidden) và không in ra.
 */

const COPIED = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'wordSpacing',
  'lineHeight',
  'textTransform',
  'textIndent',
  'textAlign',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'tabSize',
] as const;

export function PlaceholderMarks({
  value,
  target,
  multiline,
}: {
  value: string;
  target: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  multiline: boolean;
}) {
  const [style, setStyle] = useState<CSSProperties | null>(null);
  const [scroll, setScroll] = useState({ top: 0, left: 0 });
  const show = hasPlaceholder(value);

  useLayoutEffect(() => {
    const el = target.current;
    if (!show || !el) return;
    const measure = () => {
      const computed = getComputedStyle(el);
      const next: Record<string, string> = {};
      for (const key of COPIED) next[key] = computed[key];
      // Thanh cuộn dọc của ô (nếu có) chiếm chỗ bên phải: chừa đúng chừng đó
      const scrollbar =
        el.offsetWidth -
        el.clientWidth -
        parseFloat(computed.borderLeftWidth) -
        parseFloat(computed.borderRightWidth);
      if (scrollbar > 0) {
        next.paddingRight = `${parseFloat(computed.paddingRight) + scrollbar}px`;
      }
      setStyle(next as CSSProperties);
      setScroll({ top: el.scrollTop, left: el.scrollLeft });
    };
    measure();
    const onScroll = () => setScroll({ top: el.scrollTop, left: el.scrollLeft });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener('scroll', onScroll, { passive: true });
    // Ô một dòng: con trỏ di chuyển làm chữ cuộn ngang mà không có sự kiện scroll ở mọi trình duyệt
    el.addEventListener('input', onScroll);
    el.addEventListener('keyup', onScroll);
    el.addEventListener('select', onScroll);
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('input', onScroll);
      el.removeEventListener('keyup', onScroll);
      el.removeEventListener('select', onScroll);
    };
  }, [show, target, value]);

  if (!show || !style) return null;
  return (
    <div
      aria-hidden
      data-placeholder-marks
      className="pointer-events-none absolute inset-0 overflow-hidden border-solid border-transparent text-transparent mix-blend-multiply print:hidden"
      style={{
        ...style,
        whiteSpace: multiline ? 'pre-wrap' : 'pre',
        overflowWrap: multiline ? 'break-word' : 'normal',
        ...(multiline ? {} : { display: 'flex', alignItems: 'center' }),
      }}
    >
      <div
        style={{
          transform: `translate(${-scroll.left}px, ${-scroll.top}px)`,
          ...(multiline ? {} : { width: 'max-content' }),
        }}
      >
        {splitPlaceholders(value).map((part, i) =>
          part.placeholder ? (
            <mark key={i} className="rounded-[3px] bg-amber-200 text-transparent">
              {part.text}
            </mark>
          ) : (
            <Fragment key={i}>{part.text}</Fragment>
          ),
        )}
        {/* Xuống dòng cuối: giữ đúng chiều cao như textarea */}
        {multiline && value.endsWith('\n') ? ' ' : null}
      </div>
    </div>
  );
}
