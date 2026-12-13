import { useEffect, useMemo, useRef, useState } from 'react';
import { searchCodebase, searchSymbols } from '../code/search.ts';
import type { SymbolDef } from '../converter/types.ts';
import { useStore } from '../state/store.ts';
import { fuzzyFilter } from '../util/fuzzy.ts';
import { baseName, dirName } from '../util/paths.ts';
import { FileBadge, Icon, SymbolBadge } from './Icon.tsx';

type Mode = 'files' | 'symbols' | 'text';

type PaletteRow =
  | { type: 'file'; path: string }
  | { type: 'symbol'; def: SymbolDef }
  | { type: 'text'; path: string; line: number; text: string; matchStart: number; matchEnd: number };

export function QuickSwitcher() {
  const open = useStore((s) => s.quickOpen);
  const initialMode = useStore((s) => s.quickInitialMode);
  const paths = useStore((s) => s.paths);
  const symbols = useStore((s) => s.symbols);
  const recent = useStore((s) => s.recent);
  const corpus = useStore((s) => s.corpus);
  const { setQuickOpen, openFile, loadCorpus } = useStore.getState();

  const [rawQuery, setRawQuery] = useState('');
  const [mode, setMode] = useState<Mode>('files');
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setRawQuery('');
      setMode(initialMode);
      setSel(0);
      setTimeout(() => inputRef.current?.focus(), 10);
      if (!corpus) loadCorpus();
    }
  }, [open, initialMode, corpus, loadCorpus]);

  // Allow keyboard prefixes `@` for symbols and `/` for text search
  const effectiveMode: Mode = rawQuery.startsWith('@') ? 'symbols' : rawQuery.startsWith('/') ? 'text' : mode;
  const query = rawQuery.startsWith('@') || rawQuery.startsWith('/') ? rawQuery.slice(1) : rawQuery;

  const rows = useMemo<PaletteRow[]>(() => {
    if (effectiveMode === 'files') {
      if (!query.trim()) {
        const have = new Set(paths);
        const list = recent.filter((p) => have.has(p)).slice(0, 15);
        return (list.length ? list : paths.slice(0, 20)).map((path) => ({ type: 'file', path }));
      }
      return fuzzyFilter(query, paths, (p) => `${baseName(p)} ${p}`, 40).map((path) => ({ type: 'file', path }));
    }

    if (effectiveMode === 'symbols') {
      return searchSymbols(symbols, query, 50).map((h) => ({ type: 'symbol', def: h.def }));
    }

    // Text mode
    if (!corpus || query.trim().length < 2) return [];
    const { results } = searchCodebase(corpus, query, { maxFiles: 30, maxMatchesPerFile: 4 });
    const out: PaletteRow[] = [];
    for (const r of results) {
      for (const m of r.matches) {
        out.push({ type: 'text', path: r.path, line: m.line, text: m.text, matchStart: m.matchStart, matchEnd: m.matchEnd });
      }
    }
    return out;
  }, [effectiveMode, query, paths, recent, symbols, corpus]);

  useEffect(() => setSel(0), [rawQuery, mode]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  if (!open) return null;

  const choose = (row: PaletteRow, newTab = false) => {
    setQuickOpen(false);
    if (row.type === 'file') openFile(row.path, { newTab });
    else if (row.type === 'symbol') openFile(row.def.file, { line: row.def.line, newTab });
    else openFile(row.path, { line: row.line, newTab });
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    if (rawQuery.startsWith('@') || rawQuery.startsWith('/')) {
      setRawQuery(rawQuery.slice(1));
    }
    inputRef.current?.focus();
  };

  return (
    <div className="modal-backdrop top" onClick={() => setQuickOpen(false)}>
      <div className="switcher" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Quick open">
        <div className="switcher-input">
          <Icon name="search" size={18} className="muted" />
          <input
            ref={inputRef}
            autoFocus
            value={rawQuery}
            placeholder={
              effectiveMode === 'symbols'
                ? 'Jump to class, interface, function, method…'
                : effectiveMode === 'text'
                  ? 'Search text across all files…'
                  : 'Open file… (prefix @ for symbols, / for text)'
            }
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            onChange={(e) => setRawQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSel((s) => Math.min(s + 1, Math.max(0, rows.length - 1)));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSel((s) => Math.max(s - 1, 0));
              } else if (e.key === 'Enter' && rows[sel]) {
                choose(rows[sel], e.metaKey || e.ctrlKey);
              } else if (e.key === 'Escape') {
                setQuickOpen(false);
              }
            }}
          />
          <kbd className="esc" onClick={() => setQuickOpen(false)}>
            esc
          </kbd>
        </div>

        {/* Touch-friendly mode pills for iPad */}
        <div className="switcher-modes">
          <button className={`mode-pill ${effectiveMode === 'files' ? 'on' : ''}`} onClick={() => switchMode('files')}>
            Files
          </button>
          <button className={`mode-pill ${effectiveMode === 'symbols' ? 'on' : ''}`} onClick={() => switchMode('symbols')}>
            @ Symbols ({symbols.length})
          </button>
          <button className={`mode-pill ${effectiveMode === 'text' ? 'on' : ''}`} onClick={() => switchMode('text')}>
            / Full Text
          </button>
        </div>

        <div className="switcher-list" ref={listRef}>
          {rows.map((row, i) => {
            if (row.type === 'file') {
              return (
                <button
                  key={`f:${row.path}`}
                  data-i={i}
                  className={`switcher-item ${i === sel ? 'sel' : ''}`}
                  onClick={(e) => choose(row, e.metaKey || e.ctrlKey)}
                  onMouseMove={() => setSel(i)}
                >
                  <FileBadge path={row.path} />
                  <span className="switcher-text">
                    <span className="switcher-line">
                      <span className="name">{baseName(row.path)}</span>
                      {dirName(row.path) && <span className="dir ellipsis">{dirName(row.path)}</span>}
                    </span>
                  </span>
                </button>
              );
            }
            if (row.type === 'symbol') {
              return (
                <button
                  key={`s:${row.def.file}:${row.def.line}:${row.def.name}:${i}`}
                  data-i={i}
                  className={`switcher-item ${i === sel ? 'sel' : ''}`}
                  onClick={(e) => choose(row, e.metaKey || e.ctrlKey)}
                  onMouseMove={() => setSel(i)}
                >
                  <SymbolBadge kind={row.def.kind} />
                  <span className="switcher-text">
                    <span className="switcher-line">
                      <span className="name">
                        {row.def.container ? `${row.def.container}.${row.def.name}` : row.def.name}
                      </span>
                      <span className="dir ellipsis">
                        {baseName(row.def.file)}:{row.def.line}
                      </span>
                    </span>
                    {row.def.signature && <span className="snippet mono ellipsis">{row.def.signature}</span>}
                  </span>
                </button>
              );
            }
            return (
              <button
                key={`t:${row.path}:${row.line}:${i}`}
                data-i={i}
                className={`switcher-item ${i === sel ? 'sel' : ''}`}
                onClick={(e) => choose(row, e.metaKey || e.ctrlKey)}
                onMouseMove={() => setSel(i)}
              >
                <FileBadge path={row.path} />
                <span className="switcher-text">
                  <span className="switcher-line">
                    <span className="name">{baseName(row.path)}</span>
                    <span className="dir">:{row.line}</span>
                  </span>
                  <span className="snippet mono ellipsis">
                    {row.text.slice(0, row.matchStart)}
                    <mark>{row.text.slice(row.matchStart, row.matchEnd)}</mark>
                    {row.text.slice(row.matchEnd)}
                  </span>
                </span>
              </button>
            );
          })}

          {!rows.length && (
            <div className="switcher-empty">
              {effectiveMode === 'text' && query.trim().length < 2
                ? 'Type at least 2 characters to search code text offline'
                : `No matches${query.trim() ? ` for “${query}”` : ''}`}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
