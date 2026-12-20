import { useEffect, useRef } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Columns3,
  Eye,
  Grid3x3,
  GripVertical,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import type { ContentBlock, TableAlignment } from '../types/nd30.ts';
import {
  evenColumnWidths,
  inferColumnAlignment,
  normalizeColumnWidths,
  resizeAdjacentColumns,
} from '../utils/blocks.ts';

type TableBlockData = Extract<ContentBlock, { type: 'table' }>;

const ALIGN_CYCLE: TableAlignment[] = ['left', 'center', 'right'];
const ROW_PRESETS = [
  { label: 'Tự động', value: 0 },
  { label: '12mm', value: 12 },
  { label: '25mm', value: 25 },
];

function AutoCellTextarea({
  value,
  onChange,
  placeholder,
  className = '',
  minHeightPx = 28,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  minHeightPx?: number;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(minHeightPx, el.scrollHeight)}px`;
  }, [value, minHeightPx]);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      rows={1}
      className={`w-full resize-none overflow-hidden bg-transparent outline-none leading-snug ${className}`}
    />
  );
}

interface TableBlockEditorProps {
  block: TableBlockData;
  blockIndex: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  isDragOver: boolean;
  isDragging: boolean;
  containerRef: (el: HTMLDivElement | null) => void;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onChange: (next: TableBlockData) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
  onJumpToPreview?: () => void;
}

export function TableBlockEditor({
  block,
  blockIndex,
  canMoveUp,
  canMoveDown,
  isDragOver,
  isDragging,
  containerRef,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  onChange,
  onMove,
  onRemove,
  onJumpToPreview,
}: TableBlockEditorProps) {
  const tableElRef = useRef<HTMLTableElement | null>(null);
  const colCount = Math.max(1, block.headers.length);
  const totalRows = 1 + block.rows.length;

  const widths = normalizeColumnWidths(block.columnWidths, colCount);
  const rowHeights = Array.from({ length: totalRows }, (_, i) => block.rowHeights?.[i] ?? 0);
  const aligns: TableAlignment[] = block.headers.map(
    (h, cIdx) => block.alignments?.[cIdx] ?? inferColumnAlignment(h)
  );
  const isBordered = block.bordered !== false;

  const setHeader = (cIdx: number, value: string) => {
    const headers = [...block.headers];
    headers[cIdx] = value;
    onChange({ ...block, headers });
  };

  const setCell = (rIdx: number, cIdx: number, value: string) => {
    const rows = block.rows.map((r, ri) =>
      ri === rIdx ? r.map((cell, ci) => (ci === cIdx ? value : cell)) : r
    );
    onChange({ ...block, rows });
  };

  const setRowHeight = (rowIdx: number, mm: number) => {
    const safeMm = isNaN(mm) || mm <= 0 ? 0 : Math.min(120, +mm.toFixed(1));
    const nextHeights = [...rowHeights];
    nextHeights[rowIdx] = safeMm;
    onChange({ ...block, rowHeights: nextHeights });
  };

  const cycleAlign = (cIdx: number) => {
    const nextAlign =
      ALIGN_CYCLE[(ALIGN_CYCLE.indexOf(aligns[cIdx]) + 1) % ALIGN_CYCLE.length];
    const nextAligns = [...aligns];
    nextAligns[cIdx] = nextAlign;
    onChange({ ...block, alignments: nextAligns });
  };

  const addRow = () => {
    const newRow = block.headers.map((h, ci) =>
      ci === 0 && /^(stt|tt)$/i.test(h.trim()) ? String(block.rows.length + 1) : ''
    );
    onChange({
      ...block,
      rows: [...block.rows, newRow],
      rowHeights: [...rowHeights, 0],
    });
  };

  const removeRow = (rIdx: number) => {
    if (block.rows.length <= 1) return;
    onChange({
      ...block,
      rows: block.rows.filter((_, i) => i !== rIdx),
      rowHeights: rowHeights.filter((_, i) => i !== rIdx + 1),
    });
  };

  const addCol = () => {
    const nextColCount = colCount + 1;
    onChange({
      ...block,
      headers: [...block.headers, `Cột ${nextColCount}`],
      rows: block.rows.map((r) => [...r, '']),
      alignments: [...aligns, 'left'],
      columnWidths: normalizeColumnWidths([...widths, 100 / nextColCount], nextColCount),
    });
  };

  const removeCol = (cIdx: number) => {
    if (colCount <= 1) return;
    const nextWidths = widths.filter((_, i) => i !== cIdx);
    onChange({
      ...block,
      headers: block.headers.filter((_, i) => i !== cIdx),
      rows: block.rows.map((r) => r.filter((_, i) => i !== cIdx)),
      alignments: aligns.filter((_, i) => i !== cIdx),
      columnWidths: normalizeColumnWidths(nextWidths, colCount - 1),
    });
  };

  const startColumnResize = (e: React.MouseEvent, colIdx: number) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const tableWidth = tableElRef.current?.getBoundingClientRect().width || 480;
    const initialWidths = [...widths];

    const onMoveMouse = (ev: MouseEvent) => {
      const deltaPx = ev.clientX - startX;
      const deltaPct = (deltaPx / tableWidth) * 100;
      const resized = resizeAdjacentColumns(initialWidths, colIdx, deltaPct, 8);
      onChange({ ...block, columnWidths: resized });
    };

    const onUpMouse = () => {
      window.removeEventListener('mousemove', onMoveMouse);
      window.removeEventListener('mouseup', onUpMouse);
    };

    window.addEventListener('mousemove', onMoveMouse);
    window.addEventListener('mouseup', onUpMouse);
  };

  const startRowResize = (e: React.MouseEvent, rowIdx: number, currentEl: HTMLTableRowElement | null) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const currentPx = currentEl?.getBoundingClientRect().height || 32;
    const startMm = rowHeights[rowIdx] > 0 ? rowHeights[rowIdx] : currentPx / 3.7795;

    const onMoveMouse = (ev: MouseEvent) => {
      const deltaMm = (ev.clientY - startY) / 3.7795;
      const nextMm = Math.max(8, Math.min(100, +(startMm + deltaMm).toFixed(1)));
      const nextHeights = [...rowHeights];
      nextHeights[rowIdx] = nextMm;
      onChange({ ...block, rowHeights: nextHeights });
    };

    const onUpMouse = () => {
      window.removeEventListener('mousemove', onMoveMouse);
      window.removeEventListener('mouseup', onUpMouse);
    };

    window.addEventListener('mousemove', onMoveMouse);
    window.addEventListener('mouseup', onUpMouse);
  };

  return (
    <div
      ref={containerRef}
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className="rounded-xl p-3 space-y-2.5 transition"
      style={{
        backgroundColor: 'var(--accent-soft)',
        border: `1px solid ${isDragOver ? 'var(--accent)' : 'var(--border)'}`,
        boxShadow: isDragOver ? '0 0 0 2px var(--accent-soft)' : undefined,
        opacity: isDragging ? 0.65 : 1,
      }}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide cursor-grab active:cursor-grabbing"
          style={{ color: 'var(--accent)' }}
          title="Kéo để di chuyển bảng giữa các khối"
        >
          <GripVertical className="h-3.5 w-3.5" />
          <Table2 className="h-3.5 w-3.5" /> Bảng #{blockIndex + 1} ({block.rows.length}×{colCount})
        </span>

        <div className="flex flex-wrap items-center gap-1">
          {onJumpToPreview && (
            <button
              type="button"
              onClick={onJumpToPreview}
              className="rounded p-1 hover:bg-indigo-500/15 cursor-pointer"
              style={{ color: 'var(--accent)' }}
              title="Cuộn xem trước tới bảng này"
              aria-label="Cuộn xem trước tới bảng này"
            >
              <Eye className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onChange({ ...block, bordered: !isBordered })}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
            style={{
              backgroundColor: isBordered ? 'var(--surface)' : 'var(--accent)',
              color: isBordered ? 'var(--text)' : '#ffffff',
              border: '1px solid var(--border)',
            }}
            title="Bật/tắt viền bảng (tắt viền rất tiện cho bảng ký duyệt nhiều cột)"
          >
            <Grid3x3 className="h-2.5 w-2.5" />
            {isBordered ? 'Viền: Bật' : 'Viền: Tắt'}
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...block, columnWidths: evenColumnWidths(colCount) })}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
            title="Chia đều độ rộng tất cả các cột"
          >
            <Columns3 className="h-2.5 w-2.5" /> Chia đều cột
          </button>
          <button
            type="button"
            onClick={addRow}
            className="rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            + Hàng
          </button>
          <button
            type="button"
            onClick={addCol}
            className="rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            + Cột
          </button>
          {canMoveUp && (
            <button
              type="button"
              onClick={() => onMove(-1)}
              className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              title="Di chuyển lên"
            >
              <ArrowUp className="h-3 w-3" />
            </button>
          )}
          {canMoveDown && (
            <button
              type="button"
              onClick={() => onMove(1)}
              className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              title="Di chuyển xuống"
            >
              <ArrowDown className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={onRemove}
            className="rounded p-1 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
            title="Xóa bảng (tự gộp 2 khối văn bản liền kề)"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Caption input */}
      <input
        type="text"
        value={block.caption || ''}
        onChange={(e) => onChange({ ...block, caption: e.target.value })}
        placeholder="Tiêu đề bảng (tùy chọn, VD: Bảng 1. Tiến độ triển khai)"
        className="w-full rounded-lg px-2.5 py-1.5 text-[11px] outline-none"
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--border)',
          color: 'var(--text)',
        }}
      />

      {/* Resizable Multiline Table Grid */}
      <div
        className="thin-scroll overflow-x-auto rounded-lg border"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        <table
          ref={tableElRef}
          className="w-max min-w-full border-collapse text-[11px] table-fixed"
        >
          <colgroup>
            {widths.map((w, i) => (
              <col key={i} style={{ width: `${Math.max(110, Math.round(w * 5))}px` }} />
            ))}
            <col style={{ width: '98px' }} />
          </colgroup>
          <thead>
            <tr
              style={{
                backgroundColor: 'var(--surface-subtle)',
                height: rowHeights[0] > 0 ? `${rowHeights[0]}mm` : undefined,
              }}
            >
              {block.headers.map((h, cIdx) => {
                const align = aligns[cIdx];
                const AlignIcon =
                  align === 'center' ? AlignCenter : align === 'right' ? AlignRight : AlignLeft;
                return (
                  <th
                    key={cIdx}
                    className="relative border-b border-r p-1.5 min-w-[110px] align-top select-none"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-start gap-1">
                      <AutoCellTextarea
                        value={h}
                        onChange={(v) => setHeader(cIdx, v)}
                        placeholder="Tiêu đề cột"
                        className="font-bold text-center"
                        minHeightPx={24}
                      />
                      <div className="flex flex-col gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => cycleAlign(cIdx)}
                          className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                          title={`Căn lề cột: ${align} (bấm để đổi)`}
                        >
                          <AlignIcon className="h-3 w-3" />
                        </button>
                        {colCount > 1 && (
                          <button
                            type="button"
                            onClick={() => removeCol(cIdx)}
                            className="rounded p-0.5 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            title="Xóa cột"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div
                      className="mt-1 text-center font-mono text-[9px]"
                      style={{ color: 'var(--text-faint)' }}
                    >
                      {widths[cIdx]}%
                    </div>

                    {/* Right-edge column drag handle */}
                    {cIdx < colCount - 1 && (
                      <div
                        onMouseDown={(e) => startColumnResize(e, cIdx)}
                        className="absolute top-0 right-[-3px] h-full w-[7px] z-10 cursor-col-resize hover:bg-indigo-500/40 transition-colors"
                        title="Kéo sang trái/phải để đổi độ rộng cột"
                      />
                    )}
                    {/* Bottom-edge row height drag handle for header row */}
                    <div
                      onMouseDown={(e) =>
                        startRowResize(
                          e,
                          0,
                          (e.currentTarget.closest('tr') as HTMLTableRowElement | null)
                        )
                      }
                      className="absolute bottom-[-3px] left-0 w-full h-[6px] z-10 cursor-row-resize hover:bg-indigo-500/30 transition-colors"
                      title="Kéo lên/xuống để đổi chiều cao hàng tiêu đề"
                    />
                  </th>
                );
              })}
              {/* Row height control column for header row */}
              <th
                className="relative border-b p-1 align-middle text-[9px] font-medium"
                style={{ borderColor: 'var(--border)', color: 'var(--text-faint)' }}
              >
                <div className="flex flex-col items-center gap-0.5">
                  <span>Cao (mm)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={rowHeights[0] || ''}
                    placeholder="Auto"
                    onChange={(e) => setRowHeight(0, Number(e.target.value))}
                    className="w-12 rounded border px-1 py-0.5 text-center font-mono text-[9px] outline-none"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  />
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rIdx) => {
              const hIdx = rIdx + 1;
              return (
                <tr
                  key={rIdx}
                  style={{
                    height: rowHeights[hIdx] > 0 ? `${rowHeights[hIdx]}mm` : undefined,
                  }}
                >
                  {block.headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="relative border-b border-r p-1.5 min-w-[110px] align-top"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <AutoCellTextarea
                        value={row[cIdx] ?? ''}
                        onChange={(v) => setCell(rIdx, cIdx, v)}
                        className={
                          aligns[cIdx] === 'center'
                            ? 'text-center'
                            : aligns[cIdx] === 'right'
                              ? 'text-right'
                              : 'text-left'
                        }
                        minHeightPx={26}
                      />
                      {/* Bottom-edge row height drag handle */}
                      <div
                        onMouseDown={(e) =>
                          startRowResize(
                            e,
                            hIdx,
                            (e.currentTarget.closest('tr') as HTMLTableRowElement | null)
                          )
                        }
                        className="absolute bottom-[-3px] left-0 w-full h-[6px] z-10 cursor-row-resize hover:bg-indigo-500/30 transition-colors"
                        title="Kéo lên/xuống để đổi chiều cao hàng"
                      />
                    </td>
                  ))}
                  {/* Row height input + presets + delete row */}
                  <td
                    className="border-b p-1 align-top text-center"
                    style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
                  >
                    <div className="flex flex-col items-center gap-1">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={rowHeights[hIdx] || ''}
                          placeholder="Auto"
                          onChange={(e) => setRowHeight(hIdx, Number(e.target.value))}
                          className="w-12 rounded border px-1 py-0.5 text-center font-mono text-[9px] outline-none"
                          style={{
                            backgroundColor: 'var(--surface)',
                            borderColor: 'var(--border)',
                            color: 'var(--text)',
                          }}
                          title="Chiều cao tối thiểu hàng (mm); để trống = tự động"
                        />
                        {block.rows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeRow(rIdx)}
                            className="rounded p-0.5 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            title="Xóa hàng"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap justify-center gap-0.5">
                        {ROW_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setRowHeight(hIdx, preset.value)}
                            className="rounded px-1 py-[1px] text-[8.5px] font-medium cursor-pointer"
                            style={{
                              backgroundColor:
                                rowHeights[hIdx] === preset.value
                                  ? 'var(--accent)'
                                  : 'var(--surface)',
                              color:
                                rowHeights[hIdx] === preset.value
                                  ? '#ffffff'
                                  : 'var(--text-muted)',
                              border: '1px solid var(--border)',
                            }}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
        Mẹo: Kéo mép phải tiêu đề cột để chỉnh % độ rộng (tối thiểu 8%) · Kéo mép dưới hàng để chỉnh chiều cao mm · Nhấn <strong>Enter</strong> để xuống dòng trong ô.
      </div>
    </div>
  );
}
