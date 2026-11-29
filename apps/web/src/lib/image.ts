import { LIMITS } from '@cv-assist/cv-schema';

/**
 * Cắt ảnh đại diện thành hình vuông ở giữa, thu nhỏ và nén JPEG → data URL.
 * Chạy hoàn toàn trên trình duyệt; ảnh không được gửi đi đâu.
 */
export async function resizeAvatarToDataUrl(file: File, size = 480, quality = 0.85) {
  if (!file.type.startsWith('image/')) throw new Error('Vui lòng chọn file ảnh (PNG hoặc JPG).');
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const output = Math.min(size, side);
    const canvas = document.createElement('canvas');
    canvas.width = output;
    canvas.height = output;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      output,
      output,
    );
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length > LIMITS.imageDataUrl) {
      throw new Error('Ảnh quá lớn sau khi nén, vui lòng chọn ảnh khác.');
    }
    return dataUrl;
  } finally {
    bitmap.close();
  }
}
