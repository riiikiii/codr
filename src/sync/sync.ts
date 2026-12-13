import { db, type ProjectRecord } from '../storage/db.ts';
import { planSync } from './diff.ts';
import type { ProjectProvider } from './providers.ts';

export interface SyncProgress {
  phase: 'listing' | 'downloading' | 'cleaning' | 'done';
  done: number;
  total: number;
  current?: string;
}

export interface SyncResult {
  project: ProjectRecord;
  downloaded: number;
  removed: number;
  unchanged: number;
  failed: { path: string; error: string }[];
}

const CONCURRENCY = 6;

export async function syncRemoteProject(
  projectId: string,
  provider: ProjectProvider,
  onProgress?: (p: SyncProgress) => void,
  signal?: AbortSignal,
): Promise<SyncResult> {
  onProgress?.({ phase: 'listing', done: 0, total: 0 });
  if (typeof navigator !== 'undefined') {
    navigator.storage?.persist?.().catch(() => {});
  }

  const manifest = await provider.fetchManifest(projectId, signal);
  const localFiles = await db.files.where('projectId').equals(manifest.id).toArray();
  const plan = planSync(
    manifest.files,
    localFiles.map((f) => ({ path: f.path, md5: f.md5 })),
  );

  const progress: SyncProgress = { phase: 'downloading', done: 0, total: plan.download.length };
  onProgress?.({ ...progress });

  const failed: SyncResult['failed'] = [];
  let next = 0;

  async function worker() {
    while (next < plan.download.length) {
      signal?.throwIfAborted();
      const entry = plan.download[next++];
      try {
        const payload = await provider.fetchFile(manifest.id, entry.path, signal);
        await db.files.put({
          projectId: manifest.id,
          path: entry.path,
          lang: entry.lang,
          size: entry.size,
          lines: entry.lines,
          md5: entry.md5,
          content: payload.content,
          links: payload.links,
        });
      } catch (e) {
        if (signal?.aborted) throw e;
        failed.push({ path: entry.path, error: (e as Error).message });
      }
      progress.done++;
      progress.current = entry.path;
      onProgress?.({ ...progress });
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, plan.download.length) }, worker));

  onProgress?.({ ...progress, phase: 'cleaning' });
  if (plan.remove.length) {
    await db.files.bulkDelete(plan.remove.map((p) => [manifest.id, p] as [string, string]));
  }

  const existing = await db.projects.get(manifest.id);
  const project: ProjectRecord = {
    id: manifest.id,
    name: manifest.name,
    source: provider.kind,
    generatedAt: manifest.generatedAt,
    importedAt: existing?.importedAt ?? Date.now(),
    lastSyncedAt: Date.now(),
    stats: manifest.stats,
  };

  await db.transaction('rw', db.projects, db.symbols, async () => {
    await db.projects.put(project);
    await db.symbols.put({ projectId: manifest.id, symbols: manifest.symbols });
  });

  onProgress?.({ ...progress, phase: 'done' });
  return {
    project,
    downloaded: plan.download.length - failed.length,
    removed: plan.remove.length,
    unchanged: plan.unchanged,
    failed,
  };
}
