export type DocType =
  | 'cong-van'
  | 'thong-bao'
  | 'to-trinh'
  | 'ke-hoach'
  | 'quyet-dinh'
  | 'giay-moi';

export type TableAlignment = 'left' | 'center' | 'right';

export type ContentBlock =
  | { id: string; type: 'text'; content: string }
  | {
      id: string;
      type: 'table';
      caption?: string;
      headers: string[];
      rows: string[][];
      alignments?: TableAlignment[];
      /** Column widths as percentages summing to 100 (each >= 8) */
      columnWidths?: number[];
      /** Minimum row heights in mm (index 0 = header row, 1..n = data rows; 0/undefined = auto) */
      rowHeights?: number[];
      /** Whether table borders are rendered (default true; false ideal for signature blocks) */
      bordered?: boolean;
    };

export interface DocxPhysicalMeta {
  /** Page width in twips (A4 portrait ≈ 11906) */
  pageWidthTwip?: number;
  /** Page height in twips (A4 portrait ≈ 16838) */
  pageHeightTwip?: number;
  /** Margins in twips */
  marginTopTwip?: number;
  marginBottomTwip?: number;
  marginLeftTwip?: number;
  marginRightTwip?: number;
  /** Detected primary font family from document.xml / styles.xml */
  detectedFonts: string[];
  primaryFont?: string;
  /** Detected body font size in OOXML half-points (26 = 13pt, 28 = 14pt) */
  bodyFontSizeHalfPt?: number;
  /** Page numbering metadata resolved via word/_rels/document.xml.rels */
  hasTitlePg: boolean;
  pageNumberInHeader: boolean;
  pageNumberHeaderCentered: boolean;
  pageNumberInFooter: boolean;
  headerFilesChecked: string[];
  footerFilesChecked: string[];
}

export interface OrgProfile {
  parentAgency: string;
  issuingAgency: string;
  shortCode: string;
  location: string;
  signerAuthority: string;
  signerTitle: string;
  signerName: string;
  contactEmail: string;
  contactPhone: string;
}

export interface ND30Document {
  id: string;
  docType: DocType;
  nationalMottoTop: string;
  nationalMottoBottom: string;
  parentAgency: string;
  issuingAgency: string;
  docNumber: string;
  location: string;
  day: string;
  month: string;
  year: string;
  /** Title line for Thông báo / Tờ trình / Kế hoạch / Quyết định / Giấy mời */
  docTitle: string;
  /** Optional issuing authority line for Quyết định (e.g., "HIỆU TRƯỞNG TRƯỜNG THPT MẪU MINH HỌA") */
  issuerAuthority?: string;
  /** Summary / Trích yếu (e.g., "V/v tổ chức tập huấn nghiệp vụ công tác văn thư năm 2026") */
  subject: string;
  /** Recipients (for Công văn Kính gửi) */
  recipients: string[];
  /** Structured body blocks: consecutive text blocks & administrative tables */
  blocks: ContentBlock[];
  /** Nơi nhận list */
  ccList: string[];
  /** Authority prefix (e.g., "KT. HIỆU TRƯỞNG", "TM. BAN GIÁM HIỆU") */
  signerAuthority: string;
  /** Signer title (e.g., "PHÓ HIỆU TRƯỞNG", "HIỆU TRƯỞNG") */
  signerTitle: string;
  /** Signer full name */
  signerName: string;
  /** Footer contact note */
  contactNote: string;
  /** Last edited timestamp */
  updatedAt: string;
  /** Optional physical OOXML formatting metadata extracted from uploaded .docx */
  physicalMeta?: DocxPhysicalMeta;
}

export type AuditSeverity = 'pass' | 'warning' | 'error';

export interface AuditItem {
  id: string;
  category:
    | 'quoc-hieu'
    | 'co-quan'
    | 'so-ky-hieu'
    | 'ngay-thang'
    | 'trich-yeu-kinh-gui'
    | 'noi-dung'
    | 'bang-bieu'
    | 'noi-nhan-chu-ky'
    | 'dinh-dang-vat-ly';
  categoryLabel: string;
  title: string;
  detail: string;
  severity: AuditSeverity;
  pointsAwarded: number;
  pointsMax: number;
  fixLabel?: string;
  applyFix?: (doc: ND30Document) => ND30Document;
  beforeText?: string;
  afterText?: string;
}

export interface AuditResult {
  /** Normalized total score on 0–100 scale */
  score: number;
  maxScore: number;
  /** Text/format score (always 0–100) */
  formatScore: number;
  formatMax: number;
  /** Physical OOXML score when uploaded from .docx (undefined otherwise) */
  physicalScore?: number;
  physicalMax?: number;
  grade: 'Xuất sắc' | 'Đạt chuẩn' | 'Cần chỉnh sửa' | 'Chưa đạt';
  passCount: number;
  warningCount: number;
  errorCount: number;
  items: AuditItem[];
  categoryScores: {
    key: string;
    label: string;
    awarded: number;
    max: number;
  }[];
}

export interface StyleSuggestion {
  id: string;
  /** Global index inside getParagraphLines(doc.blocks) */
  paragraphIndex: number;
  original: string;
  suggested: string;
  reason: string;
  kind: 'colloquial' | 'spacing' | 'punctuation' | 'ending' | 'date' | 'time';
}

export type AppTab = 'compose' | 'audit';

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  'cong-van': 'Công văn',
  'thong-bao': 'Thông báo',
  'to-trinh': 'Tờ trình',
  'ke-hoach': 'Kế hoạch',
  'quyet-dinh': 'Quyết định',
  'giay-moi': 'Giấy mời',
};

export const DOC_TYPE_ABBR: Record<DocType, string> = {
  'cong-van': '',
  'thong-bao': 'TB',
  'to-trinh': 'TTr',
  'ke-hoach': 'KH',
  'quyet-dinh': 'QĐ',
  'giay-moi': 'GM',
};
