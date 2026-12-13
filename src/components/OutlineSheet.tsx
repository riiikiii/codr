import { useMemo, useState } from 'react';
import { useStore } from '../state/store.ts';
import { baseName } from '../util/paths.ts';
import { Icon, SymbolBadge } from './Icon.tsx';

export function OutlineSheet() {
  const open = useStore((s) => s.outlineOpen);
  const activePath = useStore((s) => s.tabs.find((t) => t.id === s.activeTabId)?.path ?? null);
  const symbols = useStore((s) => s.symbols);
  const { setOutlineOpen, openFile } = useStore.getState();
  const [filter, setFilter] = useState('');

  const fileSymbols = useMemo(() => {
    if (!activePath) return [];
    const list = symbols.filter((s) => s.file === activePath);
    if (!filter.trim()) return list;
    const q = filter.trim().toLowerCase();
    return list.filter((s) => s.name.toLowerCase().includes(q) || s.container?.toLowerCase().includes(q));
  }, [symbols, activePath, filter]);

  if (!open || !activePath) return null;

  return (
    <div className="modal-backdrop right" onClick={() => setOutlineOpen(false)}>
      <aside className="outline-drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="File symbol outline">
        <div className="sheet-head">
          <div>
            <h3>Outline</h3>
            <div className="muted small ellipsis">{baseName(activePath)}</div>
          </div>
          <button className="icon-btn small" onClick={() => setOutlineOpen(false)} aria-label="Close outline">
            <Icon name="close" size={16} />
          </button>
        </div>

        {symbols.some((s) => s.file === activePath) && (
          <div className="outline-filter">
            <div className="sb-filter">
              <Icon name="search" size={14} className="muted" />
              <input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter symbols…"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
              />
            </div>
          </div>
        )}

        <div className="outline-body">
          {fileSymbols.length === 0 ? (
            <div className="tree-empty">No symbols indexed in this file.</div>
          ) : (
            <ul className="outline-list">
              {fileSymbols.map((sym, i) => (
                <li key={`${sym.name}-${sym.line}-${i}`}>
                  <button
                    className={`outline-row ${sym.container ? 'nested' : ''}`}
                    onClick={() => {
                      setOutlineOpen(false);
                      openFile(activePath, { line: sym.line });
                    }}
                  >
                    <SymbolBadge kind={sym.kind} />
                    <span className="outline-name ellipsis">{sym.name}</span>
                    <span className="outline-ln">:{sym.line}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
