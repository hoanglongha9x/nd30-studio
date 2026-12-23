import type { ND30Document, TableCellData } from '../types/nd30.ts';
import { formatND30Date } from '../utils/nd30Auditor.ts';
import {
  getTableColCount,
  normalizeColumnWidths,
  resolveLineFormat,
} from '../utils/blocks.ts';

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
  const hasCenteredTitle = !isCongVan || doc.docTitle.trim().length > 0;
  const isQD = doc.docType === 'quyet-dinh';
  const formattedDate = formatND30Date(doc);
  const hasDocNumber = doc.docNumber.trim().length > 0;
  const hasDate = Boolean(doc.location.trim() || doc.day.trim() || doc.month.trim() || doc.year.trim());
  const subjectIsBold = doc.subjectBold !== false;
  const showSubjectRule = Boolean(doc.showSubjectLine);

  const renderCell = (
    cell: TableCellData,
    cIdx: number,
    isBordered: boolean,
    rowH: number,
    isHeaderCell: boolean
  ) => {
    if (cell.mergedInto) return null;
    const borderClass = isBordered ? 'border border-black' : 'border-0';
    const align = cell.align ?? (isHeaderCell ? 'center' : 'left');
    const alignClass =
      align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left';
    const fontWeightClass = cell.bold ? 'font-bold' : 'font-normal';
    const fontStyleClass = cell.italic ? 'italic' : '';
    const vAlignClass = isHeaderCell ? 'align-middle' : 'align-top';
    const Tag = isHeaderCell ? 'th' : 'td';

    return (
      <Tag
        key={cIdx}
        colSpan={cell.colSpan && cell.colSpan > 1 ? cell.colSpan : undefined}
        rowSpan={cell.rowSpan && cell.rowSpan > 1 ? cell.rowSpan : undefined}
        className={`${borderClass} px-[6pt] py-[4pt] break-words ${alignClass} ${fontWeightClass} ${fontStyleClass} ${vAlignClass}`}
        style={{
          whiteSpace: 'pre-line',
          height: rowH > 0 ? `${rowH}mm` : undefined,
        }}
      >
        {cell.text || (isHeaderCell ? '\u00A0' : '')}
      </Tag>
    );
  };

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
          {/* Header table: Cơ quan ban hành & Quốc hiệu Tiêu ngữ (strictly borderless) */}
          <div className="grid grid-cols-[44%_56%] text-center items-start gap-2">
            <div>
              <div className="text-[12pt] uppercase leading-tight tracking-[0.01em]">
                {doc.parentAgency || '\u00A0'}
              </div>
              {doc.issuingAgency.trim() && (
                <div className="mt-[2pt] inline-block text-[12pt] font-bold uppercase leading-tight">
                  {doc.issuingAgency}
                  <div className="mx-auto mt-[3pt] w-[42%] border-b border-black" />
                </div>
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

          {/* Số, ký hiệu & Địa danh ngày tháng (hide "Số:" when empty!) */}
          {(hasDocNumber || (isCongVan && doc.subject.trim()) || hasDate) && (
            <div className="mt-[10pt] grid grid-cols-[44%_56%] text-center items-start gap-2">
              <div>
                {hasDocNumber && (
                  <div className="text-[13pt] leading-tight">
                    Số: {doc.docNumber.trim()}
                  </div>
                )}
                {!hasCenteredTitle && doc.subject.trim() && (
                  <div
                    className={`mt-[5pt] px-1 text-[12pt] leading-[1.3] ${subjectIsBold ? 'font-bold' : 'font-normal'}`}
                    style={{ whiteSpace: 'pre-line' }}
                  >
                    {doc.subject.trim()}
                  </div>
                )}
              </div>
              <div className="text-[13pt] italic leading-tight">
                {hasDate ? formattedDate : '\u00A0'}
              </div>
            </div>
          )}

          {/* Document title, multi-line trích yếu & optional subtitle */}
          {hasCenteredTitle && (doc.docTitle.trim() || doc.subject.trim() || doc.subjectSubtitle?.trim()) && (
            <div className="mt-[20pt] mb-[12pt] text-center">
              {doc.docTitle.trim() && (
                <div className="text-[14pt] font-bold uppercase leading-tight">
                  {doc.docTitle.trim()}
                </div>
              )}
              {doc.subject.trim() && (
                <div
                  className={`mx-auto mt-[5pt] max-w-[90%] text-[13pt] leading-[1.35] ${
                    subjectIsBold ? 'font-bold' : 'font-normal'
                  }`}
                  style={{ whiteSpace: 'pre-line' }}
                >
                  {doc.subject.trim()}
                </div>
              )}
              {doc.subjectSubtitle?.trim() && (
                <div
                  className="mx-auto mt-[3pt] max-w-[90%] text-[13pt] italic font-normal leading-[1.35]"
                  style={{ whiteSpace: 'pre-line' }}
                >
                  {doc.subjectSubtitle.trim()}
                </div>
              )}
              {showSubjectRule && (
                <div className="mx-auto mt-[6pt] w-[32%] border-b border-black" />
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

          {/* Structured body blocks: text blocks & unified-row tables */}
          <div className={doc.recipients.length === 0 ? 'mt-[12pt] space-y-[7pt]' : 'space-y-[7pt]'}>
            {doc.blocks.map((block) => {
              if (block.type === 'table') {
                const colCount = Math.max(1, getTableColCount(block.rows));
                const colWidthsPct = normalizeColumnWidths(block.columnWidths, colCount);
                const isBordered = block.bordered !== false;
                const borderClass = isBordered ? 'border border-black' : 'border-0';
                const fontClass = colCount > 5 ? 'text-[10.5pt]' : 'text-[12pt]';
                const hasHeader = Boolean(block.hasHeaderRow);
                const firstRow = block.rows[0];
                const bodyRows = hasHeader ? block.rows.slice(1) : block.rows;

                return (
                  <div
                    key={block.id}
                    data-preview-block-id={block.id}
                    className="my-[10pt] w-full overflow-hidden"
                  >
                    {block.caption?.trim() && (
                      <div className="mb-[4pt] text-center text-[12pt] font-bold italic">
                        {block.caption.trim()}
                      </div>
                    )}
                    <table
                      className={`w-full border-collapse ${borderClass} ${fontClass} leading-[1.28]`}
                      style={{
                        tableLayout: 'fixed',
                        fontFamily: '"Times New Roman", Times, serif',
                      }}
                    >
                      <colgroup>
                        {colWidthsPct.map((pct, cIdx) => (
                          <col key={cIdx} style={{ width: `${pct}%` }} />
                        ))}
                      </colgroup>
                      {hasHeader && firstRow && (
                        <thead>
                          <tr
                            style={{
                              height:
                                (block.rowHeights?.[0] ?? 0) > 0
                                  ? `${block.rowHeights![0]}mm`
                                  : undefined,
                            }}
                          >
                            {firstRow.map((cell, cIdx) =>
                              renderCell(
                                cell,
                                cIdx,
                                isBordered,
                                block.rowHeights?.[0] ?? 0,
                                true
                              )
                            )}
                          </tr>
                        </thead>
                      )}
                      <tbody>
                        {bodyRows.map((row, rOffset) => {
                          const realRowIdx = hasHeader ? rOffset + 1 : rOffset;
                          const rowH = block.rowHeights?.[realRowIdx] ?? 0;
                          return (
                            <tr
                              key={realRowIdx}
                              style={{ height: rowH > 0 ? `${rowH}mm` : undefined }}
                            >
                              {row.map((cell, cIdx) =>
                                renderCell(cell, cIdx, isBordered, rowH, false)
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                );
              }

              // Text block respecting per-line format overrides (auto / normal / bold / italic / bold-italic)
              const rawLines = block.content.split('\n');
              return (
                <div
                  key={block.id}
                  data-preview-block-id={block.id}
                  className="space-y-[6pt]"
                >
                  {rawLines.map((rawLine, lIdx) => {
                    const trimmed = rawLine.trim();
                    if (!trimmed) return null;

                    const override = block.lineStyles?.[lIdx];
                    if (isQD && /^QUYẾT ĐỊNH:?$/i.test(trimmed) && (!override || override === 'auto')) {
                      return (
                        <p
                          key={lIdx}
                          className="my-[10pt] text-center text-[13pt] font-bold uppercase leading-[1.3]"
                        >
                          QUYẾT ĐỊNH:
                        </p>
                      );
                    }

                    const fmt = resolveLineFormat(trimmed, isQD, override);
                    const dieuMatch =
                      isQD && (!override || override === 'auto')
                        ? trimmed.match(/^(Điều\s+\d+\.)\s*([\s\S]*)$/)
                        : null;

                    return (
                      <p
                        key={lIdx}
                        className={`m-0 text-justify text-[13pt] leading-[1.42] ${
                          fmt.bold ? 'font-bold' : 'font-normal'
                        } ${fmt.italic ? 'italic' : ''} ${
                          fmt.isSectionHeading && (!override || override === 'auto') ? 'mt-[8pt]' : ''
                        }`}
                        style={{
                          textIndent:
                            fmt.isSectionHeading && /^PHẦN\s/i.test(trimmed) ? '0' : '1.27cm',
                        }}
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
          {(doc.ccList.some((c) => c.trim()) || doc.signerTitle.trim() || doc.signerName.trim()) && (
            <div className="mt-[22pt] grid grid-cols-[48%_52%] items-start gap-2">
              <div className="text-left">
                {doc.ccList.some((c) => c.trim()) && (
                  <>
                    <div className="text-[12pt] font-bold italic leading-tight">
                      Nơi nhận:
                    </div>
                    <div className="mt-[3pt] space-y-[1.5pt] text-[11pt] leading-[1.3]">
                      {doc.ccList.map((item, idx) => (
                        <div key={idx}>- {item}</div>
                      ))}
                    </div>
                  </>
                )}
              </div>

              <div className="text-center">
                {doc.signerAuthority && (
                  <div className="text-[13pt] font-bold uppercase leading-tight">
                    {doc.signerAuthority}
                  </div>
                )}
                {doc.signerTitle.trim() && (
                  <div className="text-[13pt] font-bold uppercase leading-tight">
                    {doc.signerTitle}
                  </div>
                )}
                {(doc.signerTitle.trim() || doc.signerName.trim()) && (
                  <div className="h-[68pt]" />
                )}
                {doc.signerName.trim() && (
                  <div className="text-[13pt] font-bold leading-tight">
                    {doc.signerName}
                  </div>
                )}
              </div>
            </div>
          )}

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
