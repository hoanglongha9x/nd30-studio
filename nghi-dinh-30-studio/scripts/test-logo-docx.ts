import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { Packer } from 'docx';
import { SAMPLE_CONG_VAN_DOC } from '../src/data/templates.ts';
import { buildDocxDocument } from '../src/utils/docxExporter.ts';
import { auditDocument } from '../src/utils/nd30Auditor.ts';
import type { LogoPosition } from '../src/types/nd30.ts';

// Minimal valid 1x1 transparent PNG data URL
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const baseDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const positions: LogoPosition[] = ['top-left', 'above-org', 'left-of-org'];

for (const position of positions) {
  const doc = {
    ...SAMPLE_CONG_VAN_DOC,
    id: `logo-${position}`,
    logo: {
      enabled: true,
      dataUrl: TINY_PNG_DATA_URL,
      widthPx: 320,
      heightPx: 100,
      position,
      heightMm: 16,
    },
  };

  // Auditor must keep 100/100 and show pass note
  const audit = auditDocument(doc);
  const note = audit.items.find((i) => i.id === 'logo-identity-note');
  assert.ok(note, 'Missing logo identity note');
  assert.equal(note.severity, 'pass');
  assert.equal(audit.score, 100, `Score should stay 100 for ${position}`);

  const buf = await Packer.toBuffer(buildDocxDocument(doc));
  const outPath = resolve(baseDir, `docs/logo_${position}_test.docx`);
  writeFileSync(outPath, buf);

  const zip = await JSZip.loadAsync(buf);
  const mediaFiles = Object.keys(zip.files).filter(
    (name) => name.startsWith('word/media/') && name.endsWith('.png')
  );
  assert.ok(mediaFiles.length >= 1, `Missing word/media/*.png for ${position}`);

  const docXml = await zip.file('word/document.xml')!.async('string');
  assert.ok(docXml.includes('<w:drawing'), `Missing <w:drawing> in document.xml for ${position}`);

  // Ensure top-left logo is NEVER placed in Page Header XML
  if (position === 'top-left') {
    for (const name of Object.keys(zip.files)) {
      if (/^word\/header\d*\.xml$/.test(name)) {
        const hXml = await zip.file(name)!.async('string');
        assert.ok(
          !hXml.includes('<w:drawing'),
          `top-left logo must NOT be inside ${name}`
        );
      }
    }
  }

  console.log(
    `PASS [${position}]: score=${audit.score}/100, media=${mediaFiles.join(', ')}, bytes=${buf.length}`
  );
}

// Check heightMm > 26 triggers gentle warning WITHOUT deducting score
const oversizedDoc = {
  ...SAMPLE_CONG_VAN_DOC,
  logo: {
    enabled: true,
    dataUrl: TINY_PNG_DATA_URL,
    widthPx: 320,
    heightPx: 100,
    position: 'top-left' as const,
    heightMm: 28,
  },
};
const overAudit = auditDocument(oversizedDoc);
const overNote = overAudit.items.find((i) => i.id === 'logo-identity-note');
assert.ok(overNote && overNote.severity === 'warning', 'Expected warning for heightMm > 26');
assert.equal(overAudit.score, 100, 'Oversized logo warning must NOT deduct NĐ30 score');
console.log('PASS [heightMm=28]: warning emitted, score remains 100/100');

console.log('\nALL LOGO DOCX TESTS PASSED!');
