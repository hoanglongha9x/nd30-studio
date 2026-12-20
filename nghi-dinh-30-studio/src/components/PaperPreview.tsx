import type { ND30Document } from '../types/nd30.ts';
import { formatND30Date } from '../utils/nd30Auditor.ts';
import { inferColumnAlignment, isMajorHeadingLine } from '../utils/blocks.ts';
import { getLogoDimensionsMm } from '../utils/logoHelper.ts';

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
  const isQD = doc.docType === 'quyet-dinh';
  const formattedDate = formatND30Date(doc);
  const activeLogo = doc.logo?.enabled && doc.logo.dataUrl ? doc.logo : undefined;
  const logoDims = activeLogo ? getLogoDimensionsMm(activeLogo) : undefined;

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
        <div
          className={
            showMarginGuide
              ? 'outline-1 outline-dashed outline-indigo-400/70 min-h-[257mm] flex flex-col'
              : 'min-h-[257mm] flex flex-col'
          }
        >
          {/* Optional top-left logo (page 1 only, above Quốc hiệu / Cơ quan) */}
          {activeLogo && activeLogo.position === 'top-left' && logoDims && (
            <div className="mb-[8pt] text-left">
              <img
                src={activeLogo.dataUrl}
                alt="Logo đơn vị"
                style={{
                  width: `${logoDims.widthMm}mm`,
                  height: `${logoDims.heightMm}mm`,
                  maxWidth: '100%',
                  objectFit: 'contain',
                  display: 'block',
                }}
              />
            </div>
          )}

          {/* Header table: Cơ quan ban hành & Quốc hiệu Tiêu ngữ */}
          <div
            className={`grid grid-cols-[44%_56%] text-center gap-2 ${
              activeLogo?.position === 'above-org'
                ? 'items-end'
                : activeLogo?.position === 'left-of-org'
                  ? 'items-center'
                  : 'items-start'
            }`}
          >
            <div>
              {activeLogo && activeLogo.position === 'above-org' && logoDims && (
                <div className="mb-[5pt] flex justify-center">
                  <img
                    src={activeLogo.dataUrl}
                    alt="Logo đơn vị"
                    style={{
                      width: `${logoDims.widthMm}mm`,
                      height: `${logoDims.heightMm}mm`,
                      maxWidth: '100%',
                      objectFit: 'contain',
                    }}
                  />
                </div>
              )}

              {activeLogo && activeLogo.position === 'left-of-org' && logoDims ? (
                <div className="flex items-center justify-center gap-2">
                  <img
                    src={activeLogo.dataUrl}
                    alt="Logo đơn vị"
                    style={{
                      width: `${logoDims.widthMm}mm`,
                      height: `${logoDims.heightMm}mm`,
                      maxWidth: '42%',
                      objectFit: 'contain',
                      flexShrink: 0,
                    }}
                  />
                  <div className="text-center min-w-0">
                    <div className="text-[11.5pt] uppercase leading-tight tracking-[0.01em]">
                      {doc.parentAgency || '\u00A0'}
                    </div>
                    <div className="mt-[2pt] inline-block text-[11.5pt] font-bold uppercase leading-tight">
                      {doc.issuingAgency || 'TÊN CƠ QUAN BAN HÀNH'}
                      <div className="mx-auto mt-[3pt] w-[42%] border-b border-black" />
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="text-[12pt] uppercase leading-tight tracking-[0.01em]">
                    {doc.parentAgency || '\u00A0'}
                  </div>
                  <div className="mt-[2pt] inline-block text-[12pt] font-bold uppercase leading-tight">
                    {doc.issuingAgency || 'TÊN CƠ QUAN BAN HÀNH'}
                    <div className="mx-auto mt-[3pt] w-[42%] border-b border-black" />
                  </div>
                </>
              )}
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
              {isQD && doc.issuerAuthority?.trim() && (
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

          {/* Structured body blocks: text blocks & administrative tables */}
          <div className={doc.recipients.length === 0 ? 'mt-[12pt] space-y-[7pt]' : 'space-y-[7pt]'}>
            {doc.blocks.map((block) => {
              if (block.type === 'table') {
                const colCount = Math.max(1, block.headers.length);
                const fontClass = colCount > 5 ? 'text-[10.5pt]' : 'text-[12pt]';
                return (
                  <div key={block.id} className="my-[10pt] w-full overflow-hidden">
                    {block.caption?.trim() && (
                      <div className="mb-[4pt] text-center text-[12pt] font-bold italic">
                        {block.caption.trim()}
                      </div>
                    )}
                    <table
                      className={`w-full border-collapse border border-black ${fontClass} leading-[1.28]`}
                      style={{ tableLayout: 'auto', fontFamily: '"Times New Roman", Times, serif' }}
                    >
                      <thead>
                        <tr>
                          {block.headers.map((h, cIdx) => (
                            <th
                              key={cIdx}
                              className="border border-black px-[6pt] py-[5pt] text-center font-bold align-middle break-words"
                            >
                              {h || '\u00A0'}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {block.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {block.headers.map((h, cIdx) => {
                              const align =
                                block.alignments?.[cIdx] ?? inferColumnAlignment(h);
                              const alignClass =
                                align === 'center'
                                  ? 'text-center'
                                  : align === 'right'
                                    ? 'text-right'
                                    : 'text-left';
                              return (
                                <td
                                  key={cIdx}
                                  className={`border border-black px-[6pt] py-[4pt] align-top break-words ${alignClass}`}
                                >
                                  {row[cIdx] ?? ''}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              }

              // Text block: each newline renders as a standard paragraph
              const lines = block.content
                .split('\n')
                .map((l) => l.trimEnd())
                .filter((l) => l.trim().length > 0);

              return (
                <div key={block.id} className="space-y-[6pt]">
                  {lines.map((rawLine, lIdx) => {
                    const trimmed = rawLine.trim();
                    if (isQD && /^QUYẾT ĐỊNH:?$/i.test(trimmed)) {
                      return (
                        <p
                          key={lIdx}
                          className="my-[10pt] text-center text-[13pt] font-bold uppercase leading-[1.3]"
                        >
                          QUYẾT ĐỊNH:
                        </p>
                      );
                    }

                    const isBasis = isQD && /^(Căn cứ|Theo đề nghị)\s+/i.test(trimmed);
                    const isHeading = isMajorHeadingLine(trimmed);
                    const dieuMatch = isQD
                      ? trimmed.match(/^(Điều\s+\d+\.)\s*([\s\S]*)$/)
                      : null;

                    return (
                      <p
                        key={lIdx}
                        className={`m-0 text-justify text-[13pt] leading-[1.42] ${
                          isBasis ? 'italic' : ''
                        } ${isHeading ? 'font-bold mt-[8pt]' : ''}`}
                        style={{ textIndent: isHeading && /^PHẦN\s/i.test(trimmed) ? '0' : '1.27cm' }}
                      >
                        {dieuMatch ? (
                          <>
                            <strong>{dieuMatch[1]}</strong> {dieuMatch[2]}
                          </>
                        ) : (
                          rawLine
                        )}
                      </p>
                    );
                  })}
                </div>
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
