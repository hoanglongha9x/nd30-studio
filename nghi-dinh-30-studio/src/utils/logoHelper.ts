import type { LogoConfig, LogoPosition } from '../types/nd30.ts';

export const MAX_LOGO_WIDTH_PX = 480;
export const DEFAULT_LOGO_HEIGHT_MM = 16;
export const MIN_LOGO_HEIGHT_MM = 10;
export const MAX_LOGO_HEIGHT_MM = 28;
export const MM_TO_PX_96DPI = 3.7795;

export const LOGO_POSITION_LABELS: Record<LogoPosition, string> = {
  'top-left': 'Trên cùng bên trái (khuyên dùng logo ngang)',
  'above-org': 'Phía trên tên cơ quan ban hành',
  'left-of-org': 'Bên trái tên cơ quan ban hành',
};

export function getLogoDimensionsMm(logo: LogoConfig): {
  widthMm: number;
  heightMm: number;
} {
  const safeH = Math.max(
    MIN_LOGO_HEIGHT_MM,
    Math.min(MAX_LOGO_HEIGHT_MM, logo.heightMm || DEFAULT_LOGO_HEIGHT_MM)
  );
  const ratio =
    logo.widthPx > 0 && logo.heightPx > 0 ? logo.widthPx / logo.heightPx : 1;
  return {
    widthMm: +(safeH * ratio).toFixed(2),
    heightMm: safeH,
  };
}

export function getLogoDimensionsPx96(logo: LogoConfig): {
  width: number;
  height: number;
} {
  const { widthMm, heightMm } = getLogoDimensionsMm(logo);
  return {
    width: Math.max(1, Math.round(widthMm * MM_TO_PX_96DPI)),
    height: Math.max(1, Math.round(heightMm * MM_TO_PX_96DPI)),
  };
}

/**
 * Pure helper converting a base64 PNG dataUrl to Uint8Array.
 * Works identically in browsers and Node.js.
 */
export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const parts = dataUrl.split(',');
  const base64 = parts.length > 1 ? parts[1] : parts[0];
  if (typeof atob === 'function') {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  // Node fallback
  return new Uint8Array(Buffer.from(base64, 'base64'));
}

/**
 * Reads an uploaded image (.png, .jpg, .webp, .svg), draws it onto a <canvas>
 * capped at max width 480px (preserving exact aspect ratio), and exports a clean PNG dataUrl
 * to prevent localStorage bloat and ensure lossless Word ImageRun compatibility.
 */
export function processLogoFile(
  file: File,
  existing?: Partial<LogoConfig>
): Promise<LogoConfig> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh logo.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Dữ liệu ảnh logo rỗng.'));
        return;
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onerror = () =>
        reject(new Error('Định dạng ảnh không hợp lệ. Vui lòng chọn .png, .jpg, .webp hoặc .svg.'));
      img.onload = () => {
        const natW = img.naturalWidth || img.width || 240;
        const natH = img.naturalHeight || img.height || 80;
        const scale = natW > MAX_LOGO_WIDTH_PX ? MAX_LOGO_WIDTH_PX / natW : 1;
        const targetW = Math.max(1, Math.round(natW * scale));
        const targetH = Math.max(1, Math.round(natH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ canvas để tối ưu logo.'));
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const pngDataUrl = canvas.toDataURL('image/png');
        resolve({
          enabled: true,
          dataUrl: pngDataUrl,
          widthPx: targetW,
          heightPx: targetH,
          position: existing?.position ?? 'top-left',
          heightMm: existing?.heightMm ?? DEFAULT_LOGO_HEIGHT_MM,
        });
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
