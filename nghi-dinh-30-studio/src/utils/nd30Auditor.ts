import type {
  AuditItem,
  AuditResult,
  ContentBlock,
  ND30Document,
  StyleSuggestion,
} from '../types/nd30.ts';
import {
  findInformalTimes,
  getParagraphLines,
  getTableBlocks,
  inferColumnAlignment,
  standardizeTimeFormat,
  updateTextLineAtGlobalIndex,
} from './blocks.ts';

export function formatND30Date(doc: ND30Document): string {
  const dayNum = parseInt(doc.day, 10);
  const monthNum = parseInt(doc.month, 10);
  const d =
    !isNaN(dayNum) && dayNum >= 1 && dayNum <= 31
      ? dayNum < 10
        ? `0${dayNum}`
        : `${dayNum}`
      : doc.day.trim();
  const m =
    !isNaN(monthNum) && monthNum >= 1 && monthNum <= 12
      ? monthNum <= 2
        ? `0${monthNum}`
        : `${monthNum}`
      : doc.month.trim();
  return `${doc.location.trim() || '...'}, ngày ${d || '...'} tháng ${m || '...'} năm ${doc.year.trim() || '...'}`;
}

export function auditDocument(doc: ND30Document): AuditResult {
  const items: AuditItem[] = [];
  const lines = getParagraphLines(doc.blocks);
  const tableBlocks = getTableBlocks(doc.blocks);

  // 1. Quốc hiệu & Tiêu ngữ (15đ)
  const expectedTop = 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM';
  const expectedBottom = 'Độc lập - Tự do - Hạnh phúc';

  const topOk = doc.nationalMottoTop.trim() === expectedTop;
  items.push({
    id: 'qh-top',
    category: 'quoc-hieu',
    categoryLabel: 'Quốc hiệu & Tiêu ngữ',
    title: 'Quốc hiệu viết in hoa chuẩn',
    detail: topOk
      ? `Chính xác: "${expectedTop}".`
      : `Hiện tại: "${doc.nationalMottoTop}". Cần đúng chính tả và in hoa toàn bộ: "${expectedTop}".`,
    severity: topOk ? 'pass' : 'error',
    pointsAwarded: topOk ? 8 : 0,
    pointsMax: 8,
    fixLabel: 'Chuẩn hóa Quốc hiệu',
    applyFix: (d) => ({ ...d, nationalMottoTop: expectedTop }),
  });

  const bottomOk = doc.nationalMottoBottom.trim() === expectedBottom;
  items.push({
    id: 'qh-bottom',
    category: 'quoc-hieu',
    categoryLabel: 'Quốc hiệu & Tiêu ngữ',
    title: 'Tiêu ngữ và dấu gạch nối chuẩn',
    detail: bottomOk
      ? `Chính xác: "${expectedBottom}" (có khoảng trắng hai bên dấu gạch nối).`
      : `Hiện tại: "${doc.nationalMottoBottom}". Phải viết đúng "${expectedBottom}".`,
    severity: bottomOk ? 'pass' : 'error',
    pointsAwarded: bottomOk ? 7 : 0,
    pointsMax: 7,
    fixLabel: 'Chuẩn hóa Tiêu ngữ',
    applyFix: (d) => ({ ...d, nationalMottoBottom: expectedBottom }),
  });

  // 2. Cơ quan ban hành (10đ)
  const parentTrim = doc.parentAgency.trim();
  const parentOk = parentTrim.length > 0 && parentTrim === parentTrim.toUpperCase();
  items.push({
    id: 'cq-parent',
    category: 'co-quan',
    categoryLabel: 'Cơ quan ban hành',
    title: 'Cơ quan chủ quản in hoa',
    detail:
      parentTrim.length === 0
        ? 'Chưa nhập tên cơ quan chủ quản (nếu có).'
        : parentOk
          ? `Đạt chuẩn: "${parentTrim}".`
          : `Nên viết in hoa toàn bộ: "${parentTrim.toUpperCase()}".`,
    severity: parentTrim.length === 0 ? 'warning' : parentOk ? 'pass' : 'warning',
    pointsAwarded: parentOk ? 4 : parentTrim.length > 0 ? 2 : 0,
    pointsMax: 4,
    fixLabel: 'Viết hoa cơ quan chủ quản',
    applyFix: (d) => ({
      ...d,
      parentAgency: (d.parentAgency || 'SỞ GIÁO DỤC VÀ ĐÀO TẠO').toUpperCase().trim(),
    }),
  });

  const issuingTrim = doc.issuingAgency.trim();
  const issuingOk = issuingTrim.length > 0 && issuingTrim === issuingTrim.toUpperCase();
  items.push({
    id: 'cq-issuing',
    category: 'co-quan',
    categoryLabel: 'Cơ quan ban hành',
    title: 'Cơ quan ban hành in hoa',
    detail:
      issuingTrim.length === 0
        ? 'Thiếu tên cơ quan, tổ chức ban hành văn bản.'
        : issuingOk
          ? `Đạt chuẩn: "${issuingTrim}".`
          : `Nên viết in hoa toàn bộ: "${issuingTrim.toUpperCase()}".`,
    severity: issuingTrim.length === 0 ? 'error' : issuingOk ? 'pass' : 'error',
    pointsAwarded: issuingOk ? 6 : 0,
    pointsMax: 6,
    fixLabel: 'Viết hoa cơ quan ban hành',
    applyFix: (d) => ({
      ...d,
      issuingAgency: (d.issuingAgency || 'TRƯỜNG THPT MẪU MINH HỌA').toUpperCase().trim(),
    }),
  });

  // 2.1 Ghi chú nhận diện đơn vị (Logo tiêu đề — KHÔNG trừ điểm NĐ 30)
  if (doc.logo?.enabled && doc.logo.dataUrl) {
    const oversized = doc.logo.heightMm > 26;
    items.push({
      id: 'logo-identity-note',
      category: 'co-quan',
      categoryLabel: 'Cơ quan ban hành',
      title: 'Đang bật chế độ nhận diện đơn vị (có logo)',
      detail: oversized
        ? `Chiều cao logo đang là ${doc.logo.heightMm}mm (> 26mm) — dễ chiếm nhiều diện tích trang 1. Khuyên dùng 14–20mm (không trừ điểm NĐ 30).`
        : `Đang hiển thị logo (${doc.logo.position}, cao ${doc.logo.heightMm}mm). Không trừ điểm thể thức NĐ 30.`,
      severity: oversized ? 'warning' : 'pass',
      pointsAwarded: 0,
      pointsMax: 0,
      fixLabel: oversized ? 'Giảm chiều cao về 16mm' : undefined,
      applyFix: oversized
        ? (d) => ({
            ...d,
            logo: d.logo ? { ...d.logo, heightMm: 16 } : undefined,
          })
        : undefined,
    });
  }

  // 3. Số & Ký hiệu (10đ)
  const numTrim = doc.docNumber.trim();
  const isCongVan = doc.docType === 'cong-van';
  const expectedTypeAbbr: Record<string, string> = {
    'thong-bao': 'TB',
    'to-trinh': 'TTr',
    'ke-hoach': 'KH',
    'quyet-dinh': 'QĐ',
    'giay-moi': 'GM',
  };
  const expectedTypeTitle: Record<string, string> = {
    'thong-bao': 'THÔNG BÁO',
    'to-trinh': 'TỜ TRÌNH',
    'ke-hoach': 'KẾ HOẠCH',
    'quyet-dinh': 'QUYẾT ĐỊNH',
    'giay-moi': 'GIẤY MỜI',
  };
  const typeAbbr = expectedTypeAbbr[doc.docType] || '';
  const numRegex = isCongVan
    ? /^\d{2,}\/[A-ZĐ0-9]+-[A-ZĐ0-9]+$/
    : new RegExp(`^\\d{2,}\\/${typeAbbr}-[A-ZĐ0-9]+$`);
  const numHasSlash = /^\d+\/.+/.test(numTrim);
  const numOk = numRegex.test(numTrim);
  const exampleNum = isCongVan ? '05/THPTMH-VP' : `05/${typeAbbr}-THPTMH`;

  items.push({
    id: 'so-ky-hieu',
    category: 'so-ky-hieu',
    categoryLabel: 'Số & Ký hiệu',
    title: isCongVan
      ? 'Số & ký hiệu Công văn (Số: XX/CQBH-ĐVST)'
      : `Số & ký hiệu ${expectedTypeTitle[doc.docType]} (Số: XX/${typeAbbr}-CQBH)`,
    detail: numOk
      ? `Đúng cấu trúc NĐ30: "Số: ${numTrim}".`
      : numHasSlash
        ? `Hiện tại "${numTrim}". Đúng thể thức phải là "${exampleNum}" (số < 10 thêm số 0${!isCongVan ? `, viết tắt loại văn bản "${typeAbbr}"` : ''}).`
        : `Chưa đúng định dạng Số/Ký hiệu (ví dụ chuẩn: ${exampleNum}).`,
    severity: numOk ? 'pass' : numHasSlash ? 'warning' : 'error',
    pointsAwarded: numOk ? 10 : numHasSlash ? 6 : 0,
    pointsMax: 10,
    fixLabel: 'Chuẩn hóa số ký hiệu',
    applyFix: (d) => {
      const cleaned = d.docNumber.trim();
      const parts = cleaned.split('/');
      if (parts.length === 2) {
        const n = parseInt(parts[0], 10);
        const padded = !isNaN(n) && n < 10 ? `0${n}` : parts[0];
        if (d.docType === 'cong-van') {
          const suffix = parts[1].includes('-')
            ? parts[1].toUpperCase()
            : `${parts[1].toUpperCase()}-VP`;
          return { ...d, docNumber: `${padded}/${suffix}` };
        }
        const abbr = expectedTypeAbbr[d.docType] || 'TB';
        const cqbh = parts[1].includes('-')
          ? parts[1].split('-').pop()!.toUpperCase()
          : parts[1].toUpperCase();
        return { ...d, docNumber: `${padded}/${abbr}-${cqbh || 'THPTMH'}` };
      }
      return { ...d, docNumber: exampleNum };
    },
  });

  // 4. Địa danh & Ngày tháng (15đ)
  const locOk = doc.location.trim().length > 0;
  items.push({
    id: 'ngay-loc',
    category: 'ngay-thang',
    categoryLabel: 'Địa danh & Ngày tháng',
    title: 'Có địa danh ban hành',
    detail: locOk ? `Địa danh: "${doc.location.trim()}".` : 'Thiếu địa danh trước ngày tháng năm.',
    severity: locOk ? 'pass' : 'error',
    pointsAwarded: locOk ? 5 : 0,
    pointsMax: 5,
    fixLabel: 'Điền địa danh mẫu',
    applyFix: (d) => ({ ...d, location: d.location.trim() || 'Gia Lai' }),
  });

  const dayStr = doc.day.trim();
  const monthStr = doc.month.trim();
  const dayNum = parseInt(dayStr, 10);
  const monthNum = parseInt(monthStr, 10);
  const yearOk = /^\d{4}$/.test(doc.year.trim());
  const dayPadOk =
    !isNaN(dayNum) &&
    dayNum >= 1 &&
    dayNum <= 31 &&
    (dayNum < 10 ? dayStr === `0${dayNum}` : dayStr === `${dayNum}`);
  const monthPadOk =
    !isNaN(monthNum) &&
    monthNum >= 1 &&
    monthNum <= 12 &&
    (monthNum <= 2 ? monthStr === `0${monthNum}` : monthStr === `${monthNum}`);
  const dateOk = dayPadOk && monthPadOk && yearOk;

  items.push({
    id: 'ngay-format',
    category: 'ngay-thang',
    categoryLabel: 'Địa danh & Ngày tháng',
    title: 'Định dạng số 0 ở ngày & tháng',
    detail: dateOk
      ? `Chuẩn Nghị định 30: "${formatND30Date(doc)}".`
      : `Hiện tại: ngày "${dayStr}" tháng "${monthStr}" năm "${doc.year}". Quy tắc NĐ30: ngày < 10 thêm số 0 (05); tháng 1, 2 thêm số 0 (01, 02); tháng 3–9 KHÔNG thêm số 0 (3).`,
    severity: dateOk ? 'pass' : 'error',
    pointsAwarded: dateOk ? 10 : yearOk ? 4 : 0,
    pointsMax: 10,
    fixLabel: 'Sửa định dạng ngày tháng',
    applyFix: (d) => {
      const dn = parseInt(d.day, 10);
      const mn = parseInt(d.month, 10);
      return {
        ...d,
        day: !isNaN(dn) && dn >= 1 && dn <= 31 ? (dn < 10 ? `0${dn}` : `${dn}`) : '05',
        month: !isNaN(mn) && mn >= 1 && mn <= 12 ? (mn <= 2 ? `0${mn}` : `${mn}`) : '3',
        year: /^\d{4}$/.test(d.year.trim()) ? d.year.trim() : '2026',
      };
    },
  });

  // 5. Trích yếu & Tên loại / Kính gửi (15đ)
  const subjTrim = doc.subject.trim();
  const titleExpected = expectedTypeTitle[doc.docType] || '';
  const hasProperTitle = isCongVan || doc.docTitle.trim().toUpperCase() === titleExpected;
  const hasVvPrefix = /^V\/v\s+/i.test(subjTrim);
  const subjOk = isCongVan
    ? subjTrim.length >= 6 && hasVvPrefix
    : hasProperTitle && subjTrim.length >= 6 && !hasVvPrefix;

  items.push({
    id: 'trich-yeu',
    category: 'trich-yeu-kinh-gui',
    categoryLabel: 'Trích yếu & Kính gửi',
    title: isCongVan
      ? 'Trích yếu công văn bắt đầu bằng "V/v"'
      : `Tên loại "${titleExpected}" & trích yếu (không dùng "V/v")`,
    detail: subjOk
      ? isCongVan
        ? `Đạt chuẩn: "${subjTrim}".`
        : `Đạt chuẩn: "${titleExpected}" — trích yếu "${subjTrim}" (căn giữa, đậm, có đường kẻ ngang 1/3–1/2).`
      : isCongVan
        ? `Công văn nên bắt đầu bằng "V/v ..." (hiện tại: "${subjTrim}").`
        : [
            !hasProperTitle
              ? `Tên loại văn bản nên là "${titleExpected}" (in hoa, đậm, căn giữa).`
              : '',
            hasVvPrefix
              ? `Văn bản có tên loại (${typeAbbr}) không đặt "V/v" ở trích yếu.`
              : '',
            subjTrim.length < 6 ? 'Nội dung trích yếu quá ngắn hoặc đang để trống.' : '',
          ]
            .filter(Boolean)
            .join(' '),
    severity: subjOk ? 'pass' : subjTrim.length > 0 ? 'warning' : 'error',
    pointsAwarded: subjOk ? 8 : subjTrim.length > 0 ? 4 : 0,
    pointsMax: 8,
    fixLabel: isCongVan ? 'Thêm tiền tố V/v' : `Chuẩn hóa ${titleExpected}`,
    applyFix: (d) => {
      const s = d.subject.trim();
      if (d.docType === 'cong-van') {
        if (!s) return { ...d, subject: 'V/v tổ chức tập huấn nghiệp vụ công tác văn thư năm 2026' };
        if (/^V\/v\s+/i.test(s)) return { ...d, subject: s.replace(/^v\/v\s+/i, 'V/v ') };
        return { ...d, subject: `V/v ${s.charAt(0).toLowerCase()}${s.slice(1)}` };
      }
      const nextTitle = expectedTypeTitle[d.docType] || d.docTitle.toUpperCase();
      const cleanedSubj = s.replace(/^V\/v\s+/i, '');
      const capSubj = cleanedSubj
        ? cleanedSubj.charAt(0).toUpperCase() + cleanedSubj.slice(1)
        : 'Về việc triển khai nhiệm vụ năm học';
      return { ...d, docTitle: nextTitle, subject: capSubj };
    },
  });

  const nonEmptyRecipients = doc.recipients.map((r) => r.trim()).filter(Boolean);
  let recipientsOk = true;
  let recipientMsg = 'Không bắt buộc đối với loại văn bản này.';
  if (isCongVan || doc.docType === 'to-trinh' || doc.docType === 'giay-moi') {
    if (nonEmptyRecipients.length === 0) {
      recipientsOk = false;
      recipientMsg = 'Thiếu phần "Kính gửi:" nêu rõ cơ quan/bộ phận nhận văn bản.';
    } else if (nonEmptyRecipients.length === 1) {
      recipientsOk = nonEmptyRecipients[0].endsWith('.');
      recipientMsg = recipientsOk
        ? 'Đúng quy tắc (1 nơi nhận kết thúc bằng dấu ".").'
        : '1 nơi nhận nên kết thúc bằng dấu chấm ".".';
    } else {
      const middleOk = nonEmptyRecipients.slice(0, -1).every((r) => r.endsWith(';'));
      const lastOk = nonEmptyRecipients[nonEmptyRecipients.length - 1].endsWith('.');
      recipientsOk = middleOk && lastOk;
      recipientMsg = recipientsOk
        ? `Đúng quy tắc (${nonEmptyRecipients.length} nơi nhận: dòng trên ";", dòng cuối ".").`
        : 'Khi có nhiều nơi nhận: các dòng trên kết thúc bằng ";", dòng cuối kết thúc bằng ".".';
    }
  }
  items.push({
    id: 'kinh-gui',
    category: 'trich-yeu-kinh-gui',
    categoryLabel: 'Trích yếu & Kính gửi',
    title: 'Định dạng phần "Kính gửi:"',
    detail: recipientMsg,
    severity: recipientsOk ? 'pass' : nonEmptyRecipients.length === 0 ? 'error' : 'warning',
    pointsAwarded: recipientsOk ? 7 : nonEmptyRecipients.length > 0 ? 3 : 0,
    pointsMax: 7,
    fixLabel: 'Chuẩn hóa dấu ; và .',
    applyFix: (d) => {
      const list = d.recipients.map((r) => r.trim().replace(/[;.,]+$/, '')).filter(Boolean);
      if (list.length === 0) {
        return { ...d, recipients: ['Các tổ chuyên môn;', 'Văn phòng nhà trường.'] };
      }
      return {
        ...d,
        recipients: list.map((r, idx) => (idx === list.length - 1 ? `${r}.` : `${r};`)),
      };
    },
  });

  // 6. Nội dung & Văn phong (chống chấm điểm 100 ảo!)
  const lastLine = lines[lines.length - 1] || '';
  const hasEndingSlash = lastLine.endsWith('./.');
  items.push({
    id: 'nd-ending',
    category: 'noi-dung',
    categoryLabel: 'Nội dung & Văn phong',
    title: 'Kết thúc văn bản bằng dấu "./."',
    detail: hasEndingSlash
      ? 'Đạt chuẩn: đoạn cuối kết thúc bằng "./.".'
      : 'Đoạn kết cuối cùng chưa có dấu kết thúc văn bản "./." theo quy định NĐ30.',
    severity: hasEndingSlash ? 'pass' : 'error',
    pointsAwarded: hasEndingSlash ? 8 : 0,
    pointsMax: 8,
    fixLabel: 'Thêm dấu ./.',
    applyFix: (d) => {
      const allLines = getParagraphLines(d.blocks);
      if (allLines.length === 0) return d;
      const lastIdx = allLines.length - 1;
      const trimmed = allLines[lastIdx].replace(/\.\/\.$/, '').replace(/\.+$/, '');
      return {
        ...d,
        blocks: updateTextLineAtGlobalIndex(d.blocks, lastIdx, `${trimmed}./.`),
      };
    },
  });

  // 6.1 Time format check (7h30, 8h00, 23h00 -> 07 giờ 30 phút...)
  const joinedBody = lines.join('\n');
  const informalTimes = findInformalTimes(joinedBody);
  const timeOk = informalTimes.length === 0;
  items.push({
    id: 'nd-time-format',
    category: 'noi-dung',
    categoryLabel: 'Nội dung & Văn phong',
    title: 'Chuẩn hóa cách ghi giờ hành chính',
    detail: timeOk
      ? 'Đạt chuẩn: không phát hiện cách ghi giờ tắt (VD: 7h30, 8h00, 23h00).'
      : `Phát hiện ${informalTimes.length} chỗ ghi giờ chưa chuẩn: ${informalTimes
          .slice(0, 4)
          .map((t) => `"${t.match}" → "${t.standard}"`)
          .join(', ')}.`,
    severity: timeOk ? 'pass' : 'error',
    pointsAwarded: timeOk ? 6 : 0,
    pointsMax: 6,
    fixLabel: 'Chuẩn hóa giờ (XX giờ XX phút)',
    applyFix: (d) => ({
      ...d,
      blocks: d.blocks.map((b) =>
        b.type === 'text' ? { ...b, content: standardizeTimeFormat(b.content) } : b
      ),
    }),
  });

  // 6.2 Raw [Bảng nội dung] text detection
  const hasRawTablePlaceholder = /\[Bảng nội dung\]/i.test(joinedBody);
  items.push({
    id: 'nd-raw-table-text',
    category: 'noi-dung',
    categoryLabel: 'Nội dung & Văn phong',
    title: 'Không chứa text bảng thô "[Bảng nội dung]"',
    detail: hasRawTablePlaceholder
      ? 'Phát hiện chuỗi "[Bảng nội dung]" dạng text thô chưa được cấu trúc thành block Bảng thực thụ. Hãy dùng nút "+ Thêm bảng" để tạo bảng chuẩn.'
      : 'Đạt chuẩn: không có text bảng thô.',
    severity: hasRawTablePlaceholder ? 'error' : 'pass',
    pointsAwarded: hasRawTablePlaceholder ? 0 : 4,
    pointsMax: 4,
  });

  // 6.3 Style & double spaces
  const hasDoubleSpace = /  +/.test(joinedBody);
  const colloquialHits = findColloquialTerms(joinedBody);
  const styleOk = lines.length >= 2 && !hasDoubleSpace && colloquialHits.length === 0;
  items.push({
    id: 'nd-style',
    category: 'noi-dung',
    categoryLabel: 'Nội dung & Văn phong',
    title: 'Văn phong hành chính & khoảng trắng sạch',
    detail: styleOk
      ? `Nội dung gồm ${lines.length} đoạn mạch lạc, không có khoảng trắng kép hoặc từ khẩu ngữ.`
      : [
          lines.length < 2 ? 'Nên tách nội dung thành ít nhất 2 đoạn rõ ràng.' : '',
          hasDoubleSpace ? 'Phát hiện khoảng trắng kép trong nội dung.' : '',
          colloquialHits.length > 0
            ? `Phát hiện từ chưa trang trọng: ${colloquialHits.map((t) => `"${t}"`).join(', ')}.`
            : '',
        ]
          .filter(Boolean)
          .join(' '),
    severity: styleOk ? 'pass' : 'warning',
    pointsAwarded: styleOk ? 6 : lines.length > 0 ? 3 : 0,
    pointsMax: 6,
    fixLabel: 'Chuẩn hóa văn phong & khoảng trắng',
    applyFix: (d) => ({
      ...d,
      blocks: d.blocks.map((b) =>
        b.type === 'text'
          ? {
              ...b,
              content: b.content
                .split('\n')
                .map((l) => polishParagraphText(l))
                .join('\n'),
            }
          : b
      ),
    }),
  });

  // 6.4 Quyết định legal basis punctuation
  if (doc.docType === 'quyet-dinh') {
    const basisIndices: number[] = [];
    lines.forEach((l, idx) => {
      if (/^(Căn cứ|Theo đề nghị)\s+/i.test(l.trim())) basisIndices.push(idx);
    });
    if (basisIndices.length > 0) {
      const lastBasisIdx = basisIndices[basisIndices.length - 1];
      const badLines: string[] = [];
      for (const idx of basisIndices) {
        const line = lines[idx].trim();
        if (idx === lastBasisIdx) {
          if (!line.endsWith(',') && !line.endsWith('.')) {
            badLines.push(`Đoạn ${idx + 1} (căn cứ cuối cần kết thúc bằng "," hoặc ".")`);
          }
        } else if (!line.endsWith(';')) {
          badLines.push(`Đoạn ${idx + 1} (căn cứ giữa cần kết thúc bằng ";")`);
        }
      }
      const basisOk = badLines.length === 0;
      items.push({
        id: 'qd-can-cu',
        category: 'noi-dung',
        categoryLabel: 'Nội dung & Văn phong',
        title: 'Dấu câu phần Căn cứ ban hành (Quyết định)',
        detail: basisOk
          ? `Đạt chuẩn: ${basisIndices.length} dòng căn cứ/đề nghị đúng dấu ";" và ","/".".`
          : `Phát hiện lỗi dấu câu ở căn cứ: ${badLines.join('; ')}.`,
        severity: basisOk ? 'pass' : 'warning',
        pointsAwarded: basisOk ? 5 : 2,
        pointsMax: 5,
        fixLabel: 'Chuẩn hóa dấu câu Căn cứ',
        applyFix: (d) => {
          let nextBlocks = d.blocks;
          const all = getParagraphLines(nextBlocks);
          const idxs: number[] = [];
          all.forEach((l, i) => {
            if (/^(Căn cứ|Theo đề nghị)\s+/i.test(l.trim())) idxs.push(i);
          });
          const last = idxs[idxs.length - 1];
          for (const i of idxs) {
            const clean = all[i].trim().replace(/[,.;]+$/, '');
            nextBlocks = updateTextLineAtGlobalIndex(
              nextBlocks,
              i,
              i === last ? `${clean},` : `${clean};`
            );
          }
          return { ...d, blocks: nextBlocks };
        },
      });
    }
  }

  // 7. Kiểm tra định dạng Bảng biểu (chỉ chạy khi văn bản có block type='table')
  if (tableBlocks.length > 0) {
    const emptyHeaderTables: number[] = [];
    const emptyCellTables: number[] = [];
    let totalEmptyCells = 0;

    tableBlocks.forEach((tbl, tIdx) => {
      if (tbl.headers.length === 0 || tbl.headers.some((h) => !h.trim())) {
        emptyHeaderTables.push(tIdx + 1);
      }
      let tblEmpty = 0;
      if (tbl.rows.length === 0) {
        emptyCellTables.push(tIdx + 1);
      } else {
        for (const r of tbl.rows) {
          for (let c = 0; c < tbl.headers.length; c++) {
            if (!(r[c] ?? '').trim()) tblEmpty++;
          }
        }
        if (tblEmpty > 0) {
          emptyCellTables.push(tIdx + 1);
          totalEmptyCells += tblEmpty;
        }
      }
    });

    const tablesOk = emptyHeaderTables.length === 0 && emptyCellTables.length === 0;
    items.push({
      id: 'nd-table-format',
      category: 'bang-bieu',
      categoryLabel: 'Bảng biểu',
      title: `Cấu trúc & ô dữ liệu bảng biểu (${tableBlocks.length} bảng)`,
      detail: tablesOk
        ? `Đạt chuẩn: ${tableBlocks.length} bảng có đầy đủ dòng tiêu đề và ô dữ liệu hợp lệ.`
        : [
            emptyHeaderTables.length > 0
              ? `Bảng ${emptyHeaderTables.join(', ')} thiếu tiêu đề cột.`
              : '',
            emptyCellTables.length > 0
              ? `Bảng ${emptyCellTables.join(', ')} còn ${totalEmptyCells} ô dữ liệu trống bất thường hoặc chưa có hàng dữ liệu.`
              : '',
          ]
            .filter(Boolean)
            .join(' '),
      severity: emptyHeaderTables.length > 0 ? 'error' : tablesOk ? 'pass' : 'warning',
      pointsAwarded: tablesOk ? 8 : emptyHeaderTables.length === 0 ? 4 : 0,
      pointsMax: 8,
      fixLabel: 'Chuẩn hóa tiêu đề & căn lề bảng',
      applyFix: (d) => ({
        ...d,
        blocks: d.blocks.map((b): ContentBlock => {
          if (b.type !== 'table') return b;
          const headers = b.headers.map((h, i) => h.trim() || `Cột ${i + 1}`);
          const rows = b.rows.filter((r) => r.some((cell) => cell.trim().length > 0));
          return {
            ...b,
            headers,
            rows: rows.length > 0 ? rows : [headers.map(() => '—')],
            alignments: headers.map(inferColumnAlignment),
          };
        }),
      }),
    });
  }

  // 8. Nơi nhận & Chữ ký (15đ)
  const ccClean = doc.ccList.map((c) => c.trim()).filter(Boolean);
  const hasLuuVT = ccClean.some((c) => /^Lưu:\s*VT/i.test(c));
  const ccMiddleOk =
    ccClean.length <= 1 || ccClean.slice(0, -1).every((c) => c.endsWith(';'));
  const ccLastDot = ccClean.length > 0 && ccClean[ccClean.length - 1].endsWith('.');
  const ccOk = ccClean.length > 0 && hasLuuVT && ccMiddleOk && ccLastDot;
  items.push({
    id: 'nn-luu',
    category: 'noi-nhan-chu-ky',
    categoryLabel: 'Nơi nhận & Chữ ký',
    title: 'Nơi nhận có "Lưu: VT, ..." và dấu câu chuẩn',
    detail: ccOk
      ? 'Đạt chuẩn: có mục lưu trữ văn thư; các dòng trên kết thúc bằng ";" và dòng cuối ".".'
      : 'Cần có dòng cuối dạng "Lưu: VT, VP." và các dòng trên kết thúc bằng ";".',
    severity: ccOk ? 'pass' : ccClean.length > 0 ? 'warning' : 'error',
    pointsAwarded: ccOk ? 8 : ccClean.length > 0 ? 4 : 0,
    pointsMax: 8,
    fixLabel: 'Chuẩn hóa Nơi nhận',
    applyFix: (d) => {
      const cleaned = d.ccList.map((c) => c.trim().replace(/[;.,]+$/, '')).filter(Boolean);
      const hasVt = cleaned.some((c) => /^Lưu:\s*VT/i.test(c));
      if (!hasVt) cleaned.push('Lưu: VT, VP');
      return {
        ...d,
        ccList: cleaned.map((c, idx) => (idx === cleaned.length - 1 ? `${c}.` : `${c};`)),
      };
    },
  });

  const authorityTrim = doc.signerAuthority.trim();
  const authorityRegex = /^(KT\.|TL\.|TUQ\.|TM\.|Q\.)\s+[A-ZÀ-ỸĐ\s]+$/;
  const authorityOk = authorityTrim.length === 0 || authorityRegex.test(authorityTrim);
  const titleTrim = doc.signerTitle.trim();
  const titleOk = titleTrim.length > 0 && titleTrim === titleTrim.toUpperCase();
  const signerNameOk = doc.signerName.trim().length > 0;
  const signerOk = authorityOk && titleOk && signerNameOk;

  items.push({
    id: 'ck-signer',
    category: 'noi-nhan-chu-ky',
    categoryLabel: 'Nơi nhận & Chữ ký',
    title: 'Quyền hạn ký (KT./TL./TUQ.), chức vụ và họ tên',
    detail: signerOk
      ? `Đầy đủ & đúng quy chuẩn: ${authorityTrim ? `${authorityTrim} / ` : ''}${titleTrim} — ${doc.signerName.trim()}.`
      : [
          !authorityOk
            ? `Quyền hạn ký "${authorityTrim}" chưa đúng mẫu (KT., TL., TUQ., TM., Q. viết hoa có dấu chấm).`
            : '',
          !titleOk ? 'Chức vụ người ký cần viết in hoa đầy đủ.' : '',
          !signerNameOk ? 'Thiếu họ tên người ký văn bản.' : '',
        ]
          .filter(Boolean)
          .join(' '),
    severity: signerOk ? 'pass' : 'error',
    pointsAwarded: signerOk ? 7 : signerNameOk && titleOk ? 4 : 0,
    pointsMax: 7,
    fixLabel: 'Chuẩn hóa người ký',
    applyFix: (d) => {
      let auth = d.signerAuthority.trim().toUpperCase();
      if (auth) auth = auth.replace(/^(KT|TL|TUQ|TM|Q)\s+/, '$1. ');
      return {
        ...d,
        signerAuthority: auth,
        signerTitle: d.signerTitle.trim().toUpperCase() || 'PHÓ HIỆU TRƯỞNG',
        signerName: d.signerName.trim() || 'Nguyễn Văn An',
      };
    },
  });

  // 9. Định dạng vật lý gốc từ file .docx
  if (doc.physicalMeta) {
    const m = doc.physicalMeta;

    const sizeKnown = m.pageWidthTwip !== undefined && m.pageHeightTwip !== undefined;
    const isA4 =
      sizeKnown &&
      Math.abs((m.pageWidthTwip || 0) - 11906) <= 50 &&
      Math.abs((m.pageHeightTwip || 0) - 16838) <= 50;
    items.push({
      id: 'phy-page-size',
      category: 'dinh-dang-vat-ly',
      categoryLabel: 'Định dạng OOXML gốc',
      title: 'Khổ giấy A4 (w:pgSz)',
      detail: isA4
        ? `Đạt chuẩn A4: ${m.pageWidthTwip} × ${m.pageHeightTwip} twips (chuẩn 11906 × 16838 ±50).`
        : sizeKnown
          ? `Sai khổ giấy: ${m.pageWidthTwip} × ${m.pageHeightTwip} twips. Chuẩn NĐ30 yêu cầu A4 (~11906 × 16838 twips, sai số ±50).`
          : 'Không tìm thấy thẻ w:pgSz trong word/document.xml.',
      severity: isA4 ? 'pass' : 'error',
      pointsAwarded: isA4 ? 5 : 0,
      pointsMax: 5,
      fixLabel: 'Đưa về khổ A4 khi xuất .docx',
      applyFix: (d) => ({
        ...d,
        physicalMeta: d.physicalMeta
          ? { ...d.physicalMeta, pageWidthTwip: 11906, pageHeightTwip: 16838 }
          : undefined,
      }),
    });

    const marKnown =
      m.marginTopTwip !== undefined &&
      m.marginBottomTwip !== undefined &&
      m.marginLeftTwip !== undefined &&
      m.marginRightTwip !== undefined;
    const topOkMar = marKnown && m.marginTopTwip! >= 1130 && m.marginTopTwip! <= 1421;
    const botOkMar = marKnown && m.marginBottomTwip! >= 1130 && m.marginBottomTwip! <= 1421;
    const leftOkMar = marKnown && m.marginLeftTwip! >= 1697 && m.marginLeftTwip! <= 1988;
    const rightOkMar = marKnown && m.marginRightTwip! >= 846 && m.marginRightTwip! <= 1138;
    const marginsOk = marKnown && topOkMar && botOkMar && leftOkMar && rightOkMar;

    const toMm = (twip?: number) =>
      twip !== undefined ? `${(twip / 56.6929).toFixed(1)}mm (${twip})` : '?';

    items.push({
      id: 'phy-margins',
      category: 'dinh-dang-vat-ly',
      categoryLabel: 'Định dạng OOXML gốc',
      title: 'Lề trang NĐ30 (w:pgMar: 20–25 / 30–35 / 15–20 mm)',
      detail: marginsOk
        ? `Đạt chuẩn: Trên ${toMm(m.marginTopTwip)}, Dưới ${toMm(m.marginBottomTwip)}, Trái ${toMm(m.marginLeftTwip)}, Phải ${toMm(m.marginRightTwip)}.`
        : marKnown
          ? `Sai lề trang: Trên ${toMm(m.marginTopTwip)}, Dưới ${toMm(m.marginBottomTwip)}, Trái ${toMm(m.marginLeftTwip)}, Phải ${toMm(m.marginRightTwip)}.`
          : 'Không tìm thấy thẻ w:pgMar trong word/document.xml.',
      severity: marginsOk ? 'pass' : 'error',
      pointsAwarded: marginsOk ? 5 : 0,
      pointsMax: 5,
      fixLabel: 'Chuẩn hóa lề 20-20-30-15mm',
      applyFix: (d) => ({
        ...d,
        physicalMeta: d.physicalMeta
          ? {
              ...d.physicalMeta,
              marginTopTwip: 1134,
              marginBottomTwip: 1134,
              marginLeftTwip: 1701,
              marginRightTwip: 850,
            }
          : undefined,
      }),
    });

    const fontOk =
      Boolean(m.primaryFont) && m.primaryFont!.toLowerCase() === 'times new roman';
    const szOk =
      m.bodyFontSizeHalfPt !== undefined &&
      m.bodyFontSizeHalfPt >= 26 &&
      m.bodyFontSizeHalfPt <= 28;
    const typoOk = fontOk && szOk;
    const ptLabel =
      m.bodyFontSizeHalfPt !== undefined
        ? `${m.bodyFontSizeHalfPt / 2}pt (w:sz=${m.bodyFontSizeHalfPt})`
        : 'không rõ';

    items.push({
      id: 'phy-font-size',
      category: 'dinh-dang-vat-ly',
      categoryLabel: 'Định dạng OOXML gốc',
      title: 'Font Times New Roman (w:rFonts) & cỡ chữ 13–14pt (w:sz)',
      detail: typoOk
        ? `Đạt chuẩn: Font "${m.primaryFont}", cỡ chữ nội dung ${ptLabel}.`
        : [
            !fontOk
              ? `Font chính đang là "${m.primaryFont || 'không rõ'}" (bắt buộc "Times New Roman").`
              : '',
            !szOk
              ? `Cỡ chữ nội dung đang là ${ptLabel} (chuẩn NĐ30: 13–14pt, tức w:sz=26–28).`
              : '',
          ]
            .filter(Boolean)
            .join(' '),
      severity: typoOk ? 'pass' : 'error',
      pointsAwarded: typoOk ? 5 : fontOk || szOk ? 2 : 0,
      pointsMax: 5,
      fixLabel: 'Đặt Times New Roman 13pt',
      applyFix: (d) => ({
        ...d,
        physicalMeta: d.physicalMeta
          ? {
              ...d.physicalMeta,
              primaryFont: 'Times New Roman',
              detectedFonts: ['Times New Roman'],
              bodyFontSizeHalfPt: 26,
            }
          : undefined,
      }),
    });

    const headerNumOk = m.pageNumberInHeader && m.pageNumberHeaderCentered;
    const pageNumFullOk = headerNumOk && m.hasTitlePg && !m.pageNumberInFooter;
    const pageNumWarn = !pageNumFullOk && !m.pageNumberInFooter;

    items.push({
      id: 'phy-page-number',
      category: 'dinh-dang-vat-ly',
      categoryLabel: 'Định dạng OOXML gốc',
      title: 'Đánh số trang NĐ30 (lề trên căn giữa, ẩn trang 1)',
      detail: pageNumFullOk
        ? `Đạt chuẩn: Số trang đặt ở header (${m.headerFilesChecked.join(', ')}) căn giữa và có <w:titlePg/> ẩn trang 1.`
        : [
            m.pageNumberInFooter
              ? `Phát hiện số trang đặt ở footer (${m.footerFilesChecked.join(', ')}) — NĐ30 yêu cầu đặt ở lề trên (header).`
              : '',
            !m.pageNumberInHeader
              ? 'Chưa có trường PAGE đánh số trang trong header*.xml.'
              : !m.pageNumberHeaderCentered
                ? 'Trường PAGE trong header*.xml chưa căn giữa (w:jc w:val="center").'
                : '',
            !m.hasTitlePg ? 'Thiếu thẻ <w:titlePg/> để ẩn số trang ở trang 1.' : '',
          ]
            .filter(Boolean)
            .join(' '),
      severity: pageNumFullOk ? 'pass' : m.pageNumberInFooter ? 'error' : pageNumWarn ? 'warning' : 'error',
      pointsAwarded: pageNumFullOk ? 5 : headerNumOk ? 3 : 0,
      pointsMax: 5,
      fixLabel: 'Chuẩn hóa đánh số trang header',
      applyFix: (d) => ({
        ...d,
        physicalMeta: d.physicalMeta
          ? {
              ...d.physicalMeta,
              hasTitlePg: true,
              pageNumberInHeader: true,
              pageNumberHeaderCentered: true,
              pageNumberInFooter: false,
            }
          : undefined,
      }),
    });
  }

  // Normalized 0–100 scoring with 2 distinct sub-scores
  const formatItems = items.filter((i) => i.category !== 'dinh-dang-vat-ly');
  const physicalItems = items.filter((i) => i.category === 'dinh-dang-vat-ly');

  const rawFormatAwarded = formatItems.reduce((acc, item) => acc + item.pointsAwarded, 0);
  const rawFormatMax = formatItems.reduce((acc, item) => acc + item.pointsMax, 0);
  const formatScore = rawFormatMax > 0 ? Math.round((rawFormatAwarded / rawFormatMax) * 100) : 0;

  let physicalScore: number | undefined;
  let physicalMax: number | undefined;
  if (physicalItems.length > 0) {
    const rawPhyAwarded = physicalItems.reduce((acc, item) => acc + item.pointsAwarded, 0);
    const rawPhyMax = physicalItems.reduce((acc, item) => acc + item.pointsMax, 0);
    physicalScore = rawPhyMax > 0 ? Math.round((rawPhyAwarded / rawPhyMax) * 100) : 0;
    physicalMax = 100;
  }

  const rawTotalAwarded = items.reduce((acc, item) => acc + item.pointsAwarded, 0);
  const rawTotalMax = items.reduce((acc, item) => acc + item.pointsMax, 0);
  const score = rawTotalMax > 0 ? Math.round((rawTotalAwarded / rawTotalMax) * 100) : 0;

  const passCount = items.filter((i) => i.severity === 'pass').length;
  const warningCount = items.filter((i) => i.severity === 'warning').length;
  const errorCount = items.filter((i) => i.severity === 'error').length;

  const grade: AuditResult['grade'] =
    score >= 95
      ? 'Xuất sắc'
      : score >= 80
        ? 'Đạt chuẩn'
        : score >= 60
          ? 'Cần chỉnh sửa'
          : 'Chưa đạt';

  const catOrder: { key: AuditItem['category']; label: string }[] = [
    { key: 'quoc-hieu', label: 'Quốc hiệu & Tiêu ngữ' },
    { key: 'co-quan', label: 'Cơ quan ban hành' },
    { key: 'so-ky-hieu', label: 'Số & Ký hiệu' },
    { key: 'ngay-thang', label: 'Địa danh & Ngày tháng' },
    { key: 'trich-yeu-kinh-gui', label: 'Trích yếu & Kính gửi' },
    { key: 'noi-dung', label: 'Nội dung & Văn phong' },
    ...(tableBlocks.length > 0
      ? [{ key: 'bang-bieu' as const, label: 'Bảng biểu' }]
      : []),
    { key: 'noi-nhan-chu-ky', label: 'Nơi nhận & Chữ ký' },
    ...(doc.physicalMeta
      ? [{ key: 'dinh-dang-vat-ly' as const, label: 'Định dạng OOXML gốc' }]
      : []),
  ];

  const categoryScores = catOrder.map((cat) => {
    const group = items.filter((i) => i.category === cat.key);
    return {
      key: cat.key,
      label: cat.label,
      awarded: group.reduce((a, b) => a + b.pointsAwarded, 0),
      max: group.reduce((a, b) => a + b.pointsMax, 0),
    };
  });

  return {
    score,
    maxScore: 100,
    formatScore,
    formatMax: 100,
    physicalScore,
    physicalMax,
    grade,
    passCount,
    warningCount,
    errorCount,
    items,
    categoryScores,
  };
}

export function computeItemDiff(
  doc: ND30Document,
  item: AuditItem
): { before: string; after: string } | null {
  if (item.severity === 'pass' || !item.applyFix) return null;
  const fixed = item.applyFix(doc);

  if (item.category === 'dinh-dang-vat-ly' && doc.physicalMeta && fixed.physicalMeta) {
    const bm = doc.physicalMeta;
    const fm = fixed.physicalMeta;
    if (item.id === 'phy-page-size') {
      return {
        before: `${bm.pageWidthTwip ?? '?'} × ${bm.pageHeightTwip ?? '?'} twips`,
        after: `${fm.pageWidthTwip} × ${fm.pageHeightTwip} twips (A4)`,
      };
    }
    if (item.id === 'phy-margins') {
      return {
        before: `T:${bm.marginTopTwip ?? '?'} B:${bm.marginBottomTwip ?? '?'} L:${bm.marginLeftTwip ?? '?'} R:${bm.marginRightTwip ?? '?'}`,
        after: `T:${fm.marginTopTwip} B:${fm.marginBottomTwip} L:${fm.marginLeftTwip} R:${fm.marginRightTwip} (20-20-30-15mm)`,
      };
    }
    if (item.id === 'phy-font-size') {
      return {
        before: `${bm.primaryFont || '?'} · ${bm.bodyFontSizeHalfPt ? bm.bodyFontSizeHalfPt / 2 : '?'}pt`,
        after: `${fm.primaryFont} · ${fm.bodyFontSizeHalfPt ? fm.bodyFontSizeHalfPt / 2 : 13}pt`,
      };
    }
    if (item.id === 'phy-page-number') {
      return {
        before: `header=${bm.pageNumberInHeader ? 'có' : 'không'}, center=${bm.pageNumberHeaderCentered ? 'có' : 'không'}, titlePg=${bm.hasTitlePg ? 'có' : 'không'}, footer=${bm.pageNumberInFooter ? 'có' : 'không'}`,
        after: 'header=có, center=có, titlePg=có, footer=không',
      };
    }
  }

  const pairs: [string, string][] = [
    [doc.nationalMottoTop, fixed.nationalMottoTop],
    [doc.nationalMottoBottom, fixed.nationalMottoBottom],
    [doc.parentAgency, fixed.parentAgency],
    [doc.issuingAgency, fixed.issuingAgency],
    [doc.docNumber, fixed.docNumber],
    [doc.location, fixed.location],
    [formatND30Date(doc), formatND30Date(fixed)],
    [doc.subject, fixed.subject],
    [doc.recipients.join('\n'), fixed.recipients.join('\n')],
    [doc.ccList.join('\n'), fixed.ccList.join('\n')],
    [
      [doc.signerAuthority, doc.signerTitle, doc.signerName].filter(Boolean).join(' / '),
      [fixed.signerAuthority, fixed.signerTitle, fixed.signerName].filter(Boolean).join(' / '),
    ],
  ];

  for (const [b, a] of pairs) {
    if (b !== a) return { before: b || '(trống)', after: a || '(trống)' };
  }

  const beforeLines = getParagraphLines(doc.blocks);
  const afterLines = getParagraphLines(fixed.blocks);
  for (let i = 0; i < Math.max(beforeLines.length, afterLines.length); i++) {
    if ((beforeLines[i] || '') !== (afterLines[i] || '')) {
      return { before: beforeLines[i] || '(trống)', after: afterLines[i] || '(trống)' };
    }
  }

  if (item.category === 'bang-bieu') {
    return {
      before: 'Có tiêu đề trống hoặc ô dữ liệu trống bất thường',
      after: 'Điền tiêu đề cột, loại bỏ hàng trống, chuẩn hóa căn lề cột',
    };
  }

  return null;
}

export function applyStyleSuggestion(
  doc: ND30Document,
  suggestion: StyleSuggestion
): ND30Document {
  const lines = getParagraphLines(doc.blocks);
  const idx = suggestion.paragraphIndex;
  if (idx < 0 || idx >= lines.length) return doc;

  let nextLine = lines[idx];
  if (suggestion.kind === 'spacing') {
    nextLine = nextLine.replace(/  +/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
  } else if (suggestion.kind === 'ending') {
    nextLine = `${nextLine.trim().replace(/\.\/\.$/, '').replace(/\.+$/, '')}./.`;
  } else if (suggestion.kind === 'time') {
    nextLine = standardizeTimeFormat(nextLine);
  } else if (suggestion.original) {
    nextLine = nextLine.replace(suggestion.original, suggestion.suggested);
  }

  return {
    ...doc,
    blocks: updateTextLineAtGlobalIndex(doc.blocks, idx, nextLine),
    updatedAt: new Date().toISOString(),
  };
}

export function applyAllFixes(doc: ND30Document): ND30Document {
  let current: ND30Document = {
    ...doc,
    blocks: doc.blocks.map((b) =>
      b.type === 'text'
        ? { ...b }
        : { ...b, headers: [...b.headers], rows: b.rows.map((r) => [...r]) }
    ),
  };

  const result = auditDocument(current);
  for (const item of result.items) {
    if (item.severity !== 'pass' && item.applyFix) {
      current = item.applyFix(current);
    }
  }

  current.blocks = current.blocks.map((b) =>
    b.type === 'text'
      ? {
          ...b,
          content: b.content
            .split('\n')
            .map((l) => polishParagraphText(l))
            .join('\n'),
        }
      : b
  );

  const lines = getParagraphLines(current.blocks);
  if (lines.length > 0 && !lines[lines.length - 1].endsWith('./.')) {
    const trimmed = lines[lines.length - 1].replace(/\.+$/, '');
    current.blocks = updateTextLineAtGlobalIndex(
      current.blocks,
      lines.length - 1,
      `${trimmed}./.`
    );
  }

  return { ...current, updatedAt: new Date().toISOString() };
}

const COLLOQUIAL_REPLACEMENTS: {
  pattern: RegExp;
  label: string;
  replacement: string;
  reason: string;
}[] = [
  {
    pattern: /\bNhờ\b/g,
    label: 'Nhờ',
    replacement: 'Đề nghị',
    reason: 'Trong công văn hành chính nên dùng "Đề nghị" thay vì "Nhờ".',
  },
  {
    pattern: /\bnhờ\b/g,
    label: 'nhờ',
    replacement: 'đề nghị',
    reason: 'Từ "nhờ" mang sắc thái giao tiếp thường ngày.',
  },
  {
    pattern: /\bMọi người\b/g,
    label: 'Mọi người',
    replacement: 'Các đơn vị, cá nhân liên quan',
    reason: 'Tránh dùng đại từ chung chung "mọi người" trong văn bản chính thức.',
  },
  {
    pattern: /\bmọi người\b/g,
    label: 'mọi người',
    replacement: 'các đơn vị, cá nhân liên quan',
    reason: 'Thay bằng chủ thể cụ thể theo văn phong hành chính.',
  },
  {
    pattern: /\blàm nhanh giúp\b/gi,
    label: 'làm nhanh giúp',
    replacement: 'phối hợp thực hiện đúng thời gian quy định',
    reason: 'Diễn đạt trang trọng, rõ trách nhiệm hơn.',
  },
  {
    pattern: /\bNghị định 30\b(?!\/2020\/NĐ-CP)/g,
    label: 'Nghị định 30',
    replacement: 'Nghị định số 30/2020/NĐ-CP',
    reason: 'Viết đầy đủ số hiệu văn bản quy phạm pháp luật khi viện dẫn.',
  },
  {
    pattern: /\bemail\b/gi,
    label: 'email',
    replacement: 'thư điện tử',
    reason: 'Ưu tiên thuật ngữ tiếng Việt hành chính "thư điện tử".',
  },
  {
    pattern: /\bcheck\b/gi,
    label: 'check',
    replacement: 'kiểm tra',
    reason: 'Tránh từ mượn tiếng Anh chưa chuẩn hành chính.',
  },
];

function findColloquialTerms(text: string): string[] {
  const hits: string[] = [];
  for (const rule of COLLOQUIAL_REPLACEMENTS) {
    if (rule.pattern.test(text)) hits.push(rule.label);
    rule.pattern.lastIndex = 0;
  }
  return hits;
}

export function polishParagraphText(text: string): string {
  let out = text.replace(/  +/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
  for (const rule of COLLOQUIAL_REPLACEMENTS) {
    out = out.replace(rule.pattern, rule.replacement);
    rule.pattern.lastIndex = 0;
  }
  out = standardizeTimeFormat(out);
  out = out.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (_m, dd, mm, yyyy) => {
    const dNum = parseInt(dd, 10);
    const mNum = parseInt(mm, 10);
    const dStr = dNum < 10 ? `0${dNum}` : `${dNum}`;
    const mStr = mNum <= 2 ? `0${mNum}` : `${mNum}`;
    return `${dStr} tháng ${mStr} năm ${yyyy}`;
  });
  return out;
}

export function getStyleSuggestions(doc: ND30Document): StyleSuggestion[] {
  const suggestions: StyleSuggestion[] = [];
  const lines = getParagraphLines(doc.blocks);

  lines.forEach((p, idx) => {
    const polished = polishParagraphText(p);
    if (p.includes('  ')) {
      suggestions.push({
        id: `sp-${idx}`,
        paragraphIndex: idx,
        original: p,
        suggested: p.replace(/  +/g, ' ').trim(),
        reason: 'Phát hiện khoảng trắng kép dư thừa trong đoạn văn.',
        kind: 'spacing',
      });
    }
    const timeHits = findInformalTimes(p);
    if (timeHits.length > 0) {
      suggestions.push({
        id: `time-${idx}`,
        paragraphIndex: idx,
        original: timeHits.map((t) => t.match).join(', '),
        suggested: timeHits.map((t) => t.standard).join(', '),
        reason: 'Chuẩn hóa cách ghi giờ hành chính theo dạng "XX giờ XX phút".',
        kind: 'time',
      });
    }
    for (const rule of COLLOQUIAL_REPLACEMENTS) {
      if (rule.pattern.test(p)) {
        suggestions.push({
          id: `col-${idx}-${rule.label}`,
          paragraphIndex: idx,
          original: rule.label,
          suggested: rule.replacement,
          reason: rule.reason,
          kind: 'colloquial',
        });
      }
      rule.pattern.lastIndex = 0;
    }
    if (/\b\d{1,2}\/\d{1,2}\/\d{4}\b/.test(p)) {
      suggestions.push({
        id: `date-${idx}`,
        paragraphIndex: idx,
        original: p.match(/\b\d{1,2}\/\d{1,2}\/\d{4}\b/)?.[0] || '',
        suggested: polished.match(/\d{2} tháng \d{1,2} năm \d{4}/)?.[0] || 'ngày ... tháng ... năm ...',
        reason: 'Trong nội dung công văn nên viết rõ "ngày ... tháng ... năm ..." thay cho dạng số rút gọn.',
        kind: 'date',
      });
    }
    if (idx === lines.length - 1 && p.trim().length > 0 && !p.trim().endsWith('./.')) {
      suggestions.push({
        id: `end-${idx}`,
        paragraphIndex: idx,
        original: p.trim().slice(-24),
        suggested: `${p.trim().slice(-24).replace(/\.+$/, '')}./.`,
        reason: 'Đoạn kết cuối cùng phải kết thúc bằng "./." theo Nghị định 30.',
        kind: 'ending',
      });
    }
  });

  return suggestions;
}

export function buildPlainText(doc: ND30Document): string {
  const out: string[] = [];
  out.push(`${doc.parentAgency} | ${doc.nationalMottoTop}`);
  out.push(`${doc.issuingAgency} | ${doc.nationalMottoBottom}`);
  out.push(`Số: ${doc.docNumber} | ${formatND30Date(doc)}`);
  if (doc.docTitle) out.push(`\n${doc.docTitle}`);
  if (doc.subject) out.push(doc.subject);
  if (doc.issuerAuthority) out.push(doc.issuerAuthority);
  if (doc.recipients.length > 0) {
    out.push('\nKính gửi:');
    doc.recipients.forEach((r) => out.push(`- ${r}`));
  }
  out.push('');
  for (const b of doc.blocks) {
    if (b.type === 'text') {
      out.push(b.content);
    } else {
      if (b.caption) out.push(b.caption);
      out.push(b.headers.join('\t'));
      b.rows.forEach((r) => out.push(r.join('\t')));
    }
  }
  out.push('\nNơi nhận:');
  doc.ccList.forEach((c) => out.push(`- ${c}`));
  out.push('');
  if (doc.signerAuthority) out.push(doc.signerAuthority);
  if (doc.signerTitle) out.push(doc.signerTitle);
  if (doc.signerName) out.push(doc.signerName);
  if (doc.contactNote) out.push(`\n${doc.contactNote}`);
  return out.join('\n');
}

export function buildAiReviewPrompt(doc: ND30Document, audit: AuditResult): string {
  const issues = audit.items
    .filter((i) => i.severity !== 'pass')
    .map((i) => `- [${i.severity.toUpperCase()}] ${i.title}: ${i.detail}`)
    .join('\n');

  const lines = getParagraphLines(doc.blocks);
  return `Hãy rà soát và hoàn thiện văn bản sau theo Nghị định 30/2020/NĐ-CP:

- Loại văn bản: ${doc.docType}
- Số hiệu: ${doc.docNumber}
- Cơ quan: ${doc.parentAgency} / ${doc.issuingAgency}
- Địa danh, ngày tháng: ${formatND30Date(doc)}
- Trích yếu: ${doc.subject}
- Điểm đánh giá hiện tại: ${audit.score}/100 (Thể thức: ${audit.formatScore}/100${audit.physicalScore !== undefined ? `, OOXML: ${audit.physicalScore}/100` : ''})

Các lỗi/cảnh báo cần xử lý:
${issues || '- Không có lỗi thể thức nghiêm trọng.'}

Nội dung hiện tại:
${lines.map((p, i) => `${i + 1}. ${p}`).join('\n')}

Yêu cầu: Giữ nguyên thông tin sự kiện, thời gian, địa điểm, email/SĐT; trả về bản đã chuẩn hóa văn phong hành chính.`;
}
