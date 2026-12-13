import 'fake-indexeddb/auto';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { beforeEach, describe, expect, it } from 'vitest';
import { findReferencesInFiles, searchCodebase, searchSymbols } from '../code/search.ts';
import { indexProject } from '../converter/indexProject.ts';
import { planSync } from '../sync/diff.ts';
import { parseBundleBytes, storeBundle } from './bundle.ts';
import { db, deleteProjectData, getProjectFile, getProjectPaths, getProjectSymbols } from './db.ts';

describe('offline storage, bundle import, sync diff & search', () => {
  beforeEach(async () => {
    await db.files.clear();
    await db.symbols.clear();
    await db.bookmarks.clear();
    await db.projects.clear();
  });

  it('round-trips a gzipped .codr.gz bundle into Dexie and supports search + findReferences', async () => {
    const bundle = indexProject(resolve('sample-project'), { name: 'Sample Repo' });
    const gzBytes = new Uint8Array(gzipSync(Buffer.from(JSON.stringify(bundle), 'utf8')));

    const parsed = await parseBundleBytes(gzBytes);
    expect(parsed.name).toBe('Sample Repo');
    expect(parsed.files.length).toBe(bundle.files.length);

    await storeBundle(parsed, 'bundle');

    const paths = await getProjectPaths(parsed.id);
    expect(paths).toContain('csharp/Services/OrderService.cs');

    const file = await getProjectFile(parsed.id, 'csharp/Services/OrderService.cs');
    expect(file?.content).toContain('class OrderService');

    const symbols = await getProjectSymbols(parsed.id);
    const orderIdx = symbols.findIndex((s) => s.name === 'Order' && s.kind === 'class');
    expect(orderIdx).toBeGreaterThanOrEqual(0);

    // Search codebase offline
    const allFiles = await db.files.where('projectId').equals(parsed.id).toArray();
    const { results } = searchCodebase(allFiles, 'CalculateTotal');
    expect(results.length).toBeGreaterThanOrEqual(2);

    // Search symbols offline
    const symHits = searchSymbols(symbols, 'OrderSvc');
    expect(symHits[0]?.def.name).toBe('OrderService');

    // Find References offline
    const refs = findReferencesInFiles(allFiles, orderIdx);
    expect(refs.some((r) => r.file === 'csharp/Services/OrderService.cs')).toBe(true);

    // Delete project cleans up all tables
    await deleteProjectData(parsed.id);
    expect(await getProjectPaths(parsed.id)).toEqual([]);
  });

  it('computes minimal incremental sync plan by MD5', () => {
    const remote = [
      { path: 'a.ts', lang: 'typescript', size: 10, lines: 1, md5: '111' },
      { path: 'b.ts', lang: 'typescript', size: 20, lines: 2, md5: '222-new' },
      { path: 'c.ts', lang: 'typescript', size: 30, lines: 3, md5: '333' },
    ];
    const local = [
      { path: 'a.ts', md5: '111' },
      { path: 'b.ts', md5: '222-old' },
      { path: 'deleted.ts', md5: '999' },
    ];
    const plan = planSync(remote, local);
    expect(plan.unchanged).toBe(1);
    expect(plan.download.map((d) => d.path)).toEqual(['b.ts', 'c.ts']);
    expect(plan.remove).toEqual(['deleted.ts']);
  });
});
