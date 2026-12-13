import { useStore } from '../state/store.ts';
import { baseName, dirName } from '../util/paths.ts';
import { BrandMark, FileBadge, Icon, SymbolBadge } from './Icon.tsx';

export function Home() {
  const project = useStore((s) => s.projects.find((p) => p.id === s.activeProjectId));
  const recent = useStore((s) => s.recent);
  const paths = useStore((s) => s.paths);
  const symbols = useStore((s) => s.symbols);
  const bookmarks = useStore((s) => s.bookmarks);
  const devProjectInfo = useStore((s) => s.devProjectInfo);
  const hostedProjects = useStore((s) => s.hostedProjects);
  const { openFile, setProjectModalOpen, setQuickOpen, syncProject } = useStore.getState();

  const topTypes = symbols
    .filter((s) => s.kind === 'class' || s.kind === 'interface' || s.kind === 'struct' || s.kind === 'trait')
    .slice(0, 10);

  if (!project) {
    return (
      <div className="home">
        <div className="home-hero">
          <BrandMark size={64} />
          <h1>Codr</h1>
          <p className="muted">
            Offline-first codebase explorer for iPad. Syntax highlighting, VS Code file navigation, and clickable class &amp; symbol hyperlinks.
          </p>
          <div className="home-cta">
            <button className="btn primary lg" onClick={() => setProjectModalOpen(true)}>
              <Icon name="upload" size={18} />
              Import .codr.gz Bundle
            </button>
            {devProjectInfo && (
              <button className="btn lg" onClick={() => syncProject(devProjectInfo.id, 'dev')}>
                Load Sample Codebase
              </button>
            )}
            {!devProjectInfo && hostedProjects.length > 0 && (
              <button className="btn lg" onClick={() => syncProject(hostedProjects[0].id, 'site')}>
                Download {hostedProjects[0].name}
              </button>
            )}
          </div>
          <div className="cli-hint" style={{ marginTop: 28, textAlign: 'left' }}>
            <div className="muted small">Convert any local folder into an offline bundle:</div>
            <code>npm run convert -- C:\path\to\your-repo</code>
          </div>
        </div>
      </div>
    );
  }

  const quickFiles = recent.length > 0 ? recent.slice(0, 8) : paths.slice(0, 8);

  return (
    <div className="home">
      <div className="home-dashboard">
        <div className="home-dash-head">
          <BrandMark size={42} />
          <div>
            <h2>{project.name}</h2>
            <p className="muted small">
              {project.stats.fileCount} files · {project.stats.totalLines.toLocaleString()} lines ·{' '}
              {project.stats.symbolCount.toLocaleString()} indexed symbols
            </p>
          </div>
        </div>

        <div className="home-quick-actions">
          <button className="quick-card" onClick={() => setQuickOpen(true, 'files')}>
            <Icon name="search" size={18} />
            <div>
              <strong>Quick Open</strong>
              <span className="muted small">Jump to any file (⌘K)</span>
            </div>
          </button>
          <button className="quick-card" onClick={() => setQuickOpen(true, 'symbols')}>
            <Icon name="code" size={18} />
            <div>
              <strong>Go to Symbol</strong>
              <span className="muted small">Browse classes &amp; types (@)</span>
            </div>
          </button>
          <button className="quick-card" onClick={() => setProjectModalOpen(true)}>
            <Icon name="upload" size={18} />
            <div>
              <strong>Switch / Import</strong>
              <span className="muted small">Load another codebase</span>
            </div>
          </button>
        </div>

        <div className="home-columns">
          <section className="home-panel">
            <h3>{recent.length > 0 ? 'Recent Files' : 'Project Files'}</h3>
            <ul className="home-list">
              {quickFiles.map((p) => (
                <li key={p}>
                  <button className="home-row" onClick={() => openFile(p)}>
                    <FileBadge path={p} />
                    <span className="name ellipsis">{baseName(p)}</span>
                    {dirName(p) && <span className="dir ellipsis">{dirName(p)}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {topTypes.length > 0 && (
            <section className="home-panel">
              <h3>Classes &amp; Types</h3>
              <ul className="home-list">
                {topTypes.map((sym, i) => (
                  <li key={`${sym.file}:${sym.line}:${i}`}>
                    <button className="home-row" onClick={() => openFile(sym.file, { line: sym.line })}>
                      <SymbolBadge kind={sym.kind} />
                      <span className="name ellipsis">{sym.name}</span>
                      <span className="dir ellipsis">
                        {baseName(sym.file)}:{sym.line}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {bookmarks.length > 0 && (
            <section className="home-panel">
              <h3>Bookmarks</h3>
              <ul className="home-list">
                {bookmarks.slice(0, 8).map((b) => (
                  <li key={b.id}>
                    <button className="home-row" onClick={() => openFile(b.path, { line: b.line })}>
                      <Icon name="bookmark-filled" size={14} className="accent-ico" />
                      <span className="name ellipsis">
                        {baseName(b.path)}
                        {b.line ? `:${b.line}` : ''}
                      </span>
                      {b.label && <span className="dir ellipsis">{b.label}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
