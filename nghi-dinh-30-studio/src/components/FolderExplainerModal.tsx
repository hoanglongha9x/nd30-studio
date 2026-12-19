import { useState } from 'react';
import { X, Copy, Check, FolderTree } from 'lucide-react';
import { AGENT_TOOLS, MIRROR_COMMAND } from '../data/hubData';

interface FolderExplainerModalProps {
  open: boolean;
  onClose: () => void;
  initialToolId?: string;
}

export function FolderExplainerModal({
  open,
  onClose,
  initialToolId = 'antigravity',
}: FolderExplainerModalProps) {
  const [activeId, setActiveId] = useState(initialToolId);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const tool = AGENT_TOOLS.find((t) => t.id === activeId) || AGENT_TOOLS[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(MIRROR_COMMAND);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="nd30-surface w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <FolderTree className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold">Cấu trúc dự án ND30 Studio</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Chuẩn mở Code Web Không Khó × Google Antigravity
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 transition hover:opacity-80 cursor-pointer"
            style={{ backgroundColor: 'var(--surface-subtle)' }}
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tool selector tabs */}
        <div
          className="flex flex-wrap gap-1.5 px-5 py-3 border-b"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
        >
          {AGENT_TOOLS.map((item) => {
            const active = item.id === tool.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveId(item.id)}
                className="rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--surface)',
                  color: active ? '#ffffff' : 'var(--text-muted)',
                  border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                }}
              >
                {item.name}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {tool.note}
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className="rounded-md px-2 py-0.5 font-mono text-[11px]"
                style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--text)' }}
              >
                {tool.entryFile}
              </span>
              <span
                className="rounded-md px-2 py-0.5 font-mono text-[11px]"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                {tool.skillPath}
              </span>
            </div>
          </div>

          <pre
            className="overflow-x-auto rounded-xl p-4 font-mono text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
            }}
          >
            {tool.tree}
          </pre>

          <div
            className="rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{ backgroundColor: 'var(--surface-subtle)', border: '1px solid var(--border)' }}
          >
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-faint)' }}>
                Đồng bộ sang Antigravity / Codex
              </div>
              <code className="mt-1 block truncate text-xs" style={{ color: 'var(--text)' }}>
                {MIRROR_COMMAND}
              </code>
            </div>
            <button
              onClick={handleCopy}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Đã copy' : 'Copy lệnh'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
