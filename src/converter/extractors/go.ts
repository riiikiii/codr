import { lineSignature, type Token } from '../lexer.ts';
import type { FileImport, SymbolDef, SymbolKind } from '../types.ts';

function stripGoString(s: string): { value: string; offset: number } {
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith('`') && s.endsWith('`'))) {
    return { value: s.slice(1, -1), offset: 1 };
  }
  return { value: s, offset: 0 };
}

export function extractGo(
  file: string,
  tokens: Token[],
  lines: string[],
): { namespace?: string; symbols: SymbolDef[]; imports: FileImport[] } {
  const symbols: SymbolDef[] = [];
  const imports: FileImport[] = [];
  let pkg: string | undefined;

  const toks = tokens.filter((t) => t.kind !== 'newline');

  const pushImport = (strTok: Token, alias?: string) => {
    const q = stripGoString(strTok.text);
    const pkgName = alias && alias !== '.' && alias !== '_' ? alias : q.value.split('/').pop() ?? q.value;
    imports.push({
      specifier: q.value,
      importedNames: [{ local: pkgName, imported: pkgName }],
      isNamespace: true,
      span: { line: strTok.line, col: strTok.col + q.offset, length: q.value.length },
    });
  };

  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.kind !== 'ident') continue;

    // package foo
    if (t.text === 'package' && toks[i + 1]?.kind === 'ident') {
      pkg = toks[i + 1].text;
      i++;
      continue;
    }

    // import "path" or import alias "path" or import ( ... )
    if (t.text === 'import') {
      if (toks[i + 1]?.kind === 'string') {
        pushImport(toks[i + 1]);
        i++;
      } else if ((toks[i + 1]?.kind === 'ident' || toks[i + 1]?.text === '.') && toks[i + 2]?.kind === 'string') {
        pushImport(toks[i + 2], toks[i + 1].text);
        i += 2;
      } else if (toks[i + 1]?.text === '(') {
        let j = i + 2;
        while (j < toks.length && toks[j].text !== ')') {
          if (toks[j].kind === 'string') {
            pushImport(toks[j]);
            j++;
          } else if ((toks[j].kind === 'ident' || toks[j].text === '.') && toks[j + 1]?.kind === 'string') {
            pushImport(toks[j + 1], toks[j].text);
            j += 2;
          } else {
            j++;
          }
        }
        i = j;
      }
      continue;
    }

    // type Foo struct / type Bar interface / type Alias ... / type ( ... )
    if (t.text === 'type') {
      const readTypeEntry = (idx: number): number => {
        const nameTok = toks[idx];
        if (!nameTok || nameTok.kind !== 'ident') return idx;
        let k = idx + 1;
        // Skip optional generic params [T any]
        if (toks[k]?.text === '[') {
          let br = 1;
          k++;
          while (k < toks.length && br > 0) {
            if (toks[k].text === '[') br++;
            else if (toks[k].text === ']') br--;
            k++;
          }
        }
        if (toks[k]?.text === '=') k++;
        let kind: SymbolKind = 'type';
        if (toks[k]?.text === 'struct') kind = 'struct';
        else if (toks[k]?.text === 'interface') kind = 'interface';

        symbols.push({
          name: nameTok.text,
          kind,
          file,
          line: nameTok.line,
          col: nameTok.col,
          namespace: pkg,
          signature: lineSignature(lines, nameTok.line),
        });
        return k;
      };

      if (toks[i + 1]?.kind === 'ident') {
        i = readTypeEntry(i + 1);
      } else if (toks[i + 1]?.text === '(') {
        let j = i + 2;
        let depth = 0;
        while (j < toks.length && !(depth === 0 && toks[j].text === ')')) {
          if (toks[j].text === '{') depth++;
          else if (toks[j].text === '}') depth = Math.max(0, depth - 1);
          else if (depth === 0 && toks[j].kind === 'ident' && toks[j - 1]?.line !== toks[j].line) {
            j = readTypeEntry(j);
          }
          j++;
        }
        i = j;
      }
      continue;
    }

    // func Name(...) or func (r *Recv) Method(...)
    if (t.text === 'func') {
      if (toks[i + 1]?.kind === 'ident') {
        const nameTok = toks[i + 1];
        symbols.push({
          name: nameTok.text,
          kind: 'function',
          file,
          line: nameTok.line,
          col: nameTok.col,
          namespace: pkg,
          signature: lineSignature(lines, nameTok.line),
        });
        i++;
      } else if (toks[i + 1]?.text === '(') {
        // Method with receiver: find the receiver type (last ident before `)` or `[`)
        let j = i + 2;
        let paren = 1;
        let recvType: string | undefined;
        while (j < toks.length && paren > 0) {
          if (toks[j].text === '(') paren++;
          else if (toks[j].text === ')') paren--;
          else if (paren === 1 && toks[j].kind === 'ident' && toks[j + 1]?.text !== '[') {
            recvType = toks[j].text;
          } else if (paren === 1 && toks[j].kind === 'ident' && toks[j + 1]?.text === '[') {
            recvType = toks[j].text;
            // skip generic receiver params
            let br = 1;
            j += 2;
            while (j < toks.length && br > 0) {
              if (toks[j].text === '[') br++;
              else if (toks[j].text === ']') br--;
              j++;
            }
            continue;
          }
          j++;
        }
        if (toks[j]?.kind === 'ident') {
          const nameTok = toks[j];
          symbols.push({
            name: nameTok.text,
            kind: 'method',
            file,
            line: nameTok.line,
            col: nameTok.col,
            container: recvType,
            namespace: pkg,
            signature: lineSignature(lines, nameTok.line),
          });
          i = j;
        }
      }
    }
  }

  return { namespace: pkg, symbols, imports };
}
