#!/usr/bin/env node
/**
 * Codr CLI Converter
 *
 * Converts a local folder of source code into either:
 *   1. A portable .codr.gz (or .codr.json) bundle to import on iPad via AirDrop / Files / iCloud
 *   2. A Cortado-style hosted directory inside projects/<slug>/ for GitHub Pages incremental sync
 *
 * Usage:
 *   npm run convert -- <folder> [options]
 *
 * Options:
 *   --name <display-name>     Project display name (default: folder name)
 *   -o, --out <path>          Output bundle file path (default: dist-bundles/<slug>.codr.gz)
 *   --format <gz|json>        Bundle compression format (default: gz)
 *   --publish [dir]           Write hosted project layout into <dir>/<slug>/ (default dir: projects)
 *   --max-file-size <kb>      Skip files larger than this size in KB (default: 1024)
 *   --exclude <pattern>       Exclude folder/file name or path prefix (repeatable)
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { indexProject } from '../src/converter/indexProject.ts';
import type { ProjectManifest, ProjectsIndex } from '../src/converter/types.ts';

function usage() {
  console.log(`Codr Converter — pack a codebase for offline iPad navigation

Usage:
  npm run convert -- <folder> [options]

Options:
  --name <name>           Display name (default: folder name)
  -o, --out <file>        Output bundle path (default: dist-bundles/<slug>.codr.gz)
  --format <gz|json>      Bundle format (default: gz)
  --publish [dir]         Publish hosted sync format into <dir>/<slug>/ (default: projects)
  --max-file-size <kb>    Max file size in KB (default: 1024)
  --exclude <path>        Exclude path/folder name (repeatable)
  -h, --help              Show this help
`);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function main() {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('-h') || args.includes('--help')) {
    usage();
    process.exit(0);
  }

  let folder: string | undefined;
  let name: string | undefined;
  let outPath: string | undefined;
  let format: 'gz' | 'json' = 'gz';
  let publishDir: string | undefined;
  let maxFileSizeKb = 1024;
  const excludes: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--name' && args[i + 1]) name = args[++i];
    else if ((a === '-o' || a === '--out') && args[i + 1]) outPath = args[++i];
    else if (a === '--format' && args[i + 1]) {
      const f = args[++i];
      if (f !== 'gz' && f !== 'json') {
        console.error(`Unknown format "${f}". Use "gz" or "json".`);
        process.exit(1);
      }
      format = f;
    } else if (a === '--publish') {
      if (args[i + 1] && !args[i + 1].startsWith('-')) publishDir = args[++i];
      else publishDir = 'projects';
    } else if (a === '--max-file-size' && args[i + 1]) {
      maxFileSizeKb = Number(args[++i]) || 1024;
    } else if (a === '--exclude' && args[i + 1]) {
      excludes.push(args[++i]);
    } else if (!a.startsWith('-') && !folder) {
      folder = a;
    } else {
      console.error(`Unknown option: ${a}`);
      process.exit(1);
    }
  }

  if (!folder) {
    console.error('Error: Please provide a folder path to convert.');
    usage();
    process.exit(1);
  }

  const targetDir = resolve(folder);
  if (!existsSync(targetDir)) {
    console.error(`Error: Folder not found: ${targetDir}`);
    process.exit(1);
  }

  const start = Date.now();
  const bundle = indexProject(targetDir, {
    name,
    maxFileSize: maxFileSizeKb * 1024,
    excludes,
  });

  const totalLinks = bundle.files.reduce((sum, f) => sum + f.links.length, 0);
  const elapsed = Date.now() - start;

  if (publishDir) {
    const rootOut = resolve(publishDir);
    const projectDir = join(rootOut, bundle.id);
    const filesDir = join(projectDir, 'files');
    rmSync(projectDir, { recursive: true, force: true });
    mkdirSync(filesDir, { recursive: true });

    const manifest: ProjectManifest = {
      version: 1,
      id: bundle.id,
      name: bundle.name,
      generatedAt: bundle.generatedAt,
      stats: bundle.stats,
      symbols: bundle.symbols,
      files: bundle.files.map(({ path, lang, size, lines, md5 }) => ({ path, lang, size, lines, md5 })),
    };

    writeFileSync(join(projectDir, 'manifest.json'), JSON.stringify(manifest));
    for (const f of bundle.files) {
      const dest = join(filesDir, `${f.path}.json`);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, JSON.stringify({ content: f.content, links: f.links }));
    }

    // Update projects/index.json
    const indexPath = join(rootOut, 'index.json');
    let index: ProjectsIndex = { projects: [] };
    if (existsSync(indexPath)) {
      try {
        index = JSON.parse(readFileSync(indexPath, 'utf8')) as ProjectsIndex;
      } catch {
        index = { projects: [] };
      }
    }
    const others = index.projects.filter((p) => p.id !== bundle.id);
    others.push({ id: bundle.id, name: bundle.name, generatedAt: bundle.generatedAt, stats: bundle.stats });
    others.sort((a, b) => a.name.localeCompare(b.name));
    writeFileSync(indexPath, JSON.stringify({ projects: others }, null, 2));

    console.log(`Published "${bundle.name}" -> ${projectDir}`);
  }

  if (!publishDir || outPath) {
    if (outPath?.endsWith('.json')) format = 'json';
    const dest = resolve(outPath ?? join('dist-bundles', `${bundle.id}.codr.${format}`));
    mkdirSync(dirname(dest), { recursive: true });
    const jsonStr = JSON.stringify(bundle);
    const payload = format === 'gz' ? gzipSync(Buffer.from(jsonStr, 'utf8'), { level: 9 }) : Buffer.from(jsonStr, 'utf8');
    writeFileSync(dest, payload);
    console.log(`Packed "${bundle.name}" -> ${dest} (${formatBytes(payload.length)})`);
  }

  const topLangs = Object.entries(bundle.stats.languages)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([l, n]) => `${l} (${n})`)
    .join(', ');

  console.log(
    `  Files: ${bundle.stats.fileCount} | Lines: ${bundle.stats.totalLines.toLocaleString()} | Symbols: ${bundle.stats.symbolCount.toLocaleString()} | Links: ${totalLinks.toLocaleString()} | Time: ${elapsed}ms`,
  );
  if (topLangs) console.log(`  Languages: ${topLangs}`);
}

main();
