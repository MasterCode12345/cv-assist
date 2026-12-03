import { describe, expect, it } from 'vitest';
import {
  createEmptyCv,
  createListItem,
  findPlaceholders,
  hasPlaceholder,
  splitPlaceholders,
} from '../src/index.js';

describe('placeholder', () => {
  it('nhận [tên công ty], [X%]; bỏ qua ngoặc rỗng, lồng ngoặc, xuống dòng', () => {
    expect(hasPlaceholder('Tăng doanh số [X%] trong quý')).toBe(true);
    expect(hasPlaceholder('Không có gì')).toBe(false);
    expect(hasPlaceholder('[]')).toBe(false);
    expect(hasPlaceholder('[a\nb]')).toBe(false);
  });

  it('splitPlaceholders nối lại đúng chuỗi gốc', () => {
    const text = 'Mong muốn phát triển tại [tên công ty], tăng [X%] doanh số.';
    const parts = splitPlaceholders(text);
    expect(parts.map((p) => p.text).join('')).toBe(text);
    expect(parts.filter((p) => p.placeholder).map((p) => p.text)).toEqual([
      '[tên công ty]',
      '[X%]',
    ]);
  });

  it('findPlaceholders trả đường dẫn trường và đoạn chữ xung quanh', () => {
    const cv = createEmptyCv();
    cv.basics.summary = 'Nhân sự Marketing mong muốn đóng góp tại [tên công ty].';
    cv.work = [
      createListItem('work', {
        name: 'Công ty A',
        highlights: ['Tăng doanh số [X%] so với cùng kỳ.', 'Không có placeholder.'],
      }),
    ];
    expect(findPlaceholders(cv)).toEqual([
      {
        field: 'basics.summary',
        placeholder: '[tên công ty]',
        context: '…mong muốn đóng góp tại [tên công ty].',
      },
      {
        field: 'work.0.highlights.0',
        placeholder: '[X%]',
        context: 'Tăng doanh số [X%] so với cùng kỳ.',
      },
    ]);
  });

  it('không tìm trong ảnh đại diện, mẫu CV, định hướng', () => {
    const cv = createEmptyCv();
    cv.target.specialization = '[không phải chữ người dùng gõ]';
    expect(findPlaceholders(cv)).toEqual([]);
  });
});
