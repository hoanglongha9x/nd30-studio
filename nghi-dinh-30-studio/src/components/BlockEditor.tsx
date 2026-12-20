import { useEffect, useRef } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Plus,
  Table2,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type { ContentBlock, TableAlignment } from '../types/nd30.ts';
import {
  inferColumnAlignment,
  makeTableBlock,
  makeTextBlock,
  mergeAdjacentTextBlocks,
} from '../utils/blocks.ts';

interface BlockEditorProps {
  blocks: ContentBlock[];
  onChange: (next: ContentBlock[]) => void;
}

function AutoResizeTextarea({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(96, el.scrollHeight)}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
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

export function BlockEditor({ blocks, onChange }: BlockEditorProps) {
  const updateBlock = (index: number, nextBlock: ContentBlock) => {
    onChange(blocks.map((b, i) => (i === index ? nextBlock : b)));
  };

  const removeBlock = (index: number) => {
    if (blocks.length <= 1) return;
    const filtered = blocks.filter((_, i) => i !== index);
    onChange(mergeAdjacentTextBlocks(filtered));
  };

  const moveBlock = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    onChange(copy);
  };

  const appendTextBlock = () => {
    const last = blocks[blocks.length - 1];
    if (last?.type === 'text') {
      // Focus-friendly: add a blank line inside existing text block instead of fragmenting
      updateBlock(blocks.length - 1, {
        ...last,
        content: last.content.trim().length > 0 ? `${last.content}\n` : last.content,
      });
      return;
    }
    onChange([...blocks, makeTextBlock('')]);
  };

  const appendTableBlock = () => {
    onChange([
      ...blocks,
      makeTableBlock(
        ['STT', 'Nội dung', 'Thời gian / Ghi chú'],
        [
          ['1', '', ''],
          ['2', '', ''],
        ]
      ),
    ]);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            Nội dung văn bản (Enter để xuống đoạn · hỗ trợ xen kẽ Bảng biểu)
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
            <Table2 className="h-3.5 w-3.5" /> + Thêm bảng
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

          if (block.type === 'text') {
            return (
              <div key={block.id} className="nd30-subtle rounded-xl p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--text-faint)' }}
                  >
                    <Type className="h-3 w-3" /> Khối văn bản #{bIdx + 1}
                  </span>
                  <div className="flex items-center gap-1">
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
                  placeholder="Nhập nội dung văn bản... Mỗi lần nhấn Enter sẽ tạo một đoạn văn chuẩn NĐ 30."
                />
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
              className="rounded-xl p-3 space-y-2.5"
              style={{
                backgroundColor: 'var(--accent-soft)',
                border: '1px solid var(--border)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide"
                  style={{ color: 'var(--accent)' }}
                >
                  <Table2 className="h-3.5 w-3.5" /> Bảng biểu #{bIdx + 1} ({block.rows.length}×{block.headers.length})
                </span>
                <div className="flex items-center gap-1">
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
                    title="Xóa bảng"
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

              <div className="overflow-x-auto rounded-lg border" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
                <table className="w-full border-collapse text-[11px]">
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
                            className="border-b border-r p-1.5 min-w-[90px] align-top"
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
                            className="border-b border-r p-1"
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
