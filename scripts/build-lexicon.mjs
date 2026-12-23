import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extRoot = path.resolve(__dirname, '..');
const workspaceRoot = path.resolve(extRoot, '..', '..');

const csvPath = path.join(
  workspaceRoot,
  '2026年度',
  '言語学演習Ⅳ',
  '課題',
  '第2回課題音声ファイル',
  'transcription_work.csv'
);
const outPath = path.join(extRoot, 'media', 'jambi-lexicon.json');

/**
 * Simple CSV line parser handling quoted fields.
 * @param {string} line
 * @returns {string[]}
 */
function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

const entries = [
  // Core Jambi affixes identified in morphology analysis
  { form: 'bə-', gloss: 'INTR', meaning: '自動詞・動作接頭辞', pos: 'prefix' },
  { form: 'ba-', gloss: 'INTR', meaning: '自動詞・動作接頭辞', pos: 'prefix' },
  { form: 'mə-', gloss: 'ACT', meaning: '能動接頭辞', pos: 'prefix' },
  { form: 'məŋ-', gloss: 'ACT', meaning: '能動接頭辞', pos: 'prefix' },
  { form: 'to-', gloss: 'NVOL', meaning: '非意図・自発接頭辞', pos: 'prefix' },
  { form: '-kan', gloss: 'CAUS', meaning: '他動詞化・使役接尾辞', pos: 'suffix' },
  { form: '-an', gloss: 'NMLZ', meaning: '名詞化接尾辞', pos: 'suffix' },
  { form: '-i', gloss: 'APPL', meaning: '適用・他動詞化接尾辞', pos: 'suffix' }
];

if (fs.existsSync(csvPath)) {
  const raw = fs.readFileSync(csvPath, 'utf8');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const header = parseCsvLine(lines[0]);
  const idxNum = header.indexOf('number');
  const idxJa = header.indexOf('japanese');
  const idxEn = header.indexOf('english');
  const idxIpa = header.indexOf('ipa_final');

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const form = (cols[idxIpa] || '').trim();
    const ja = (cols[idxJa] || '').trim();
    const en = (cols[idxEn] || '').trim();
    const num = (cols[idxNum] || '').trim();
    if (form && ja) {
      entries.push({
        id: num,
        form,
        gloss: en || ja,
        meaning: ja,
        pos: 'lex'
      });
    }
  }
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(entries, null, 2), 'utf8');
console.log(`Generated ${entries.length} lexicon entries at ${outPath}`);
