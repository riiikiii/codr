import { lineSignature, type Token } from '../lexer.ts';
import type { FileImport, SymbolDef, SymbolKind } from '../types.ts';

const SKIP_METHOD_NAMES = new Set([
  'if', 'else', 'for', 'foreach', 'while', 'do', 'switch', 'catch', 'using', 'lock',
  'fixed', 'checked', 'unchecked', 'return', 'throw', 'new', 'typeof', 'sizeof', 'nameof',
  'default', 'when', 'where', 'yield', 'await', 'base', 'this',
]);

export function extractCSharp(
  file: string,
  tokens: Token[],
  lines: string[],
): { namespace?: string; symbols: SymbolDef[]; imports: FileImport[] } {
  const symbols: SymbolDef[] = [];
  const imports: FileImport[] = [];
  let fileNamespace: string | undefined;

  const toks = tokens.filter((t) => t.kind !== 'newline');
  let braceDepth = 0;
  // Stack of enclosing type containers: { name, depth (braceDepth INSIDE the type) }
  const containers: { name: string; depth: number; ns?: string }[] = [];
  const nsStack: { ns: string; depth: number }[] = [];

  const currentNs = () => nsStack[nsStack.length - 1]?.ns ?? fileNamespace;
  const currentContainer = () => containers[containers.length - 1];

  const readDottedName = (start: number): { text: string; end: number; firstTok: Token } | null => {
    const first = toks[start];
    if (!first || first.kind !== 'ident') return null;
    let text = first.text;
    let j = start + 1;
    while (j + 1 < toks.length && toks[j].text === '.' && toks[j + 1].kind === 'ident') {
      text += '.' + toks[j + 1].text;
      j += 2;
    }
    return { text, end: j, firstTok: first };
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
      while (nsStack.length > 0 && braceDepth < nsStack[nsStack.length - 1].depth) {
        nsStack.pop();
      }
      continue;
    }

    if (t.kind !== 'ident') continue;

    // namespace Foo.Bar; or namespace Foo.Bar { ... }
    if (t.text === 'namespace') {
      const dotted = readDottedName(i + 1);
      if (dotted) {
        if (toks[dotted.end]?.text === ';') {
          fileNamespace = dotted.text;
          i = dotted.end;
        } else if (toks[dotted.end]?.text === '{') {
          braceDepth++;
          nsStack.push({ ns: dotted.text, depth: braceDepth });
          if (!fileNamespace) fileNamespace = dotted.text;
          i = dotted.end;
        }
      }
      continue;
    }

    // using Foo.Bar; / using static Foo.Bar; / using Alias = Foo.Bar.Baz;
    if (t.text === 'using' && toks[i + 1]?.text !== '(') {
      let j = i + 1;
      if (toks[j]?.text === 'static') j++;
      if (toks[j]?.kind === 'ident' && toks[j + 1]?.text === '=') {
        const alias = toks[j].text;
        const dotted = readDottedName(j + 2);
        if (dotted) {
          const orig = dotted.text.split('.').pop() ?? dotted.text;
          imports.push({
            specifier: dotted.text,
            importedNames: [{ local: alias, imported: orig }],
          });
          i = dotted.end;
        }
      } else {
        const dotted = readDottedName(j);
        if (dotted) {
          imports.push({ specifier: dotted.text, isNamespace: true });
          i = dotted.end;
        }
      }
      continue;
    }

    // Type declarations: class, interface, struct, enum, record [class|struct], delegate
    let kind: SymbolKind | null = null;
    let nameIdx = i + 1;
    if (t.text === 'class') kind = 'class';
    else if (t.text === 'interface') kind = 'interface';
    else if (t.text === 'struct') kind = 'struct';
    else if (t.text === 'enum') kind = 'enum';
    else if (t.text === 'record') {
      if (toks[i + 1]?.text === 'struct') {
        kind = 'struct';
        nameIdx = i + 2;
      } else if (toks[i + 1]?.text === 'class') {
        kind = 'class';
        nameIdx = i + 2;
      } else {
        kind = 'class';
      }
    } else if (t.text === 'delegate') {
      // delegate ReturnType Name(...)
      // Scan ahead for ident before '(' or '<'
      let k = i + 1;
      while (k < toks.length && toks[k].text !== ';' && toks[k].text !== '{') {
        if (toks[k].kind === 'ident' && (toks[k + 1]?.text === '(' || toks[k + 1]?.text === '<')) {
          symbols.push({
            name: toks[k].text,
            kind: 'type',
            file,
            line: toks[k].line,
            col: toks[k].col,
            container: currentContainer()?.name,
            namespace: currentNs(),
            signature: lineSignature(lines, toks[k].line),
          });
          break;
        }
        k++;
      }
      continue;
    }

    if (kind && toks[nameIdx]?.kind === 'ident') {
      const nameTok = toks[nameIdx];
      symbols.push({
        name: nameTok.text,
        kind,
        file,
        line: nameTok.line,
        col: nameTok.col,
        container: currentContainer()?.name,
        namespace: currentNs(),
        signature: lineSignature(lines, nameTok.line),
      });

      // Push onto container stack if followed by a `{` before `;`
      let k = nameIdx + 1;
      while (k < toks.length && toks[k].text !== '{' && toks[k].text !== ';') k++;
      if (toks[k]?.text === '{') {
        braceDepth++;
        containers.push({ name: nameTok.text, depth: braceDepth, ns: currentNs() });
        i = k;
      } else {
        i = nameIdx;
      }
      continue;
    }

    // Method declarations directly inside a class/struct/interface body
    const container = currentContainer();
    if (container && braceDepth === container.depth) {
      // Pattern: <ReturnType> MethodName [<T>] ( ... ) [where ...] { or => or ;
      const next = toks[i + 1];
      let openParenIdx = -1;
      if (next?.text === '(') {
        openParenIdx = i + 1;
      } else if (next?.text === '<') {
        // Skip generic params <T, U>
        let g = i + 2;
        let angle = 1;
        while (g < toks.length && angle > 0 && g - i < 20) {
          if (toks[g].text === '<') angle++;
          else if (toks[g].text === '>') angle--;
          g++;
        }
        if (angle === 0 && toks[g]?.text === '(') openParenIdx = g;
      }

      if (openParenIdx > 0 && !SKIP_METHOD_NAMES.has(t.text) && t.text !== container.name) {
        // Must have a return type token immediately before (ident, '>', ']', '?')
        const prev = toks[i - 1];
        const hasReturnType =
          prev &&
          (prev.kind === 'ident' || prev.text === '>' || prev.text === ']' || prev.text === '?') &&
          prev.text !== 'new' &&
          prev.text !== 'return' &&
          prev.text !== 'throw';
        if (hasReturnType) {
          // Find matching ')' and verify followed by '{', '=>', ';', or 'where'
          let p = openParenIdx + 1;
          let paren = 1;
          while (p < toks.length && paren > 0) {
            if (toks[p].text === '(') paren++;
            else if (toks[p].text === ')') paren--;
            p++;
          }
          const after = toks[p];
          if (after && (after.text === '{' || after.text === '=>' || after.text === ';' || after.text === 'where')) {
            symbols.push({
              name: t.text,
              kind: 'method',
              file,
              line: t.line,
              col: t.col,
              container: container.name,
              namespace: currentNs(),
              signature: lineSignature(lines, t.line),
            });
          }
        }
      }
    }
  }

  return { namespace: fileNamespace, symbols, imports };
}
