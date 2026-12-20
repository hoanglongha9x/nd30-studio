import { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Eye,
  GripVertical,
  Plus,
  Scissors,
  Table2,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type { ContentBlock, TableAlignment } from '../types/nd30.ts';
import {
  inferColumnAlignment,
  insertTableAtCursor,
  makeTableBlock,
  makeTextBlock,
  removeBlockAndNormalize,
  reorderBlocksAndNormalize,
  splitTextBlockAtCursor,
} from '../utils/blocks.ts';

interface BlockEditorProps {
  blocks: ContentBlock[];
  onChange: (next: ContentBlock[]) => void;
  onJumpToPreview?: (blockId: string) => void;
}

function AutoResizeTextarea({
  value,
  onChange,
  onCursorChange,
  onInsertTableShortcut,
  placeholder,
}: {
  value: string;
  onChange: (val: string) => void;
  onCursorChange: (pos: number) => void;
  onInsertTableShortcut: (pos: number) => void;
  placeholder?: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(96, el.scrollHeight)}px`;
  }, [value]);

  const syncCursor = () => {
    const el = ref.current;
    if (el) onCursorChange(el.selectionStart ?? value.length);
  };

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => {
        onChange(e.target.value);
        onCursorChange(e.target.selectionStart ?? e.target.value.length);
      }}
      onClick={syncCursor}
      onKeyUp={syncCursor}
      onFocus={syncCursor}
      onSelect={syncCursor}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 't') {
          e.preventDefault();
          const pos = ref.current?.selectionStart ?? value.length;
          onInsertTableShortcut(pos);
        }
      }}
      placeholder={placeholder}
      rows={4}
      className="w-full resize-none overflow-hidden rounded-lg p-3 text-xs leading-relaxed outline-none focus:ring-2 focus:ring-indigo-500/40"
      style={{
        backgroundColor: 'var(--surface)',
        border: '1px solid var(--border)',
        color: 'var(--text)',
      }}
    />
  );
}

const ALIGN_CYCLE: TableAlignment[] = ['left', 'center', 'right'];

export function BlockEditor({
  blocks,
  onChange,
  onJumpToPreview,
}: BlockEditorProps) {
  const cursorPositionsRef = useRef<Record<string, number>>({});
  const tableRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [focusTableId, setFocusTableId] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!focusTableId) return;
    const container = tableRefs.current[focusTableId];
    if (container) {
      container.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const firstInput = container.querySelector<HTMLInputElement>('input[type="text"]');
      firstInput?.focus();
    }
    setFocusTableId(null);
  }, [focusTableId, blocks]);

  const updateBlock = (index: number, nextBlock: ContentBlock) => {
    onChange(blocks.map((b, i) => (i === index ? nextBlock : b)));
  };

  const removeBlock = (index: number) => {
    onChange(removeBlockAndNormalize(blocks, index));
  };

  const moveBlock = (index: number, dir: -1 | 1) => {
    onChange(reorderBlocksAndNormalize(blocks, index, index + dir));
  };

  const handleInsertTableHere = (blockIndex: number, blockId: string, overridePos?: number) => {
    const target = blocks[blockIndex];
    const fallback = target?.type === 'text' ? target.content.length : 0;
    const cursorPos =
      overridePos ?? cursorPositionsRef.current[blockId] ?? fallback;
    const res = insertTableAtCursor(blocks, blockIndex, cursorPos);
    onChange(res.blocks);
    setFocusTableId(res.tableId);
  };

  const handleSplitHere = (blockIndex: number, blockId: string) => {
    const target = blocks[blockIndex];
    if (!target || target.type !== 'text') return;
    const cursorPos =
      cursorPositionsRef.current[blockId] ?? Math.floor(target.content.length / 2);
    const next = splitTextBlockAtCursor(blocks, blockIndex, cursorPos);
    onChange(next);
  };

  const appendTextBlock = () => {
    const last = blocks[blocks.length - 1];
    if (last?.type === 'text') {
      updateBlock(blocks.length - 1, {
        ...last,
        content: last.content.trim().length > 0 ? `${last.content}\n` : last.content,
      });
      return;
    }
    onChange([...blocks, makeTextBlock('')]);
  };

  const appendTableBlock = () => {
    const tbl = makeTableBlock(
      ['STT', 'Nội dung', 'Thời gian / Ghi chú'],
      [
        ['1', '', ''],
        ['2', '', ''],
      ]
    );
    onChange([...blocks, tbl]);
    setFocusTableId(tbl.id);
  };

  const handleDrop = (targetIndex: number) => {
    if (dragIndex !== null && dragIndex !== targetIndex) {
      onChange(reorderBlocksAndNormalize(blocks, dragIndex, targetIndex));
    }
    setDragIndex(null);
    setDragOverIndex(null);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            Nội dung văn bản (kéo-thả hoặc ↑↓ để đổi vị trí khối · Ctrl+Shift+T chèn bảng)
          </label>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={appendTableBlock}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
              border: '1px solid var(--border)',
            }}
          >
            <Table2 className="h-3.5 w-3.5" /> + Thêm bảng cuối
          </button>
          <button
            type="button"
            onClick={appendTextBlock}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
            }}
          >
            <Plus className="h-3.5 w-3.5" /> + Thêm đoạn văn
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {blocks.map((block, bIdx) => {
          const canMoveUp = bIdx > 0;
          const canMoveDown = bIdx < blocks.length - 1;
          const isDragOver = dragOverIndex === bIdx && dragIndex !== bIdx;

          if (block.type === 'text') {
            return (
              <div
                key={block.id}
                draggable
                onDragStart={() => setDragIndex(bIdx)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverIndex(bIdx);
                }}
                onDragLeave={() => setDragOverIndex((prev) => (prev === bIdx ? null : prev))}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop(bIdx);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                className="nd30-subtle rounded-xl p-2.5 space-y-2 transition"
                style={{
                  borderColor: isDragOver ? 'var(--accent)' : 'var(--border)',
                  boxShadow: isDragOver ? '0 0 0 2px var(--accent-soft)' : undefined,
                  opacity: dragIndex === bIdx ? 0.65 : 1,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide cursor-grab active:cursor-grabbing"
                    style={{ color: 'var(--text-faint)' }}
                    title="Kéo để sắp xếp lại khối"
                  >
                    <GripVertical className="h-3.5 w-3.5" />
                    <Type className="h-3 w-3" /> Khối văn bản #{bIdx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    {onJumpToPreview && (
                      <button
                        type="button"
                        onClick={() => onJumpToPreview(block.id)}
                        className="rounded p-1 hover:bg-indigo-500/15 cursor-pointer"
                        style={{ color: 'var(--accent)' }}
                        title="Cuộn xem trước tới mục này"
                        aria-label="Cuộn xem trước tới mục này"
                      >
                        <Eye className="h-3 w-3" />
                      </button>
                    )}
                    {canMoveUp && (
                      <button
                        type="button"
                        onClick={() => moveBlock(bIdx, -1)}
                        className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        title="Di chuyển lên"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                    )}
                    {canMoveDown && (
                      <button
                        type="button"
                        onClick={() => moveBlock(bIdx, 1)}
                        className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        title="Di chuyển xuống"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    )}
                    {blocks.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeBlock(bIdx)}
                        className="rounded p-1 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        title="Xóa khối văn bản"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                <AutoResizeTextarea
                  value={block.content}
                  onChange={(val) => updateBlock(bIdx, { ...block, content: val })}
                  onCursorChange={(pos) => {
                    cursorPositionsRef.current[block.id] = pos;
                  }}
                  onInsertTableShortcut={(pos) =>
                    handleInsertTableHere(bIdx, block.id, pos)
                  }
                  placeholder="Nhập nội dung văn bản... Đặt con trỏ vào dòng cần chèn rồi bấm '+ Chèn bảng tại vị trí con trỏ'."
                />

                {/* Inline quick action bar for cursor-based insertion & splitting */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleInsertTableHere(bIdx, block.id)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold transition cursor-pointer"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      border: '1px solid var(--border)',
                    }}
                    title="Tự tách đoạn quanh vị trí con trỏ và chèn bảng ngay vào giữa (Ctrl/Cmd+Shift+T)"
                  >
                    <Table2 className="h-3 w-3" /> + Chèn bảng tại vị trí con trỏ
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSplitHere(bIdx, block.id)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold transition cursor-pointer"
                    style={{
                      backgroundColor: 'var(--surface)',
                      color: 'var(--text-muted)',
                      border: '1px solid var(--border)',
                    }}
                    title="Tách khối văn bản thành 2 khối riêng tại dòng chứa con trỏ"
                  >
                    <Scissors className="h-3 w-3" /> Tách khối tại đây
                  </button>
                </div>
              </div>
            );
          }

          // Table block editor
          const aligns: TableAlignment[] = block.headers.map(
            (h, cIdx) => block.alignments?.[cIdx] ?? inferColumnAlignment(h)
          );

          const setHeader = (cIdx: number, value: string) => {
            const headers = [...block.headers];
            headers[cIdx] = value;
            updateBlock(bIdx, { ...block, headers });
          };

          const setCell = (rIdx: number, cIdx: number, value: string) => {
            const rows = block.rows.map((r, ri) =>
              ri === rIdx ? r.map((cell, ci) => (ci === cIdx ? value : cell)) : r
            );
            updateBlock(bIdx, { ...block, rows });
          };

          const cycleAlign = (cIdx: number) => {
            const current = aligns[cIdx];
            const nextAlign =
              ALIGN_CYCLE[(ALIGN_CYCLE.indexOf(current) + 1) % ALIGN_CYCLE.length];
            const nextAligns = [...aligns];
            nextAligns[cIdx] = nextAlign;
            updateBlock(bIdx, { ...block, alignments: nextAligns });
          };

          const addRow = () => {
            const newRow = block.headers.map((h, ci) => {
              if (ci === 0 && /^(stt|tt)$/i.test(h.trim())) {
                return String(block.rows.length + 1);
              }
              return '';
            });
            updateBlock(bIdx, { ...block, rows: [...block.rows, newRow] });
          };

          const removeRow = (rIdx: number) => {
            if (block.rows.length <= 1) return;
            updateBlock(bIdx, {
              ...block,
              rows: block.rows.filter((_, i) => i !== rIdx),
            });
          };

          const addCol = () => {
            updateBlock(bIdx, {
              ...block,
              headers: [...block.headers, `Cột ${block.headers.length + 1}`],
              rows: block.rows.map((r) => [...r, '']),
              alignments: [...aligns, 'left'],
            });
          };

          const removeCol = (cIdx: number) => {
            if (block.headers.length <= 1) return;
            updateBlock(bIdx, {
              ...block,
              headers: block.headers.filter((_, i) => i !== cIdx),
              rows: block.rows.map((r) => r.filter((_, i) => i !== cIdx)),
              alignments: aligns.filter((_, i) => i !== cIdx),
            });
          };

          return (
            <div
              key={block.id}
              ref={(el) => {
                tableRefs.current[block.id] = el;
              }}
              draggable
              onDragStart={() => setDragIndex(bIdx)}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverIndex(bIdx);
              }}
              onDragLeave={() => setDragOverIndex((prev) => (prev === bIdx ? null : prev))}
              onDrop={(e) => {
                e.preventDefault();
                handleDrop(bIdx);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDragOverIndex(null);
              }}
              className="rounded-xl p-3 space-y-2.5 transition"
              style={{
                backgroundColor: 'var(--accent-soft)',
                border: `1px solid ${isDragOver ? 'var(--accent)' : 'var(--border)'}`,
                boxShadow: isDragOver ? '0 0 0 2px var(--accent-soft)' : undefined,
                opacity: dragIndex === bIdx ? 0.65 : 1,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide cursor-grab active:cursor-grabbing"
                  style={{ color: 'var(--accent)' }}
                  title="Kéo để di chuyển bảng giữa các khối"
                >
                  <GripVertical className="h-3.5 w-3.5" />
                  <Table2 className="h-3.5 w-3.5" /> Bảng biểu #{bIdx + 1} ({block.rows.length}×{block.headers.length})
                </span>
                <div className="flex items-center gap-1">
                  {onJumpToPreview && (
                    <button
                      type="button"
                      onClick={() => onJumpToPreview(block.id)}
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
                      onClick={() => moveBlock(bIdx, -1)}
                      className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      title="Di chuyển lên"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                  )}
                  {canMoveDown && (
                    <button
                      type="button"
                      onClick={() => moveBlock(bIdx, 1)}
                      className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      title="Di chuyển xuống"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeBlock(bIdx)}
                    className="rounded p-1 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    title="Xóa bảng (tự gộp 2 khối văn bản liền kề)"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={block.caption || ''}
                onChange={(e) =>
                  updateBlock(bIdx, { ...block, caption: e.target.value })
                }
                placeholder="Tiêu đề bảng (tùy chọn, VD: Bảng 1. Tiến độ triển khai)"
                className="w-full rounded-lg px-2.5 py-1.5 text-[11px] outline-none"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border)',
                  color: 'var(--text)',
                }}
              />

              <div
                className="thin-scroll overflow-x-auto rounded-lg border"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
              >
                <table className="w-max min-w-full border-collapse text-[11px]">
                  <thead>
                    <tr style={{ backgroundColor: 'var(--surface-subtle)' }}>
                      {block.headers.map((h, cIdx) => {
                        const align = aligns[cIdx];
                        const AlignIcon =
                          align === 'center'
                            ? AlignCenter
                            : align === 'right'
                              ? AlignRight
                              : AlignLeft;
                        return (
                          <th
                            key={cIdx}
                            className="border-b border-r p-1.5 min-w-[110px] align-top"
                            style={{ borderColor: 'var(--border)' }}
                          >
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={h}
                                onChange={(e) => setHeader(cIdx, e.target.value)}
                                className="w-full bg-transparent font-bold outline-none text-center"
                                placeholder="Tiêu đề cột"
                              />
                              <button
                                type="button"
                                onClick={() => cycleAlign(cIdx)}
                                className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                                title={`Căn lề cột: ${align} (bấm để đổi)`}
                              >
                                <AlignIcon className="h-3 w-3" />
                              </button>
                              {block.headers.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeCol(cIdx)}
                                  className="rounded p-0.5 text-rose-500 hover:bg-rose-500/10 shrink-0 cursor-pointer"
                                  title="Xóa cột"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </th>
                        );
                      })}
                      <th className="border-b w-7" style={{ borderColor: 'var(--border)' }} />
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {block.headers.map((_, cIdx) => (
                          <td
                            key={cIdx}
                            className="border-b border-r p-1 min-w-[110px]"
                            style={{ borderColor: 'var(--border)' }}
                          >
                            <input
                              type="text"
                              value={row[cIdx] ?? ''}
                              onChange={(e) => setCell(rIdx, cIdx, e.target.value)}
                              className={`w-full bg-transparent px-1 py-0.5 outline-none ${
                                aligns[cIdx] === 'center'
                                  ? 'text-center'
                                  : aligns[cIdx] === 'right'
                                    ? 'text-right'
                                    : 'text-left'
                              }`}
                            />
                          </td>
                        ))}
                        <td className="border-b text-center p-1" style={{ borderColor: 'var(--border)' }}>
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
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
