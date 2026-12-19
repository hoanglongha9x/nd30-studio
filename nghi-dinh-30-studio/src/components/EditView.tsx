import { useState } from 'react';
import {
  Sparkles,
  Wand2,
  Copy,
  Check,
  ArrowRight,
  Plus,
  Trash2,
} from 'lucide-react';
import type { AuditResult, ND30Document } from '../types/nd30';
import {
  buildAntigravityPrompt,
  getStyleSuggestions,
  polishParagraphText,
} from '../utils/nd30Auditor';

interface EditViewProps {
  doc: ND30Document;
  audit: AuditResult;
  onUpdateDoc: (next: ND30Document) => void;
}

export function EditView({ doc, audit, onUpdateDoc }: EditViewProps) {
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const suggestions = getStyleSuggestions(doc);
  const antigravityPrompt = buildAntigravityPrompt(doc, audit);

  const handlePolishAll = () => {
    const nextParas = doc.paragraphs.map((p, idx) => {
      let cleaned = polishParagraphText(p);
      if (idx === doc.paragraphs.length - 1 && cleaned.length > 0 && !cleaned.endsWith('./.')) {
        cleaned = `${cleaned.replace(/\.+$/, '')}./.`;
      }
      return cleaned;
    });
    onUpdateDoc({
      ...doc,
      paragraphs: nextParas,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(antigravityPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // ignore
    }
  };

  const updateParagraph = (index: number, value: string) => {
    const next = [...doc.paragraphs];
    next[index] = value;
    onUpdateDoc({ ...doc, paragraphs: next, updatedAt: new Date().toISOString() });
  };

  const addParagraph = () => {
    onUpdateDoc({
      ...doc,
      paragraphs: [...doc.paragraphs, ''],
      updatedAt: new Date().toISOString(),
    });
  };

  const removeParagraph = (index: number) => {
    if (doc.paragraphs.length <= 1) return;
    onUpdateDoc({
      ...doc,
      paragraphs: doc.paragraphs.filter((_, i) => i !== index),
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left: Paragraph Editor */}
      <div className="xl:col-span-7 space-y-4">
        <div className="nd30-surface rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold">Chỉnh sửa & chuẩn hóa nội dung</h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Rà soát câu chữ hành chính, dấu câu, ngày tháng và kết thúc `./.` cho từng đoạn văn.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={addParagraph}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  border: '1px solid var(--border)',
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Thêm đoạn
              </button>
              <button
                onClick={handlePolishAll}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <Wand2 className="h-3.5 w-3.5" /> Chuẩn hóa toàn bộ
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {doc.paragraphs.map((p, idx) => (
              <div key={idx} className="nd30-subtle rounded-xl p-3">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-faint)' }}>
                    Đoạn {idx + 1}
                    {idx === doc.paragraphs.length - 1 ? ' (Đoạn kết · cần ./.)' : ''}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => updateParagraph(idx, polishParagraphText(p))}
                      className="rounded-md px-2 py-0.5 text-[11px] font-medium transition cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      Chuẩn hóa đoạn
                    </button>
                    {doc.paragraphs.length > 1 && (
                      <button
                        onClick={() => removeParagraph(idx)}
                        className="rounded-md p-1 text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                        title="Xóa đoạn"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  value={p}
                  onChange={(e) => updateParagraph(idx, e.target.value)}
                  rows={3}
                  className="w-full rounded-lg p-2.5 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-indigo-500/40"
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Suggestions & Antigravity Prompt */}
      <div className="xl:col-span-5 space-y-4">
        {/* Style Suggestions */}
        <div className="nd30-surface rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <h3 className="text-sm font-bold">Gợi ý văn phong hành chính</h3>
            </div>
            <span
              className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              {suggestions.length} gợi ý
            </span>
          </div>

          {suggestions.length === 0 ? (
            <div className="rounded-xl p-4 text-xs bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
              Văn phong sạch sẽ! Không phát hiện từ khẩu ngữ, khoảng trắng kép hay lỗi ngày tháng trong nội dung.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-1">
              {suggestions.map((s) => (
                <div key={s.id} className="nd30-subtle rounded-xl p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Đoạn {s.paragraphIndex + 1}</span>
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-medium uppercase"
                      style={{ backgroundColor: 'var(--surface)', color: 'var(--text-faint)' }}
                    >
                      {s.kind}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                    <span className="line-through text-rose-500">{s.original}</span>
                    <ArrowRight className="h-3 w-3 shrink-0" style={{ color: 'var(--text-faint)' }} />
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{s.suggested}</span>
                  </div>
                  <p style={{ color: 'var(--text-muted)' }}>{s.reason}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Antigravity Prompt Card */}
        <div className="nd30-surface rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div>
              <h3 className="text-sm font-bold">Prompt nâng cao cho Antigravity</h3>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Sao chép để nhờ AI agent rà soát sâu theo skill `.agents/skills/`.
              </p>
            </div>
            <button
              onClick={handleCopyPrompt}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedPrompt ? 'Đã copy' : 'Copy prompt'}
            </button>
          </div>
          <pre
            className="mt-3 max-h-[260px] overflow-auto rounded-xl p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
            }}
          >
            {antigravityPrompt}
          </pre>
        </div>
      </div>
    </div>
  );
}
