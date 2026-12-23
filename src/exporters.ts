import { ExportOptions, GlossDocument, GlossEntry, GlossToken } from './types';

const ASCII_TO_IPA_RULES: ReadonlyArray<[RegExp, string]> = [
  [/ng/g, 'ŋ'],
  [/ny/g, 'ɲ'],
  [/sh/g, 'ʃ'],
  [/ch/g, 'tʃ'],
  [/dj/g, 'dʒ'],
  [/\?/g, 'ʔ'],
  [/@/g, 'ə'],
  [/:/g, 'ː'],
  [/'/g, '̚']
];

/**
 * Converts ASCII shorthand sequences into IPA characters.
 */
export function convertAsciiToIpa(input: string): string {
  let out = input;
  for (const [pattern, replacement] of ASCII_TO_IPA_RULES) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/**
 * Splits a source sentence string into whitespace-delimited tokens.
 */
export function tokenizeSource(source: string): string[] {
  const trimmed = source.trim();
  if (!trimmed) {
    return [];
  }
  return trimmed.split(/\s+/);
}

/**
 * Creates a default empty GlossDocument.
 */
export function createEmptyDocument(title = ''): GlossDocument {
  return {
    version: 1,
    title,
    language: '',
    audioPath: '',
    entries: [
      {
        id: 1,
        tokens: [{ surface: '', gloss: '' }],
        translation: '',
        notes: ''
      }
    ]
  };
}

/**
 * Safely parses JSON text into a GlossDocument.
 */
export function parseGlossDocument(rawText: string): GlossDocument {
  if (!rawText.trim()) {
    return createEmptyDocument();
  }
  const parsed = JSON.parse(rawText) as Partial<GlossDocument>;
  const entries: GlossEntry[] = Array.isArray(parsed.entries)
    ? parsed.entries.map((entry, idx) => ({
        id: typeof entry.id === 'number' ? entry.id : idx + 1,
        startSec: typeof entry.startSec === 'number' ? entry.startSec : undefined,
        endSec: typeof entry.endSec === 'number' ? entry.endSec : undefined,
        tokens: Array.isArray(entry.tokens)
          ? entry.tokens.map((t: Partial<GlossToken>) => ({
              surface: String(t.surface ?? ''),
              gloss: String(t.gloss ?? '')
            }))
          : [],
        translation: String(entry.translation ?? ''),
        notes: entry.notes ? String(entry.notes) : ''
      }))
    : [];

  return {
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    title: String(parsed.title ?? ''),
    language: String(parsed.language ?? ''),
    audioPath: parsed.audioPath ? String(parsed.audioPath) : '',
    entries
  };
}

/**
 * Computes approximate monospace terminal/editor display width,
 * treating combining marks as width 0 and full-width chars as width 2.
 */
export function getDisplayWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (
      (code >= 0x0300 && code <= 0x036f) ||
      (code >= 0x1ab0 && code <= 0x1aff) ||
      (code >= 0x1dc0 && code <= 0x1dff) ||
      (code >= 0x20d0 && code <= 0x20ff) ||
      (code >= 0xfe20 && code <= 0xfe2f)
    ) {
      continue;
    }
    if (
      (code >= 0x1100 && code <= 0x115f) ||
      (code >= 0x2e80 && code <= 0x9fff) ||
      (code >= 0xac00 && code <= 0xd7af) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xff01 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6)
    ) {
      width += 2;
    } else {
      width += 1;
    }
  }
  return width;
}

function padTokenPair(surface: string, gloss: string, minGap = 3): { s: string; g: string } {
  const sWidth = getDisplayWidth(surface);
  const gWidth = getDisplayWidth(gloss);
  const targetWidth = Math.max(sWidth, gWidth) + minGap;
  return {
    s: surface + ' '.repeat(Math.max(0, targetWidth - sWidth)),
    g: gloss + ' '.repeat(Math.max(0, targetWidth - gWidth))
  };
}

/**
 * Exports a GlossDocument to aligned 3-line plain text suitable for pasting into Word (14pt).
 */
export function exportToWordText(doc: GlossDocument, options: ExportOptions = {}): string {
  const lines: string[] = [];
  if (doc.title) {
    lines.push(doc.title, '');
  }

  for (const entry of doc.entries) {
    const prefix = `${entry.id}. `;
    const indent = ' '.repeat(prefix.length);

    const surfaces: string[] = [];
    const glosses: string[] = [];
    for (const token of entry.tokens) {
      const glossVal = options.blankGloss ? '' : token.gloss;
      const { s, g } = padTokenPair(token.surface, glossVal);
      surfaces.push(s);
      glosses.push(g);
    }

    lines.push(`${prefix}${surfaces.join('').trimEnd()}`);
    lines.push(options.blankGloss ? '' : `${indent}${glosses.join('').trimEnd()}`);
    lines.push(options.blankGloss ? '' : `${indent}${entry.translation}`);
    lines.push('');
  }

  return lines.join('\n').trimEnd() + '\n';
}

/**
 * Exports a GlossDocument to Markdown with fenced interlinear blocks.
 */
export function exportToMarkdown(doc: GlossDocument, options: ExportOptions = {}): string {
  const lines: string[] = [`# ${doc.title || '文字起こし'}`, ''];
  if (doc.language) {
    lines.push(`- 言語: ${doc.language}`);
  }
  if (doc.audioPath) {
    lines.push(`- 音声: \`${doc.audioPath}\``);
  }
  lines.push('');

  for (const entry of doc.entries) {
    const timeTag =
      typeof entry.startSec === 'number'
        ? ` (${entry.startSec.toFixed(1)}s${typeof entry.endSec === 'number' ? ` - ${entry.endSec.toFixed(1)}s` : ''})`
        : '';
    lines.push(`### ${entry.id}.${timeTag}`);

    const surfaces: string[] = [];
    const glosses: string[] = [];
    for (const token of entry.tokens) {
      const glossVal = options.blankGloss ? '' : token.gloss;
      const { s, g } = padTokenPair(token.surface, glossVal);
      surfaces.push(s);
      glosses.push(g);
    }

    lines.push('```text');
    lines.push(surfaces.join('').trimEnd());
    lines.push(options.blankGloss ? '' : glosses.join('').trimEnd());
    lines.push(options.blankGloss ? '' : entry.translation);
    lines.push('```');
    if (entry.notes) {
      lines.push(`> メモ: ${entry.notes}`);
    }
    lines.push('');
  }

  return lines.join('\n').trimEnd() + '\n';
}

/**
 * Exports a GlossDocument to LaTeX (gb4e or expex).
 */
export function formatLatexSmallCaps(gloss: string): string {
  return gloss.replace(/\b([0-9]*[A-Z]{2,}[0-9A-Z]*)\b/g, (_m, abbr: string) => {
    return `\\textsc{${abbr.toLowerCase()}}`;
  });
}

/**
 * Exports a GlossDocument to LaTeX (gb4e or expex).
 */
export function exportToLatex(
  doc: GlossDocument,
  style: 'gb4e' | 'expex' = 'gb4e',
  options: ExportOptions = {}
): string {
  const lines: string[] = [`% ${doc.title || 'Interlinear Gloss'} (${style})`, ''];

  for (const entry of doc.entries) {
    const line1 = entry.tokens.map((t) => t.surface || '~').join(' ');
    const line2 = options.blankGloss
      ? ''
      : entry.tokens
          .map((t) => {
            const g = t.gloss || '~';
            return options.smallCaps ? formatLatexSmallCaps(g) : g;
          })
          .join(' ');
    const trans = options.blankGloss ? '' : entry.translation;

    if (style === 'expex') {
      lines.push('\\ex');
      lines.push('\\begingl');
      lines.push(`\\gla ${line1} //`);
      lines.push(`\\glb ${line2} //`);
      lines.push(`\\glft \`${trans}' //`);
      lines.push('\\endgl');
      lines.push('\\xe');
    } else {
      lines.push('\\begin{exe}');
      lines.push(`  \\ex`);
      lines.push(`  \\gll ${line1} \\\\`);
      lines.push(`       ${line2} \\\\`);
      lines.push(`  \\glt \`${trans}'`);
      lines.push('\\end{exe}');
    }
    lines.push('');
  }

  return lines.join('\n').trimEnd() + '\n';
}
