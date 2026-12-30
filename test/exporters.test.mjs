import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertAsciiToIpa,
  tokenizeSource,
  createEmptyDocument,
  parseGlossDocument,
  getDisplayWidth,
  formatLatexSmallCaps,
  exportToWordText,
  exportToMarkdown,
  exportToLatex,
  exportToTextGrid
} from '../out/src/exporters.js';
import { validateTokenLgr } from '../out/src/lgrRules.js';

test('createEmptyDocument is language-neutral', () => {
  const doc = createEmptyDocument();
  assert.equal(doc.language, '');
  assert.equal(doc.title, '');
});

test('convertAsciiToIpa converts shorthand to IPA', () => {
  assert.equal(convertAsciiToIpa('?a@ng'), 'ʔaəŋ');
  assert.equal(convertAsciiToIpa("nya'"), 'ɲa̚');
  assert.equal(convertAsciiToIpa('chdjsh:'), 'tʃdʒʃː');
});

test('tokenizeSource splits whitespace cleanly', () => {
  assert.deepEqual(tokenizeSource('  tUr   gUr  ber-sUng-goe  '), [
    'tUr',
    'gUr',
    'ber-sUng-goe'
  ]);
  assert.deepEqual(tokenizeSource('   '), []);
});

test('exportToWordText aligns 3 lines and supports blankGloss', () => {
  const doc = parseGlossDocument(
    JSON.stringify({
      version: 1,
      title: 'テスト',
      language: 'Jambi Malay',
      entries: [
        {
          id: 1,
          tokens: [
            { surface: 'tUr', gloss: '3.SG' },
            { surface: 'gUr', gloss: 'house' },
            { surface: 'ber-sUng-goe', gloss: 'build-PAST-NEG' }
          ],
          translation: '彼は家を建てなかった。'
        }
      ]
    })
  );

  const full = exportToWordText(doc);
  assert.match(full, /1\. tUr\s+gUr\s+ber-sUng-goe/);
  assert.match(full, /3\.SG\s+house\s+build-PAST-NEG/);
  assert.match(full, /彼は家を建てなかった。/);

  const blank = exportToWordText(doc, { blankGloss: true });
  assert.match(blank, /1\. tUr\s+gUr\s+ber-sUng-goe/);
  assert.doesNotMatch(blank, /build-PAST-NEG/);
});

test('exportToMarkdown and exportToLatex generate valid blocks', () => {
  const doc = parseGlossDocument(
    JSON.stringify({
      version: 1,
      title: 'Story',
      language: 'Jambi',
      entries: [
        {
          id: 1,
          startSec: 1.5,
          endSec: 3.2,
          tokens: [
            { surface: 'dio', gloss: '3SG' },
            { surface: 'pəgi', gloss: 'go' }
          ],
          translation: '彼は行った。'
        }
      ]
    })
  );

  const md = exportToMarkdown(doc);
  assert.match(md, /### 1\. \(1\.5s - 3\.2s\)/);
  assert.match(md, /```text/);

  const gb4e = exportToLatex(doc, 'gb4e');
  assert.match(gb4e, /\\gll dio pəgi \\\\/);

  const expex = exportToLatex(doc, 'expex');
  assert.match(expex, /\\gla dio pəgi \/\//);

  const expexBlank = exportToLatex(doc, 'expex', { blankGloss: true });
  assert.match(expexBlank, /\\glb  \/\//);
});

test('validateTokenLgr detects boundary mismatches and Rule 5', () => {
  assert.equal(validateTokenLgr('ber-sUng-goe', 'build-PST-NEG').length, 0);
  assert.equal(validateTokenLgr('palasi=lu', 'priest=and').length, 0);
  assert.equal(validateTokenLgr('b<um>ili', '<ACTFOC>buy').length, 0);
  assert.equal(validateTokenLgr('bi~bili', 'IPFV~buy').length, 0);

  const hyphenMismatch = validateTokenLgr('ber-sUng-goe', 'build-PST');
  assert.equal(hyphenMismatch.length, 1);

  const rule5 = validateTokenLgr('tUr', '1.SG');
  assert.equal(rule5.length, 1);
  assert.match(rule5[0].rule, /Rule 5/);
});

test('getDisplayWidth and formatLatexSmallCaps handle combining marks and abbreviations', () => {
  assert.equal(getDisplayWidth('nutup̚'), 5);
  assert.equal(formatLatexSmallCaps('3SG-build-PST-NEG'), '\\textsc{3sg}-build-\\textsc{pst}-\\textsc{neg}');
});

test('exportToTextGrid outputs Praat ooTextFile with all tiers, gaps, and escaped quotes', () => {
  const doc = parseGlossDocument(
    JSON.stringify({
      version: 1,
      title: 'Field Recording',
      language: 'Jambi Malay',
      entries: [
        {
          id: 1,
          startSec: 1.5,
          endSec: 3.0,
          tokens: [
            { surface: 'dio', gloss: '3SG' },
            { surface: 'pəgi', gloss: 'go' }
          ],
          translation: 'He said "go".',
          notes: 'check "tone"'
        },
        {
          id: 2,
          startSec: 4.0,
          endSec: 5.5,
          tokens: [{ surface: 'makan', gloss: 'eat' }],
          translation: 'Eat.'
        }
      ]
    })
  );

  const res = exportToTextGrid(doc, { audioDuration: 7.0 });
  assert.equal(res.exportedCount, 2);
  assert.equal(res.skippedCount, 0);
  assert.equal(res.adjustedCount, 0);
  assert.equal(res.warnings.length, 0);
  assert.equal(res.xmin, 0);
  assert.equal(res.xmax, 7);
  assert.deepEqual(res.tiers, ['source', 'gloss', 'translation', 'notes']);

  assert.equal(res.text.startsWith('File type = "ooTextFile"\nObject class = "TextGrid"\n'), true);
  assert.equal(res.text.includes('\r'), false);
  assert.equal(res.text.charCodeAt(0) === 0xfeff, false);
  assert.match(res.text, /size = 4/);
  assert.match(res.text, /name = "source"/);
  assert.match(res.text, /name = "gloss"/);
  assert.match(res.text, /name = "translation"/);
  assert.match(res.text, /name = "notes"/);
  assert.match(res.text, /intervals: size = 5/);
  assert.match(res.text, /text = "He said ""go""\."/);
  assert.match(res.text, /text = "check ""tone"""/);

  const blank = exportToTextGrid(doc, { blankGloss: true });
  assert.match(blank.text, /name = "gloss"/);
  assert.doesNotMatch(blank.text, /He said ""go""/);
});

test('exportToTextGrid skips invalid/missing timestamps and resolves overlaps safely', () => {
  const doc = {
    version: 1,
    title: 'Mixed',
    language: 'Test',
    entries: [
      { id: 1, startSec: 3.0, endSec: 5.0, tokens: [{ surface: 'second', gloss: 'two' }], translation: '2' },
      { id: 2, tokens: [{ surface: 'missing', gloss: 'none' }], translation: 'missing' },
      { id: 3, startSec: Number.NaN, endSec: 2.0, tokens: [{ surface: 'nan', gloss: 'bad' }], translation: 'nan' },
      { id: 4, startSec: -1, endSec: 1.0, tokens: [{ surface: 'neg', gloss: 'bad' }], translation: 'neg' },
      { id: 5, startSec: 4.0, endSec: 4.0, tokens: [{ surface: 'eq', gloss: 'bad' }], translation: 'eq' },
      { id: 6, startSec: 0.5, endSec: 3.5, tokens: [{ surface: 'first', gloss: 'one' }], translation: '1' },
      { id: 7, startSec: 1.0, endSec: 2.0, tokens: [{ surface: 'inside', gloss: 'dup' }], translation: 'dup' }
    ]
  };

  const res = exportToTextGrid(doc);
  assert.equal(res.exportedCount, 2);
  assert.equal(res.adjustedCount, 1);
  assert.equal(res.skippedCount, 5);
  assert.ok(res.warnings.length >= 2);
  assert.equal(res.xmin, 0);
  assert.equal(res.xmax, 5);
  assert.deepEqual(res.tiers, ['source', 'gloss', 'translation']);
  assert.match(res.text, /intervals: size = 3/);
  assert.match(res.text, /xmin = 3\.5\n            xmax = 5\n            text = "second"/);
});

test('exportToTextGrid blocks output when no valid timestamps exist', () => {
  const doc = {
    version: 1,
    title: 'No times',
    language: 'Test',
    entries: [
      { id: 1, tokens: [{ surface: 'a', gloss: 'A' }], translation: 'a' },
      { id: 2, startSec: 5, endSec: 3, tokens: [{ surface: 'b', gloss: 'B' }], translation: 'b' }
    ]
  };

  const res = exportToTextGrid(doc);
  assert.equal(res.exportedCount, 0);
  assert.equal(res.text, '');
  assert.equal(res.skippedCount, 2);
  assert.ok(res.warnings.length > 0);
});
