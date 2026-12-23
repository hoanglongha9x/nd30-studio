import { useEffect, useRef, useState } from 'react';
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
  Merge,
  Split,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import type { ContentBlock, TableAlignment, TableCellData } from '../types/nd30.ts';
import {
  canMergeDown,
  canMergeRight,
  cloneTableRows,
  evenColumnWidths,
  getTableColCount,
  mergeCellDown,
  mergeCellRight,
  normalizeColumnWidths,
  resizeAdjacentColumns,
  splitCell,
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
  onFocusCell,
  placeholder,
  className = '',
  minHeightPx = 28,
}: {
  value: string;
  onChange: (val: string) => void;
  onFocusCell: () => void;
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
      onFocus={onFocusCell}
      onClick={onFocusCell}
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
  const [selected, setSelected] = useState<{ r: number; c: number }>({ r: 0, c: 0 });

  const rowCount = Math.max(1, block.rows.length);
  const colCount = Math.max(1, getTableColCount(block.rows));
  const widths = normalizeColumnWidths(block.columnWidths, colCount);
  const rowHeights = Array.from({ length: rowCount }, (_, i) => block.rowHeights?.[i] ?? 0);
  const isBordered = block.bordered !== false;
  const hasHeaderRow = Boolean(block.hasHeaderRow);

  const safeSel =
    block.rows[selected.r]?.[selected.c] && !block.rows[selected.r][selected.c].mergedInto
      ? selected
      : { r: 0, c: 0 };
  const activeCell: TableCellData | undefined = block.rows[safeSel.r]?.[safeSel.c];

  const updateCell = (r: number, c: number, patch: Partial<TableCellData>) => {
    const nextRows = cloneTableRows(block.rows);
    if (!nextRows[r]?.[c]) return;
    nextRows[r][c] = { ...nextRows[r][c], ...patch };
    onChange({ ...block, rows: nextRows });
  };

  const setRowHeight = (rowIdx: number, mm: number) => {
    const safeMm = isNaN(mm) || mm <= 0 ? 0 : Math.min(120, +mm.toFixed(1));
    const nextHeights = [...rowHeights];
    nextHeights[rowIdx] = safeMm;
    onChange({ ...block, rowHeights: nextHeights });
  };

  const toggleBold = () => {
    if (!activeCell || activeCell.mergedInto) return;
    updateCell(safeSel.r, safeSel.c, { bold: !activeCell.bold });
  };

  const toggleItalic = () => {
    if (!activeCell || activeCell.mergedInto) return;
    updateCell(safeSel.r, safeSel.c, { italic: !activeCell.italic });
  };

  const cycleCellAlign = () => {
    if (!activeCell || activeCell.mergedInto) return;
    const current: TableAlignment = activeCell.align ?? 'left';
    const next = ALIGN_CYCLE[(ALIGN_CYCLE.indexOf(current) + 1) % ALIGN_CYCLE.length];
    updateCell(safeSel.r, safeSel.c, { align: next });
  };

  const handleMergeRight = () => {
    const nextRows = mergeCellRight(block.rows, safeSel.r, safeSel.c);
    onChange({ ...block, rows: nextRows });
  };

  const handleMergeDown = () => {
    const nextRows = mergeCellDown(block.rows, safeSel.r, safeSel.c);
    onChange({ ...block, rows: nextRows });
  };

  const handleSplit = () => {
    const nextRows = splitCell(block.rows, safeSel.r, safeSel.c);
    onChange({ ...block, rows: nextRows });
  };

  const addRow = () => {
    const newRow: TableCellData[] = Array.from({ length: colCount }, () => ({ text: '' }));
    onChange({
      ...block,
      rows: [...block.rows, newRow],
      rowHeights: [...rowHeights, 0],
    });
  };

  const removeRow = (rIdx: number) => {
    if (rowCount <= 1) return;
    const nextRows = cloneTableRows(block.rows);
    // Split any vertical merge crossing the deleted row
    for (let r = 0; r < rIdx; r++) {
      for (let c = 0; c < colCount; c++) {
        const cell = nextRows[r][c];
        const rSpan = cell.rowSpan ?? 1;
        if (!cell.mergedInto && rSpan > 1 && r + rSpan > rIdx) {
          cell.rowSpan = rSpan - 1;
        }
      }
    }
    nextRows.splice(rIdx, 1);
    onChange({
      ...block,
      rows: nextRows,
      rowHeights: rowHeights.filter((_, i) => i !== rIdx),
    });
    setSelected({ r: Math.max(0, Math.min(safeSel.r, nextRows.length - 1)), c: safeSel.c });
  };

  const addCol = () => {
    const nextColCount = colCount + 1;
    const nextRows = block.rows.map((r) => [...r, { text: '' }]);
    onChange({
      ...block,
      rows: nextRows,
      columnWidths: normalizeColumnWidths([...widths, 100 / nextColCount], nextColCount),
    });
  };

  const removeCol = (cIdx: number) => {
    if (colCount <= 1) return;
    const nextRows = cloneTableRows(block.rows).map((row) => {
      for (let c = 0; c < cIdx; c++) {
        const cell = row[c];
        const cSpan = cell.colSpan ?? 1;
        if (!cell.mergedInto && cSpan > 1 && c + cSpan > cIdx) {
          cell.colSpan = cSpan - 1;
        }
      }
      return row.filter((_, i) => i !== cIdx);
    });
    const nextWidths = widths.filter((_, i) => i !== cIdx);
    onChange({
      ...block,
      rows: nextRows,
      columnWidths: normalizeColumnWidths(nextWidths, colCount - 1),
    });
    setSelected({ r: safeSel.r, c: Math.max(0, Math.min(safeSel.c, colCount - 2)) });
  };

  const startColumnResize = (e: React.MouseEvent, colIdx: number) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const tableWidth = tableElRef.current?.getBoundingClientRect().width || 480;
    const initialWidths = [...widths];

    const onMoveMouse = (ev: MouseEvent) => {
      const deltaPct = ((ev.clientX - startX) / tableWidth) * 100;
      onChange({
        ...block,
        columnWidths: resizeAdjacentColumns(initialWidths, colIdx, deltaPct, 8),
      });
    };
    const onUpMouse = () => {
      window.removeEventListener('mousemove', onMoveMouse);
      window.removeEventListener('mouseup', onUpMouse);
    };
    window.addEventListener('mousemove', onMoveMouse);
    window.addEventListener('mouseup', onUpMouse);
  };

  const startRowResize = (
    e: React.MouseEvent,
    rowIdx: number,
    currentEl: HTMLTableRowElement | null
  ) => {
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

  const canMR = canMergeRight(block.rows, safeSel.r, safeSel.c);
  const canMD = canMergeDown(block.rows, safeSel.r, safeSel.c);
  const canSp =
    Boolean(activeCell) &&
    ((activeCell!.colSpan ?? 1) > 1 || (activeCell!.rowSpan ?? 1) > 1);
  const ActiveAlignIcon =
    activeCell?.align === 'center'
      ? AlignCenter
      : activeCell?.align === 'right'
        ? AlignRight
        : AlignLeft;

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
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide cursor-grab active:cursor-grabbing"
          style={{ color: 'var(--accent)' }}
          title="Kéo để di chuyển bảng giữa các khối"
        >
          <GripVertical className="h-3.5 w-3.5" />
          <Table2 className="h-3.5 w-3.5" /> Bảng #{blockIndex + 1} ({rowCount}×{colCount})
        </span>

        <div className="flex flex-wrap items-center gap-1">
          {onJumpToPreview && (
            <button
              type="button"
              onClick={onJumpToPreview}
              className="rounded p-1 hover:bg-indigo-500/15 cursor-pointer"
              style={{ color: 'var(--accent)' }}
              title="Cuộn xem trước tới bảng này"
            >
              <Eye className="h-3 w-3" />
            </button>
          )}
          <label
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer select-none"
            style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
            title="Lặp lại hàng 1 khi bảng ngắt sang trang mới trong Word"
          >
            <input
              type="checkbox"
              checked={hasHeaderRow}
              onChange={(e) => onChange({ ...block, hasHeaderRow: e.target.checked })}
              className="h-3 w-3 accent-indigo-600"
            />
            Hàng 1 tiêu đề
          </label>
          <button
            type="button"
            onClick={() => onChange({ ...block, bordered: !isBordered })}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
            style={{
              backgroundColor: isBordered ? 'var(--surface)' : 'var(--accent)',
              color: isBordered ? 'var(--text)' : '#ffffff',
              border: '1px solid var(--border)',
            }}
          >
            <Grid3x3 className="h-2.5 w-2.5" />
            {isBordered ? 'Viền: Bật' : 'Viền: Tắt'}
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...block, columnWidths: evenColumnWidths(colCount) })}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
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
            >
              <ArrowUp className="h-3 w-3" />
            </button>
          )}
          {canMoveDown && (
            <button
              type="button"
              onClick={() => onMove(1)}
              className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ArrowDown className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={onRemove}
            className="rounded p-1 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
            title="Xóa bảng"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Selected Cell Format & Merge Quick Bar */}
      <div
        className="flex flex-wrap items-center gap-1.5 rounded-lg px-2 py-1.5 text-[10px]"
        style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <span className="font-mono font-semibold mr-1" style={{ color: 'var(--text-faint)' }}>
          Ô ({safeSel.r + 1},{safeSel.c + 1}):
        </span>
        <button
          type="button"
          onClick={toggleBold}
          className="rounded px-2 py-0.5 font-bold cursor-pointer border"
          style={{
            backgroundColor: activeCell?.bold ? 'var(--accent)' : 'var(--surface-subtle)',
            color: activeCell?.bold ? '#ffffff' : 'var(--text)',
            borderColor: activeCell?.bold ? 'var(--accent)' : 'var(--border)',
          }}
          title="Đậm / Thường cho ô đang chọn"
        >
          B
        </button>
        <button
          type="button"
          onClick={toggleItalic}
          className="rounded px-2 py-0.5 italic font-serif font-semibold cursor-pointer border"
          style={{
            backgroundColor: activeCell?.italic ? 'var(--accent)' : 'var(--surface-subtle)',
            color: activeCell?.italic ? '#ffffff' : 'var(--text)',
            borderColor: activeCell?.italic ? 'var(--accent)' : 'var(--border)',
          }}
          title="Nghiêng cho ô đang chọn"
        >
          I
        </button>
        <button
          type="button"
          onClick={cycleCellAlign}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold cursor-pointer border"
          style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border)' }}
          title="Đổi căn lề ô"
        >
          <ActiveAlignIcon className="h-3 w-3" />
        </button>
        <div className="h-3.5 w-px mx-0.5" style={{ backgroundColor: 'var(--border)' }} />
        <button
          type="button"
          disabled={!canMR}
          onClick={handleMergeRight}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold cursor-pointer border disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border)' }}
        >
          <Merge className="h-3 w-3" /> Gộp phải
        </button>
        <button
          type="button"
          disabled={!canMD}
          onClick={handleMergeDown}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold cursor-pointer border disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border)' }}
        >
          <Merge className="h-3 w-3 rotate-90" /> Gộp dưới
        </button>
        <button
          type="button"
          disabled={!canSp}
          onClick={handleSplit}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold cursor-pointer border disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border)' }}
        >
          <Split className="h-3 w-3" /> Tách ô
        </button>
      </div>

      {/* Caption */}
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

      {/* Unified Grid Editor */}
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
            <tr style={{ backgroundColor: 'var(--surface-subtle)' }}>
              {widths.map((pct, cIdx) => (
                <th
                  key={cIdx}
                  className="relative border-b border-r px-1.5 py-1 text-center font-mono text-[9px] select-none"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-faint)' }}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>Cột {cIdx + 1} · {pct}%</span>
                    {colCount > 1 && (
                      <button
                        type="button"
                        onClick={() => removeCol(cIdx)}
                        className="rounded p-0.5 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        title={`Xóa cột ${cIdx + 1}`}
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </div>
                  {cIdx < colCount - 1 && (
                    <div
                      onMouseDown={(e) => startColumnResize(e, cIdx)}
                      className="absolute top-0 right-[-3px] h-full w-[7px] z-10 cursor-col-resize hover:bg-indigo-500/40"
                      title="Kéo trái/phải để đổi độ rộng cột"
                    />
                  )}
                </th>
              ))}
              <th
                className="border-b px-1 py-1 text-center text-[9px] font-medium"
                style={{ borderColor: 'var(--border)', color: 'var(--text-faint)' }}
              >
                Cao (mm)
              </th>
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                style={{
                  height: rowHeights[rIdx] > 0 ? `${rowHeights[rIdx]}mm` : undefined,
                  backgroundColor:
                    rIdx === 0 && hasHeaderRow ? 'rgba(79, 70, 229, 0.04)' : undefined,
                }}
              >
                {row.map((cell, cIdx) => {
                  if (cell.mergedInto) return null;
                  const isSel = safeSel.r === rIdx && safeSel.c === cIdx;
                  const alignClass =
                    cell.align === 'center'
                      ? 'text-center'
                      : cell.align === 'right'
                        ? 'text-right'
                        : 'text-left';

                  return (
                    <td
                      key={cIdx}
                      colSpan={cell.colSpan && cell.colSpan > 1 ? cell.colSpan : undefined}
                      rowSpan={cell.rowSpan && cell.rowSpan > 1 ? cell.rowSpan : undefined}
                      className="relative border-b border-r p-1.5 min-w-[110px] align-top"
                      style={{
                        borderColor: isSel ? 'var(--accent)' : 'var(--border)',
                        boxShadow: isSel ? 'inset 0 0 0 1px var(--accent)' : undefined,
                      }}
                    >
                      <AutoCellTextarea
                        value={cell.text}
                        onFocusCell={() => setSelected({ r: rIdx, c: cIdx })}
                        onChange={(text) => updateCell(rIdx, cIdx, { text })}
                        placeholder={rIdx === 0 && hasHeaderRow ? 'Tiêu đề...' : ''}
                        className={`${alignClass} ${cell.bold ? 'font-bold' : 'font-normal'} ${
                          cell.italic ? 'italic' : ''
                        }`}
                        minHeightPx={26}
                      />
                      <div
                        onMouseDown={(e) =>
                          startRowResize(
                            e,
                            rIdx,
                            e.currentTarget.closest('tr') as HTMLTableRowElement | null
                          )
                        }
                        className="absolute bottom-[-3px] left-0 w-full h-[6px] z-10 cursor-row-resize hover:bg-indigo-500/30"
                        title="Kéo lên/xuống để đổi chiều cao hàng"
                      />
                    </td>
                  );
                })}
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
                        value={rowHeights[rIdx] || ''}
                        placeholder="Auto"
                        onChange={(e) => setRowHeight(rIdx, Number(e.target.value))}
                        className="w-12 rounded border px-1 py-0.5 text-center font-mono text-[9px] outline-none"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--text)',
                        }}
                      />
                      {rowCount > 1 && (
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
                          onClick={() => setRowHeight(rIdx, preset.value)}
                          className="rounded px-1 py-[1px] text-[8.5px] font-medium cursor-pointer"
                          style={{
                            backgroundColor:
                              rowHeights[rIdx] === preset.value
                                ? 'var(--accent)'
                                : 'var(--surface)',
                            color:
                              rowHeights[rIdx] === preset.value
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
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
