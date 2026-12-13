import type { SymbolDef } from '../converter/types.ts';
import type { StoredFile } from '../storage/db.ts';
import { fuzzyScore } from '../util/fuzzy.ts';

export interface SearchMatchLine {
  line: number; // 1-based
  text: string;
  matchStart: number;
  matchEnd: number;
}

export interface FileSearchResult {
  path: string;
  matches: SearchMatchLine[];
}

export interface SearchOptions {
  caseSensitive?: boolean;
  regex?: boolean;
  maxFiles?: number;
  maxMatchesPerFile?: number;
}

export function searchCodebase(
  files: readonly Pick<StoredFile, 'path' | 'content'>[],
  query: string,
  options: SearchOptions = {},
): { results: FileSearchResult[]; totalMatches: number; regexError?: string } {
  const q = query.trim();
  if (!q) return { results: [], totalMatches: 0 };

  const caseSensitive = options.caseSensitive ?? false;
  const maxFiles = options.maxFiles ?? 80;
  const maxMatchesPerFile = options.maxMatchesPerFile ?? 12;

  let re: RegExp | null = null;
  if (options.regex) {
    try {
      re = new RegExp(q, caseSensitive ? '' : 'i');
    } catch (e) {
      return { results: [], totalMatches: 0, regexError: (e as Error).message };
    }
  }

  const needle = caseSensitive ? q : q.toLowerCase();
  const results: FileSearchResult[] = [];
  let totalMatches = 0;

  for (const f of files) {
    // Fast pre-check on entire file content
    if (re) {
      if (!re.test(f.content)) continue;
    } else {
      const hay = caseSensitive ? f.content : f.content.toLowerCase();
      if (!hay.includes(needle)) continue;
    }

    const lines = f.content.split(/\r?\n/);
    const matches: SearchMatchLine[] = [];
    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      let start = -1;
      let end = -1;
      if (re) {
        const m = re.exec(rawLine);
        if (m && m[0].length > 0) {
          start = m.index;
          end = m.index + m[0].length;
        }
      } else {
        const hay = caseSensitive ? rawLine : rawLine.toLowerCase();
        const idx = hay.indexOf(needle);
        if (idx !== -1) {
          start = idx;
          end = idx + needle.length;
        }
      }

      if (start !== -1) {
        totalMatches++;
        if (matches.length < maxMatchesPerFile) {
          // Trim leading indentation while keeping match offsets accurate
          const trimmedStart = rawLine.length - rawLine.trimStart().length;
          const display = rawLine.slice(trimmedStart);
          const adjStart = Math.max(0, start - trimmedStart);
          const adjEnd = Math.max(adjStart, end - trimmedStart);
          matches.push({
            line: i + 1,
            text: display.length > 160 ? `${display.slice(0, 160)}…` : display,
            matchStart: adjStart,
            matchEnd: Math.min(adjEnd, 160),
          });
        }
      }
    }

    if (matches.length > 0) {
      results.push({ path: f.path, matches });
      if (results.length >= maxFiles) break;
    }
  }

  return { results, totalMatches };
}

export interface SymbolSearchHit {
  def: SymbolDef;
  index: number;
  score: number;
}

export function searchSymbols(symbols: readonly SymbolDef[], query: string, limit = 60): SymbolSearchHit[] {
  const q = query.trim();
  if (!q) {
    // Prioritize types/classes when query is empty
    const out: SymbolSearchHit[] = [];
    for (let i = 0; i < symbols.length && out.length < limit; i++) {
      const s = symbols[i];
      if (s.kind === 'class' || s.kind === 'interface' || s.kind === 'struct' || s.kind === 'trait') {
        out.push({ def: s, index: i, score: 1 });
      }
    }
    return out;
  }

  const hits: SymbolSearchHit[] = [];
  for (let i = 0; i < symbols.length; i++) {
    const def = symbols[i];
    const nameScore = fuzzyScore(q, def.name);
    const qualifiedScore = def.container ? fuzzyScore(q, `${def.container}.${def.name}`) * 0.9 : -1;
    const best = Math.max(nameScore, qualifiedScore);
    if (best > 0) {
      // Slight boost for primary type definitions over methods
      const kindBoost = def.kind === 'class' || def.kind === 'interface' || def.kind === 'struct' || def.kind === 'trait' ? 20 : 0;
      hits.push({ def, index: i, score: best + kindBoost });
    }
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, limit);
}

export interface ReferenceHit {
  file: string;
  line: number;
  col: number;
  lineText: string;
}

/**
 * Scans all loaded files in a project to find every reference pointing to `defIndex`.
 */
export function findReferencesInFiles(
  files: readonly Pick<StoredFile, 'path' | 'content' | 'links'>[],
  defIndex: number,
  limit = 120,
): ReferenceHit[] {
  const hits: ReferenceHit[] = [];
  for (const f of files) {
    let lines: string[] | null = null;
    for (const [line, col, _len, target] of f.links) {
      const matches = target === defIndex || (Array.isArray(target) && target.includes(defIndex));
      if (!matches) continue;
      if (!lines) lines = f.content.split(/\r?\n/);
      const raw = (lines[line - 1] ?? '').trim();
      hits.push({
        file: f.path,
        line,
        col,
        lineText: raw.length > 140 ? `${raw.slice(0, 140)}…` : raw,
      });
      if (hits.length >= limit) return hits;
    }
  }
  return hits;
}
