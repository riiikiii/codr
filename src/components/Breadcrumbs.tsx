import type { ReactNode } from 'react';
import type { SymbolDef } from '../converter/types.ts';
import { useStore } from '../state/store.ts';
import { Icon, SymbolBadge } from './Icon.tsx';

export function Breadcrumbs({
  path,
  activeSymbol,
  langLabel,
  lineCount,
  linkCount,
  rightAction,
}: {
  path: string;
  activeSymbol?: SymbolDef;
  langLabel: string;
  lineCount: number;
  linkCount: number;
  rightAction?: ReactNode;
}) {
  const { setOutlineOpen } = useStore.getState();
  const parts = path.split('/');

  return (
    <div className="breadcrumbs" aria-label="File path">
      <div className="bc-path">
        {parts.map((part, i) => (
          <span key={`${part}-${i}`} className="bc-seg">
            {i > 0 && <Icon name="chevron" size={12} className="bc-sep" />}
            <span className={i === parts.length - 1 ? 'bc-file' : 'bc-dir'}>{part}</span>
          </span>
        ))}
        {activeSymbol && (
          <button className="bc-symbol" onClick={() => setOutlineOpen(true)} title="Show file outline (⇧⌘O)">
            <Icon name="chevron" size={12} className="bc-sep" />
            <SymbolBadge kind={activeSymbol.kind} />
            <span>{activeSymbol.container ? `${activeSymbol.container}.${activeSymbol.name}` : activeSymbol.name}</span>
          </button>
        )}
      </div>
      <div className="bc-right">
        {rightAction}
        <div className="bc-meta">
          <span>{langLabel}</span>
          <span>·</span>
          <span>{lineCount} ln</span>
          {linkCount > 0 && (
            <>
              <span>·</span>
              <span title="Clickable symbol & import hyperlinks in this file">{linkCount} links</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
