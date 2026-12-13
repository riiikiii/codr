import { lineSignature, type Token } from '../lexer.ts';
import type { FileImport, SymbolDef, SymbolKind } from '../types.ts';

const SKIP_METHODS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'catch', 'try', 'synchronized',
  'return', 'throw', 'new', 'super', 'this', 'assert', 'case',
]);

export function extractJava(
  file: string,
  tokens: Token[],
  lines: string[],
): { namespace?: string; symbols: SymbolDef[]; imports: FileImport[] } {
  const symbols: SymbolDef[] = [];
  const imports: FileImport[] = [];
  let pkg: string | undefined;

  const toks = tokens.filter((t) => t.kind !== 'newline');
  let braceDepth = 0;
  const containers: { name: string; depth: number }[] = [];
  const currentContainer = () => containers[containers.length - 1];

  const readDotted = (start: number): { text: string; end: number; wildcard: boolean } | null => {
    if (toks[start]?.kind !== 'ident') return null;
    let text = toks[start].text;
    let j = start + 1;
    let wildcard = false;
    while (j + 1 < toks.length && toks[j].text === '.') {
      if (toks[j + 1].text === '*') {
        wildcard = true;
        j += 2;
        break;
      }
      if (toks[j + 1].kind === 'ident') {
        text += '.' + toks[j + 1].text;
        j += 2;
      } else {
        break;
      }
    }
    return { text, end: j, wildcard };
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

    if (t.text === 'package') {
      const dotted = readDotted(i + 1);
      if (dotted) {
        pkg = dotted.text;
        i = dotted.end;
      }
      continue;
    }

    if (t.text === 'import') {
      let j = i + 1;
      if (toks[j]?.text === 'static') j++;
      const dotted = readDotted(j);
      if (dotted) {
        if (dotted.wildcard) {
          imports.push({ specifier: dotted.text, isNamespace: true });
        } else {
          const sym = dotted.text.split('.').pop() ?? dotted.text;
          imports.push({
            specifier: dotted.text,
            importedNames: [{ local: sym, imported: sym }],
          });
        }
        i = dotted.end;
      }
      continue;
    }

    let kind: SymbolKind | null = null;
    if (t.text === 'class' || t.text === 'record') kind = 'class';
    else if (t.text === 'interface') kind = 'interface';
    else if (t.text === 'enum') kind = 'enum';

    if (kind && toks[i + 1]?.kind === 'ident') {
      const nameTok = toks[i + 1];
      symbols.push({
        name: nameTok.text,
        kind,
        file,
        line: nameTok.line,
        col: nameTok.col,
        container: currentContainer()?.name,
        namespace: pkg,
        signature: lineSignature(lines, nameTok.line),
      });
      let k = i + 2;
      while (k < toks.length && toks[k].text !== '{' && toks[k].text !== ';') k++;
      if (toks[k]?.text === '{') {
        braceDepth++;
        containers.push({ name: nameTok.text, depth: braceDepth });
        i = k;
      }
      continue;
    }

    // Method inside class/interface/enum
    const container = currentContainer();
    if (container && braceDepth === container.depth && toks[i + 1]?.text === '(' && !SKIP_METHODS.has(t.text) && t.text !== container.name) {
      const prev = toks[i - 1];
      const hasReturnType =
        prev &&
        (prev.kind === 'ident' || prev.text === '>' || prev.text === ']') &&
        prev.text !== 'new' &&
        prev.text !== 'return' &&
        prev.text !== 'throw';
      if (hasReturnType) {
        let p = i + 2;
        let paren = 1;
        while (p < toks.length && paren > 0) {
          if (toks[p].text === '(') paren++;
          else if (toks[p].text === ')') paren--;
          p++;
        }
        const after = toks[p];
        if (after && (after.text === '{' || after.text === ';' || after.text === 'throws' || after.text === 'default')) {
          symbols.push({
            name: t.text,
            kind: 'method',
            file,
            line: t.line,
            col: t.col,
            container: container.name,
            namespace: pkg,
            signature: lineSignature(lines, t.line),
          });
        }
      }
    }
  }

  return { namespace: pkg, symbols, imports };
}
