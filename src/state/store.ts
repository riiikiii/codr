import { create } from 'zustand';
import type { ProjectsIndexEntry, SymbolDef } from '../converter/types.ts';
import { importBundleFile, type ImportProgress } from '../storage/bundle.ts';
import {
  db,
  deleteProjectData,
  getProjectPaths,
  getProjectSymbols,
  type Bookmark,
  type ProjectRecord,
  type StoredFile,
} from '../storage/db.ts';
import { devProvider, probeDevProject, probeHostedProjects, siteProvider } from '../sync/providers.ts';
import { syncRemoteProject, type SyncProgress } from '../sync/sync.ts';

export interface Tab {
  id: string;
  path: string | null;
}

export interface NavEntry {
  path: string;
  line: number;
}

export type SidebarTab = 'files' | 'search' | 'bookmarks';

export interface JumpTarget {
  path: string;
  line: number;
  nonce: number;
}

const ACTIVE_PROJECT_KEY = 'codr.activeProject';
const TABS_KEY = (pid: string) => `codr.tabs.${pid}`;
const RECENT_KEY = (pid: string) => `codr.recent.${pid}`;

let nextTabSeq = 1;
const makeTabId = () => `t${nextTabSeq++}_${Date.now().toString(36)}`;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, val: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore
  }
}

export interface AppState {
  ready: boolean;
  projects: ProjectRecord[];
  activeProjectId: string | null;
  hostedProjects: ProjectsIndexEntry[];
  devProjectInfo: { id: string; name: string } | null;

  paths: string[];
  symbols: SymbolDef[];
  bookmarks: Bookmark[];
  /** In-memory cache of active project's files for instant search & Find References. */
  corpus: StoredFile[] | null;

  tabs: Tab[];
  activeTabId: string | null;
  recent: string[];

  history: NavEntry[];
  historyIndex: number;
  jumpTarget: JumpTarget | null;

  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  quickOpen: boolean;
  quickInitialMode: 'files' | 'symbols' | 'text';
  projectModalOpen: boolean;
  settingsOpen: boolean;
  outlineOpen: boolean;

  busyLabel: string | null;
  syncProgress: SyncProgress | null;
  importProgress: ImportProgress | null;
  toast: { id: number; message: string } | null;

  init(): Promise<void>;
  selectProject(projectId: string): Promise<void>;
  importBundle(file: File): Promise<void>;
  syncProject(projectId: string, source: 'site' | 'dev'): Promise<void>;
  deleteProject(projectId: string): Promise<void>;
  loadCorpus(): Promise<StoredFile[]>;

  openFile(path: string, opts?: { line?: number; newTab?: boolean; recordHistory?: boolean }): void;
  newTab(): void;
  activateTab(id: string): void;
  closeTab(id: string): void;
  closeOtherTabs(id: string): void;
  closeAllTabs(): void;

  goBack(): void;
  goForward(): void;

  toggleBookmark(path: string, line?: number, label?: string): Promise<void>;
  removeBookmark(id: string): Promise<void>;
  clearBookmarks(): Promise<void>;

  setSidebarOpen(open: boolean): void;
  setSidebarTab(tab: SidebarTab): void;
  setQuickOpen(open: boolean, mode?: 'files' | 'symbols' | 'text'): void;
  setProjectModalOpen(open: boolean): void;
  setSettingsOpen(open: boolean): void;
  setOutlineOpen(open: boolean): void;
  showToast(message: string): void;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
let corpusRequestId = 0;

export const useStore = create<AppState>((set, get) => {
  const persistTabs = (projectId: string | null, tabs: Tab[], activeTabId: string | null) => {
    if (!projectId) return;
    writeJson(TABS_KEY(projectId), { tabs, activeTabId });
  };

  const pushHistory = (entry: NavEntry) => {
    const { history, historyIndex } = get();
    const cur = history[historyIndex];
    if (cur && cur.path === entry.path && cur.line === entry.line) return;
    const trimmed = history.slice(0, historyIndex + 1);
    trimmed.push(entry);
    const capped = trimmed.length > 100 ? trimmed.slice(trimmed.length - 100) : trimmed;
    set({ history: capped, historyIndex: capped.length - 1 });
  };

  const refreshActiveData = async (projectId: string) => {
    const [paths, symbols, bookmarks] = await Promise.all([
      getProjectPaths(projectId),
      getProjectSymbols(projectId),
      db.bookmarks.where('projectId').equals(projectId).sortBy('createdAt'),
    ]);

    const savedTabs = readJson<{ tabs: Tab[]; activeTabId: string | null }>(TABS_KEY(projectId), {
      tabs: [],
      activeTabId: null,
    });
    const pathSet = new Set(paths);
    const validTabs = savedTabs.tabs.filter((t) => t.path === null || pathSet.has(t.path));
    const activeTabId = validTabs.some((t) => t.id === savedTabs.activeTabId)
      ? savedTabs.activeTabId
      : validTabs[0]?.id ?? null;

    const recent = readJson<string[]>(RECENT_KEY(projectId), []).filter((p) => pathSet.has(p));

    set({
      activeProjectId: projectId,
      paths,
      symbols,
      bookmarks,
      corpus: null,
      tabs: validTabs,
      activeTabId,
      recent,
      history: activeTabId && validTabs.find((t) => t.id === activeTabId)?.path
        ? [{ path: validTabs.find((t) => t.id === activeTabId)!.path!, line: 1 }]
        : [],
      historyIndex: activeTabId && validTabs.find((t) => t.id === activeTabId)?.path ? 0 : -1,
      jumpTarget: null,
    });

    try {
      localStorage.setItem(ACTIVE_PROJECT_KEY, projectId);
    } catch {
      // ignore
    }

    // Lazily warm corpus in background for snappy search & Find References
    const reqId = ++corpusRequestId;
    db.files
      .where('projectId')
      .equals(projectId)
      .toArray()
      .then((files) => {
        if (reqId === corpusRequestId && get().activeProjectId === projectId) {
          set({ corpus: files });
        }
      })
      .catch(() => {});
  };

  return {
    ready: false,
    projects: [],
    activeProjectId: null,
    hostedProjects: [],
    devProjectInfo: null,

    paths: [],
    symbols: [],
    bookmarks: [],
    corpus: null,

    tabs: [],
    activeTabId: null,
    recent: [],

    history: [],
    historyIndex: -1,
    jumpTarget: null,

    sidebarOpen: typeof window !== 'undefined' ? window.innerWidth >= 900 : true,
    sidebarTab: 'files',
    quickOpen: false,
    quickInitialMode: 'files',
    projectModalOpen: false,
    settingsOpen: false,
    outlineOpen: false,

    busyLabel: null,
    syncProgress: null,
    importProgress: null,
    toast: null,

    async init() {
      const [projects, hostedProjects, devManifest] = await Promise.all([
        db.projects.toArray(),
        probeHostedProjects(),
        probeDevProject(),
      ]);

      projects.sort((a, b) => b.importedAt - a.importedAt);
      const devProjectInfo = devManifest ? { id: devManifest.id, name: devManifest.name } : null;

      set({ projects, hostedProjects, devProjectInfo });

      const lastId = typeof localStorage !== 'undefined' ? localStorage.getItem(ACTIVE_PROJECT_KEY) : null;
      const target = projects.find((p) => p.id === lastId) ?? projects[0];

      if (target) {
        await refreshActiveData(target.id);
        set({ ready: true });
        // Background refresh if hosted or dev and online
        if (navigator.onLine && (target.source === 'site' || (target.source === 'dev' && devProjectInfo))) {
          get().syncProject(target.id, target.source).catch(() => {});
        }
        return;
      }

      // First run with no stored projects: auto-sync hosted project if available, else dev sample in dev mode
      if (hostedProjects.length > 0 && navigator.onLine) {
        try {
          await get().syncProject(hostedProjects[0].id, 'site');
        } catch {
          // stay on home screen
        }
      } else if (devProjectInfo) {
        try {
          await get().syncProject(devProjectInfo.id, 'dev');
        } catch {
          // stay on home screen
        }
      }

      set({ ready: true });
    },

    async selectProject(projectId) {
      await refreshActiveData(projectId);
    },

    async importBundle(file) {
      set({ busyLabel: `Importing ${file.name}…`, importProgress: { phase: 'reading', done: 0, total: 0 } });
      try {
        const project = await importBundleFile(file, (p) => set({ importProgress: p }));
        const projects = await db.projects.toArray();
        projects.sort((a, b) => b.importedAt - a.importedAt);
        set({ projects, projectModalOpen: false });
        await refreshActiveData(project.id);
        get().showToast(`Imported "${project.name}" (${project.stats.fileCount} files)`);
      } catch (e) {
        get().showToast(`Import failed: ${(e as Error).message}`);
      } finally {
        set({ busyLabel: null, importProgress: null });
      }
    },

    async syncProject(projectId, source) {
      const provider = source === 'dev' ? devProvider : siteProvider;
      set({ busyLabel: 'Syncing project…', syncProgress: { phase: 'listing', done: 0, total: 0 } });
      try {
        const result = await syncRemoteProject(projectId, provider, (p) => set({ syncProgress: p }));
        const projects = await db.projects.toArray();
        projects.sort((a, b) => b.importedAt - a.importedAt);
        set({ projects });
        const wasActive = get().activeProjectId === result.project.id || !get().activeProjectId;
        if (wasActive) {
          await refreshActiveData(result.project.id);
        }
        if (result.downloaded > 0 || result.removed > 0) {
          get().showToast(`Synced "${result.project.name}": ${result.downloaded} updated, ${result.unchanged} unchanged`);
        } else {
          get().showToast(`"${result.project.name}" is up to date`);
        }
      } catch (e) {
        get().showToast(`Sync failed: ${(e as Error).message}`);
      } finally {
        set({ busyLabel: null, syncProgress: null });
      }
    },

    async deleteProject(projectId) {
      const proj = get().projects.find((p) => p.id === projectId);
      await deleteProjectData(projectId);
      const projects = await db.projects.toArray();
      projects.sort((a, b) => b.importedAt - a.importedAt);
      set({ projects });

      if (get().activeProjectId === projectId) {
        if (projects[0]) {
          await refreshActiveData(projects[0].id);
        } else {
          set({
            activeProjectId: null,
            paths: [],
            symbols: [],
            bookmarks: [],
            corpus: null,
            tabs: [],
            activeTabId: null,
            recent: [],
            history: [],
            historyIndex: -1,
            jumpTarget: null,
          });
        }
      }
      if (proj) get().showToast(`Removed "${proj.name}" from offline storage`);
    },

    async loadCorpus() {
      const { corpus, activeProjectId } = get();
      if (corpus) return corpus;
      if (!activeProjectId) return [];
      const files = await db.files.where('projectId').equals(activeProjectId).toArray();
      if (get().activeProjectId === activeProjectId) {
        set({ corpus: files });
      }
      return files;
    },

    openFile(path, opts = {}) {
      const { activeProjectId, tabs, activeTabId, recent } = get();
      if (!activeProjectId) return;

      const line = opts.line ?? 1;
      const recordHistory = opts.recordHistory ?? true;

      let nextTabs = [...tabs];
      let targetTabId: string;

      if (opts.newTab) {
        const created: Tab = { id: makeTabId(), path };
        nextTabs.push(created);
        targetTabId = created.id;
      } else {
        // Reuse existing tab showing this file if present, else replace active tab, else create new
        const existing = nextTabs.find((t) => t.path === path);
        if (existing) {
          targetTabId = existing.id;
        } else if (activeTabId) {
          const idx = nextTabs.findIndex((t) => t.id === activeTabId);
          if (idx !== -1) {
            nextTabs[idx] = { ...nextTabs[idx], path };
            targetTabId = nextTabs[idx].id;
          } else {
            const created: Tab = { id: makeTabId(), path };
            nextTabs.push(created);
            targetTabId = created.id;
          }
        } else {
          const created: Tab = { id: makeTabId(), path };
          nextTabs.push(created);
          targetTabId = created.id;
        }
      }

      const nextRecent = [path, ...recent.filter((p) => p !== path)].slice(0, 25);
      writeJson(RECENT_KEY(activeProjectId), nextRecent);
      persistTabs(activeProjectId, nextTabs, targetTabId);

      // On narrow/portrait iPad, auto-close overlay sidebar after picking a file
      const shouldCloseSidebar = typeof window !== 'undefined' && window.innerWidth < 900;

      set({
        tabs: nextTabs,
        activeTabId: targetTabId,
        recent: nextRecent,
        jumpTarget: opts.line !== undefined ? { path, line, nonce: Date.now() + Math.random() } : null,
        ...(shouldCloseSidebar ? { sidebarOpen: false } : {}),
      });

      if (recordHistory) {
        pushHistory({ path, line });
      }
    },

    newTab() {
      const { activeProjectId, tabs } = get();
      if (!activeProjectId) return;
      const tab: Tab = { id: makeTabId(), path: null };
      const nextTabs = [...tabs, tab];
      persistTabs(activeProjectId, nextTabs, tab.id);
      set({ tabs: nextTabs, activeTabId: tab.id });
    },

    activateTab(id) {
      const { activeProjectId, tabs } = get();
      const tab = tabs.find((t) => t.id === id);
      if (!tab) return;
      persistTabs(activeProjectId, tabs, id);
      set({ activeTabId: id });
      if (tab.path) pushHistory({ path: tab.path, line: 1 });
    },

    closeTab(id) {
      const { activeProjectId, tabs, activeTabId } = get();
      const idx = tabs.findIndex((t) => t.id === id);
      if (idx === -1) return;
      const nextTabs = tabs.filter((t) => t.id !== id);
      let nextActive = activeTabId;
      if (activeTabId === id) {
        nextActive = nextTabs[Math.min(idx, nextTabs.length - 1)]?.id ?? null;
      }
      persistTabs(activeProjectId, nextTabs, nextActive);
      set({ tabs: nextTabs, activeTabId: nextActive });
    },

    closeOtherTabs(id) {
      const { activeProjectId, tabs } = get();
      const keep = tabs.filter((t) => t.id === id);
      persistTabs(activeProjectId, keep, keep[0]?.id ?? null);
      set({ tabs: keep, activeTabId: keep[0]?.id ?? null });
    },

    closeAllTabs() {
      const { activeProjectId } = get();
      persistTabs(activeProjectId, [], null);
      set({ tabs: [], activeTabId: null });
    },

    goBack() {
      const { history, historyIndex } = get();
      if (historyIndex <= 0) return;
      const nextIdx = historyIndex - 1;
      const entry = history[nextIdx];
      set({ historyIndex: nextIdx });
      get().openFile(entry.path, { line: entry.line, recordHistory: false });
    },

    goForward() {
      const { history, historyIndex } = get();
      if (historyIndex < 0 || historyIndex >= history.length - 1) return;
      const nextIdx = historyIndex + 1;
      const entry = history[nextIdx];
      set({ historyIndex: nextIdx });
      get().openFile(entry.path, { line: entry.line, recordHistory: false });
    },

    async toggleBookmark(path, line, label) {
      const { activeProjectId, bookmarks } = get();
      if (!activeProjectId) return;
      const id = line !== undefined ? `${path}:${line}` : path;
      const existing = bookmarks.find((b) => b.id === id);
      if (existing) {
        await db.bookmarks.delete([activeProjectId, id]);
        set({ bookmarks: bookmarks.filter((b) => b.id !== id) });
        get().showToast(line ? `Removed bookmark at line ${line}` : 'Unpinned file');
      } else {
        const bm: Bookmark = {
          id,
          projectId: activeProjectId,
          path,
          line,
          label,
          createdAt: Date.now(),
        };
        await db.bookmarks.put(bm);
        set({ bookmarks: [...bookmarks, bm] });
        get().showToast(line ? `Bookmarked line ${line}` : 'Pinned file to Bookmarks');
      }
    },

    async removeBookmark(id) {
      const { activeProjectId, bookmarks } = get();
      if (!activeProjectId) return;
      await db.bookmarks.delete([activeProjectId, id]);
      set({ bookmarks: bookmarks.filter((b) => b.id !== id) });
    },

    async clearBookmarks() {
      const { activeProjectId } = get();
      if (!activeProjectId) return;
      await db.bookmarks.where('projectId').equals(activeProjectId).delete();
      set({ bookmarks: [] });
      get().showToast('Cleared bookmarks for this project');
    },

    setSidebarOpen: (open) => set({ sidebarOpen: open }),
    setSidebarTab: (tab) => set({ sidebarTab: tab }),
    setQuickOpen: (open, mode) =>
      set((s) => ({ quickOpen: open, quickInitialMode: mode ?? (open ? 'files' : s.quickInitialMode) })),
    setProjectModalOpen: (open) => set({ projectModalOpen: open }),
    setSettingsOpen: (open) => set({ settingsOpen: open }),
    setOutlineOpen: (open) => set({ outlineOpen: open }),

    showToast(message) {
      clearTimeout(toastTimer);
      const id = Date.now();
      set({ toast: { id, message } });
      toastTimer = setTimeout(() => {
        if (get().toast?.id === id) set({ toast: null });
      }, 3200);
    },
  };
});
