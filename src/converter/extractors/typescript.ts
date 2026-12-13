import { lineSignature, type Token } from '../lexer.ts';
import type { FileImport, SymbolDef } from '../types.ts';

const SKIP_METHODS = new Set([
  'constructor', 'if', 'else', 'for', 'while', 'do', 'switch', 'catch', 'return',
  'super', 'this', 'new', 'typeof', 'delete', 'void', 'await', 'throw', 'case',
]);

function stripQuotes(s: string): { value: string; offset: number } {
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")) || (s.startsWith('`') && s.endsWith('`'))) {
    return { value: s.slice(1, -1), offset: 1 };
  }
  return { value: s, offset: 0 };
}

export function extractTypeScript(
  file: string,
  tokens: Token[],
  lines: string[],
): { symbols: SymbolDef[]; imports: FileImport[] } {
  const symbols: SymbolDef[] = [];
  const imports: FileImport[] = [];
  const toks = tokens.filter((t) => t.kind !== 'newline');

  let braceDepth = 0;
  const containers: { name: string; depth: number; kind: 'class' | 'interface' }[] = [];
  const currentContainer = () => containers[containers.length - 1];

  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];

    if (t.kind === 'punct' && t.text === '{') {
      braceDepth++;
      continue;
    }
    if (t.kind === 'punct' && t.text === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      while (containers.length > 0 && braceDepth < containers[containers.length - 1].depth) {
        containers.pop();
      }
      continue;
    }

    if (t.kind !== 'ident') continue;

    // import ... from 'specifier' OR import 'specifier'
    if (t.text === 'import' && toks[i + 1]?.text !== '(' && toks[i + 1]?.text !== '.') {
      let j = i + 1;
      if (toks[j]?.text === 'type') j++;

      // Side-effect import: import './foo'
      if (toks[j]?.kind === 'string') {
        const q = stripQuotes(toks[j].text);
        imports.push({
          specifier: q.value,
          span: { line: toks[j].line, col: toks[j].col + q.offset, length: q.value.length },
        });
        i = j;
        continue;
      }

      const importedNames: { local: string; imported: string }[] = [];
      let isNamespace = false;

      // Default import or * as ns or { ... }
      while (j < toks.length && toks[j].text !== 'from' && toks[j].text !== ';') {
        if (toks[j].text === '*' && toks[j + 1]?.text === 'as' && toks[j + 2]?.kind === 'ident') {
          isNamespace = true;
          importedNames.push({ local: toks[j + 2].text, imported: '*' });
          j += 3;
          continue;
        }
        if (toks[j].text === '{') {
          j++;
          while (j < toks.length && toks[j].text !== '}') {
            if (toks[j].text === 'type') j++;
            if (toks[j]?.kind === 'ident') {
              const orig = toks[j].text;
              if (toks[j + 1]?.text === 'as' && toks[j + 2]?.kind === 'ident') {
                importedNames.push({ local: toks[j + 2].text, imported: orig });
                j += 3;
              } else {
                importedNames.push({ local: orig, imported: orig });
                j++;
              }
            } else {
              j++;
            }
          }
          if (toks[j]?.text === '}') j++;
          continue;
        }
        if (toks[j].kind === 'ident' && toks[j].text !== 'as') {
          importedNames.push({ local: toks[j].text, imported: 'default' });
        }
        j++;
      }

      if (toks[j]?.text === 'from' && toks[j + 1]?.kind === 'string') {
        const strTok = toks[j + 1];
        const q = stripQuotes(strTok.text);
        imports.push({
          specifier: q.value,
          importedNames: importedNames.length ? importedNames : undefined,
          isNamespace,
          span: { line: strTok.line, col: strTok.col + q.offset, length: q.value.length },
        });
        i = j + 1;
      }
      continue;
    }

    // Re-export: export { ... } from '...' or export * from '...'
    if (t.text === 'export' && (toks[i + 1]?.text === '*' || toks[i + 1]?.text === '{' || (toks[i + 1]?.text === 'type' && (toks[i + 2]?.text === '*' || toks[i + 2]?.text === '{')))) {
      let j = i + 1;
      while (j < toks.length && toks[j].text !== 'from' && toks[j].text !== ';' && j - i < 80) j++;
      if (toks[j]?.text === 'from' && toks[j + 1]?.kind === 'string') {
        const strTok = toks[j + 1];
        const q = stripQuotes(strTok.text);
        imports.push({
          specifier: q.value,
          span: { line: strTok.line, col: strTok.col + q.offset, length: q.value.length },
        });
        i = j + 1;
      }
      continue;
    }

    // require('...')
    if (t.text === 'require' && toks[i + 1]?.text === '(' && toks[i + 2]?.kind === 'string') {
      const strTok = toks[i + 2];
      const q = stripQuotes(strTok.text);
      imports.push({
        specifier: q.value,
        span: { line: strTok.line, col: strTok.col + q.offset, length: q.value.length },
      });
      i += 2;
      continue;
    }

    // class / interface / enum / type / function
    if (t.text === 'class' && toks[i + 1]?.kind === 'ident') {
      const nameTok = toks[i + 1];
      symbols.push({
        name: nameTok.text,
        kind: 'class',
        file,
        line: nameTok.line,
        col: nameTok.col,
        signature: lineSignature(lines, nameTok.line),
      });
      let k = i + 2;
      while (k < toks.length && toks[k].text !== '{' && toks[k].text !== ';') k++;
      if (toks[k]?.text === '{') {
        braceDepth++;
        containers.push({ name: nameTok.text, depth: braceDepth, kind: 'class' });
        i = k;
      }
      continue;
    }

    if (t.text === 'interface' && toks[i + 1]?.kind === 'ident') {
      const nameTok = toks[i + 1];
      symbols.push({
        name: nameTok.text,
        kind: 'interface',
        file,
        line: nameTok.line,
        col: nameTok.col,
        signature: lineSignature(lines, nameTok.line),
      });
      let k = i + 2;
      while (k < toks.length && toks[k].text !== '{' && toks[k].text !== ';') k++;
      if (toks[k]?.text === '{') {
        braceDepth++;
        containers.push({ name: nameTok.text, depth: braceDepth, kind: 'interface' });
        i = k;
      }
      continue;
    }

    if (t.text === 'type' && toks[i + 1]?.kind === 'ident') {
      // Ensure it's `type Foo = ...` or `type Foo<T> = ...` (not `import type ...`)
      let k = i + 2;
      if (toks[k]?.text === '<') {
        let angle = 1;
        k++;
        while (k < toks.length && angle > 0) {
          if (toks[k].text === '<') angle++;
          else if (toks[k].text === '>') angle--;
          k++;
        }
      }
      if (toks[k]?.text === '=') {
        const nameTok = toks[i + 1];
        symbols.push({
          name: nameTok.text,
          kind: 'type',
          file,
          line: nameTok.line,
          col: nameTok.col,
          signature: lineSignature(lines, nameTok.line),
        });
      }
      continue;
    }

    if (t.text === 'enum' && toks[i + 1]?.kind === 'ident') {
      const nameTok = toks[i + 1];
      symbols.push({
        name: nameTok.text,
        kind: 'enum',
        file,
        line: nameTok.line,
        col: nameTok.col,
        signature: lineSignature(lines, nameTok.line),
      });
      continue;
    }

    if (t.text === 'function') {
      let nameIdx = i + 1;
      if (toks[nameIdx]?.text === '*') nameIdx++;
      if (toks[nameIdx]?.kind === 'ident') {
        const nameTok = toks[nameIdx];
        symbols.push({
          name: nameTok.text,
          kind: 'function',
          file,
          line: nameTok.line,
          col: nameTok.col,
          signature: lineSignature(lines, nameTok.line),
        });
      }
      continue;
    }

    // Top-level arrow/function consts: `export const Foo = (...) =>` or `const bar = async (...) =>`
    if (braceDepth === 0 && (t.text === 'const' || t.text === 'let') && toks[i + 1]?.kind === 'ident') {
      const nameTok = toks[i + 1];
      let k = i + 2;
      // Optional type annotation `: Type`
      if (toks[k]?.text === ':') {
        let depth = 0;
        k++;
        while (k < toks.length && !(depth === 0 && toks[k].text === '=')) {
          if (toks[k].text === '(' || toks[k].text === '{' || toks[k].text === '<' || toks[k].text === '[') depth++;
          else if (toks[k].text === ')' || toks[k].text === '}' || toks[k].text === '>' || toks[k].text === ']') depth--;
          if (toks[k].text === ';' && depth === 0) break;
          k++;
        }
      }
      if (toks[k]?.text === '=') {
        // Scan up to 24 tokens for `=>` or `function` or `memo(` / `forwardRef(`
        let isFn = false;
        let scan = k + 1;
        let depth = 0;
        while (scan < toks.length && scan - k < 35) {
          const st = toks[scan].text;
          if (st === ';' && depth === 0) break;
          if (st === '(' || st === '<') depth++;
          else if (st === ')' || st === '>') depth = Math.max(0, depth - 1);
          if (depth === 0 && (st === '=>' || st === 'function')) {
            isFn = true;
            break;
          }
          scan++;
        }
        if (isFn) {
          symbols.push({
            name: nameTok.text,
            kind: 'function',
            file,
            line: nameTok.line,
            col: nameTok.col,
            signature: lineSignature(lines, nameTok.line),
          });
        }
      }
      continue;
    }

    // Methods inside class / interface body
    const container = currentContainer();
    if (container && braceDepth === container.depth && !SKIP_METHODS.has(t.text)) {
      // Must be preceded by `{`, `;`, `}`, or a modifier (public/private/protected/static/async/readonly/override/abstract/get/set) or line start
      const prev = toks[i - 1];
      const okPrev =
        !prev ||
        prev.text === '{' ||
        prev.text === ';' ||
        prev.text === '}' ||
        prev.line < t.line ||
        ['public', 'private', 'protected', 'static', 'async', 'readonly', 'override', 'abstract', 'get', 'set', '*'].includes(prev.text);

      if (okPrev) {
        let openParenIdx = -1;
        if (toks[i + 1]?.text === '(') openParenIdx = i + 1;
        else if (toks[i + 1]?.text === '?' && toks[i + 2]?.text === '(') openParenIdx = i + 2;
        else if (toks[i + 1]?.text === '<') {
          let g = i + 2;
          let angle = 1;
          while (g < toks.length && angle > 0 && g - i < 25) {
            if (toks[g].text === '<') angle++;
            else if (toks[g].text === '>') angle--;
            g++;
          }
          if (angle === 0 && toks[g]?.text === '(') openParenIdx = g;
        }
        if (openParenIdx > 0) {
          symbols.push({
            name: t.text,
            kind: 'method',
            file,
            line: t.line,
            col: t.col,
            container: container.name,
            signature: lineSignature(lines, t.line),
          });
        }
      }
    }
  }

  return { symbols, imports };
}
