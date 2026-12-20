import { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import type { LogoConfig, LogoPosition } from '../types/nd30.ts';
import {
  LOGO_POSITION_LABELS,
  MAX_LOGO_HEIGHT_MM,
  MIN_LOGO_HEIGHT_MM,
  getLogoDimensionsMm,
  processLogoFile,
} from '../utils/logoHelper.ts';

interface LogoControlPanelProps {
  logo?: LogoConfig;
  onChange: (next: LogoConfig | undefined) => void;
  title?: string;
  compact?: boolean;
}

export function LogoControlPanel({
  logo,
  onChange,
  title = 'Logo tiêu đề đơn vị',
  compact = false,
}: LogoControlPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setProcessing(true);
      setError(null);
      const next = await processLogoFile(file, logo);
      onChange(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xử lý ảnh logo.');
    } finally {
      setProcessing(false);
    }
  };

  const dims = logo ? getLogoDimensionsMm(logo) : null;

  return (
    <div
      className="nd30-subtle rounded-xl p-3 space-y-2.5"
      style={{ borderColor: 'var(--border)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
          {title} (.png, .jpg, .webp, .svg)
        </span>
        <div className="flex items-center gap-1.5">
          {logo && (
            <button
              type="button"
              onClick={() => onChange(undefined)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold text-rose-600 hover:bg-rose-500/10 cursor-pointer"
              title="Gỡ logo"
            >
              <Trash2 className="h-3 w-3" /> Xóa
            </button>
          )}
          <button
            type="button"
            disabled={processing}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[10px] font-semibold transition cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
              border: '1px solid var(--border)',
            }}
          >
            <ImagePlus className="h-3 w-3" />
            {processing ? 'Đang tối ưu...' : logo ? 'Đổi ảnh logo' : 'Tải logo lên'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {logo && (
        <div className={`grid gap-2.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-[auto_1fr]'} items-center`}>
          <div
            className="flex items-center justify-center rounded-lg p-2 border bg-white shrink-0"
            style={{ borderColor: 'var(--border)', minWidth: compact ? undefined : '96px' }}
          >
            <img
              src={logo.dataUrl}
              alt="Logo đơn vị"
              className="max-h-12 max-w-[140px] object-contain"
            />
          </div>

          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={logo.enabled}
                  onChange={(e) => onChange({ ...logo, enabled: e.target.checked })}
                  className="h-3.5 w-3.5 accent-indigo-600 rounded"
                />
                <span>Hiển thị logo trên văn bản</span>
              </label>
              {dims && (
                <span className="font-mono text-[10px]" style={{ color: 'var(--text-faint)' }}>
                  {dims.widthMm} × {dims.heightMm} mm ({logo.widthPx}×{logo.heightPx}px PNG)
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-semibold mb-0.5" style={{ color: 'var(--text-faint)' }}>
                  Vị trí logo
                </label>
                <select
                  value={logo.position}
                  onChange={(e) =>
                    onChange({ ...logo, position: e.target.value as LogoPosition })
                  }
                  className="w-full rounded-lg px-2 py-1 text-[11px] outline-none"
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                  }}
                >
                  {(Object.keys(LOGO_POSITION_LABELS) as LogoPosition[]).map((pos) => (
                    <option key={pos} value={pos}>
                      {LOGO_POSITION_LABELS[pos]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between text-[10px] font-semibold mb-0.5" style={{ color: 'var(--text-faint)' }}>
                  <span>Chiều cao logo</span>
                  <span className="font-mono">{logo.heightMm}mm</span>
                </div>
                <input
                  type="range"
                  min={MIN_LOGO_HEIGHT_MM}
                  max={MAX_LOGO_HEIGHT_MM}
                  step={1}
                  value={logo.heightMm}
                  onChange={(e) =>
                    onChange({ ...logo, heightMm: Number(e.target.value) })
                  }
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
        className="hidden"
        onChange={handleFile}
      />
    </div>
  );
}
