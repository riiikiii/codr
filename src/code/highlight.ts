import hljs from 'highlight.js/lib/common';
import type { CodeLinkTuple, SymbolDef } from '../converter/types.ts';

export interface HighlightToken {
  text: string;
  cls?: string;
  /** If clickable usage or import link */
  linkTarget?: number | number[] | string;
  /** If this span is itself a symbol definition (clickable for Find References) */
  defIdx?: number;
}

export interface HighlightedLine {
  lineNumber: number;
  tokens: HighlightToken[];
}

function decodeHtmlEntities(s: string): string {
  if (!s.includes('&')) return s;
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

/**
 * Parses highlight.js HTML output into per-line `{ text, cls }` token arrays.
 * Preserves multi-line spans (such as block comments and template strings) cleanly across line boundaries.
 */
export function splitHljsHtmlToLines(html: string): HighlightToken[][] {
  const lines: HighlightToken[][] = [[]];
  const classStack: string[] = [];
  const tagRe = /<\/?span(?:\s+class="([^"]*)")?>/g;

  const pushText = (raw: string) => {
    if (!raw) return;
    const decoded = decodeHtmlEntities(raw);
    const cls = classStack.length ? classStack.join(' ') : undefined;
    const parts = decoded.split('\n');
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) lines.push([]);
      if (parts[i].length > 0) {
        lines[lines.length - 1].push(cls ? { text: parts[i], cls } : { text: parts[i] });
      }
    }
  };

  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(html)) !== null) {
    if (match.index > lastIdx) {
      pushText(html.slice(lastIdx, match.index));
    }
    if (match[0].startsWith('</')) {
      classStack.pop();
    } else {
      classStack.push(match[1] ?? '');
    }
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < html.length) {
    pushText(html.slice(lastIdx));
  }

  return lines;
}

interface LineAnnotation {
  start: number;
  end: number;
  linkTarget?: number | number[] | string;
  defIdx?: number;
}

function overlayAnnotationsOnLine(tokens: HighlightToken[], annotations: LineAnnotation[]): HighlightToken[] {
  if (!annotations.length || !tokens.length) return tokens;

  const sorted = [...annotations].sort((a, b) => a.start - b.start);
  const out: HighlightToken[] = [];
  let pos = 0;
  let ai = 0;

  for (const tok of tokens) {
    const tokStart = pos;
    const tokEnd = pos + tok.text.length;
    let cursor = tokStart;

    while (ai < sorted.length && sorted[ai].end <= tokStart) ai++;

    let k = ai;
    while (k < sorted.length && sorted[k].start < tokEnd) {
      const ann = sorted[k];
      // Emit plain prefix before annotation
      if (ann.start > cursor) {
        const seg = tok.text.slice(cursor - tokStart, ann.start - tokStart);
        if (seg) out.push(tok.cls ? { text: seg, cls: tok.cls } : { text: seg });
        cursor = ann.start;
      }
      // Emit overlapping annotated slice
      const sliceEnd = Math.min(tokEnd, ann.end);
      if (sliceEnd > cursor) {
        const seg = tok.text.slice(cursor - tokStart, sliceEnd - tokStart);
        if (seg) {
          out.push({
            text: seg,
            ...(tok.cls ? { cls: tok.cls } : {}),
            ...(ann.linkTarget !== undefined ? { linkTarget: ann.linkTarget } : {}),
            ...(ann.defIdx !== undefined ? { defIdx: ann.defIdx } : {}),
          });
        }
        cursor = sliceEnd;
      }
      if (ann.end <= tokEnd) k++;
      else break;
    }

    // Emit remaining tail of token
    if (cursor < tokEnd) {
      const seg = tok.text.slice(cursor - tokStart);
      if (seg) out.push(tok.cls ? { text: seg, cls: tok.cls } : { text: seg });
    }

    pos = tokEnd;
  }

  return out;
}

/**
 * Syntax-highlights a code file with highlight.js and overlays clickable symbol links
 * and clickable symbol definitions (for Find References) at exact line/column offsets.
 */
export function highlightCodeWithLinks(
  content: string,
  lang: string,
  links: readonly CodeLinkTuple[],
  fileDefs: readonly { def: SymbolDef; index: number }[] = [],
): HighlightedLine[] {
  const normalized = content.replace(/\r\n?/g, '\n');

  let rawLines: HighlightToken[][];
  if (lang && lang !== 'plaintext' && hljs.getLanguage(lang)) {
    try {
      const html = hljs.highlight(normalized, { language: lang, ignoreIllegals: true }).value;
      rawLines = splitHljsHtmlToLines(html);
    } catch {
      rawLines = normalized.split('\n').map((t) => (t ? [{ text: t }] : []));
    }
  } else {
    rawLines = normalized.split('\n').map((t) => (t ? [{ text: t }] : []));
  }

  // Group annotations by 1-based line number
  const byLine = new Map<number, LineAnnotation[]>();
  const addAnn = (line: number, ann: LineAnnotation) => {
    const arr = byLine.get(line);
    if (arr) arr.push(ann);
    else byLine.set(line, [ann]);
  };

  for (const [line, col, length, target] of links) {
    addAnn(line, { start: col, end: col + length, linkTarget: target });
  }
  for (const { def, index } of fileDefs) {
    // Only attach defIdx if not already covered by a link on the exact same span
    const existing = byLine.get(def.line);
    const overlaps = existing?.some((a) => def.col < a.end && def.col + def.name.length > a.start);
    if (!overlaps) {
      addAnn(def.line, { start: def.col, end: def.col + def.name.length, defIdx: index });
    }
  }

  return rawLines.map((toks, i) => {
    const lineNumber = i + 1;
    const anns = byLine.get(lineNumber);
    return {
      lineNumber,
      tokens: anns ? overlayAnnotationsOnLine(toks, anns) : toks,
    };
  });
}
