import { useEffect, useState } from 'react';
import { X, Building2, Check, Save } from 'lucide-react';
import type { OrgProfile } from '../types/nd30.ts';
import { LogoControlPanel } from './LogoControlPanel.tsx';

export const ORG_PROFILE_STORAGE = 'nd30_studio_org_profile_v1';

export const DEFAULT_ORG_PROFILE: OrgProfile = {
  parentAgency: 'SỞ GIÁO DỤC VÀ ĐÀO TẠO',
  issuingAgency: 'TRƯỜNG THPT MẪU MINH HỌA',
  shortCode: 'THPTMH',
  location: 'Gia Lai',
  signerAuthority: 'KT. HIỆU TRƯỞNG',
  signerTitle: 'PHÓ HIỆU TRƯỞNG',
  signerName: 'Nguyễn Văn An',
  contactEmail: 'vanphong@donvi-mau.edu.vn',
  contactPhone: '(0269) 382.xxxx',
};

interface OrgProfileModalProps {
  open: boolean;
  profile: OrgProfile;
  onClose: () => void;
  onSave: (next: OrgProfile, applyToCurrent: boolean) => void;
}

export function OrgProfileModal({
  open,
  profile,
  onClose,
  onSave,
}: OrgProfileModalProps) {
  const [form, setForm] = useState<OrgProfile>(profile);

  useEffect(() => {
    if (open) setForm(profile);
  }, [open, profile]);

  if (!open) return null;

  const setField = (key: keyof OrgProfile, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="nd30-surface w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold">Hồ sơ đơn vị (lưu localStorage)</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Tự động điền sẵn khi tạo mọi mẫu văn bản mới.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 cursor-pointer"
            style={{ backgroundColor: 'var(--surface-subtle)' }}
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <ProfileInput
              label="Cơ quan chủ quản"
              value={form.parentAgency}
              onChange={(v) => setField('parentAgency', v)}
            />
            <ProfileInput
              label="Tên đơn vị ban hành"
              value={form.issuingAgency}
              onChange={(v) => setField('issuingAgency', v)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <ProfileInput
              label="Mã viết tắt đơn vị (VD: THPTMH)"
              value={form.shortCode}
              onChange={(v) => setField('shortCode', v.toUpperCase())}
            />
            <ProfileInput
              label="Địa danh mặc định"
              value={form.location}
              onChange={(v) => setField('location', v)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <ProfileInput
              label="Quyền hạn ký"
              value={form.signerAuthority}
              placeholder="KT. HIỆU TRƯỞNG"
              onChange={(v) => setField('signerAuthority', v)}
            />
            <ProfileInput
              label="Chức vụ người ký"
              value={form.signerTitle}
              placeholder="PHÓ HIỆU TRƯỞNG"
              onChange={(v) => setField('signerTitle', v)}
            />
            <ProfileInput
              label="Họ tên người ký"
              value={form.signerName}
              onChange={(v) => setField('signerName', v)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <ProfileInput
              label="Email văn phòng"
              value={form.contactEmail}
              onChange={(v) => setField('contactEmail', v)}
            />
            <ProfileInput
              label="Số điện thoại văn phòng"
              value={form.contactPhone}
              onChange={(v) => setField('contactPhone', v)}
            />
          </div>

          <LogoControlPanel
            logo={form.logo}
            title="Logo mặc định của đơn vị"
            onChange={(logo) => setForm((prev) => ({ ...prev, logo }))}
          />

          <div
            className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t"
            style={{ borderColor: 'var(--border)' }}
          >
            <button
              onClick={() => onSave(form, false)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
              }}
            >
              <Save className="h-3.5 w-3.5" /> Lưu mặc định
            </button>
            <button
              onClick={() => onSave(form, true)}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Check className="h-3.5 w-3.5" /> Lưu & áp dụng ngay
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProfileInput({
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
        className="block text-[11px] font-semibold mb-1"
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
