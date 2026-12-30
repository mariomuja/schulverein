import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildJoinFormPdf } from '../lib/join-form-pdf.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'public', 'join', 'beitrittserklaerung.pdf');
writeFileSync(target, await buildJoinFormPdf());
console.log(target);
