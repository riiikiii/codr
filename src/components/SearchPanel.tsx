import { useEffect, useMemo, useState } from 'react';
import { searchCodebase } from '../code/search.ts';
import { useStore } from '../state/store.ts';
import { baseName, dirName } from '../util/paths.ts';
import { FileBadge, Icon } from './Icon.tsx';

export function SearchPanel() {
  const corpus = useStore((s) => s.corpus);
  const { loadCorpus, openFile } = useStore.getState();
  const [query, setQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [regex, setRegex] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!corpus) loadCorpus();
  }, [corpus, loadCorpus]);

  const { results, totalMatches, regexError } = useMemo(() => {
    if (!corpus || query.trim().length < 2) return { results: [], totalMatches: 0, regexError: undefined };
    return searchCodebase(corpus, query, { caseSensitive, regex, maxFiles: 60, maxMatchesPerFile: 10 });
  }, [corpus, query, caseSensitive, regex]);

  const toggleGroup = (path: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  return (
    <div className="search-panel">
      <div className="search-controls">
        <div className="sb-filter">
          <Icon name="search" size={15} className="muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search in codebase…"
            aria-label="Search in codebase"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
          {query && (
            <button className="icon-btn small" onClick={() => setQuery('')} aria-label="Clear search">
              <Icon name="close" size={14} />
            </button>
          )}
        </div>
        <div className="search-flags">
          <button
            className={`flag-btn ${caseSensitive ? 'on' : ''}`}
            onClick={() => setCaseSensitive((v) => !v)}
            title="Match Case"
            aria-pressed={caseSensitive}
          >
            Aa
          </button>
          <button
            className={`flag-btn ${regex ? 'on' : ''}`}
            onClick={() => setRegex((v) => !v)}
            title="Use Regular Expression"
            aria-pressed={regex}
          >
            .*
          </button>
          {query.trim().length >= 2 && !regexError && (
            <span className="search-summary">
              {totalMatches} {totalMatches === 1 ? 'hit' : 'hits'} in {results.length} {results.length === 1 ? 'file' : 'files'}
            </span>
          )}
        </div>
        {regexError && <div className="search-error">{regexError}</div>}
      </div>

      <div className="search-results">
        {!corpus && <div className="tree-empty">Loading offline index…</div>}
        {corpus && query.trim().length < 2 && <div className="tree-empty">Type at least 2 characters to search every file offline.</div>}
        {corpus && query.trim().length >= 2 && !regexError && results.length === 0 && (
          <div className="tree-empty">No matches for “{query}”</div>
        )}
        {results.map((group) => {
          const isClosed = collapsed.has(group.path);
          return (
            <div className="search-group" key={group.path}>
              <button className="search-group-head" onClick={() => toggleGroup(group.path)} title={group.path}>
                <Icon name="chevron" size={12} className={`chev ${isClosed ? '' : 'open'}`} />
                <FileBadge path={group.path} />
                <span className="ellipsis name">{baseName(group.path)}</span>
                {dirName(group.path) && <span className="dir ellipsis">{dirName(group.path)}</span>}
                <span className="count">{group.matches.length}</span>
              </button>
              {!isClosed && (
                <ul className="search-hits">
                  {group.matches.map((m) => (
                    <li key={`${group.path}:${m.line}`}>
                      <button
                        className="search-hit"
                        onClick={(e) => openFile(group.path, { line: m.line, newTab: e.metaKey || e.ctrlKey })}
                      >
                        <span className="hit-ln">{m.line}</span>
                        <span className="hit-code">
                          {m.text.slice(0, m.matchStart)}
                          <mark>{m.text.slice(m.matchStart, m.matchEnd)}</mark>
                          {m.text.slice(m.matchEnd)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
