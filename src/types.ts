export interface GlossToken {
  surface: string;
  gloss: string;
}

export interface GlossEntry {
  id: number;
  startSec?: number;
  endSec?: number;
  tokens: GlossToken[];
  translation: string;
  notes?: string;
}

export interface GlossDocument {
  version: number;
  title: string;
  language: string;
  audioPath?: string;
  entries: GlossEntry[];
}

export interface LexiconItem {
  id?: string;
  form: string;
  gloss: string;
  meaning: string;
  pos?: string;
}

export interface ExportOptions {
  blankGloss?: boolean;
  smallCaps?: boolean;
}

export interface TextGridExportOptions extends ExportOptions {
  audioDuration?: number;
}

export interface TextGridResult {
  text: string;
  exportedCount: number;
  skippedCount: number;
  skippedReasons: string[];
  adjustedCount: number;
  warnings: string[];
  xmin: number;
  xmax: number;
  tiers: string[];
}
