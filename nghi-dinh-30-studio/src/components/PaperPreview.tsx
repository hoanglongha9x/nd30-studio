import type { ND30Document } from '../types/nd30';
import { formatND30Date } from '../utils/nd30Auditor';

interface PaperPreviewProps {
  doc: ND30Document;
  showMarginGuide?: boolean;
  scale?: number;
}

export function PaperPreview({
  doc,
  showMarginGuide = false,
  scale = 1,
}: PaperPreviewProps) {
  const isCongVan = doc.docType === 'cong-van';
  const formattedDate = formatND30Date(doc);

  return (
    <div
      className="nd30-paper-compact mx-auto"
      style={{
        width: `calc(210mm * ${scale})`,
        minHeight: `calc(297mm * ${scale})`,
      }}
    >
      <div
        className={`nd30-paper ${showMarginGuide ? 'nd30-paper-margin-guide' : ''}`}
        style={{
          transform: scale !== 1 ? `scale(${scale})` : undefined,
          transformOrigin: 'top left',
        }}
      >
        {/* Inner content frame guide when enabled */}
        <div
          className={
            showMarginGuide
              ? 'outline-1 outline-dashed outline-indigo-400/70 min-h-[257mm] flex flex-col'
              : 'min-h-[257mm] flex flex-col'
          }
        >
          {/* Header table: Cơ quan ban hành & Quốc hiệu Tiêu ngữ */}
          <div className="grid grid-cols-[44%_56%] text-center items-start gap-2">
            <div>
              <div className="text-[12pt] uppercase leading-tight tracking-[0.01em]">
                {doc.parentAgency || '\u00A0'}
              </div>
              <div className="mt-[2pt] inline-block text-[12pt] font-bold uppercase leading-tight">
                {doc.issuingAgency || 'TÊN CƠ QUAN BAN HÀNH'}
                <div className="mx-auto mt-[3pt] w-[42%] border-b border-black" />
              </div>
            </div>
            <div>
              <div className="text-[12pt] font-bold uppercase leading-tight tracking-[0.01em]">
                {doc.nationalMottoTop || 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM'}
              </div>
              <div className="mt-[2pt] inline-block text-[13pt] font-bold leading-tight">
                {doc.nationalMottoBottom || 'Độc lập - Tự do - Hạnh phúc'}
                <div className="mx-auto mt-[3pt] w-full border-b border-black" />
              </div>
            </div>
          </div>

          {/* Số, ký hiệu & Địa danh ngày tháng */}
          <div className="mt-[10pt] grid grid-cols-[44%_56%] text-center items-start gap-2">
            <div>
              <div className="text-[13pt] leading-tight">
                Số: {doc.docNumber || '.../...'}
              </div>
              {isCongVan && (
                <div className="mt-[5pt] px-1 text-[12pt] leading-[1.3]">
                  {doc.subject || 'V/v ...'}
                </div>
              )}
            </div>
            <div className="text-[13pt] italic leading-tight">
              {formattedDate}
            </div>
          </div>

          {/* Document title for non-Công văn */}
          {!isCongVan && (
            <div className="mt-[20pt] mb-[12pt] text-center">
              <div className="text-[14pt] font-bold uppercase leading-tight">
                {doc.docTitle || 'THÔNG BÁO'}
              </div>
              {doc.subject && (
                <div className="mx-auto mt-[5pt] max-w-[85%] text-[13pt] font-bold leading-[1.32]">
                  {doc.subject}
                  <div className="mx-auto mt-[5pt] w-[32%] border-b border-black" />
                </div>
              )}
              {doc.docType === 'quyet-dinh' && doc.issuerAuthority?.trim() && (
                <div className="mt-[12pt] text-[13pt] font-bold uppercase leading-tight">
                  {doc.issuerAuthority.trim()}
                </div>
              )}
            </div>
          )}

          {/* Kính gửi */}
          {doc.recipients.length > 0 && (
            <div className={isCongVan ? 'mt-[18pt] mb-[12pt]' : 'mt-[8pt] mb-[10pt]'}>
              {doc.recipients.length === 1 ? (
                <div className="text-center text-[13pt]">
                  <span>Kính gửi: </span>
                  <span>{doc.recipients[0]}</span>
                </div>
              ) : (
                <div className="mx-auto flex w-fit items-start gap-2 text-[13pt] leading-[1.4]">
                  <span className="whitespace-nowrap">Kính gửi:</span>
                  <div className="text-left">
                    {doc.recipients.map((r, idx) => (
                      <div key={idx}>- {r}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Body paragraphs */}
          <div className={doc.recipients.length === 0 ? 'mt-[12pt] space-y-[7pt]' : 'space-y-[7pt]'}>
            {doc.paragraphs.map((p, idx) => {
              const trimmed = p.trim();
              const isQD = doc.docType === 'quyet-dinh';

              if (isQD && /^QUYẾT ĐỊNH:?$/i.test(trimmed)) {
                return (
                  <p
                    key={idx}
                    className="my-[10pt] text-center text-[13pt] font-bold uppercase leading-[1.3]"
                  >
                    QUYẾT ĐỊNH:
                  </p>
                );
              }

              const isBasis = isQD && /^(Căn cứ|Theo đề nghị)\s+/i.test(trimmed);
              const dieuMatch = isQD ? trimmed.match(/^(Điều\s+\d+\.)\s*([\s\S]*)$/) : null;

              return (
                <p
                  key={idx}
                  className={`m-0 text-justify text-[13pt] leading-[1.42] ${isBasis ? 'italic' : ''}`}
                  style={{ textIndent: '1.27cm' }}
                >
                  {dieuMatch ? (
                    <>
                      <strong>{dieuMatch[1]}</strong> {dieuMatch[2]}
                    </>
                  ) : (
                    p
                  )}
                </p>
              );
            })}
          </div>

          {/* Nơi nhận & Chữ ký */}
          <div className="mt-[22pt] grid grid-cols-[48%_52%] items-start gap-2">
            <div className="text-left">
              <div className="text-[12pt] font-bold italic leading-tight">
                Nơi nhận:
              </div>
              <div className="mt-[3pt] space-y-[1.5pt] text-[11pt] leading-[1.3]">
                {doc.ccList.map((item, idx) => (
                  <div key={idx}>- {item}</div>
                ))}
              </div>
            </div>

            <div className="text-center">
              {doc.signerAuthority && (
                <div className="text-[13pt] font-bold uppercase leading-tight">
                  {doc.signerAuthority}
                </div>
              )}
              <div className="text-[13pt] font-bold uppercase leading-tight">
                {doc.signerTitle || 'CHỨC VỤ NGƯỜI KÝ'}
              </div>
              <div className="h-[68pt]" />
              <div className="text-[13pt] font-bold leading-tight">
                {doc.signerName || '(Chưa nhập họ tên)'}
              </div>
            </div>
          </div>

          {/* Footer contact info pushed to bottom */}
          {doc.contactNote && (
            <div className="mt-auto pt-[28pt]">
              <div className="border-t border-black pt-[4pt] text-[11pt] leading-tight">
                {doc.contactNote}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
