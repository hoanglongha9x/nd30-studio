import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { Packer } from 'docx';
import { PRESET_TEMPLATES } from '../src/data/templates.ts';
import { auditDocument, applyAllFixes } from '../src/utils/nd30Auditor.ts';
import { buildDocxDocument } from '../src/utils/docxExporter.ts';
import { importDocxFromBuffer } from '../src/utils/docxImporter.ts';
import { getParagraphLines, getTableBlocks, standardizeTimeFormat } from '../src/utils/blocks.ts';

const baseDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// 1. Round-trip test for Kế hoạch with 2 interleaved tables
const khTpl = PRESET_TEMPLATES.find((t) => t.id === 'tpl-ke-hoach')!;
const khDoc = { ...khTpl.doc, id: 'kh-test', updatedAt: '' };
const khBaseAudit = auditDocument(khDoc);
assert.equal(khBaseAudit.score, 100, 'Base KH score should be 100');
assert.equal(getTableBlocks(khDoc.blocks).length, 2, 'KH should have 2 tables');

const khBuf = await Packer.toBuffer(buildDocxDocument(khDoc));
writeFileSync(resolve(baseDir, 'docs/ke_hoach_2_bang_test.docx'), khBuf);

// Verify raw OOXML contains <w:tblHeader/> and <w:cantSplit/>
const zip = await JSZip.loadAsync(khBuf);
const docXml = await zip.file('word/document.xml')!.async('string');
assert.ok(docXml.includes('<w:tblHeader'), 'Missing <w:tblHeader/> in exported table');
assert.ok(docXml.includes('<w:cantSplit'), 'Missing <w:cantSplit/> in exported table');

// Re-import and assert exact block structure & 100/100 score
const imported = await importDocxFromBuffer(khBuf, 'ke_hoach_2_bang_test.docx');
const typesSeq = imported.doc.blocks.map((b) => b.type);
console.log('KH round-trip block sequence:', typesSeq);
assert.deepEqual(typesSeq, ['text', 'table', 'text', 'table', 'text']);

const impTables = getTableBlocks(imported.doc.blocks);
assert.equal(impTables.length, 2);
assert.equal(impTables[0].caption, 'Bảng 1. Tiến độ tổ chức tập huấn');
assert.deepEqual(impTables[0].headers, ['STT', 'Nội dung chuyên đề', 'Thời gian', 'Đơn vị phụ trách']);
assert.equal(impTables[0].rows.length, 2);
assert.equal(impTables[1].caption, 'Bảng 2. Dự toán kinh phí dự kiến');
assert.deepEqual(impTables[1].alignments, ['center', 'left', 'center', 'right']);
assert.equal(impTables[1].rows[0][3], '3.500.000');

const rtAudit = auditDocument(imported.doc);
console.log(
  `KH round-trip score: tổng=${rtAudit.score}/100 (thể thức=${rtAudit.formatScore}/100, OOXML=${rtAudit.physicalScore}/100), errors=${rtAudit.errorCount}, warnings=${rtAudit.warningCount}`
);
assert.equal(rtAudit.score, 100);
assert.equal(rtAudit.errorCount, 0);
assert.equal(rtAudit.warningCount, 0);

// 2. Anti-fake-100: informal times (7h30, 8h00, 23h00), raw [Bảng nội dung], flawed table
assert.equal(
  standardizeTimeFormat('Họp từ 7h30 đến 8h00, nộp trước 23h00.'),
  'Họp từ 07 giờ 30 phút đến 08 giờ 00 phút, nộp trước 23 giờ 00 phút.'
);

const badTpl = PRESET_TEMPLATES.find((t) => t.id === 'tpl-loi-test')!;
const badDoc = {
  ...badTpl.doc,
  id: 'bad-anti-100',
  updatedAt: '',
  blocks: [
    ...badTpl.doc.blocks,
    {
      id: 'bad-tbl',
      type: 'table' as const,
      headers: ['STT', ''],
      rows: [['1', '']],
    },
  ],
};
const badAudit = auditDocument(badDoc);
const ids = new Set(badAudit.items.filter((i) => i.severity !== 'pass').map((i) => i.id));
console.log('Caught anti-fake-100 rules:', [...ids].filter((x) => x.startsWith('nd-') || x === 'qd-can-cu'));
assert.ok(ids.has('nd-time-format'), 'Must catch 7h30/8h00/23h00');
assert.ok(ids.has('nd-raw-table-text'), 'Must catch [Bảng nội dung]');
assert.ok(ids.has('nd-table-format'), 'Must catch empty table header/cell');

// Auto-fix fixes time format & table headers/empty cells
const fixedDoc = applyAllFixes(badDoc);
const fixedLines = getParagraphLines(fixedDoc.blocks).join('\n');
assert.ok(fixedLines.includes('07 giờ 30 phút'));
assert.ok(fixedLines.includes('08 giờ 00 phút'));
assert.ok(fixedLines.includes('23 giờ 00 phút'));

console.log('\nALL TABLES ROUND-TRIP & ANTI-FAKE-100 TESTS PASSED!');
