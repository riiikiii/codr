import type { ExtractorFamily } from './types.ts';

export type TokenKind = 'ident' | 'string' | 'number' | 'punct' | 'newline';

export interface Token {
  kind: TokenKind;
  text: string;
  line: number; // 1-based
  col: number; // 0-based
}

const isIdentStart = (ch: number) =>
  (ch >= 65 && ch <= 90) || // A-Z
  (ch >= 97 && ch <= 122) || // a-z
  ch === 95 || // _
  ch === 36; // $

const isIdentPart = (ch: number) => isIdentStart(ch) || (ch >= 48 && ch <= 57);
const isDigit = (ch: number) => ch >= 48 && ch <= 57;

/**
 * Fast, language-aware tokenizer that strips comments and handles string/raw-string/char
 * literals accurately across C#, TypeScript/JS, Java, Python, Rust, and Go.
 */
export function tokenize(source: string, family: ExtractorFamily): Token[] {
  const tokens: Token[] = [];
  const len = source.length;
  let i = 0;
  let line = 1;
  let col = 0;

  // For TS/JS template literal interpolation `${ ... }`
  const templateBraceStack: number[] = [];

  const isPython = family === 'python';
  const isRust = family === 'rust';
  const isCSharp = family === 'csharp';
  const isGo = family === 'go';
  const isTS = family === 'typescript';
  const isJava = family === 'java';

  const advance = () => {
    const c = source[i++];
    if (c === '\n') {
      line++;
      col = 0;
    } else {
      col++;
    }
    return c;
  };

  const skipLineComment = () => {
    while (i < len && source[i] !== '\n') advance();
  };

  const skipBlockComment = (nested: boolean) => {
    // Assumes opening /* already consumed
    let depth = 1;
    while (i < len && depth > 0) {
      if (nested && source[i] === '/' && source[i + 1] === '*') {
        advance();
        advance();
        depth++;
      } else if (source[i] === '*' && source[i + 1] === '/') {
        advance();
        advance();
        depth--;
      } else {
        advance();
      }
    }
  };

  const readQuotedString = (quote: string, startLine: number, startCol: number, allowEscapes: boolean) => {
    const startIdx = i - 1;
    while (i < len) {
      const c = source[i];
      if (allowEscapes && c === '\\') {
        advance();
        if (i < len) advance();
        continue;
      }
      if (c === quote) {
        advance();
        break;
      }
      if (c === '\n' && !isCSharp) {
        // Unterminated single-line string
        break;
      }
      advance();
    }
    tokens.push({ kind: 'string', text: source.slice(startIdx, i), line: startLine, col: startCol });
  };

  const readTripleString = (quote: string, startLine: number, startCol: number, allowEscapes: boolean) => {
    const startIdx = i - 3;
    while (i < len) {
      if (allowEscapes && source[i] === '\\') {
        advance();
        if (i < len) advance();
        continue;
      }
      if (source[i] === quote && source[i + 1] === quote && source[i + 2] === quote) {
        advance();
        advance();
        advance();
        break;
      }
      advance();
    }
    tokens.push({ kind: 'string', text: source.slice(startIdx, i), line: startLine, col: startCol });
  };

  const readTemplateChunk = (startLine: number, startCol: number, startIdx: number) => {
    while (i < len) {
      const c = source[i];
      if (c === '\\') {
        advance();
        if (i < len) advance();
        continue;
      }
      if (c === '`') {
        advance();
        tokens.push({ kind: 'string', text: source.slice(startIdx, i), line: startLine, col: startCol });
        return;
      }
      if (c === '$' && source[i + 1] === '{') {
        advance();
        advance();
        tokens.push({ kind: 'string', text: source.slice(startIdx, i), line: startLine, col: startCol });
        templateBraceStack.push(0);
        return;
      }
      advance();
    }
    tokens.push({ kind: 'string', text: source.slice(startIdx, i), line: startLine, col: startCol });
  };

  while (i < len) {
    const c = source[i];

    // Newline (important for Python indentation & line-oriented statements)
    if (c === '\n') {
      tokens.push({ kind: 'newline', text: '\n', line, col });
      advance();
      continue;
    }
    if (c === '\r' || c === ' ' || c === '\t') {
      advance();
      continue;
    }

    // Comments
    if (isPython && c === '#') {
      skipLineComment();
      continue;
    }
    if (!isPython && c === '/' && source[i + 1] === '/') {
      skipLineComment();
      continue;
    }
    if (!isPython && c === '/' && source[i + 1] === '*') {
      advance();
      advance();
      skipBlockComment(isRust);
      continue;
    }

    // C# verbatim / interpolated verbatim strings: @"...", $@"...", @$"..."
    if (isCSharp) {
      if (
        (c === '@' && source[i + 1] === '"') ||
        (c === '$' && source[i + 1] === '@' && source[i + 2] === '"') ||
        (c === '@' && source[i + 1] === '$' && source[i + 2] === '"')
      ) {
        const startLine = line;
        const startCol = col;
        const startIdx = i;
        while (source[i] !== '"') advance();
        advance(); // opening "
        while (i < len) {
          if (source[i] === '"') {
            advance();
            if (source[i] === '"') {
              advance(); // escaped ""
              continue;
            }
            break;
          }
          advance();
        }
        tokens.push({ kind: 'string', text: source.slice(startIdx, i), line: startLine, col: startCol });
        continue;
      }
      // C# raw string literals """..."""
      if (c === '"' && source[i + 1] === '"' && source[i + 2] === '"') {
        const startLine = line;
        const startCol = col;
        advance();
        advance();
        advance();
        readTripleString('"', startLine, startCol, false);
        continue;
      }
    }

    // Java text blocks """..."""
    if (isJava && c === '"' && source[i + 1] === '"' && source[i + 2] === '"') {
      const startLine = line;
      const startCol = col;
      advance();
      advance();
      advance();
      readTripleString('"', startLine, startCol, true);
      continue;
    }

    // Python triple-quoted strings (with optional r/b/f/u prefix)
    if (isPython) {
      const prefLen =
        (c === 'r' || c === 'R' || c === 'b' || c === 'B' || c === 'f' || c === 'F' || c === 'u' || c === 'U')
          ? ((source[i + 1] === 'r' || source[i + 1] === 'R' || source[i + 1] === 'b' || source[i + 1] === 'B' || source[i + 1] === 'f' || source[i + 1] === 'F') ? 2 : 1)
          : 0;
      const q = source[i + prefLen];
      if (prefLen > 0 && (q === '"' || q === "'")) {
        const startLine = line;
        const startCol = col;
        const isRaw = source.slice(i, i + prefLen).toLowerCase().includes('r');
        for (let k = 0; k < prefLen; k++) advance();
        if (source[i] === q && source[i + 1] === q && source[i + 2] === q) {
          advance();
          advance();
          advance();
          readTripleString(q, startLine, startCol, !isRaw);
        } else {
          advance();
          readQuotedString(q, startLine, startCol, !isRaw);
        }
        continue;
      }
      if ((c === '"' || c === "'") && source[i + 1] === c && source[i + 2] === c) {
        const startLine = line;
        const startCol = col;
        advance();
        advance();
        advance();
        readTripleString(c, startLine, startCol, true);
        continue;
      }
    }

    // Rust raw strings: r"...", r#"..."#, br#"..."#
    if (isRust && (c === 'r' || (c === 'b' && source[i + 1] === 'r'))) {
      let probe = c === 'b' ? i + 2 : i + 1;
      let hashes = 0;
      while (source[probe] === '#') {
        hashes++;
        probe++;
      }
      if (source[probe] === '"') {
        const startLine = line;
        const startCol = col;
        const startIdx = i;
        while (i <= probe) advance(); // consume prefix, hashes, and opening "
        while (i < len) {
          if (source[i] === '"') {
            advance();
            let matched = 0;
            while (matched < hashes && source[i] === '#') {
              advance();
              matched++;
            }
            if (matched === hashes) break;
          } else {
            advance();
          }
        }
        tokens.push({ kind: 'string', text: source.slice(startIdx, i), line: startLine, col: startCol });
        continue;
      }
    }

    // Double-quoted strings
    if (c === '"') {
      const startLine = line;
      const startCol = col;
      advance();
      readQuotedString('"', startLine, startCol, true);
      continue;
    }

    // Single-quoted strings / char literals (careful with Rust lifetimes!)
    if (c === "'") {
      if (isRust) {
        // Rust char literal: 'a' or '\n' or '\x7f' or '\u{...}'; otherwise lifetime like 'a / 'static
        const isCharLiteral =
          (source[i + 1] === '\\' && source.indexOf("'", i + 2) > i + 1 && source.indexOf("'", i + 2) < i + 12 && !source.slice(i + 1, source.indexOf("'", i + 2)).includes('\n')) ||
          (source[i + 1] !== "'" && source[i + 1] !== '\n' && source[i + 2] === "'");
        if (!isCharLiteral) {
          tokens.push({ kind: 'punct', text: "'", line, col });
          advance();
          continue;
        }
      }
      const startLine = line;
      const startCol = col;
      advance();
      readQuotedString("'", startLine, startCol, true);
      continue;
    }

    // Backticks: Go raw string or TS/JS template literal
    if (c === '`') {
      const startLine = line;
      const startCol = col;
      const startIdx = i;
      advance();
      if (isGo) {
        while (i < len && source[i] !== '`') advance();
        if (i < len) advance();
        tokens.push({ kind: 'string', text: source.slice(startIdx, i), line: startLine, col: startCol });
      } else if (isTS) {
        readTemplateChunk(startLine, startCol, startIdx);
      } else {
        tokens.push({ kind: 'punct', text: '`', line: startLine, col: startCol });
      }
      continue;
    }

    // Track braces inside TS/JS template literal `${ ... }`
    if (isTS && templateBraceStack.length > 0) {
      if (c === '{') {
        templateBraceStack[templateBraceStack.length - 1]++;
      } else if (c === '}') {
        const top = templateBraceStack[templateBraceStack.length - 1];
        if (top === 0) {
          templateBraceStack.pop();
          const startLine = line;
          const startCol = col;
          const startIdx = i;
          advance();
          readTemplateChunk(startLine, startCol, startIdx);
          continue;
        } else {
          templateBraceStack[templateBraceStack.length - 1]--;
        }
      }
    }

    // Numbers
    const code = c.charCodeAt(0);
    if (isDigit(code)) {
      const startLine = line;
      const startCol = col;
      const startIdx = i;
      while (i < len && (isIdentPart(source.charCodeAt(i)) || source[i] === '.')) advance();
      tokens.push({ kind: 'number', text: source.slice(startIdx, i), line: startLine, col: startCol });
      continue;
    }

    // Identifiers
    if (isIdentStart(code)) {
      const startLine = line;
      const startCol = col;
      const startIdx = i;
      while (i < len && isIdentPart(source.charCodeAt(i))) advance();
      tokens.push({ kind: 'ident', text: source.slice(startIdx, i), line: startLine, col: startCol });
      continue;
    }

    // Multi-char punctuation helpful for extractors (::, =>, ->, ?., ...)
    const two = source.slice(i, i + 2);
    if (two === '::' || two === '=>' || two === '->' || two === '?.') {
      tokens.push({ kind: 'punct', text: two, line, col });
      advance();
      advance();
      continue;
    }

    tokens.push({ kind: 'punct', text: c, line, col });
    advance();
  }

  return tokens;
}

/** Convenience: extract trimmed single-line signature preview from source lines. */
export function lineSignature(lines: string[], lineNumber: number, maxLen = 96): string {
  const raw = (lines[lineNumber - 1] ?? '').trim().replace(/\s+/g, ' ');
  return raw.length > maxLen ? `${raw.slice(0, maxLen - 1)}…` : raw;
}
