import { useEffect, useState } from 'react';
import { findReferencesInFiles, type ReferenceHit } from '../code/search.ts';
import type { SymbolDef } from '../converter/types.ts';
import { useStore } from '../state/store.ts';
import { baseName, dirName } from '../util/paths.ts';
import { FileBadge, Icon, SymbolBadge } from './Icon.tsx';

export type PopoverState =
  | { kind: 'definitions'; symbolName: string; defIndices: number[]; x: number; y: number }
  | { kind: 'references'; defIndex: number; x: number; y: number };

export function DefinitionPopover({ state, onClose }: { state: PopoverState; onClose: () => void }) {
  const symbols = useStore((s) => s.symbols);
  const { openFile, loadCorpus } = useStore.getState();
  const [refs, setRefs] = useState<ReferenceHit[] | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (state.kind !== 'references') return;
    let cancelled = false;
    setRefs(null);
    loadCorpus().then((files) => {
      if (cancelled) return;
      setRefs(findReferencesInFiles(files, state.defIndex, 100));
    });
    return () => {
      cancelled = true;
    };
  }, [state, loadCorpus]);

  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const style: React.CSSProperties = narrow
    ? {}
    : {
        left: Math.max(12, Math.min(state.x - 160, window.innerWidth - 440)),
        top: Math.max(54, Math.min(state.y + 14, window.innerHeight - 360)),
      };

  const jump = (file: string, line: number, newTab: boolean) => {
    onClose();
    openFile(file, { line, newTab });
  };

  if (state.kind === 'definitions') {
    const defs = state.defIndices.map((idx) => ({ idx, def: symbols[idx] })).filter((x): x is { idx: number; def: SymbolDef } => !!x.def);
    return (
      <div className={`def-backdrop ${narrow ? 'sheet-mode' : ''}`} onClick={onClose}>
        <div className="def-popover" style={style} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Go to definition">
          <div className="def-head">
            <span className="def-title">
              Definitions for <code>{state.symbolName}</code>
            </span>
            <span className="muted small">{defs.length}</span>
            <button className="icon-btn small" onClick={onClose} aria-label="Close">
              <Icon name="close" size={14} />
            </button>
          </div>
          <ul className="def-list">
            {defs.map(({ idx, def }) => (
              <li key={idx}>
                <button className="def-row" onClick={(e) => jump(def.file, def.line, e.metaKey || e.ctrlKey)}>
                  <SymbolBadge kind={def.kind} />
                  <span className="def-row-main">
                    <span className="def-row-top">
                      <span className="def-name">{def.container ? `${def.container}.${def.name}` : def.name}</span>
                      <span className="def-loc">
                        {baseName(def.file)}:{def.line}
                      </span>
                    </span>
                    {dirName(def.file) && <span className="def-dir ellipsis">{dirName(def.file)}</span>}
                    {def.signature && <code className="def-sig ellipsis">{def.signature}</code>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  const def = symbols[state.defIndex];
  if (!def) return null;

  return (
    <div className={`def-backdrop ${narrow ? 'sheet-mode' : ''}`} onClick={onClose}>
      <div className="def-popover" style={style} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Symbol references">
        <div className="def-head">
          <SymbolBadge kind={def.kind} />
          <span className="def-title ellipsis">
            <strong>{def.container ? `${def.container}.${def.name}` : def.name}</strong>
          </span>
          <span className="muted small">{refs ? `${refs.length} refs` : '…'}</span>
          <button className="icon-btn small" onClick={onClose} aria-label="Close">
            <Icon name="close" size={14} />
          </button>
        </div>
        {def.signature && <div className="def-banner-sig">{def.signature}</div>}
        <ul className="def-list">
          {refs === null && <li className="def-empty">Scanning project references…</li>}
          {refs && refs.length === 0 && <li className="def-empty">No references found in this codebase.</li>}
          {refs?.map((r, i) => (
            <li key={`${r.file}:${r.line}:${r.col}:${i}`}>
              <button className="def-row" onClick={(e) => jump(r.file, r.line, e.metaKey || e.ctrlKey)}>
                <FileBadge path={r.file} />
                <span className="def-row-main">
                  <span className="def-row-top">
                    <span className="def-name ellipsis">{baseName(r.file)}</span>
                    <span className="def-loc">:{r.line}</span>
                  </span>
                  {dirName(r.file) && <span className="def-dir ellipsis">{dirName(r.file)}</span>}
                  <code className="def-sig ellipsis">{r.lineText}</code>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
