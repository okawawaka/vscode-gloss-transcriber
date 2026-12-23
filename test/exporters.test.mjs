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
  exportToLatex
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
