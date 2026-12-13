import { COMMON_KEYWORDS } from './languages.ts';
import type { Token } from './lexer.ts';
import type { CodeLinkTuple, ExtractedFile, FileImport, SymbolDef, SymbolKind } from './types.ts';

const TYPE_KINDS = new Set<SymbolKind>(['class', 'interface', 'type', 'struct', 'trait', 'enum']);
const CALLABLE_KINDS = new Set<SymbolKind>(['function', 'method']);

const TS_EXTS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'];

function dirOf(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? '' : path.slice(0, idx);
}

function joinPosix(baseDir: string, rel: string): string {
  const parts = [...(baseDir ? baseDir.split('/') : []), ...rel.split('/')];
  const out: string[] = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') out.pop();
    else out.push(p);
  }
  return out.join('/');
}

function sharedPrefixDepth(a: string, b: string): number {
  const pa = a.split('/');
  const pb = b.split('/');
  let n = 0;
  while (n < pa.length - 1 && n < pb.length - 1 && pa[n] === pb[n]) n++;
  return n;
}

export interface TsPathAlias {
  prefix: string;
  target: string;
}

/** Resolve an import specifier to a file path inside `allFiles` if possible. */
export function resolveImportToFile(
  fromFile: string,
  family: ExtractedFile['family'],
  imp: FileImport,
  allFiles: Set<string>,
  dirToFiles: Map<string, string[]>,
  tsAliases: TsPathAlias[] = [],
): string | undefined {
  const fromDir = dirOf(fromFile);
  const spec = imp.specifier;

  if (family === 'typescript') {
    let candidateBase: string | null = null;
    if (spec.startsWith('./') || spec.startsWith('../') || spec === '.' || spec === '..') {
      candidateBase = joinPosix(fromDir, spec);
    } else {
      for (const alias of tsAliases) {
        if (spec.startsWith(alias.prefix)) {
          candidateBase = joinPosix('', alias.target + spec.slice(alias.prefix.length));
          break;
        }
      }
    }
    if (!candidateBase) return undefined;

    if (allFiles.has(candidateBase)) return candidateBase;
    // Handle TS ESM imports like `./foo.js` -> `./foo.ts`
    const stripped = candidateBase.replace(/\.(m|c)?(j|t)sx?$/, '');
    for (const ext of TS_EXTS) {
      if (allFiles.has(stripped + ext)) return stripped + ext;
      if (allFiles.has(candidateBase + ext)) return candidateBase + ext;
    }
    for (const ext of TS_EXTS) {
      if (allFiles.has(`${candidateBase}/index${ext}`)) return `${candidateBase}/index${ext}`;
    }
    return undefined;
  }

  if (family === 'python') {
    let baseDir = fromDir;
    let rest = spec;
    if (spec.startsWith('.')) {
      let dots = 0;
      while (rest[dots] === '.') dots++;
      rest = rest.slice(dots);
      for (let d = 1; d < dots; d++) baseDir = dirOf(baseDir);
    } else {
      baseDir = '';
    }
    const relPath = rest ? rest.replace(/\./g, '/') : '';
    const candidates = [
      joinPosix(baseDir, relPath),
      ...(baseDir === '' ? [joinPosix('src', relPath)] : []),
    ].filter(Boolean);
    for (const c of candidates) {
      if (allFiles.has(`${c}.py`)) return `${c}.py`;
      if (allFiles.has(`${c}/__init__.py`)) return `${c}/__init__.py`;
    }
    if (spec.startsWith('.') && !relPath && allFiles.has(joinPosix(baseDir, '__init__.py'))) {
      return joinPosix(baseDir, '__init__.py');
    }
    return undefined;
  }

  if (family === 'rust') {
    if (spec.startsWith('mod:')) {
      const modName = spec.slice(4);
      const c1 = joinPosix(fromDir, `${modName}.rs`);
      const c2 = joinPosix(fromDir, `${modName}/mod.rs`);
      if (allFiles.has(c1)) return c1;
      if (allFiles.has(c2)) return c2;
      return undefined;
    }
    // use crate::a::b::Item -> try matching file path for a/b or a
    const parts = spec.split('::').filter(Boolean);
    if (!parts.length) return undefined;
    let startDir = fromDir;
    if (parts[0] === 'crate') {
      parts.shift();
      // Find nearest ancestor containing lib.rs or main.rs, else root/src
      let d = fromDir;
      while (d) {
        if (allFiles.has(`${d}/lib.rs`) || allFiles.has(`${d}/main.rs`)) {
          startDir = d;
          break;
        }
        d = dirOf(d);
      }
      if (!d) {
        startDir = allFiles.has('src/lib.rs') || allFiles.has('src/main.rs') ? 'src' : '';
      }
    } else if (parts[0] === 'super') {
      parts.shift();
      startDir = dirOf(fromDir);
    } else if (parts[0] === 'self') {
      parts.shift();
    } else {
      return undefined;
    }

    // Try longest prefix down to 1 segment (last segment is often a Symbol name, not a file)
    for (let len = parts.length; len >= 1; len--) {
      const rel = parts.slice(0, len).join('/');
      const c1 = joinPosix(startDir, `${rel}.rs`);
      const c2 = joinPosix(startDir, `${rel}/mod.rs`);
      if (allFiles.has(c1)) return c1;
      if (allFiles.has(c2)) return c2;
    }
    return undefined;
  }

  if (family === 'go') {
    // Match trailing segments of Go import path against project directories containing .go files
    const segs = spec.split('/').filter(Boolean);
    for (let start = 0; start < segs.length; start++) {
      const dir = segs.slice(start).join('/');
      const files = dirToFiles.get(dir);
      if (files) {
        const goFile = files.find((f) => f.endsWith('.go') && !f.endsWith('_test.go')) ?? files.find((f) => f.endsWith('.go'));
        if (goFile) return goFile;
      }
    }
    return undefined;
  }

  return undefined;
}

export interface ResolveInput {
  extracted: ExtractedFile;
  tokens: Token[];
}

/**
 * Builds the global SymbolDef[] table and computes compact CodeLinkTuple[] for every file.
 */
export function resolveProjectLinks(
  files: ResolveInput[],
  allFilePaths: string[],
  tsAliases: TsPathAlias[] = [],
): { symbols: SymbolDef[]; linksByFile: Map<string, CodeLinkTuple[]> } {
  const symbols: SymbolDef[] = [];
  const byName = new Map<string, number[]>();
  const declPositions = new Set<string>(); // `${file}:${line}:${col}`
  const allFilesSet = new Set(allFilePaths);

  const dirToFiles = new Map<string, string[]>();
  for (const p of allFilePaths) {
    const d = dirOf(p);
    const arr = dirToFiles.get(d);
    if (arr) arr.push(p);
    else dirToFiles.set(d, [p]);
  }

  // 1. Populate global symbol table
  for (const { extracted } of files) {
    for (const sym of extracted.symbols) {
      const idx = symbols.length;
      symbols.push(sym);
      const list = byName.get(sym.name);
      if (list) list.push(idx);
      else byName.set(sym.name, [idx]);
      declPositions.add(`${sym.file}:${sym.line}:${sym.col}`);
    }
  }

  const linksByFile = new Map<string, CodeLinkTuple[]>();

  // 2. Resolve imports and identifier usages per file
  for (const { extracted, tokens } of files) {
    const { path: file, family, imports, namespace } = extracted;
    if (family === 'none') {
      linksByFile.set(file, []);
      continue;
    }

    const links: CodeLinkTuple[] = [];
    const occupied = new Map<number, { start: number; end: number }[]>();
    const addLink = (line: number, col: number, length: number, target: number | number[] | string) => {
      if (length <= 0) return;
      const end = col + length;
      const ranges = occupied.get(line) ?? [];
      for (const r of ranges) {
        if (col < r.end && end > r.start) return; // overlap guard
      }
      ranges.push({ start: col, end });
      occupied.set(line, ranges);
      links.push([line, col, length, target]);
    };

    // Map local imported symbol names -> { originalName, resolvedFile?, namespacePrefix? }
    const explicitImports = new Map<string, { imported: string; resolvedFile?: string; fullSpec: string }>();
    const importedNamespaces = new Set<string>();
    const importedDirs = new Set<string>();
    if (namespace) importedNamespaces.add(namespace);

    for (const imp of imports) {
      const resolvedFile = resolveImportToFile(file, family, imp, allFilesSet, dirToFiles, tsAliases);
      if (resolvedFile && resolvedFile !== file && imp.span) {
        addLink(imp.span.line, imp.span.col, imp.span.length, resolvedFile);
      }
      if (resolvedFile) {
        importedDirs.add(dirOf(resolvedFile));
      }
      if (imp.isNamespace) {
        importedNamespaces.add(imp.specifier);
      }
      if (imp.importedNames) {
        for (const item of imp.importedNames) {
          explicitImports.set(item.local, {
            imported: item.imported,
            resolvedFile,
            fullSpec: imp.specifier,
          });
        }
      }
    }

    const toks = tokens.filter((t) => t.kind !== 'newline');
    const fileDir = dirOf(file);

    for (let i = 0; i < toks.length; i++) {
      const tok = toks[i];
      if (tok.kind !== 'ident') continue;

      const name = tok.text;
      if (name.length < 2 || COMMON_KEYWORDS.has(name)) continue;

      // Never self-link a symbol's own declaration site
      if (declPositions.has(`${file}:${tok.line}:${tok.col}`)) continue;

      // Skip tokens on import/using/package/namespace header lines if already covered or namespace prefixes
      const prev = toks[i - 1];
      const next = toks[i + 1];
      if (prev && (prev.text === 'namespace' || prev.text === 'package')) continue;

      // Check explicit alias import (e.g. `import { OrderService as OS }`)
      const impMatch = explicitImports.get(name);
      const lookupName = impMatch && impMatch.imported !== 'default' && impMatch.imported !== '*' ? impMatch.imported : name;
      let candidates = byName.get(lookupName);

      // Default import from a resolved file: prefer the primary class/interface/function in that file
      if ((!candidates || !candidates.length) && impMatch?.resolvedFile && impMatch.imported === 'default') {
        const inFile = symbols
          .map((s, idx) => ({ s, idx }))
          .filter(({ s }) => s.file === impMatch.resolvedFile)
          .map(({ idx }) => idx);
        if (inFile.length) candidates = inFile;
      }

      if (!candidates || candidates.length === 0) continue;

      // Context clues around this token
      const afterDot = prev?.text === '.' || prev?.text === '?.' || prev?.text === '::' || prev?.text === '->';
      const beforeCall = next?.text === '(' || next?.text === '<';
      const afterNew = prev?.text === 'new';
      const prevIdent = afterDot && toks[i - 2]?.kind === 'ident' ? toks[i - 2].text : undefined;

      // Score every candidate definition
      const scored: { idx: number; score: number }[] = [];
      for (const idx of candidates) {
        const def = symbols[idx];

        // Avoid linking unrelated methods when identifier is neither a member access nor a call
        if (def.kind === 'method' && !afterDot && !beforeCall && def.file !== file) {
          continue;
        }
        // Avoid linking a lowercase standalone function unless called or explicitly imported or in same file
        if (def.kind === 'function' && !beforeCall && !afterDot && !impMatch && def.file !== file && /^[a-z]/.test(def.name)) {
          continue;
        }
        // Filter cross-language noise in multi-language repos: match same language family unless none
        const defExt = def.file.split('.').pop()?.toLowerCase() ?? '';
        if (!sameFamilyExtension(family, defExt)) {
          continue;
        }

        let score = 0;

        // 1. Explicit import from exact resolved file
        if (impMatch?.resolvedFile && def.file === impMatch.resolvedFile) {
          score += 130;
        } else if (impMatch && def.namespace && impMatch.fullSpec.startsWith(def.namespace)) {
          score += 115;
        } else if (impMatch && importedDirs.has(dirOf(def.file))) {
          score += 95;
        }

        // 2. Same file
        if (def.file === file) score += 65;

        // 3. Matching namespace / package / using
        if (def.namespace && importedNamespaces.has(def.namespace)) score += 55;
        else if (namespace && def.namespace && (namespace.startsWith(def.namespace + '.') || def.namespace.startsWith(namespace + '.'))) {
          score += 30;
        }

        // 4. Container match (e.g. `OrderService.Create(...)` or `service.Create(...)` where prevIdent matches container)
        if (def.container && prevIdent) {
          const prevLower = prevIdent.toLowerCase();
          const contLower = def.container.toLowerCase();
          if (prevIdent === def.container) score += 80;
          else if (contLower.includes(prevLower) || prevLower.includes(contLower)) score += 35;
        }

        // 5. Go package prefix match (`models.Order` -> dir ends with `models`)
        if (family === 'go' && prevIdent && def.namespace === prevIdent) {
          score += 85;
        }

        // 6. Directory proximity
        if (dirOf(def.file) === fileDir) score += 25;
        else score += Math.min(20, sharedPrefixDepth(def.file, file) * 6);

        // 7. Kind contextual preference
        if (afterNew && TYPE_KINDS.has(def.kind)) score += 35;
        else if (!afterDot && !beforeCall && TYPE_KINDS.has(def.kind)) score += 30;
        else if ((afterDot || beforeCall) && CALLABLE_KINDS.has(def.kind)) score += 25;
        else if (TYPE_KINDS.has(def.kind)) score += 10;

        scored.push({ idx, score });
      }

      if (!scored.length) continue;

      scored.sort((a, b) => b.score - a.score || symbols[a.idx].file.localeCompare(symbols[b.idx].file));

      if (scored.length === 1 || scored[0].score >= scored[1].score + 25) {
        addLink(tok.line, tok.col, name.length, scored[0].idx);
      } else {
        // Keep close contenders (within 40 points of top score), capped at 12
        const cutoff = scored[0].score - 40;
        const picks = scored.filter((s) => s.score >= cutoff).slice(0, 12).map((s) => s.idx);
        addLink(tok.line, tok.col, name.length, picks.length === 1 ? picks[0] : picks);
      }
    }

    links.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    linksByFile.set(file, links);
  }

  return { symbols, linksByFile };
}

function sameFamilyExtension(family: ExtractedFile['family'], ext: string): boolean {
  switch (family) {
    case 'csharp':
      return ext === 'cs' || ext === 'csx';
    case 'typescript':
      return ['ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs'].includes(ext);
    case 'java':
      return ext === 'java';
    case 'python':
      return ext === 'py' || ext === 'pyi';
    case 'rust':
      return ext === 'rs';
    case 'go':
      return ext === 'go';
    default:
      return false;
  }
}
