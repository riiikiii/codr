import { useRef, useState } from 'react';
import { useStore } from '../state/store.ts';
import { exportProjectBundle } from '../storage/bundle.ts';
import { Icon } from './Icon.tsx';

export function ProjectModal() {
  const open = useStore((s) => s.projectModalOpen);
  const projects = useStore((s) => s.projects);
  const activeProjectId = useStore((s) => s.activeProjectId);
  const hostedProjects = useStore((s) => s.hostedProjects);
  const devProjectInfo = useStore((s) => s.devProjectInfo);
  const busyLabel = useStore((s) => s.busyLabel);
  const importProgress = useStore((s) => s.importProgress);
  const syncProgress = useStore((s) => s.syncProgress);
  const { setProjectModalOpen, selectProject, importBundle, syncProject, deleteProject, showToast } = useStore.getState();

  const fileInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  if (!open) return null;

  const handleFiles = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    await importBundle(file);
    if (fileInput.current) fileInput.current.value = '';
  };

  const handleExport = async (projectId: string) => {
    try {
      const { filename, blob } = await exportProjectBundle(projectId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      showToast(`Export failed: ${(e as Error).message}`);
    }
  };

  const storedIds = new Set(projects.map((p) => p.id));
  const availableHosted = hostedProjects.filter((p) => !storedIds.has(p.id));
  const showDevDownload = devProjectInfo && !storedIds.has(devProjectInfo.id);

  return (
    <div className="modal-backdrop center" onClick={() => !busyLabel && setProjectModalOpen(false)}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Manage codebases">
        <div className="sheet-head">
          <div>
            <h3>Codebases</h3>
            <div className="muted small">Stored offline on this device in IndexedDB</div>
          </div>
          <button className="icon-btn small" disabled={!!busyLabel} onClick={() => setProjectModalOpen(false)} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="modal-body">
          {/* Import .codr.gz / .codr.json bundle dropzone */}
          <div
            className={`dropzone ${dragging ? 'drag' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
          >
            <input
              ref={fileInput}
              type="file"
              style={{ display: 'none' }}
              onChange={(e) => handleFiles(e.target.files)}
            />
            <Icon name="upload" size={22} className="accent-ico" />
            <div className="drop-text">
              <strong>Import converted codebase bundle</strong>
              <span className="muted small">Pick a .codr.gz or .codr.json file from Files, iCloud Drive, or AirDrop</span>
            </div>
            <button className="btn primary" disabled={!!busyLabel} onClick={() => fileInput.current?.click()}>
              Choose File
            </button>
          </div>

          {busyLabel && (
            <div className="progress-banner">
              <Icon name="sync" size={16} className="spin" />
              <span>
                {busyLabel}
                {importProgress && importProgress.total > 0 && ` (${importProgress.done}/${importProgress.total} files)`}
                {syncProgress && syncProgress.total > 0 && ` (${syncProgress.done}/${syncProgress.total} files)`}
              </span>
            </div>
          )}

          {/* Offline projects already on device */}
          {projects.length > 0 && (
            <section className="modal-section">
              <div className="section-title">On This Device ({projects.length})</div>
              <ul className="project-list">
                {projects.map((p) => {
                  const isActive = p.id === activeProjectId;
                  return (
                    <li key={p.id} className={`project-item ${isActive ? 'active' : ''}`}>
                      <button
                        className="project-item-main"
                        onClick={() => {
                          selectProject(p.id);
                          setProjectModalOpen(false);
                        }}
                      >
                        <span className="project-item-name">
                          {p.name}
                          {isActive && <span className="badge-pill">Active</span>}
                          <span className="source-pill">{p.source}</span>
                        </span>
                        <span className="muted small">
                          {p.stats.fileCount} files · {p.stats.totalLines.toLocaleString()} lines · {p.stats.symbolCount.toLocaleString()} symbols
                        </span>
                      </button>
                      <div className="project-item-actions">
                        {(p.source === 'site' || p.source === 'dev') && (
                          <button
                            className="icon-btn small"
                            disabled={!!busyLabel}
                            onClick={() => syncProject(p.id, p.source as 'site' | 'dev')}
                            title="Sync updates"
                            aria-label={`Sync ${p.name}`}
                          >
                            <Icon name="sync" size={15} />
                          </button>
                        )}
                        <button
                          className="icon-btn small"
                          disabled={!!busyLabel}
                          onClick={() => handleExport(p.id)}
                          title="Export .codr.gz bundle"
                          aria-label={`Export ${p.name}`}
                        >
                          <Icon name="download" size={15} />
                        </button>
                        <button
                          className="icon-btn small danger-hover"
                          disabled={!!busyLabel}
                          onClick={() => deleteProject(p.id)}
                          title="Remove from device"
                          aria-label={`Delete ${p.name}`}
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Hosted / Dev projects available to sync */}
          {(availableHosted.length > 0 || showDevDownload) && (
            <section className="modal-section">
              <div className="section-title">Available to Sync</div>
              <ul className="project-list">
                {showDevDownload && devProjectInfo && (
                  <li className="project-item">
                    <div className="project-item-main">
                      <span className="project-item-name">
                        {devProjectInfo.name} <span className="source-pill">dev</span>
                      </span>
                      <span className="muted small">Local dev server codebase</span>
                    </div>
                    <button
                      className="btn"
                      disabled={!!busyLabel}
                      onClick={() => syncProject(devProjectInfo.id, 'dev')}
                    >
                      Load Offline
                    </button>
                  </li>
                )}
                {availableHosted.map((hp) => (
                  <li key={hp.id} className="project-item">
                    <div className="project-item-main">
                      <span className="project-item-name">
                        {hp.name} <span className="source-pill">hosted</span>
                      </span>
                      <span className="muted small">
                        {hp.stats.fileCount} files · {hp.stats.symbolCount} symbols
                      </span>
                    </div>
                    <button className="btn" disabled={!!busyLabel} onClick={() => syncProject(hp.id, 'site')}>
                      Download
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="cli-hint">
            <div className="muted small">Convert any local folder on your PC:</div>
            <code>npm run convert -- C:\path\to\repo</code>
          </div>
        </div>
      </div>
    </div>
  );
}
