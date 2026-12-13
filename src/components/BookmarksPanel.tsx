import { useStore } from '../state/store.ts';
import { baseName, dirName } from '../util/paths.ts';
import { FileBadge, Icon } from './Icon.tsx';

export function BookmarksPanel() {
  const bookmarks = useStore((s) => s.bookmarks);
  const { openFile, removeBookmark } = useStore.getState();

  const pinnedFiles = bookmarks.filter((b) => b.line === undefined);
  const savedLines = bookmarks.filter((b) => b.line !== undefined);

  if (!bookmarks.length) {
    return (
      <div className="tree-empty">
        No bookmarks yet.
        <p className="muted small" style={{ marginTop: 8 }}>
          Tap the bookmark icon in the toolbar to pin a file, or tap any line number in the gutter to bookmark that line offline.
        </p>
      </div>
    );
  }

  return (
    <div className="bookmarks-panel">
      {pinnedFiles.length > 0 && (
        <section className="bm-section">
          <div className="bm-heading">Pinned Files</div>
          <ul className="bm-list">
            {pinnedFiles.map((b) => (
              <li key={b.id} className="bm-row">
                <button className="bm-open" onClick={(e) => openFile(b.path, { newTab: e.metaKey || e.ctrlKey })} title={b.path}>
                  <FileBadge path={b.path} />
                  <span className="bm-text">
                    <span className="name ellipsis">{baseName(b.path)}</span>
                    {dirName(b.path) && <span className="dir ellipsis">{dirName(b.path)}</span>}
                  </span>
                </button>
                <button className="icon-btn small" onClick={() => removeBookmark(b.id)} aria-label="Remove bookmark" title="Remove">
                  <Icon name="close" size={14} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {savedLines.length > 0 && (
        <section className="bm-section">
          <div className="bm-heading">Bookmarked Lines</div>
          <ul className="bm-list">
            {savedLines.map((b) => (
              <li key={b.id} className="bm-row">
                <button
                  className="bm-open"
                  onClick={(e) => openFile(b.path, { line: b.line, newTab: e.metaKey || e.ctrlKey })}
                  title={`${b.path}:${b.line}`}
                >
                  <FileBadge path={b.path} />
                  <span className="bm-text">
                    <span className="name ellipsis">
                      {baseName(b.path)}
                      <span className="bm-ln">:{b.line}</span>
                    </span>
                    {b.label && <span className="bm-preview ellipsis">{b.label}</span>}
                  </span>
                </button>
                <button className="icon-btn small" onClick={() => removeBookmark(b.id)} aria-label="Remove bookmark" title="Remove">
                  <Icon name="close" size={14} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
