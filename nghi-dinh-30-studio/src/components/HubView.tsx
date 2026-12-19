import { useState } from 'react';
import {
  Copy,
  Check,
  ChevronRight,
  ChevronDown,
  FolderTree,
  Search,
  Layers,
  Terminal,
  RefreshCw,
  BookOpen,
} from 'lucide-react';
import {
  AGENT_TOOLS,
  BUILD_BATCHES,
  HUB_CATALOG,
  MIRROR_COMMAND,
  SDLC_STAGES,
} from '../data/hubData';

interface HubViewProps {
  onOpenFolderModal: (toolId?: string) => void;
}

export function HubView({ onOpenFolderModal }: HubViewProps) {
  const [selectedBatchId, setSelectedBatchId] = useState(BUILD_BATCHES[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sdlcOpen, setSdlcOpen] = useState(true);
  const [catalogOpen, setCatalogOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<string>('Tất cả');

  const activeBatch =
    BUILD_BATCHES.find((b) => b.id === selectedBatchId) || BUILD_BATCHES[0];
  const nextBatchIndex =
    (BUILD_BATCHES.findIndex((b) => b.id === activeBatch.id) + 1) %
    BUILD_BATCHES.length;

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const kinds = ['Tất cả', 'Skill', 'Rule', 'Template', 'Reference'];
  const filteredCatalog = HUB_CATALOG.filter((item) => {
    const matchKind = kindFilter === 'Tất cả' || item.kind === kindFilter;
    const q = query.trim().toLowerCase();
    const matchQ =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.topic.toLowerCase().includes(q) ||
      item.path.toLowerCase().includes(q);
    return matchKind && matchQ;
  });

  const artifactColor = (kind: string) => {
    if (kind === 'agent') return '#7c3aed';
    if (kind === 'command') return '#2563eb';
    if (kind === 'skill') return '#059669';
    return '#d97706';
  };

  return (
    <div className="space-y-6">
      {/* Intro Banner */}
      <div className="nd30-surface rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold mb-2"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            Code Web Không Khó × Antigravity
          </div>
          <h2 className="text-lg font-bold">
            Trung tâm quy trình xây dựng ND30 Studio (4 bước)
          </h2>
          <p className="mt-1 text-sm max-w-2xl" style={{ color: 'var(--text-muted)' }}>
            Cấu trúc lại theo đúng chuẩn mở <code className="font-mono text-xs">SKILL.md</code> /{' '}
            <code className="font-mono text-xs">AGENTS.md</code> từ{' '}
            <a
              href="https://codewebkhongkho-ai.netlify.app/"
              target="_blank"
              rel="noreferrer"
              className="underline font-medium"
              style={{ color: 'var(--accent)' }}
            >
              codewebkhongkho-ai.netlify.app
            </a>{' '}
            để bạn dễ mở rộng cùng Google Antigravity theo từng đợt rõ ràng.
          </p>
        </div>
        <button
          onClick={() => onOpenFolderModal('antigravity')}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition cursor-pointer"
          style={{ backgroundColor: 'var(--accent)' }}
        >
          <FolderTree className="h-4 w-4" />
          Xem cây thư mục
        </button>
      </div>

      {/* Bước 1 · Chuẩn bị công cụ */}
      <section className="nd30-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold text-white"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              1
            </span>
            <div>
              <h3 className="text-base font-bold">Bước 1 · Chuẩn bị công cụ</h3>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Cấu trúc chuẩn mở tương thích 6 AI coding agent — mặc định ưu tiên Antigravity.
              </p>
            </div>
          </div>
          <button
            onClick={() => copyText('mirror', MIRROR_COMMAND)}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            {copiedId === 'mirror' ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Terminal className="h-3.5 w-3.5" />
            )}
            {copiedId === 'mirror' ? 'Đã copy lệnh' : 'Copy lệnh đồng bộ'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {AGENT_TOOLS.map((tool) => (
            <div
              key={tool.id}
              className="nd30-subtle rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{tool.name}</span>
                  {tool.badge && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {tool.badge}
                    </span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span
                    className="rounded-md px-2 py-0.5 font-mono text-[11px]"
                    style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                  >
                    {tool.entryFile}
                  </span>
                  <span
                    className="rounded-md px-2 py-0.5 font-mono text-[11px]"
                    style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                  >
                    {tool.skillPath}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {tool.note}
                </p>
              </div>
              <button
                onClick={() => onOpenFolderModal(tool.id)}
                className="text-left text-xs font-semibold hover:underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                Xem cấu trúc thư mục →
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Bước 2 · Bắt tay làm (5 Đợt) */}
      <section className="nd30-surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold text-white"
            style={{ backgroundColor: '#059669' }}
          >
            2
          </span>
          <div>
            <h3 className="text-base font-bold">Bước 2 · Quy trình 5 Đợt (Batch-Driven Build)</h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Chọn từng đợt, copy prompt dán vào Antigravity và lưu checkpoint tại{' '}
              <code className="font-mono">docs/99-ghi-chu/tien-do-project.md</code>.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Batch selector left */}
          <div className="lg:col-span-4 space-y-2">
            {BUILD_BATCHES.map((batch) => {
              const active = batch.id === activeBatch.id;
              return (
                <button
                  key={batch.id}
                  onClick={() => setSelectedBatchId(batch.id)}
                  className="w-full text-left rounded-xl p-3.5 transition cursor-pointer flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--surface-subtle)',
                    border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                  }}
                >
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: active ? 'var(--accent)' : 'var(--text-faint)' }}>
                      Đợt {batch.number} · Bước {batch.stepRange}
                    </div>
                    <div className="mt-0.5 text-sm font-bold">{batch.title}</div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0" style={{ color: active ? 'var(--accent)' : 'var(--text-faint)' }} />
                </button>
              );
            })}
          </div>

          {/* Batch detail right */}
          <div className="lg:col-span-8 nd30-subtle rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-base font-bold">
                    Đợt {activeBatch.number}: {activeBatch.title}
                  </span>
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                    style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}
                  >
                    {activeBatch.stack}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {activeBatch.summary}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => copyText(activeBatch.id, activeBatch.prompt)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  {copiedId === activeBatch.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedId === activeBatch.id ? 'Đã copy' : 'Copy prompt đợt này'}
                </button>
                <button
                  onClick={() => setSelectedBatchId(BUILD_BATCHES[nextBatchIndex].id)}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
                  style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                >
                  Đợt tiếp <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {activeBatch.steps.map((s) => (
                <div
                  key={s.code}
                  className="flex items-center gap-3 rounded-lg px-3 py-2 text-xs"
                  style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                >
                  <span
                    className="font-mono font-bold text-[11px]"
                    style={{ color: 'var(--accent)' }}
                  >
                    {s.code}
                  </span>
                  <span>{s.label}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {activeBatch.artifacts.map((art) => (
                <span
                  key={`${art.kind}-${art.name}`}
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-medium font-mono"
                  style={{
                    backgroundColor: `${artifactColor(art.kind)}15`,
                    color: artifactColor(art.kind),
                  }}
                >
                  {art.kind}: {art.name}
                </span>
              ))}
            </div>

            <pre
              className="rounded-lg p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap"
              style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              {activeBatch.prompt}
            </pre>
          </div>
        </div>
      </section>

      {/* Bước 3 · Hiểu vòng đời SDLC */}
      <section className="nd30-surface rounded-2xl overflow-hidden">
        <button
          onClick={() => setSdlcOpen((v) => !v)}
          className="w-full px-5 sm:px-6 py-4 flex items-center justify-between text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold text-white"
              style={{ backgroundColor: '#7c3aed' }}
            >
              3
            </span>
            <div>
              <h3 className="text-base font-bold">Bước 3 · Vòng đời AI-Native SDLC</h3>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                6 giai đoạn khép kín từ mẫu công văn thực tế → quy chuẩn hóa → vận hành & cải tiến.
              </p>
            </div>
          </div>
          {sdlcOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
        {sdlcOpen && (
          <div className="px-5 sm:px-6 pb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {SDLC_STAGES.map((st) => (
              <div key={st.id} className="nd30-subtle rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold" style={{ color: 'var(--accent)' }}>
                    {st.step} · {st.title}
                  </span>
                  {st.automated && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <RefreshCw className="h-2.5 w-2.5" /> Tự động
                    </span>
                  )}
                </div>
                <div className="font-mono text-[11px]" style={{ color: 'var(--text-faint)' }}>
                  {st.file}
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {st.description}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Bước 4 · Tra cứu Skill & Quy chuẩn NĐ30 */}
      <section className="nd30-surface rounded-2xl overflow-hidden">
        <button
          onClick={() => setCatalogOpen((v) => !v)}
          className="w-full px-5 sm:px-6 py-4 flex items-center justify-between text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold text-white"
              style={{ backgroundColor: '#0891b2' }}
            >
              4
            </span>
            <div>
              <h3 className="text-base font-bold">Bước 4 · Tra cứu Skill & Quy chuẩn NĐ30</h3>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Danh mục tìm kiếm nhanh các skill, quy tắc Phụ lục I và mẫu công văn trong dự án.
              </p>
            </div>
          </div>
          {catalogOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>

        {catalogOpen && (
          <div className="px-5 sm:px-6 pb-6 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-faint)' }} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm skill, quy tắc ngày tháng, khổ giấy A4..."
                  className="w-full rounded-xl pl-9 pr-3 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500/40"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                  }}
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {kinds.map((k) => {
                  const active = kindFilter === k;
                  return (
                    <button
                      key={k}
                      onClick={() => setKindFilter(k)}
                      className="rounded-full px-3 py-1.5 text-xs font-medium transition cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--surface-subtle)',
                        color: active ? '#ffffff' : 'var(--text-muted)',
                        border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                      }}
                    >
                      {k}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredCatalog.map((item) => (
                <div key={item.id} className="nd30-subtle rounded-xl p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {item.kind === 'Skill' ? (
                        <Layers className="h-4 w-4 text-emerald-500 shrink-0" />
                      ) : (
                        <BookOpen className="h-4 w-4 text-indigo-500 shrink-0" />
                      )}
                      <span className="text-sm font-bold">{item.title}</span>
                    </div>
                    <span
                      className="rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase shrink-0"
                      style={{ backgroundColor: 'var(--surface)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
                    >
                      {item.kind}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {item.summary}
                  </p>
                  <div className="text-[11px] leading-relaxed pt-1" style={{ color: 'var(--text)' }}>
                    <strong>Cách dùng:</strong> {item.usage}
                  </div>
                  <div className="font-mono text-[10px]" style={{ color: 'var(--text-faint)' }}>
                    {item.path}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
