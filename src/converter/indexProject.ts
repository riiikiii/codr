import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { extractFile } from './extractors/index.ts';
import { DEFAULT_IGNORE_DIRS, detectLanguage, isBinaryPath, looksBinaryBuffer } from './languages.ts';
import { resolveProjectLinks, type ResolveInput, type TsPathAlias } from './resolver.ts';
import type { CodrBundle, CodrFile, ProjectStats } from './types.ts';

export interface IndexOptions {
  /** Display name for the project (defaults to folder basename). */
  name?: string;
  /** Stable slug id (defaults to slugified name). */
  id?: string;
  /** Maximum individual file size in bytes (default: 1 MB). */
  maxFileSize?: number;
  /** Additional directory or glob-like substring patterns to exclude. */
  excludes?: string[];
}

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'project'
  );
}

/** Lightweight parser for root .gitignore patterns (handles common directory/extension/path rules). */
function loadGitignoreRules(root: string): ((relPosix: string, isDir: boolean) => boolean)[] {
  const path = join(root, '.gitignore');
  if (!existsSync(path)) return [];
  const rules: ((relPosix: string, isDir: boolean) => boolean)[] = [];
  const lines = readFileSync(path, 'utf8').split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    const dirOnly = line.endsWith('/');
    const pattern = dirOnly ? line.slice(0, -1) : line;
    const anchored = pattern.startsWith('/');
    const clean = anchored ? pattern.slice(1) : pattern;
    if (!clean) continue;

    // Convert simple glob (*, **, ?) to RegExp
    const escaped = clean
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\*/g, '§§')
      .replace(/\*/g, '[^/]*')
      .replace(/§§/g, '.*')
      .replace(/\?/g, '[^/]');

    const re = anchored || clean.includes('/')
      ? new RegExp(`^${escaped}(?:/.*)?$`)
      : new RegExp(`(?:^|/)${escaped}(?:/.*)?$`);

    rules.push((rel, isDir) => {
      if (dirOnly && !isDir && !rel.includes('/')) return false;
      return re.test(rel);
    });
  }
  return rules;
}

/** Read tsconfig.json compilerOptions.paths (e.g. `@/*` -> `src/*`) if present. */
function loadTsAliases(root: string): TsPathAlias[] {
  const path = join(root, 'tsconfig.json');
  if (!existsSync(path)) return [];
  try {
    // Strip JSONC comments & trailing commas conservatively
    const raw = readFileSync(path, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/,\s*([}\]])/g, '$1');
    const json = JSON.parse(raw) as { compilerOptions?: { baseUrl?: string; paths?: Record<string, string[]> } };
    const paths = json.compilerOptions?.paths;
    if (!paths) return [];
    const baseUrl = (json.compilerOptions?.baseUrl ?? '').replace(/^\.\/|\/$/g, '');
    const aliases: TsPathAlias[] = [];
    for (const [key, targets] of Object.entries(paths)) {
      if (!key.endsWith('*') || !targets?.[0]) continue;
      const prefix = key.slice(0, -1);
      const rawTarget = targets[0].replace(/^\.\//, '').replace(/\*$/, '');
      const target = baseUrl ? `${baseUrl}/${rawTarget}` : rawTarget;
      aliases.push({ prefix, target });
    }
    return aliases;
  } catch {
    return [];
  }
}

export function indexProject(rootDir: string, options: IndexOptions = {}): CodrBundle {
  const root = resolve(rootDir);
  const name = options.name?.trim() || basename(root);
  const id = options.id?.trim() || slugify(name);
  const maxFileSize = options.maxFileSize ?? 1024 * 1024;
  const gitignore = loadGitignoreRules(root);
  const tsAliases = loadTsAliases(root);
  const extraExcludes = (options.excludes ?? []).map((e) => e.replace(/\\/g, '/').replace(/^\/+|\/+$/g, ''));

  const isExcluded = (relPosix: string, isDir: boolean) => {
    const base = relPosix.split('/').pop() ?? '';
    if (isDir && DEFAULT_IGNORE_DIRS.has(base)) return true;
    for (const ex of extraExcludes) {
      if (relPosix === ex || relPosix.startsWith(ex + '/') || base === ex) return true;
    }
    for (const rule of gitignore) {
      if (rule(relPosix, isDir)) return true;
    }
    return false;
  };

  interface RawFile {
    path: string;
    lang: string;
    label: string;
    family: ReturnType<typeof detectLanguage>['family'];
    content: string;
    size: number;
    lines: number;
    md5: string;
  }

  const rawFiles: RawFile[] = [];

  const walk = (dir: string) => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const full = join(dir, entry.name);
      const rel = relative(root, full).replace(/\\/g, '/');
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (isExcluded(rel, true)) continue;
        walk(full);
      } else if (entry.isFile()) {
        if (isExcluded(rel, false) || isBinaryPath(rel)) continue;
        let size = 0;
        try {
          size = statSync(full).size;
        } catch {
          continue;
        }
        if (size > maxFileSize) continue;
        let buf: Buffer;
        try {
          buf = readFileSync(full);
        } catch {
          continue;
        }
        if (looksBinaryBuffer(buf)) continue;
        const content = buf.toString('utf8');
        const info = detectLanguage(rel);
        const md5 = createHash('md5').update(buf).digest('hex');
        const lines = content.length === 0 ? 0 : content.split(/\r?\n/).length;
        rawFiles.push({
          path: rel,
          lang: info.lang,
          label: info.label,
          family: info.family,
          content,
          size: buf.length,
          lines,
          md5,
        });
      }
    }
  };

  walk(root);

  const resolveInputs: ResolveInput[] = rawFiles.map((rf) => extractFile(rf.path, rf.content, rf.lang, rf.family));
  const allFilePaths = rawFiles.map((rf) => rf.path);
  const { symbols, linksByFile } = resolveProjectLinks(resolveInputs, allFilePaths, tsAliases);

  const languages: Record<string, number> = {};
  let totalLines = 0;

  const files: CodrFile[] = rawFiles.map((rf) => {
    totalLines += rf.lines;
    languages[rf.label] = (languages[rf.label] ?? 0) + 1;
    return {
      path: rf.path,
      lang: rf.lang,
      size: rf.size,
      lines: rf.lines,
      md5: rf.md5,
      content: rf.content,
      links: linksByFile.get(rf.path) ?? [],
    };
  });

  const stats: ProjectStats = {
    fileCount: files.length,
    totalLines,
    symbolCount: symbols.length,
    languages,
  };

  return {
    version: 1,
    id,
    name,
    generatedAt: new Date().toISOString(),
    stats,
    symbols,
    files,
  };
}
