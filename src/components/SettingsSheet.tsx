import { useEffect, useState } from 'react';
import { useStore } from '../state/store.ts';
import { getProjectStorageBytes } from '../storage/db.ts';
import { formatBytes } from '../util/paths.ts';
import { Icon } from './Icon.tsx';

export function SettingsSheet() {
  const open = useStore((s) => s.settingsOpen);
  const project = useStore((s) => s.projects.find((p) => p.id === s.activeProjectId));
  const bookmarks = useStore((s) => s.bookmarks);
  const { setSettingsOpen, setProjectModalOpen, clearBookmarks } = useStore.getState();
  const [bytes, setBytes] = useState<number | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);

  useEffect(() => {
    if (!open) return;
    if (project) {
      getProjectStorageBytes(project.id).then(setBytes).catch(() => setBytes(null));
    } else {
      setBytes(null);
    }
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  }, [open, project]);

  if (!open) return null;

  const topLanguages = project
    ? Object.entries(project.stats.languages)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
    : [];

  return (
    <div className="modal-backdrop center" onClick={() => setSettingsOpen(false)}>
      <div className="modal-card compact" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Settings">
        <div className="sheet-head">
          <h3>Settings & Storage</h3>
          <button className="icon-btn small" onClick={() => setSettingsOpen(false)} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="modal-body">
          {project && (
            <section className="modal-section">
              <div className="section-title">Active Codebase</div>
              <div className="info-grid">
                <div>
                  <span className="muted small">Project</span>
                  <strong>{project.name}</strong>
                </div>
                <div>
                  <span className="muted small">Offline size</span>
                  <strong>{bytes !== null ? formatBytes(bytes) : '…'}</strong>
                </div>
                <div>
                  <span className="muted small">Files / Lines</span>
                  <strong>
                    {project.stats.fileCount} / {project.stats.totalLines.toLocaleString()}
                  </strong>
                </div>
                <div>
                  <span className="muted small">Indexed Symbols</span>
                  <strong>{project.stats.symbolCount.toLocaleString()}</strong>
                </div>
              </div>
              {topLanguages.length > 0 && (
                <div className="lang-pills">
                  {topLanguages.map(([lang, count]) => (
                    <span key={lang} className="lang-pill">
                      {lang} <span className="muted">{count}</span>
                    </span>
                  ))}
                </div>
              )}
            </section>
          )}

          <section className="modal-section">
            <div className="section-title">Offline Status</div>
            <div className="row-between">
              <span className="small">Network status</span>
              <span className="badge-pill">{navigator.onLine ? 'Online' : 'Offline Mode'}</span>
            </div>
            {persisted !== null && (
              <div className="row-between" style={{ marginTop: 8 }}>
                <span className="small">Persistent device storage</span>
                <span className="muted small">{persisted ? 'Granted' : 'Standard (Home Screen PWAs exempt from 7-day sweep)'}</span>
              </div>
            )}
          </section>

          <section className="modal-section">
            <div className="section-title">Keyboard Shortcuts</div>
            <div className="shortcut-grid">
              <span>Quick Open / Search</span>
              <kbd>⌘K</kbd>
              <span>Go to Symbol</span>
              <kbd>⌘K then @</kbd>
              <span>File Outline</span>
              <kbd>⇧⌘O</kbd>
              <span>Back / Forward</span>
              <kbd>⌥← / ⌥→</kbd>
              <span>Toggle Sidebar</span>
              <kbd>⌘\</kbd>
              <span>New / Close Tab</span>
              <kbd>⌘T / ⌘W</kbd>
            </div>
          </section>

          <div className="modal-actions">
            <button
              className="btn"
              onClick={() => {
                setSettingsOpen(false);
                setProjectModalOpen(true);
              }}
            >
              Manage Codebases
            </button>
            {bookmarks.length > 0 && (
              <button className="btn danger" onClick={() => clearBookmarks()}>
                Clear Bookmarks ({bookmarks.length})
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
