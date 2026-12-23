import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  GripVertical,
  Plus,
  Scissors,
  Table2,
  Trash2,
  Type,
} from 'lucide-react';
import type { ContentBlock, LineStyleOverride } from '../types/nd30.ts';
import {
  insertTableAtCursor,
  makeTableBlock,
  makeTextBlock,
  removeBlockAndNormalize,
  reorderBlocksAndNormalize,
  splitTextBlockAtCursor,
} from '../utils/blocks.ts';
import { TableBlockEditor } from './TableBlockEditor.tsx';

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

export function BlockEditor({
  blocks,
  onChange,
  onJumpToPreview,
}: BlockEditorProps) {
  const cursorPositionsRef = useRef<Record<string, number>>({});
  const [activeLineMap, setActiveLineMap] = useState<Record<string, number>>({});
  const tableRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [focusTableId, setFocusTableId] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!focusTableId) return;
    const container = tableRefs.current[focusTableId];
    if (container) {
      container.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const firstField = container.querySelector<HTMLTextAreaElement>('textarea');
      firstField?.focus();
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

  const handleInsertTableHere = (
    blockIndex: number,
    blockId: string,
    overridePos?: number
  ) => {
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
    onChange(splitTextBlockAtCursor(blocks, blockIndex, cursorPos));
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
        <label className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
          Nội dung văn bản (kéo-thả hoặc ↑↓ để đổi vị trí khối · Ctrl+Shift+T chèn bảng)
        </label>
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
                    const lineIdx = block.content.slice(0, pos).split('\n').length - 1;
                    setActiveLineMap((prev) =>
                      prev[block.id] === lineIdx ? prev : { ...prev, [block.id]: lineIdx }
                    );
                  }}
                  onInsertTableShortcut={(pos) =>
                    handleInsertTableHere(bIdx, block.id, pos)
                  }
                  placeholder="Nhập nội dung văn bản... Đặt con trỏ vào dòng cần chèn rồi bấm '+ Chèn bảng tại vị trí con trỏ'."
                />

                {/* Quick per-line format override bar (Thường / Đậm / Nghiêng) */}
                {(() => {
                  const lineIdx = activeLineMap[block.id] ?? 0;
                  const currentStyle: LineStyleOverride =
                    block.lineStyles?.[lineIdx] ?? 'auto';
                  const setLineStyle = (style: LineStyleOverride) => {
                    const nextStyles: Record<number, LineStyleOverride> = {
                      ...(block.lineStyles || {}),
                    };
                    if (style === 'auto') delete nextStyles[lineIdx];
                    else nextStyles[lineIdx] = style;
                    updateBlock(bIdx, {
                      ...block,
                      lineStyles: Object.keys(nextStyles).length > 0 ? nextStyles : undefined,
                    });
                  };
                  const styleBtns: { id: LineStyleOverride; label: string }[] = [
                    { id: 'auto', label: 'Tự động' },
                    { id: 'normal', label: 'Thường' },
                    { id: 'bold', label: 'Đậm' },
                    { id: 'italic', label: 'Nghiêng' },
                  ];
                  return (
                    <div className="flex flex-wrap items-center gap-1 pt-0.5 text-[10px]">
                      <span className="font-mono mr-0.5" style={{ color: 'var(--text-faint)' }}>
                        Dòng {lineIdx + 1}:
                      </span>
                      {styleBtns.map((btn) => (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={() => setLineStyle(btn.id)}
                          className={`rounded px-1.5 py-0.5 cursor-pointer border ${
                            btn.id === 'bold'
                              ? 'font-bold'
                              : btn.id === 'italic'
                                ? 'italic font-serif'
                                : 'font-medium'
                          }`}
                          style={{
                            backgroundColor:
                              currentStyle === btn.id ? 'var(--accent)' : 'var(--surface)',
                            color:
                              currentStyle === btn.id ? '#ffffff' : 'var(--text-muted)',
                            borderColor:
                              currentStyle === btn.id ? 'var(--accent)' : 'var(--border)',
                          }}
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  );
                })()}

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

          return (
            <TableBlockEditor
              key={block.id}
              block={block}
              blockIndex={bIdx}
              canMoveUp={canMoveUp}
              canMoveDown={canMoveDown}
              isDragOver={isDragOver}
              isDragging={dragIndex === bIdx}
              containerRef={(el) => {
                tableRefs.current[block.id] = el;
              }}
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
              onChange={(nextTbl) => updateBlock(bIdx, nextTbl)}
              onMove={(dir) => moveBlock(bIdx, dir)}
              onRemove={() => removeBlock(bIdx)}
              onJumpToPreview={
                onJumpToPreview ? () => onJumpToPreview(block.id) : undefined
              }
            />
          );
        })}
      </div>
    </div>
  );
}
