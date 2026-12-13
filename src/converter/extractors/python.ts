import { lineSignature, type Token } from '../lexer.ts';
import type { FileImport, SymbolDef } from '../types.ts';

const SKIP_DUNDER = new Set([
  '__init__', '__new__', '__del__', '__repr__', '__str__', '__bytes__', '__format__',
  '__lt__', '__le__', '__eq__', '__ne__', '__gt__', '__ge__', '__hash__', '__bool__',
  '__len__', '__getitem__', '__setitem__', '__delitem__', '__iter__', '__next__', '__contains__',
  '__enter__', '__exit__', '__call__',
]);

export function extractPython(
  file: string,
  tokens: Token[],
  lines: string[],
): { symbols: SymbolDef[]; imports: FileImport[] } {
  const symbols: SymbolDef[] = [];
  const imports: FileImport[] = [];

  // Group tokens by logical line (keeping newline splits)
  const lineToks: Token[][] = [];
  let cur: Token[] = [];
  for (const tok of tokens) {
    if (tok.kind === 'newline') {
      if (cur.length) lineToks.push(cur);
      cur = [];
    } else {
      cur.push(tok);
    }
  }
  if (cur.length) lineToks.push(cur);

  // Indentation scope stack: { indent: number, name: string, isClass: boolean }
  const scopes: { indent: number; name: string; isClass: boolean }[] = [];

  for (let li = 0; li < lineToks.length; li++) {
    const row = lineToks[li];
    const first = row[0];
    if (!first) continue;
    const indent = first.col;

    // Pop scopes with indent >= current line's indent (ignore decorators @...)
    if (first.text !== '@') {
      while (scopes.length > 0 && scopes[scopes.length - 1].indent >= indent) {
        scopes.pop();
      }
    }

    // class Foo(...):
    if (first.kind === 'ident' && first.text === 'class' && row[1]?.kind === 'ident') {
      const nameTok = row[1];
      const enclosingClass = [...scopes].reverse().find((s) => s.isClass)?.name;
      symbols.push({
        name: nameTok.text,
        kind: 'class',
        file,
        line: nameTok.line,
        col: nameTok.col,
        container: enclosingClass,
        signature: lineSignature(lines, nameTok.line),
      });
      scopes.push({ indent, name: nameTok.text, isClass: true });
      continue;
    }

    // def foo(...) / async def foo(...)
    const isAsyncDef = first.text === 'async' && row[1]?.text === 'def' && row[2]?.kind === 'ident';
    const isDef = first.text === 'def' && row[1]?.kind === 'ident';
    if (isDef || isAsyncDef) {
      const nameTok = isAsyncDef ? row[2] : row[1];
      const enclosingClass = [...scopes].reverse().find((s) => s.isClass)?.name;
      if (!SKIP_DUNDER.has(nameTok.text)) {
        symbols.push({
          name: nameTok.text,
          kind: enclosingClass ? 'method' : 'function',
          file,
          line: nameTok.line,
          col: nameTok.col,
          container: enclosingClass,
          signature: lineSignature(lines, nameTok.line),
        });
      }
      scopes.push({ indent, name: nameTok.text, isClass: false });
      continue;
    }

    // import pkg.mod [as alias], ...
    if (first.text === 'import') {
      let j = 1;
      while (j < row.length) {
        if (row[j].kind === 'ident') {
          const startTok = row[j];
          let mod = row[j].text;
          let endCol = row[j].col + row[j].text.length;
          j++;
          while (j + 1 < row.length && row[j].text === '.' && row[j + 1].kind === 'ident') {
            mod += '.' + row[j + 1].text;
            endCol = row[j + 1].col + row[j + 1].text.length;
            j += 2;
          }
          let alias = mod.split('.').pop() ?? mod;
          if (row[j]?.text === 'as' && row[j + 1]?.kind === 'ident') {
            alias = row[j + 1].text;
            j += 2;
          }
          imports.push({
            specifier: mod,
            importedNames: [{ local: alias, imported: mod.split('.').pop() ?? mod }],
            span: { line: startTok.line, col: startTok.col, length: endCol - startTok.col },
          });
        } else {
          j++;
        }
      }
      continue;
    }

    // from .pkg.mod import A, B as C (handles multi-line parenthesized imports)
    if (first.text === 'from') {
      let j = 1;
      const startTok = row[j];
      let spec = '';
      let endCol = startTok?.col ?? 0;
      while (j < row.length && row[j].text !== 'import') {
        spec += row[j].text;
        endCol = row[j].col + row[j].text.length;
        j++;
      }
      if (row[j]?.text === 'import') {
        j++;
        // Gather remaining tokens across lines if parenthesized `from x import (\n ... \n)`
        const importTokens: Token[] = row.slice(j);
        if (importTokens[0]?.text === '(' && !importTokens.some((x) => x.text === ')')) {
          while (li + 1 < lineToks.length) {
            li++;
            importTokens.push(...lineToks[li]);
            if (lineToks[li].some((x) => x.text === ')')) break;
          }
        }
        const importedNames: { local: string; imported: string }[] = [];
        let isNamespace = false;
        for (let k = 0; k < importTokens.length; k++) {
          const tk = importTokens[k];
          if (tk.text === '*') {
            isNamespace = true;
          } else if (tk.kind === 'ident') {
            if (importTokens[k + 1]?.text === 'as' && importTokens[k + 2]?.kind === 'ident') {
              importedNames.push({ local: importTokens[k + 2].text, imported: tk.text });
              k += 2;
            } else {
              importedNames.push({ local: tk.text, imported: tk.text });
            }
          }
        }
        imports.push({
          specifier: spec,
          importedNames: importedNames.length ? importedNames : undefined,
          isNamespace,
          span: startTok ? { line: startTok.line, col: startTok.col, length: Math.max(1, endCol - startTok.col) } : undefined,
        });
      }
    }
  }

  return { symbols, imports };
}
