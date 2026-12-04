/*
 * Bảng giá model để trang thống kê tính CHI PHÍ ƯỚC TÍNH (USD / 1 triệu token).
 * Đây chỉ là ước tính: giá do provider quyết định và có thể đổi bất cứ lúc nào; hóa đơn thật
 * (Google Cloud Billing…) mới là số chính xác. Đổi model hay provider thì thêm dòng ở đây,
 * ghi nguồn và sửa MODEL_PRICES_CHECKED_AT. Model không có trong bảng: trang thống kê ghi
 * "chưa có giá" và không cộng vào tổng.
 */

export interface ModelPrice {
  /** USD cho 1 triệu token đầu vào. */
  inputPerMillionUsd: number;
  /** USD cho 1 triệu token đầu ra (Gemini tính cả token "thinking" vào đây). */
  outputPerMillionUsd: number;
}

/** Ngày đối chiếu bảng giá lần cuối. */
export const MODEL_PRICES_CHECKED_AT = '2026-12-04';

export const MODEL_PRICES: Readonly<Record<string, ModelPrice>> = {
  // https://ai.google.dev/gemini-api/docs/pricing — gói Standard, trả phí (2026-12-04).
  // Key miễn phí không bị tính tiền, nhưng bảng thống kê vẫn ước tính như khi trả phí.
  'gemini-3.5-flash-lite': { inputPerMillionUsd: 0.3, outputPerMillionUsd: 2.5 },
  // Model giả (CV_AI_PROVIDER=mock): không tốn tiền
  'mock-main': { inputPerMillionUsd: 0, outputPerMillionUsd: 0 },
  'mock-fast': { inputPerMillionUsd: 0, outputPerMillionUsd: 0 },
};

/** Chi phí ước tính (USD); null nếu model chưa có trong bảng giá. */
export function estimateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
  prices: Readonly<Record<string, ModelPrice>> = MODEL_PRICES,
): number | null {
  const price = prices[model];
  if (!price) return null;
  return (
    (inputTokens / 1_000_000) * price.inputPerMillionUsd +
    (outputTokens / 1_000_000) * price.outputPerMillionUsd
  );
}
