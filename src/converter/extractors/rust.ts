import { lineSignature, type Token } from '../lexer.ts';
import type { FileImport, SymbolDef, SymbolKind } from '../types.ts';

export function extractRust(
  file: string,
  tokens: Token[],
  lines: string[],
): { symbols: SymbolDef[]; imports: FileImport[] } {
  const symbols: SymbolDef[] = [];
  const imports: FileImport[] = [];
  const toks = tokens.filter((t) => t.kind !== 'newline');

  let braceDepth = 0;
  const containers: { name: string; depth: number }[] = [];
  const currentContainer = () => containers[containers.length - 1];

  const skipGenerics = (idx: number): number => {
    if (toks[idx]?.text !== '<') return idx;
    let angle = 1;
    let k = idx + 1;
    while (k < toks.length && angle > 0) {
      if (toks[k].text === '<') angle++;
      else if (toks[k].text === '>') angle--;
      k++;
    }
    return k;
  };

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

    // mod foo; (external module file) or mod foo { ... }
    if (t.text === 'mod' && toks[i + 1]?.kind === 'ident') {
      const nameTok = toks[i + 1];
      if (toks[i + 2]?.text === ';') {
        imports.push({
          specifier: `mod:${nameTok.text}`,
          importedNames: [{ local: nameTok.text, imported: nameTok.text }],
          span: { line: nameTok.line, col: nameTok.col, length: nameTok.text.length },
        });
      } else {
        symbols.push({
          name: nameTok.text,
          kind: 'module',
          file,
          line: nameTok.line,
          col: nameTok.col,
          signature: lineSignature(lines, nameTok.line),
        });
      }
      i++;
      continue;
    }

    // use crate::foo::Bar; / use crate::foo::{A, B as C}; / use super::Baz;
    if (t.text === 'use') {
      let j = i + 1;
      const startTok = toks[j];
      const prefixParts: string[] = [];
      let endCol = startTok?.col ?? 0;

      while (j < toks.length && toks[j].text !== ';' && toks[j].text !== '{') {
        if (toks[j].kind === 'ident') {
          prefixParts.push(toks[j].text);
          endCol = toks[j].col + toks[j].text.length;
        }
        j++;
      }

      if (toks[j]?.text === '{') {
        const prefix = prefixParts.join('::');
        const importedNames: { local: string; imported: string }[] = [];
        j++;
        while (j < toks.length && toks[j].text !== '}') {
          if (toks[j].kind === 'ident') {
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
        imports.push({
          specifier: prefix,
          importedNames: importedNames.length ? importedNames : undefined,
          span: startTok ? { line: startTok.line, col: startTok.col, length: Math.max(1, endCol - startTok.col) } : undefined,
        });
      } else if (prefixParts.length > 0) {
        const full = prefixParts.join('::');
        const last = prefixParts[prefixParts.length - 1];
        const isGlob = toks[j - 1]?.text === '*';
        imports.push({
          specifier: full,
          importedNames: isGlob ? undefined : [{ local: last, imported: last }],
          isNamespace: isGlob,
          span: startTok ? { line: startTok.line, col: startTok.col, length: Math.max(1, endCol - startTok.col) } : undefined,
        });
      }
      while (j < toks.length && toks[j].text !== ';') j++;
      i = j;
      continue;
    }

    // struct / enum / trait / type
    let kind: SymbolKind | null = null;
    if (t.text === 'struct') kind = 'struct';
    else if (t.text === 'enum') kind = 'enum';
    else if (t.text === 'trait') kind = 'trait';
    else if (t.text === 'type') kind = 'type';

    if (kind && toks[i + 1]?.kind === 'ident') {
      const nameTok = toks[i + 1];
      symbols.push({
        name: nameTok.text,
        kind,
        file,
        line: nameTok.line,
        col: nameTok.col,
        signature: lineSignature(lines, nameTok.line),
      });
      if (kind === 'trait') {
        let k = i + 2;
        while (k < toks.length && toks[k].text !== '{' && toks[k].text !== ';') k++;
        if (toks[k]?.text === '{') {
          braceDepth++;
          containers.push({ name: nameTok.text, depth: braceDepth });
          i = k;
        }
      }
      continue;
    }

    // impl [<T>] [Trait for] TargetType [<T>] [where ...] { ... }
    if (t.text === 'impl') {
      let k = skipGenerics(i + 1);
      // Scan until `{` looking for `for Type` or the main type ident
      let targetName: string | undefined;
      let sawFor = false;
      while (k < toks.length && toks[k].text !== '{' && toks[k].text !== ';') {
        if (toks[k].text === 'where') break;
        if (toks[k].text === 'for') {
          sawFor = true;
          targetName = undefined;
          k++;
          continue;
        }
        if (toks[k].kind === 'ident' && (!targetName || sawFor)) {
          targetName = toks[k].text;
          k = skipGenerics(k + 1);
          continue;
        }
        k++;
      }
      while (k < toks.length && toks[k].text !== '{' && toks[k].text !== ';') k++;
      if (toks[k]?.text === '{' && targetName) {
        braceDepth++;
        containers.push({ name: targetName, depth: braceDepth });
        i = k;
      }
      continue;
    }

    // fn name(...)
    if (t.text === 'fn' && toks[i + 1]?.kind === 'ident') {
      const nameTok = toks[i + 1];
      const container = currentContainer();
      const inContainer = container && braceDepth === container.depth;
      symbols.push({
        name: nameTok.text,
        kind: inContainer ? 'method' : 'function',
        file,
        line: nameTok.line,
        col: nameTok.col,
        container: inContainer ? container.name : undefined,
        signature: lineSignature(lines, nameTok.line),
      });
    }
  }

  return { symbols, imports };
}
