import * as fs from 'node:fs';
import * as path from 'node:path';
import { LexiconItem } from './types';

export function loadLexicon(extensionPath: string): LexiconItem[] {
  const lexiconPath = path.join(extensionPath, 'media', 'jambi-lexicon.json');
  if (!fs.existsSync(lexiconPath)) {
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
