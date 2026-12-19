import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  ShieldCheck,
  PenLine,
  Workflow,
  Sun,
  Moon,
  FolderTree,
  Printer,
  Download,
  Upload,
  Copy,
  Check,
  Plus,
  Trash2,
  Ruler,
  ZoomIn,
  ZoomOut,
  Save,
  Building2,
  FileJson,
  FolderOpen,
} from 'lucide-react';
import {
  DOC_TYPE_ABBR,
  DOC_TYPE_LABELS,
  type AppTab,
  type DocType,
  type ND30Document,
  type OrgProfile,
} from './types/nd30';
import { PRESET_TEMPLATES, SAMPLE_CONG_VAN_DOC } from './data/templates';
import {
  applyAllFixes,
  auditDocument,
  buildPlainText,
} from './utils/nd30Auditor';
import { exportDocx } from './utils/docxExporter';
import { importDocxFile } from './utils/docxImporter';
import { PaperPreview } from './components/PaperPreview';
import { AuditView, type ImportBannerInfo } from './components/AuditView';
import { EditView } from './components/EditView';
import { HubView } from './components/HubView';
import { FolderExplainerModal } from './components/FolderExplainerModal';
import {
  DEFAULT_ORG_PROFILE,
  ORG_PROFILE_STORAGE,
  OrgProfileModal,
} from './components/OrgProfileModal';

const STORAGE_DRAFTS_KEY = 'nd30_studio_drafts_v1';
const STORAGE_THEME_KEY = 'nd30_studio_theme_v1';

export default function App() {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });
  const [tab, setTab] = useState<AppTab>('compose');
  const [drafts, setDrafts] = useState<ND30Document[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_DRAFTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ND30Document[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore parse errors
    }
    return [SAMPLE_CONG_VAN_DOC];
  });
  const [activeDocId, setActiveDocId] = useState<string>(drafts[0]?.id || SAMPLE_CONG_VAN_DOC.id);
  const [showMarginGuide, setShowMarginGuide] = useState(false);
  const [zoom, setZoom] = useState(0.76);
  const [copiedText, setCopiedText] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [importingDocx, setImportingDocx] = useState(false);
  const [importBanner, setImportBanner] = useState<ImportBannerInfo | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [folderModalTool, setFolderModalTool] = useState<string>('antigravity');
  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [orgProfile, setOrgProfile] = useState<OrgProfile>(() => {
    try {
      const raw = localStorage.getItem(ORG_PROFILE_STORAGE);
      if (raw) return { ...DEFAULT_ORG_PROFILE, ...(JSON.parse(raw) as Partial<OrgProfile>) };
    } catch {
      // ignore
    }
    return DEFAULT_ORG_PROFILE;
  });
  const [lastAutoSaved, setLastAutoSaved] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const doc = useMemo(
    () => drafts.find((d) => d.id === activeDocId) || drafts[0] || SAMPLE_CONG_VAN_DOC,
    [drafts, activeDocId]
  );

  const audit = useMemo(() => auditDocument(doc), [doc]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [dark]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DRAFTS_KEY, JSON.stringify(drafts));
      const now = new Date();
      setLastAutoSaved(
        `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      );
    } catch {
      // ignore
    }
  }, [drafts]);

  useEffect(() => {
    try {
      localStorage.setItem(ORG_PROFILE_STORAGE, JSON.stringify(orgProfile));
    } catch {
      // ignore
    }
  }, [orgProfile]);

  const updateDoc = (next: ND30Document) => {
    setDrafts((prev) => prev.map((d) => (d.id === next.id ? next : d)));
  };

  const applyProfileToDoc = (base: ND30Document, profile: OrgProfile): ND30Document => {
    const abbr = DOC_TYPE_ABBR[base.docType];
    const numPart = base.docNumber.split('/')[0] || '05';
    const nextNumber =
      base.docType === 'cong-van'
        ? `${numPart}/${profile.shortCode}-VP`
        : `${numPart}/${abbr}-${profile.shortCode}`;
    const contactLine = `Thông tin liên hệ: Văn phòng ${profile.issuingAgency}${profile.contactPhone ? `, ĐT: ${profile.contactPhone}` : ''}${profile.contactEmail ? `, Email: ${profile.contactEmail}` : ''}.`;
    return {
      ...base,
      parentAgency: profile.parentAgency,
      issuingAgency: profile.issuingAgency,
      location: profile.location,
      docNumber: profile.shortCode ? nextNumber : base.docNumber,
      signerAuthority: profile.signerAuthority,
      signerTitle: profile.signerTitle,
      signerName: profile.signerName,
      contactNote: contactLine,
      updatedAt: new Date().toISOString(),
    };
  };

  const handleSaveOrgProfile = (next: OrgProfile, applyToCurrent: boolean) => {
    setOrgProfile(next);
    if (applyToCurrent) {
      updateDoc(applyProfileToDoc(doc, next));
    }
    setOrgModalOpen(false);
  };

  const handleLoadTemplate = (templateId: string) => {
    const tpl = PRESET_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    let newDoc: ND30Document = {
      ...tpl.doc,
      id: `doc-${Date.now()}`,
      updatedAt: new Date().toISOString(),
    };
    if (templateId !== 'tpl-loi-test') {
      newDoc = applyProfileToDoc(newDoc, orgProfile);
    }
    setDrafts((prev) => [newDoc, ...prev]);
    setActiveDocId(newDoc.id);
  };

  const handleExportJsonBackup = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      orgProfile,
      drafts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nd30-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportJsonBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        drafts?: ND30Document[];
        orgProfile?: OrgProfile;
      };
      if (parsed.orgProfile) {
        setOrgProfile({ ...DEFAULT_ORG_PROFILE, ...parsed.orgProfile });
      }
      if (Array.isArray(parsed.drafts) && parsed.drafts.length > 0) {
        setDrafts(parsed.drafts);
        setActiveDocId(parsed.drafts[0].id);
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 1800);
      } else {
        setImportError('Tệp JSON sao lưu không chứa danh sách bản nháp hợp lệ.');
      }
    } catch {
      setImportError('Không thể đọc tệp JSON sao lưu. Vui lòng kiểm tra định dạng file.');
    }
  };

  const handleDeleteDraft = (id: string) => {
    if (drafts.length <= 1) return;
    const remaining = drafts.filter((d) => d.id !== id);
    setDrafts(remaining);
    if (activeDocId === id) setActiveDocId(remaining[0].id);
  };

  const handleSaveSnapshot = () => {
    updateDoc({ ...doc, updatedAt: new Date().toISOString() });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1600);
  };

  const handleFixAll = () => {
    updateDoc(applyAllFixes(doc));
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportWord = async () => {
    try {
      setExportingDocx(true);
      await exportDocx(doc);
    } finally {
      setExportingDocx(false);
    }
  };

  const handleTriggerUpload = () => {
    setImportError(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.docx')) {
      setImportError('Vui lòng chọn tệp Word có định dạng .docx.');
      return;
    }
    try {
      setImportingDocx(true);
      setImportError(null);
      const result = await importDocxFile(file);
      setDrafts((prev) => [result.doc, ...prev]);
      setActiveDocId(result.doc.id);
      setImportBanner({
        fileName: result.fileName,
        tablesFound: result.stats.tablesFound,
        contentTablesSkipped: result.stats.contentTablesSkipped,
        paragraphsFound: result.stats.paragraphsFound,
        warnings: result.warnings,
      });
      setTab('audit');
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Không thể đọc file .docx đã chọn.'
      );
    } finally {
      setImportingDocx(false);
    }
  };

  const handleCopyPlain = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainText(doc));
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 1600);
    } catch {
      // ignore
    }
  };

  const openFolderModal = (toolId = 'antigravity') => {
    setFolderModalTool(toolId);
    setFolderModalOpen(true);
  };

  const scoreTone =
    audit.score >= 95
      ? '#059669'
      : audit.score >= 80
        ? '#4f46e5'
        : audit.score >= 60
          ? '#d97706'
          : '#e11d48';

  const navItems: { id: AppTab; label: string; icon: typeof FileText; badge?: string }[] = [
    { id: 'compose', label: 'Soạn thảo', icon: FileText },
    { id: 'audit', label: 'Đánh giá', icon: ShieldCheck, badge: `${audit.score}` },
    { id: 'edit', label: 'Chỉnh sửa', icon: PenLine },
    { id: 'hub', label: 'Quy trình & Antigravity', icon: Workflow },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Header (Code Web Không Khó inspired) */}
      <header
        className="no-print sticky top-0 z-40 border-b backdrop-blur-md"
        style={{
          backgroundColor: dark ? 'rgba(15, 17, 21, 0.88)' : 'rgba(255, 255, 255, 0.9)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white font-extrabold text-xs shadow-sm"
              style={{
                background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
              }}
            >
              NĐ30
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold truncate leading-tight">
                ND30 Studio
              </div>
              <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                Chuẩn Nghị định 30/2020/NĐ-CP · Antigravity
              </div>
            </div>
          </div>

          {/* Center Nav (Desktop) */}
          <nav className="hidden lg:flex items-center gap-1 rounded-xl p-1" style={{ backgroundColor: 'var(--surface-subtle)', border: '1px solid var(--border)' }}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--surface)' : 'transparent',
                    color: active ? 'var(--text)' : 'var(--text-muted)',
                    boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : undefined,
                  }}
                >
                  <Icon className="h-3.5 w-3.5" style={active ? { color: 'var(--accent)' } : undefined} />
                  {item.label}
                  {item.badge && (
                    <span
                      className="ml-0.5 rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold text-white"
                      style={{ backgroundColor: scoreTone }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Utility buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setOrgModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
              }}
              title="Lưu thông tin đơn vị mặc định"
            >
              <Building2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              Hồ sơ đơn vị
            </button>
            <button
              onClick={() => openFolderModal('antigravity')}
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
              }}
            >
              <FolderTree className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              Cấu trúc dự án
            </button>
            <button
              onClick={() => setDark((d) => !d)}
              className="flex h-8 w-8 items-center justify-center rounded-lg transition cursor-pointer"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
              }}
              title={dark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
            >
              {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        <div
          className="lg:hidden flex items-center gap-1.5 overflow-x-auto px-4 pb-2.5 pt-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--surface-subtle)',
                  color: active ? '#ffffff' : 'var(--text-muted)',
                  border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
                {item.badge && (
                  <span className="rounded-full bg-white/20 px-1.5 text-[10px] font-mono">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="no-print flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 py-5 sm:py-6">
        {tab === 'compose' && (
          <div className="space-y-4">
            {/* Top Template & Draft Bar */}
            <div className="nd30-surface rounded-2xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold mr-1" style={{ color: 'var(--text-muted)' }}>
                  Mẫu nhanh:
                </span>
                {PRESET_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={() => handleLoadTemplate(tpl.id)}
                    className="rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer hover:opacity-90"
                    style={{
                      backgroundColor:
                        tpl.id === 'tpl-loi-test'
                          ? 'rgba(225, 29, 72, 0.1)'
                          : 'var(--surface-subtle)',
                      color: tpl.id === 'tpl-loi-test' ? '#e11d48' : 'var(--text)',
                      border: `1px solid ${tpl.id === 'tpl-loi-test' ? 'rgba(225, 29, 72, 0.25)' : 'var(--border)'}`,
                    }}
                    title={tpl.description}
                  >
                    + {tpl.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleTriggerUpload}
                  disabled={importingDocx}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {importingDocx ? 'Đang bóc tách...' : 'Tải lên .docx'}
                </button>
                <button
                  onClick={handleSaveSnapshot}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    border: '1px solid var(--border)',
                  }}
                >
                  {savedNotice ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  {savedNotice ? 'Đã lưu' : 'Lưu nháp'}
                </button>
                <button
                  onClick={() => setTab('audit')}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
                  style={{ backgroundColor: scoreTone }}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Điểm NĐ30: {audit.score}/100
                </button>
              </div>
            </div>

            {/* Recent Drafts & Backup Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-faint)' }}>
                  Văn bản gần đây ({drafts.length}):
                </span>
                {drafts.map((d) => {
                  const active = d.id === doc.id;
                  return (
                    <div
                      key={d.id}
                      className="inline-flex items-center gap-1 rounded-full pl-3 pr-1.5 py-1 text-xs"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--surface)',
                        border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                        color: active ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      <button
                        onClick={() => setActiveDocId(d.id)}
                        className="font-medium cursor-pointer"
                      >
                        {d.docNumber || 'Chưa có số'} · {DOC_TYPE_LABELS[d.docType]}
                      </button>
                      {drafts.length > 1 && (
                        <button
                          onClick={() => handleDeleteDraft(d.id)}
                          className="rounded-full p-0.5 hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer"
                          title="Xóa bản nháp"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {lastAutoSaved && (
                  <span style={{ color: 'var(--text-faint)' }}>
                    Tự động lưu {lastAutoSaved}
                  </span>
                )}
                <button
                  onClick={handleExportJsonBackup}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer"
                  style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                  title="Xuất toàn bộ bản nháp và hồ sơ đơn vị ra file JSON"
                >
                  <FileJson className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} /> Xuất JSON
                </button>
                <button
                  onClick={() => jsonInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer"
                  style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                  title="Nhập lại bản sao lưu JSON"
                >
                  <FolderOpen className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} /> Nhập JSON
                </button>
              </div>
            </div>

            {/* Split Pane: Form Left + Live A4 Preview Right */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Left Form */}
              <div className="xl:col-span-5 nd30-surface rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">Thông tin thể thức văn bản</h2>
                  <select
                    value={doc.docType}
                    onChange={(e) => {
                      const nextType = e.target.value as DocType;
                      updateDoc({
                        ...doc,
                        docType: nextType,
                        docTitle:
                          nextType === 'cong-van'
                            ? ''
                            : DOC_TYPE_LABELS[nextType].toUpperCase(),
                        updatedAt: new Date().toISOString(),
                      });
                    }}
                    className="rounded-lg px-2.5 py-1 text-xs font-semibold outline-none"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      border: '1px solid var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    {(Object.keys(DOC_TYPE_LABELS) as DocType[]).map((key) => (
                      <option key={key} value={key}>
                        {DOC_TYPE_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Quốc hiệu & Tiêu ngữ */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field
                    label="Quốc hiệu"
                    value={doc.nationalMottoTop}
                    onChange={(v) => updateDoc({ ...doc, nationalMottoTop: v })}
                  />
                  <Field
                    label="Tiêu ngữ"
                    value={doc.nationalMottoBottom}
                    onChange={(v) => updateDoc({ ...doc, nationalMottoBottom: v })}
                  />
                </div>

                {/* Cơ quan */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field
                    label="Cơ quan chủ quản"
                    value={doc.parentAgency}
                    onChange={(v) => updateDoc({ ...doc, parentAgency: v })}
                  />
                  <Field
                    label="Cơ quan ban hành"
                    value={doc.issuingAgency}
                    onChange={(v) => updateDoc({ ...doc, issuingAgency: v })}
                  />
                </div>

                {/* Số & Ngày tháng */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="col-span-2">
                    <Field
                      label="Số, ký hiệu"
                      value={doc.docNumber}
                      placeholder="05/THPTMH-VP"
                      onChange={(v) => updateDoc({ ...doc, docNumber: v })}
                    />
                  </div>
                  <div className="col-span-2">
                    <Field
                      label="Địa danh"
                      value={doc.location}
                      placeholder="Gia Lai"
                      onChange={(v) => updateDoc({ ...doc, location: v })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <Field
                    label="Ngày (01–31)"
                    value={doc.day}
                    onChange={(v) => updateDoc({ ...doc, day: v })}
                  />
                  <Field
                    label="Tháng (01, 02, 3..12)"
                    value={doc.month}
                    onChange={(v) => updateDoc({ ...doc, month: v })}
                  />
                  <Field
                    label="Năm"
                    value={doc.year}
                    onChange={(v) => updateDoc({ ...doc, year: v })}
                  />
                </div>

                {/* Tên loại & Trích yếu */}
                {doc.docType !== 'cong-van' && (
                  <Field
                    label="Tên loại văn bản"
                    value={doc.docTitle}
                    onChange={(v) => updateDoc({ ...doc, docTitle: v })}
                  />
                )}
                {doc.docType === 'quyet-dinh' && (
                  <Field
                    label="Thẩm quyền ban hành (VD: HIỆU TRƯỞNG TRƯỜNG...)"
                    value={doc.issuerAuthority || ''}
                    placeholder="HIỆU TRƯỞNG TRƯỜNG THPT MẪU MINH HỌA"
                    onChange={(v) => updateDoc({ ...doc, issuerAuthority: v })}
                  />
                )}
                <Field
                  label={doc.docType === 'cong-van' ? 'Trích yếu (V/v ...)' : 'Trích yếu nội dung'}
                  value={doc.subject}
                  onChange={(v) => updateDoc({ ...doc, subject: v })}
                />

                {/* Kính gửi */}
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    Kính gửi (mỗi dòng một nơi nhận)
                  </label>
                  <textarea
                    rows={2}
                    value={doc.recipients.join('\n')}
                    onChange={(e) =>
                      updateDoc({
                        ...doc,
                        recipients: e.target.value
                          .split('\n')
                          .map((s) => s.replace(/^-\s*/, '')),
                      })
                    }
                    className="w-full rounded-lg p-2.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500/40"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      border: '1px solid var(--border)',
                      color: 'var(--text)',
                    }}
                  />
                </div>

                {/* Nội dung */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Nội dung (mỗi dòng trống tách 1 đoạn)
                    </label>
                    <button
                      onClick={() =>
                        updateDoc({
                          ...doc,
                          paragraphs: [...doc.paragraphs, ''],
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      <Plus className="h-3 w-3" /> Thêm đoạn
                    </button>
                  </div>
                  <div className="space-y-2">
                    {doc.paragraphs.map((p, idx) => (
                      <textarea
                        key={idx}
                        rows={2}
                        value={p}
                        onChange={(e) => {
                          const next = [...doc.paragraphs];
                          next[idx] = e.target.value;
                          updateDoc({ ...doc, paragraphs: next });
                        }}
                        className="w-full rounded-lg p-2 text-xs leading-relaxed outline-none focus:ring-2 focus:ring-indigo-500/40"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          border: '1px solid var(--border)',
                          color: 'var(--text)',
                        }}
                      />
                    ))}
                  </div>
                </div>

                {/* Nơi nhận */}
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    Nơi nhận (mỗi dòng một mục)
                  </label>
                  <textarea
                    rows={3}
                    value={doc.ccList.join('\n')}
                    onChange={(e) =>
                      updateDoc({
                        ...doc,
                        ccList: e.target.value
                          .split('\n')
                          .map((s) => s.replace(/^-\s*/, '')),
                      })
                    }
                    className="w-full rounded-lg p-2.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500/40"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      border: '1px solid var(--border)',
                      color: 'var(--text)',
                    }}
                  />
                </div>

                {/* Người ký */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field
                    label="Quyền hạn ký (VD: KT. HIỆU TRƯỞNG)"
                    value={doc.signerAuthority}
                    onChange={(v) => updateDoc({ ...doc, signerAuthority: v })}
                  />
                  <Field
                    label="Chức vụ người ký"
                    value={doc.signerTitle}
                    onChange={(v) => updateDoc({ ...doc, signerTitle: v })}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field
                    label="Họ và tên người ký"
                    value={doc.signerName}
                    onChange={(v) => updateDoc({ ...doc, signerName: v })}
                  />
                  <Field
                    label="Thông tin liên hệ chân trang"
                    value={doc.contactNote}
                    onChange={(v) => updateDoc({ ...doc, contactNote: v })}
                  />
                </div>
              </div>

              {/* Right Live A4 Preview */}
              <div className="xl:col-span-7 nd30-surface rounded-2xl overflow-hidden flex flex-col">
                <div
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold">Xem trước khổ A4 (Times New Roman)</span>
                    <button
                      onClick={() => setShowMarginGuide((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition cursor-pointer"
                      style={{
                        backgroundColor: showMarginGuide ? 'var(--accent-soft)' : 'var(--surface)',
                        color: showMarginGuide ? 'var(--accent)' : 'var(--text-muted)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <Ruler className="h-3 w-3" /> Lề NĐ30
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="inline-flex items-center rounded-md border px-1 py-0.5 mr-1" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                      <button
                        onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.08).toFixed(2)))}
                        className="p-1 cursor-pointer"
                        title="Thu nhỏ"
                      >
                        <ZoomOut className="h-3 w-3" />
                      </button>
                      <span className="px-1 font-mono text-[10px]">
                        {Math.round(zoom * 100)}%
                      </span>
                      <button
                        onClick={() => setZoom((z) => Math.min(1.0, +(z + 0.08).toFixed(2)))}
                        className="p-1 cursor-pointer"
                        title="Phóng to"
                      >
                        <ZoomIn className="h-3 w-3" />
                      </button>
                    </div>
                    <button
                      onClick={handleCopyPlain}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer"
                      style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                    >
                      {copiedText ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedText ? 'Đã copy' : 'Copy'}
                    </button>
                    <button
                      onClick={handleExportWord}
                      disabled={exportingDocx}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                      style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                      title="Xuất file Word chuẩn OOXML (.docx)"
                    >
                      <Download className="h-3.5 w-3.5" /> {exportingDocx ? 'Đang tạo...' : 'Word (.docx)'}
                    </button>
                    <button
                      onClick={handlePrint}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
                      style={{ backgroundColor: 'var(--accent)' }}
                    >
                      <Printer className="h-3.5 w-3.5" /> In / PDF
                    </button>
                  </div>
                </div>

                <div
                  className="overflow-auto p-5 sm:p-6 flex justify-center"
                  style={{ backgroundColor: dark ? '#111318' : '#e5e7eb' }}
                >
                  <PaperPreview
                    doc={doc}
                    showMarginGuide={showMarginGuide}
                    scale={zoom}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'audit' && (
          <AuditView
            doc={doc}
            audit={audit}
            onUpdateDoc={updateDoc}
            onFixAll={handleFixAll}
            onTriggerUpload={handleTriggerUpload}
            importBanner={importBanner}
          />
        )}

        {tab === 'edit' && (
          <EditView doc={doc} audit={audit} onUpdateDoc={updateDoc} />
        )}

        {tab === 'hub' && (
          <HubView onOpenFolderModal={openFolderModal} />
        )}
      </main>

      {/* Hidden Print-Only full-scale A4 sheet */}
      <div className="print-only-container hidden">
        <PaperPreview doc={doc} scale={1} />
      </div>

      {/* Footer */}
      <footer
        className="no-print border-t py-4 px-4 sm:px-6 text-center text-xs"
        style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
      >
        ND30 Studio · Xây dựng theo thể thức{' '}
        <strong>Nghị định 30/2020/NĐ-CP</strong> & cấu trúc{' '}
        <a
          href="https://codewebkhongkho-ai.netlify.app/"
          target="_blank"
          rel="noreferrer"
          className="underline font-medium"
          style={{ color: 'var(--accent)' }}
        >
          Code Web Không Khó × Antigravity
        </a>
        .
      </footer>

      <FolderExplainerModal
        open={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        initialToolId={folderModalTool}
      />

      <OrgProfileModal
        open={orgModalOpen}
        profile={orgProfile}
        onClose={() => setOrgModalOpen(false)}
        onSave={handleSaveOrgProfile}
      />

      {/* Hidden .docx file uploader */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Hidden JSON backup importer */}
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleImportJsonBackup}
      />

      {/* Error Toast for invalid uploads */}
      {importError && (
        <div className="no-print fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-rose-500/30 bg-rose-600 px-4 py-3 text-xs font-medium text-white shadow-xl flex items-start justify-between gap-3">
          <span>{importError}</span>
          <button
            onClick={() => setImportError(null)}
            className="font-bold opacity-80 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label
        className="block text-[11px] font-semibold mb-1 truncate"
        style={{ color: 'var(--text-muted)' }}
      >
        {label}
      </label>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg px-2.5 py-2 text-xs outline-none focus:ring-2 focus:ring-indigo-500/40"
        style={{
          backgroundColor: 'var(--surface-subtle)',
          border: '1px solid var(--border)',
          color: 'var(--text)',
        }}
      />
    </div>
  );
}
