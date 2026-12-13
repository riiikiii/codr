import { useState } from 'react';
import { useStore } from '../state/store.ts';
import { BookmarksPanel } from './BookmarksPanel.tsx';
import { FileTree } from './FileTree.tsx';
import { BrandMark, Icon } from './Icon.tsx';
import { SearchPanel } from './SearchPanel.tsx';

export function Sidebar() {
  const project = useStore((s) => s.projects.find((p) => p.id === s.activeProjectId));
  const sidebarTab = useStore((s) => s.sidebarTab);
  const paths = useStore((s) => s.paths);
  const symbols = useStore((s) => s.symbols);
  const bookmarks = useStore((s) => s.bookmarks);
  const busyLabel = useStore((s) => s.busyLabel);
  const syncProgress = useStore((s) => s.syncProgress);
  const { setSidebarTab, setProjectModalOpen, setSettingsOpen, syncProject } = useStore.getState();
  const [filter, setFilter] = useState('');

  const canSync = project && (project.source === 'site' || project.source === 'dev');

  return (
    <>
      <div className="sb-head">
        <button className="project-switch" onClick={() => setProjectModalOpen(true)} title="Switch or import codebase">
          <BrandMark size={30} />
          <span className="project-meta">
            <span className="project-title ellipsis">{project?.name ?? 'Codr'}</span>
            <span className="project-sub">
              {project ? `${paths.length} files · ${symbols.length} symbols` : 'No project loaded'}
            </span>
          </span>
          <Icon name="chevron" size={14} className="rot90 muted" />
        </button>
        {canSync ? (
          <button
            className="icon-btn small"
            disabled={!!busyLabel}
            onClick={() => syncProject(project.id, project.source as 'site' | 'dev')}
            aria-label="Sync project"
            title="Sync latest changes"
          >
            <Icon name="sync" size={16} className={busyLabel ? 'spin' : ''} />
          </button>
        ) : (
          <button
            className="icon-btn small"
            onClick={() => setProjectModalOpen(true)}
            aria-label="Import codebase"
            title="Import .codr.gz bundle"
          >
            <Icon name="upload" size={16} />
          </button>
        )}
      </div>

      {/* VS Code-style Explorer / Search / Bookmarks tab switcher */}
      <div className="sb-tabs" role="tablist" aria-label="Sidebar views">
        <button
          role="tab"
          aria-selected={sidebarTab === 'files'}
          className={`sb-tab ${sidebarTab === 'files' ? 'active' : ''}`}
          onClick={() => setSidebarTab('files')}
        >
          <Icon name="files" size={15} />
          <span>Files</span>
        </button>
        <button
          role="tab"
          aria-selected={sidebarTab === 'search'}
          className={`sb-tab ${sidebarTab === 'search' ? 'active' : ''}`}
          onClick={() => setSidebarTab('search')}
        >
          <Icon name="search" size={15} />
          <span>Search</span>
        </button>
        <button
          role="tab"
          aria-selected={sidebarTab === 'bookmarks'}
          className={`sb-tab ${sidebarTab === 'bookmarks' ? 'active' : ''}`}
          onClick={() => setSidebarTab('bookmarks')}
        >
          <Icon name="bookmark" size={15} />
          <span>Saved</span>
          {bookmarks.length > 0 && <span className="pill-count">{bookmarks.length}</span>}
        </button>
      </div>

      {sidebarTab === 'files' && paths.length > 0 && (
        <div className="sb-filter-wrap">
          <div className="sb-filter">
            <Icon name="outline" size={14} className="muted" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter files…"
              aria-label="Filter files"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
            {filter && (
              <button className="icon-btn small" onClick={() => setFilter('')} aria-label="Clear filter">
                <Icon name="close" size={14} />
              </button>
            )}
          </div>
        </div>
      )}

      <div className="sb-body">
        {sidebarTab === 'files' && <FileTree filter={filter} />}
        {sidebarTab === 'search' && <SearchPanel />}
        {sidebarTab === 'bookmarks' && <BookmarksPanel />}
      </div>

      <div className="sb-foot">
        <div className="sb-status ellipsis">
          {busyLabel
            ? syncProgress && syncProgress.total > 0
              ? `Downloading ${syncProgress.done}/${syncProgress.total}`
              : busyLabel
            : project
              ? project.source === 'bundle'
                ? 'Stored offline on device'
                : 'Synced offline'
              : 'Offline ready'}
        </div>
        <button className="icon-btn small" onClick={() => setSettingsOpen(true)} aria-label="Settings" title="Settings">
          <Icon name="settings" size={17} />
        </button>
      </div>
    </>
  );
}
