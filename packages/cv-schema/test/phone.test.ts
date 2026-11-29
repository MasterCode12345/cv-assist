import { describe, expect, it } from 'vitest';
import { formatPhone, normalizePhoneVN, toVnNationalNumber } from '../src/index.js';

describe('normalizePhoneVN (+84)', () => {
  it.each([
    ['0912345678', '+84912345678'],
    ['0912 345 678', '+84912345678'],
    ['0912.345.678', '+84912345678'],
    ['(091) 234-5678', '+84912345678'],
    ['+84 912 345 678', '+84912345678'],
    ['+84 0912 345 678', '+84912345678'],
    ['84912345678', '+84912345678'],
    ['0084912345678', '+84912345678'],
    ['0387654321', '+84387654321'],
    ['024 3812 3456', '+842438123456'],
  ])('%s → %s', (input, expected) => {
    expect(normalizePhoneVN(input)).toBe(expected);
  });

  it.each([
    [''],
    ['12345'],
    ['0123456789'], // đầu số 01x đã ngừng dùng
    ['091234567'], // thiếu số
    ['09123456789'], // thừa số
    ['+1 415 555 0100'], // số nước ngoài
    ['0912abc678'],
  ])('trả về null với %s', (input) => {
    expect(normalizePhoneVN(input)).toBeNull();
    expect(toVnNationalNumber(input)).toBeNull();
  });
});

describe('formatPhone', () => {
  it('định dạng theo ngôn ngữ CV', () => {
    expect(formatPhone('+84912345678', 'vi')).toBe('0912 345 678');
    expect(formatPhone('+84912345678', 'en')).toBe('+84 912 345 678');
    expect(formatPhone('0912345678', 'en')).toBe('+84 912 345 678');
    expect(formatPhone('+842438123456', 'vi')).toBe('024 3812 3456');
    expect(formatPhone('+842438123456', 'en')).toBe('+84 24 3812 3456');
  });

  it('giữ nguyên số không nhận ra', () => {
    expect(formatPhone(' +1 415 555 0100 ', 'vi')).toBe('+1 415 555 0100');
  });
});
