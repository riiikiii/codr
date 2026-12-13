import Dexie, { type EntityTable } from 'dexie';
import type { CodeLinkTuple, ProjectStats, SymbolDef } from '../converter/types.ts';

export type ProjectSource = 'bundle' | 'site' | 'dev';

export interface ProjectRecord {
  id: string;
  name: string;
  source: ProjectSource;
  generatedAt: string;
  importedAt: number;
  lastSyncedAt?: number;
  stats: ProjectStats;
}

export interface StoredFile {
  projectId: string;
  path: string;
  lang: string;
  size: number;
  lines: number;
  md5: string;
  content: string;
  links: CodeLinkTuple[];
}

export interface StoredSymbols {
  projectId: string;
  symbols: SymbolDef[];
}

export interface Bookmark {
  id: string;
  projectId: string;
  path: string;
  line?: number;
  label?: string;
  createdAt: number;
}

class CodrDB extends Dexie {
  projects!: EntityTable<ProjectRecord, 'id'>;
  files!: Dexie.Table<StoredFile, [string, string]>;
  symbols!: EntityTable<StoredSymbols, 'projectId'>;
  bookmarks!: Dexie.Table<Bookmark, [string, string]>;

  constructor() {
    super('codr');
    this.version(1).stores({
      projects: 'id',
      files: '[projectId+path], projectId',
      symbols: 'projectId',
      bookmarks: '[projectId+id], projectId, [projectId+path]',
    });
  }
}

export const db = new CodrDB();

export async function getProjectFile(projectId: string, path: string): Promise<StoredFile | undefined> {
  return db.files.get([projectId, path]);
}

export async function getProjectSymbols(projectId: string): Promise<SymbolDef[]> {
  return (await db.symbols.get(projectId))?.symbols ?? [];
}

export async function getProjectPaths(projectId: string): Promise<string[]> {
  const keys = (await db.files.where('projectId').equals(projectId).primaryKeys()) as [string, string][];
  return keys.map((k) => k[1]).sort((a, b) => a.localeCompare(b));
}

export async function getProjectStorageBytes(projectId: string): Promise<number> {
  let bytes = 0;
  await db.files
    .where('projectId')
    .equals(projectId)
    .each((f) => {
      bytes += f.size;
    });
  return bytes;
}

export async function deleteProjectData(projectId: string): Promise<void> {
  await db.transaction('rw', db.projects, db.files, db.symbols, db.bookmarks, async () => {
    await db.files.where('projectId').equals(projectId).delete();
    await db.symbols.delete(projectId);
    await db.bookmarks.where('projectId').equals(projectId).delete();
    await db.projects.delete(projectId);
  });
}
