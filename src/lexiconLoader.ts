import * as fs from 'node:fs';
import { LexiconItem } from './types';

export function loadLexiconFromPath(lexiconPath: string): LexiconItem[] {
  if (!lexiconPath || !fs.existsSync(lexiconPath)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(lexiconPath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LexiconItem[]) : [];
  } catch {
    return [];
  }
}
