import {
  ExportOptions,
  GlossDocument,
  GlossEntry,
  GlossToken,
  TextGridExportOptions,
  TextGridResult
} from './types';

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

function escapePraatText(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/"/g, '""');
}

function formatPraatNumber(value: number): string {
  const rounded = Number(value.toFixed(6));
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

interface ValidatedSegment {
  entry: GlossEntry;
  start: number;
  end: number;
}

/**
 * Exports a GlossDocument to Praat ooTextFile TextGrid format (long text, LF).
 * Validates timestamps, skips invalid/un-timed entries, sorts and resolves overlaps,
 * and fills gaps with empty intervals.
 */
export function exportToTextGrid(
  doc: GlossDocument,
  options: TextGridExportOptions = {}
): TextGridResult {
  const validCandidates: ValidatedSegment[] = [];
  const skippedReasons: string[] = [];
  const warnings: string[] = [];
  let skippedCount = 0;
  let adjustedCount = 0;

  for (const entry of doc.entries) {
    const startRaw = entry.startSec;
    const endRaw = entry.endSec;
    const hasStart = startRaw !== undefined && startRaw !== null;
    const hasEnd = endRaw !== undefined && endRaw !== null;

    if (!hasStart && !hasEnd) {
      skippedCount++;
      skippedReasons.push(`文#${entry.id}: タイムスタンプ未設定`);
      continue;
    }
    if (
      typeof startRaw !== 'number' ||
      typeof endRaw !== 'number' ||
      !Number.isFinite(startRaw) ||
      !Number.isFinite(endRaw)
    ) {
      skippedCount++;
      skippedReasons.push(`文#${entry.id}: タイムスタンプが数値ではないか欠落しています`);
      continue;
    }
    if (startRaw < 0 || endRaw < 0) {
      skippedCount++;
      skippedReasons.push(`文#${entry.id}: 負のタイムスタンプ (${startRaw}s - ${endRaw}s)`);
      continue;
    }
    if (startRaw >= endRaw) {
      skippedCount++;
      skippedReasons.push(`文#${entry.id}: 開始時刻が終了時刻以上 (${startRaw}s >= ${endRaw}s)`);
      continue;
    }

    validCandidates.push({ entry, start: startRaw, end: endRaw });
  }

  if (validCandidates.length === 0) {
    warnings.push('有効なタイムスタンプが設定された文がないため、TextGridを出力できません。');
    return {
      text: '',
      exportedCount: 0,
      skippedCount,
      skippedReasons,
      adjustedCount: 0,
      warnings,
      xmin: 0,
      xmax: 0,
      tiers: []
    };
  }

  validCandidates.sort((a, b) => a.start - b.start || a.end - b.end);

  const segments: ValidatedSegment[] = [];
  let prevEnd = 0;

  for (const seg of validCandidates) {
    let start = seg.start;
    const end = seg.end;

    if (segments.length > 0 && start < prevEnd) {
      if (end <= prevEnd) {
        skippedCount++;
        const reason = `文#${seg.entry.id}: 前の区間と完全に重複しているため除外 (${start}s - ${end}s)`;
        skippedReasons.push(reason);
        warnings.push(reason);
        continue;
      }
      adjustedCount++;
      warnings.push(
        `文#${seg.entry.id}: 前の区間と重複しているため開始時刻を ${formatPraatNumber(start)}s → ${formatPraatNumber(prevEnd)}s に調整しました`
      );
      start = prevEnd;
    }

    segments.push({ entry: seg.entry, start, end });
    prevEnd = end;
  }

  if (skippedCount > 0) {
    warnings.unshift(`タイムスタンプ未設定または不正のため ${skippedCount} 件の文を除外しました。`);
  }

  const xmin = 0;
  const lastEnd = segments[segments.length - 1].end;
  const hasValidDuration =
    typeof options.audioDuration === 'number' &&
    Number.isFinite(options.audioDuration) &&
    options.audioDuration > 0;
  const xmax = hasValidDuration ? Math.max(options.audioDuration as number, lastEnd) : lastEnd;

  const hasNotes = segments.some((s) => (s.entry.notes ?? '').trim().length > 0);
  const tierDefs: Array<{ name: string; getText: (e: GlossEntry) => string }> = [
    {
      name: 'source',
      getText: (e) => e.tokens.map((t) => t.surface).join(' ').trim()
    },
    {
      name: 'gloss',
      getText: (e) => (options.blankGloss ? '' : e.tokens.map((t) => t.gloss).join(' ').trim())
    },
    {
      name: 'translation',
      getText: (e) => (options.blankGloss ? '' : (e.translation ?? '').trim())
    }
  ];
  if (hasNotes) {
    tierDefs.push({
      name: 'notes',
      getText: (e) => (e.notes ?? '').trim()
    });
  }

  const lines: string[] = [
    'File type = "ooTextFile"',
    'Object class = "TextGrid"',
    '',
    `xmin = ${formatPraatNumber(xmin)}`,
    `xmax = ${formatPraatNumber(xmax)}`,
    'tiers? <exists>',
    `size = ${tierDefs.length}`,
    'item []:'
  ];

  tierDefs.forEach((tier, tierIdx) => {
    const intervals: Array<{ xmin: number; xmax: number; text: string }> = [];
    let cursor = xmin;

    for (const seg of segments) {
      if (seg.start > cursor) {
        intervals.push({ xmin: cursor, xmax: seg.start, text: '' });
      }
      intervals.push({
        xmin: seg.start,
        xmax: seg.end,
        text: tier.getText(seg.entry)
      });
      cursor = seg.end;
    }
    if (xmax > cursor) {
      intervals.push({ xmin: cursor, xmax, text: '' });
    }

    lines.push(`    item [${tierIdx + 1}]:`);
    lines.push('        class = "IntervalTier"');
    lines.push(`        name = "${escapePraatText(tier.name)}"`);
    lines.push(`        xmin = ${formatPraatNumber(xmin)}`);
    lines.push(`        xmax = ${formatPraatNumber(xmax)}`);
    lines.push(`        intervals: size = ${intervals.length}`);

    intervals.forEach((iv, ivIdx) => {
      lines.push(`        intervals [${ivIdx + 1}]:`);
      lines.push(`            xmin = ${formatPraatNumber(iv.xmin)}`);
      lines.push(`            xmax = ${formatPraatNumber(iv.xmax)}`);
      lines.push(`            text = "${escapePraatText(iv.text)}"`);
    });
  });

  return {
    text: lines.join('\n') + '\n',
    exportedCount: segments.length,
    skippedCount,
    skippedReasons,
    adjustedCount,
    warnings,
    xmin,
    xmax,
    tiers: tierDefs.map((t) => t.name)
  };
}
