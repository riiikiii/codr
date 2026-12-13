import type { CodrBundle } from '../converter/types.ts';
import { db, type ProjectRecord, type StoredFile } from './db.ts';

function isGzipBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

export async function gunzipToString(bytes: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support gzip decompression. Export with `--format json` instead.');
  }
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(ds);
  return new Response(stream).text();
}

export async function gzipString(text: string): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') {
    return new TextEncoder().encode(text);
  }
  const cs = new CompressionStream('gzip');
  const stream = new Blob([text]).stream().pipeThrough(cs);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function parseBundleBytes(bytes: Uint8Array): Promise<CodrBundle> {
  const text = isGzipBytes(bytes) ? await gunzipToString(bytes) : new TextDecoder('utf-8').decode(bytes);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('File is not a valid Codr JSON bundle.');
  }
  const b = parsed as Partial<CodrBundle>;
  if (!b || b.version !== 1 || typeof b.id !== 'string' || typeof b.name !== 'string' || !Array.isArray(b.files) || !Array.isArray(b.symbols)) {
    throw new Error('Invalid or unsupported Codr bundle format (expected version 1).');
  }
  return b as CodrBundle;
}

export interface ImportProgress {
  phase: 'reading' | 'decompressing' | 'storing' | 'done';
  done: number;
  total: number;
}

const CHUNK_SIZE = 200;

export async function storeBundle(
  bundle: CodrBundle,
  source: ProjectRecord['source'] = 'bundle',
  onProgress?: (p: ImportProgress) => void,
): Promise<ProjectRecord> {
  if (typeof navigator !== 'undefined') {
    navigator.storage?.persist?.().catch(() => {});
  }

  const total = bundle.files.length;
  onProgress?.({ phase: 'storing', done: 0, total });

  const project: ProjectRecord = {
    id: bundle.id,
    name: bundle.name,
    source,
    generatedAt: bundle.generatedAt,
    importedAt: Date.now(),
    lastSyncedAt: Date.now(),
    stats: bundle.stats,
  };

  // Clear stale files for this project id, then write in chunks to avoid giant single transactions on iPad Safari
  await db.transaction('rw', db.projects, db.files, db.symbols, async () => {
    await db.files.where('projectId').equals(bundle.id).delete();
    await db.projects.put(project);
    await db.symbols.put({ projectId: bundle.id, symbols: bundle.symbols });
  });

  for (let i = 0; i < bundle.files.length; i += CHUNK_SIZE) {
    const batch: StoredFile[] = bundle.files.slice(i, i + CHUNK_SIZE).map((f) => ({
      projectId: bundle.id,
      path: f.path,
      lang: f.lang,
      size: f.size,
      lines: f.lines,
      md5: f.md5,
      content: f.content,
      links: f.links,
    }));
    await db.files.bulkPut(batch);
    onProgress?.({ phase: 'storing', done: Math.min(total, i + batch.length), total });
  }

  onProgress?.({ phase: 'done', done: total, total });
  return project;
}

export async function importBundleFile(
  file: File,
  onProgress?: (p: ImportProgress) => void,
): Promise<ProjectRecord> {
  onProgress?.({ phase: 'reading', done: 0, total: 0 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  onProgress?.({ phase: 'decompressing', done: 0, total: 0 });
  const bundle = await parseBundleBytes(bytes);
  return storeBundle(bundle, 'bundle', onProgress);
}

export async function exportProjectBundle(projectId: string): Promise<{ filename: string; blob: Blob }> {
  const project = await db.projects.get(projectId);
  if (!project) throw new Error('Project not found.');
  const files = await db.files.where('projectId').equals(projectId).toArray();
  const symbols = (await db.symbols.get(projectId))?.symbols ?? [];

  const bundle: CodrBundle = {
    version: 1,
    id: project.id,
    name: project.name,
    generatedAt: project.generatedAt,
    stats: project.stats,
    symbols,
    files: files.map(({ path, lang, size, lines, md5, content, links }) => ({
      path,
      lang,
      size,
      lines,
      md5,
      content,
      links,
    })),
  };

  const json = JSON.stringify(bundle);
  if (typeof CompressionStream !== 'undefined') {
    const gz = await gzipString(json);
    return {
      filename: `${project.id}.codr.gz`,
      blob: new Blob([gz as BlobPart], { type: 'application/gzip' }),
    };
  }
  return {
    filename: `${project.id}.codr.json`,
    blob: new Blob([json], { type: 'application/json' }),
  };
}
