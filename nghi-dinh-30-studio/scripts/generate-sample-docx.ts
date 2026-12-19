import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Packer } from 'docx';
import { SAMPLE_CONG_VAN_DOC } from '../src/data/templates.ts';
import { buildDocxDocument } from '../src/utils/docxExporter.ts';

const outPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../docs/05_THPTMH-VP_test.docx'
);

mkdirSync(dirname(outPath), { recursive: true });
const wordDoc = buildDocxDocument(SAMPLE_CONG_VAN_DOC);
const buffer = await Packer.toBuffer(wordDoc);
writeFileSync(outPath, buffer);
console.log(`Generated ${outPath} (${buffer.length} bytes)`);
