import { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Wand2,
  ShieldCheck,
  Sparkles,
  Upload,
  Copy,
  Check,
  FileWarning,
  ArrowRight,
  KeyRound,
  Lock,
  Loader2,
} from 'lucide-react';
import type { AuditResult, AuditSeverity, ND30Document } from '../types/nd30';
import {
  applyStyleSuggestion,
  buildAntigravityPrompt,
  computeItemDiff,
  getStyleSuggestions,
} from '../utils/nd30Auditor';
import {
  GEMINI_KEY_STORAGE,
  analyzeWithGemini,
  anonymizeDocumentPii,
  type AiStyleSuggestion,
} from '../utils/aiAdvisor';

export interface ImportBannerInfo {
  fileName: string;
  tablesFound: number;
  contentTablesSkipped?: number;
  paragraphsFound: number;
  warnings: string[];
}

interface AuditViewProps {
  doc: ND30Document;
  audit: AuditResult;
  onUpdateDoc: (next: ND30Document) => void;
  onFixAll: () => void;
  onTriggerUpload: () => void;
  importBanner?: ImportBannerInfo | null;
}

export function AuditView({
  doc,
  audit,
  onUpdateDoc,
  onFixAll,
  onTriggerUpload,
  importBanner,
}: AuditViewProps) {
  const [filter, setFilter] = useState<'all' | AuditSeverity>('all');
  const [copiedAiPrompt, setCopiedAiPrompt] = useState(false);

  // Direct client-side Gemini API state
  const [apiKey, setApiKey] = useState<string>(() => {
    try {
      return localStorage.getItem(GEMINI_KEY_STORAGE) || '';
    } catch {
      return '';
    }
  });
  const [showKeyPanel, setShowKeyPanel] = useState(false);
  const [anonymizePii, setAnonymizePii] = useState(true); // ON by default
  const [extraKeywordsRaw, setExtraKeywordsRaw] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuggestions, setAiSuggestions] = useState<AiStyleSuggestion[]>([]);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  const extraKeywords = extraKeywordsRaw
    .split(/[,;\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);

  const piiPreview = anonymizeDocumentPii(
    doc.paragraphs,
    doc.signerName,
    extraKeywords
  );

  const filteredItems =
    filter === 'all'
      ? audit.items
      : audit.items.filter((item) => item.severity === filter);

  const styleSuggestions = getStyleSuggestions(doc);
  const aiPrompt = buildAntigravityPrompt(doc, audit);

  const handleSaveApiKey = (val: string) => {
    setApiKey(val);
    try {
      if (val.trim()) {
        localStorage.setItem(GEMINI_KEY_STORAGE, val.trim());
      } else {
        localStorage.removeItem(GEMINI_KEY_STORAGE);
      }
    } catch {
      // ignore storage errors
    }
  };

  const handleRunGemini = async () => {
    if (!apiKey.trim()) {
      setShowKeyPanel(true);
      setAiError('Vui lòng nhập Gemini API key để phân tích trực tiếp.');
      return;
    }
    try {
      setAiLoading(true);
      setAiError(null);
      setAiNotice(null);
      const res = await analyzeWithGemini({
        doc,
        apiKey,
        anonymize: anonymizePii,
        extraKeywords,
      });
      setAiSuggestions(res.suggestions);
      setAiNotice(
        res.suggestions.length === 0
          ? 'Gemini đánh giá văn phong đã chuẩn hành chính, không có đề xuất chỉnh sửa.'
          : `Nhận được ${res.suggestions.length} đề xuất từ Gemini AI${
              anonymizePii && res.anonymizedCount > 0
                ? ` (đã ẩn danh ${res.anonymizedCount} thông tin cá nhân khi gửi và tự khôi phục khi áp dụng)`
                : ''
            }.`
      );
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Lỗi kết nối Gemini API.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyAiSuggestion = (suggestion: AiStyleSuggestion) => {
    const nextParas = [...doc.paragraphs];
    const idx = suggestion.paragraphIndex;
    if (idx >= 0 && idx < nextParas.length) {
      nextParas[idx] = suggestion.suggested;
      onUpdateDoc({
        ...doc,
        paragraphs: nextParas,
        updatedAt: new Date().toISOString(),
      });
      setAiSuggestions((prev) => prev.filter((item) => item.id !== suggestion.id));
    }
  };

  const scoreColor =
    audit.score >= 95
      ? '#059669'
      : audit.score >= 80
        ? '#4f46e5'
        : audit.score >= 60
          ? '#d97706'
          : '#e11d48';

  const hasAnyFix =
    audit.errorCount + audit.warningCount > 0 || styleSuggestions.length > 0;

  const handleCopyAiPrompt = async () => {
    try {
      await navigator.clipboard.writeText(aiPrompt);
      setCopiedAiPrompt(true);
      setTimeout(() => setCopiedAiPrompt(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Import Info Banner */}
      {importBanner && (
        <div
          className="nd30-surface rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            borderColor: 'var(--accent)',
            backgroundColor: 'var(--accent-soft)',
          }}
        >
          <div className="space-y-1">
            <div className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
              Đã bóc tách file Word: {importBanner.fileName}
            </div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Nhận diện {importBanner.tablesFound} bảng cấu trúc và{' '}
              {importBanner.paragraphsFound} đoạn nội dung từ <code className="font-mono">word/document.xml</code>.
            </div>
            {(importBanner.contentTablesSkipped ?? 0) > 0 && (
              <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  <strong>Lưu ý bảng biểu nội dung:</strong> Phát hiện{' '}
                  <strong>{importBanner.contentTablesSkipped} bảng biểu</strong> nằm trong phần nội dung chính.
                  Các bảng này chưa được tái tạo thành bảng OOXML khi xuất lại <code className="font-mono">.docx</code> —
                  vui lòng mở file sau khi tải về và chèn/định dạng lại bảng trong Microsoft Word.
                </span>
              </div>
            )}
            {importBanner.warnings.length > 0 && (
              <div className="mt-1.5 space-y-1">
                {importBanner.warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                    <FileWarning className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <button
            onClick={onTriggerUpload}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
            }}
          >
            <Upload className="h-3.5 w-3.5" /> Tải file khác
          </button>
        </div>
      )}

      {/* Summary Score Card */}
      <div className="nd30-surface rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-5">
            <div
              className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl border-2"
              style={{
                borderColor: scoreColor,
                backgroundColor: `${scoreColor}12`,
              }}
            >
              <span
                className="text-2xl font-extrabold leading-none"
                style={{ color: scoreColor }}
              >
                {audit.score}
              </span>
              <span className="mt-0.5 text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                /100 điểm
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-lg font-bold">Đánh giá thể thức NĐ30</span>
                <span
                  className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor: `${scoreColor}1a`,
                    color: scoreColor,
                  }}
                >
                  {audit.grade}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                <span
                  className="rounded-md px-2 py-0.5 font-semibold"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    border: '1px solid var(--border)',
                  }}
                >
                  Thể thức văn bản: <span className="font-mono">{audit.formatScore}/100</span>
                </span>
                {audit.physicalScore !== undefined && (
                  <span
                    className="rounded-md px-2 py-0.5 font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    Định dạng OOXML gốc: <span className="font-mono">{audit.physicalScore}/100</span>
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                Phân tách 2 nhóm: <strong>Lỗi thể thức kỹ thuật</strong> (bắt cứng bằng rule) và{' '}
                <strong>Gợi ý văn phong hành chính</strong> (tùy chọn phân tích qua AI).
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs font-medium">
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {audit.passCount} đạt
                </span>
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5" /> {audit.warningCount} cảnh báo
                </span>
                <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                  <XCircle className="h-3.5 w-3.5" /> {audit.errorCount} lỗi kỹ thuật
                </span>
                <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                  <Sparkles className="h-3.5 w-3.5" /> {styleSuggestions.length} gợi ý văn phong
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              onClick={onTriggerUpload}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
              }}
            >
              <Upload className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              Tải lên .docx
            </button>
            {hasAnyFix ? (
              <button
                onClick={onFixAll}
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition cursor-pointer hover:opacity-95"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <Wand2 className="h-4 w-4" />
                Chuẩn hóa toàn bộ
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25">
                <ShieldCheck className="h-4 w-4" />
                Đạt chuẩn 100/100
              </div>
            )}
          </div>
        </div>

        {/* Category Progress Grid */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {audit.categoryScores.map((cat) => {
            const pct = Math.round((cat.awarded / cat.max) * 100);
            const barColor =
              pct === 100 ? '#059669' : pct >= 60 ? '#4f46e5' : pct > 0 ? '#d97706' : '#e11d48';
            return (
              <div key={cat.key} className="nd30-subtle rounded-xl p-3">
                <div className="flex items-center justify-between gap-2 text-xs font-medium">
                  <span className="truncate">{cat.label}</span>
                  <span className="font-mono shrink-0" style={{ color: barColor }}>
                    {cat.awarded}/{cat.max}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, backgroundColor: barColor }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* GROUP 1: Lỗi thể thức kỹ thuật (bắt cứng bằng rule) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" style={{ color: '#e11d48' }} />
            <h3 className="text-sm font-bold">
              Nhóm 1 · Lỗi thể thức kỹ thuật (bắt cứng bằng rule NĐ30)
            </h3>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `Tất cả (${audit.items.length})` },
                { id: 'error', label: `Lỗi (${audit.errorCount})` },
                { id: 'warning', label: `Cảnh báo (${audit.warningCount})` },
                { id: 'pass', label: `Đạt (${audit.passCount})` },
              ] as const
            ).map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  onClick={() => setFilter(pill.id)}
                  className="rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--surface)',
                    color: active ? '#ffffff' : 'var(--text-muted)',
                    border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                  }}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3">
          {filteredItems.map((item) => {
            const isPass = item.severity === 'pass';
            const isWarn = item.severity === 'warning';
            const Icon = isPass ? CheckCircle2 : isWarn ? AlertTriangle : XCircle;
            const badgeClasses = isPass
              ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
              : isWarn
                ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10'
                : 'text-rose-600 dark:text-rose-400 bg-rose-500/10';
            const diff = computeItemDiff(doc, item);

            return (
              <div
                key={item.id}
                className="nd30-surface rounded-xl p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${badgeClasses}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{item.title}</span>
                        <span
                          className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                          style={{
                            backgroundColor: 'var(--surface-subtle)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {item.categoryLabel}
                        </span>
                        <span className="font-mono text-[11px]" style={{ color: 'var(--text-faint)' }}>
                          +{item.pointsAwarded}/{item.pointsMax}đ
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                        {item.detail}
                      </p>
                    </div>
                  </div>

                  {!isPass && item.applyFix && (
                    <button
                      onClick={() =>
                        onUpdateDoc({
                          ...item.applyFix!(doc),
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Áp dụng sửa
                    </button>
                  )}
                </div>

                {/* Before / After Diff Block */}
                {diff && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pl-0 sm:pl-11">
                    <div className="rounded-lg p-2.5 text-xs border border-rose-500/25 bg-rose-500/5">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-rose-600 dark:text-rose-400 mb-1">
                        Trước khi sửa
                      </div>
                      <div className="font-mono whitespace-pre-wrap break-words text-rose-700 dark:text-rose-300">
                        {diff.before}
                      </div>
                    </div>
                    <div className="rounded-lg p-2.5 text-xs border border-emerald-500/25 bg-emerald-500/5">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400 mb-1">
                        Sau khi sửa (Chuẩn NĐ30)
                      </div>
                      <div className="font-mono whitespace-pre-wrap break-words text-emerald-700 dark:text-emerald-300">
                        {diff.after}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {filteredItems.length === 0 && (
            <div className="nd30-surface rounded-xl p-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              Không có mục nào trong bộ lọc này.
            </div>
          )}
        </div>
      </section>

      {/* GROUP 2: Gợi ý văn phong hành chính (tùy chọn phân tích qua AI) */}
      <section className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h3 className="text-sm font-bold">
              Nhóm 2 · Gợi ý văn phong hành chính (tùy chọn phân tích qua AI)
            </h3>
            <span
              className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              {styleSuggestions.length} gợi ý
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowKeyPanel((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
              style={{
                backgroundColor: showKeyPanel ? 'var(--accent-soft)' : 'var(--surface)',
                color: showKeyPanel ? 'var(--accent)' : 'var(--text)',
                border: '1px solid var(--border)',
              }}
            >
              <KeyRound className="h-3.5 w-3.5" />
              {apiKey.trim() ? 'API Key (đã lưu)' : 'Cấu hình Gemini API'}
            </button>
            <button
              onClick={handleRunGemini}
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              {aiLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {aiLoading ? 'Đang phân tích...' : 'Phân tích bằng Gemini AI'}
            </button>
            <button
              onClick={handleCopyAiPrompt}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
              }}
            >
              {copiedAiPrompt ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              )}
              {copiedAiPrompt ? 'Đã copy prompt' : 'Copy prompt phân tích AI'}
            </button>
          </div>
        </div>

        {/* Optional Gemini API Key & PII Anonymization Panel */}
        <div
          className="nd30-surface rounded-xl p-4 space-y-3"
          style={{ borderColor: showKeyPanel ? 'var(--accent)' : 'var(--border)' }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
              <input
                type="checkbox"
                checked={anonymizePii}
                onChange={(e) => setAnonymizePii(e.target.checked)}
                className="h-4 w-4 accent-indigo-600 rounded"
              />
              <Lock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Ẩn danh dữ liệu cá nhân trước khi gửi AI (bật mặc định)</span>
            </label>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {anonymizePii
                ? `Đang che ${piiPreview.entries.length} mục PII ([HO_TEN], [CCCD], [EMAIL], [SDT], [TU_KHOA])`
                : 'Đang tắt ẩn danh — nội dung gốc sẽ được gửi trực tiếp.'}
            </span>
          </div>

          {anonymizePii && (
            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Danh sách từ khóa / họ tên cần che bổ sung (phân cách bằng dấu phẩy)
              </label>
              <input
                type="text"
                value={extraKeywordsRaw}
                onChange={(e) => setExtraKeywordsRaw(e.target.value)}
                placeholder="VD: Trần Thị B, 052095001234, Mã hồ sơ nội bộ..."
                className="w-full rounded-lg px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500/40"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  border: '1px solid var(--border)',
                  color: 'var(--text)',
                }}
              />
            </div>
          )}

          {(showKeyPanel || !apiKey.trim()) && (
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="password"
                value={apiKey}
                onChange={(e) => handleSaveApiKey(e.target.value)}
                placeholder="Dán Gemini API Key (lưu an toàn tại localStorage trên trình duyệt)..."
                className="flex-1 rounded-lg px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500/40 font-mono"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  border: '1px solid var(--border)',
                  color: 'var(--text)',
                }}
              />
              {apiKey.trim() && (
                <button
                  onClick={() => handleSaveApiKey('')}
                  className="rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 border border-rose-500/20 cursor-pointer"
                >
                  Xóa key
                </button>
              )}
            </div>
          )}

          {aiError && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/20 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {aiError}
            </div>
          )}
          {aiNotice && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              {aiNotice}
            </div>
          )}
        </div>

        {/* AI Returned JSON Suggestions (rendered with Trước / Sau diff) */}
        {aiSuggestions.length > 0 && (
          <div className="space-y-2.5">
            <div className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
              Đề xuất trực tiếp từ Gemini AI ({aiSuggestions.length})
            </div>
            {aiSuggestions.map((s) => (
              <div key={s.id} className="nd30-surface rounded-xl p-4 space-y-3" style={{ borderColor: 'var(--accent)' }}>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold">Đoạn {s.paragraphIndex + 1}</span>
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                        Gemini AI
                      </span>
                      {s.anonymized && (
                        <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Đã bảo vệ PII & khôi phục
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {s.reason}
                    </p>
                  </div>
                  <button
                    onClick={() => handleApplyAiSuggestion(s)}
                    disabled={Boolean(s.placeholderError)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    style={{ backgroundColor: s.placeholderError ? '#e11d48' : 'var(--accent)' }}
                    title={s.placeholderError || 'Áp dụng đề xuất vào văn bản'}
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    {s.placeholderError ? 'Đã khóa (mất token)' : 'Áp dụng sửa'}
                  </button>
                </div>

                {s.placeholderError && (
                  <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{s.placeholderError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <div className="rounded-lg p-2.5 text-xs border border-rose-500/25 bg-rose-500/5">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-rose-600 dark:text-rose-400 mb-1">
                      Đoạn gốc
                    </div>
                    <div className="whitespace-pre-wrap break-words text-rose-700 dark:text-rose-300">
                      {s.original}
                    </div>
                  </div>
                  <div className="rounded-lg p-2.5 text-xs border border-emerald-500/25 bg-emerald-500/5">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400 mb-1">
                      Đoạn đề xuất (Gemini AI)
                    </div>
                    <div className="whitespace-pre-wrap break-words text-emerald-700 dark:text-emerald-300">
                      {s.suggested}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {styleSuggestions.length === 0 ? (
          <div className="nd30-surface rounded-xl p-5 text-xs flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300 bg-emerald-500/5 border-emerald-500/20">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Không phát hiện lỗi văn phong khẩu ngữ, khoảng trắng kép hay ngày tháng rút gọn trong nội dung. Bạn vẫn có thể bấm{' '}
              <strong>Copy prompt phân tích AI</strong> để rà soát sâu hơn bằng Antigravity.
            </span>
          </div>
        ) : (
          <div className="space-y-2.5">
            {styleSuggestions.map((s) => (
              <div
                key={s.id}
                className="nd30-surface rounded-xl p-4 flex flex-col gap-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold">Đoạn {s.paragraphIndex + 1}</span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {s.kind}
                      </span>
                    </div>
                    <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {s.reason}
                    </p>
                  </div>
                  <button
                    onClick={() => onUpdateDoc(applyStyleSuggestion(doc, s))}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    Áp dụng sửa
                  </button>
                </div>

                {/* Before / After inline diff */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg p-2.5 text-xs"
                  style={{ backgroundColor: 'var(--surface-subtle)', border: '1px solid var(--border)' }}
                >
                  <span className="rounded bg-rose-500/10 px-2 py-1 font-mono text-rose-700 dark:text-rose-300 line-through break-words">
                    {s.original}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 hidden sm:block" style={{ color: 'var(--text-faint)' }} />
                  <span className="rounded bg-emerald-500/10 px-2 py-1 font-mono font-semibold text-emerald-700 dark:text-emerald-300 break-words">
                    {s.suggested}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
