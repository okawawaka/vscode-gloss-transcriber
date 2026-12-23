import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertAsciiToIpa,
  tokenizeSource,
  createEmptyDocument,
  parseGlossDocument,
  exportToWordText,
  exportToMarkdown,
  exportToLatex
} from '../out/src/exporters.js';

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
