import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { highlightCodeWithLinks, type HighlightedLine, type HighlightToken } from '../code/highlight.ts';
import { isMarkdownPath } from '../code/markdown.ts';
import { detectLanguage } from '../converter/languages.ts';
import type { SymbolDef } from '../converter/types.ts';
import { usePrefs } from '../state/prefs.ts';
import { useStore } from '../state/store.ts';
import { getProjectFile, type StoredFile } from '../storage/db.ts';
import { Breadcrumbs } from './Breadcrumbs.tsx';
import { DefinitionPopover, type PopoverState } from './DefinitionPopover.tsx';
import { MarkdownViewer } from './MarkdownViewer.tsx';

const CHUNK_LINES = 60;

export function CodeViewer({ projectId, path, active }: { projectId: string; path: string; active: boolean }) {
  const isMarkdown = isMarkdownPath(path);
  const [mdMode, setMdMode] = useState<'preview' | 'source'>('preview');
  const [file, setFile] = useState<StoredFile | null>(null);
  const [missing, setMissing] = useState(false);
  const [flashLine, setFlashLine] = useState<number | null>(null);
  const [popover, setPopover] = useState<PopoverState | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const symbols = useStore((s) => s.symbols);
  const bookmarks = useStore((s) => s.bookmarks);
  const jumpTarget = useStore((s) => s.jumpTarget);
  const wordWrap = usePrefs((s) => s.wordWrap);
  const { openFile, toggleBookmark } = useStore.getState();

  // Load file from IndexedDB
  useEffect(() => {
    let cancelled = false;
    setMissing(false);
    getProjectFile(projectId, path).then((f) => {
      if (cancelled) return;
      if (f) setFile(f);
      else {
        setFile(null);
        setMissing(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [projectId, path]);

  const fileDefs = useMemo(() => {
    const out: { def: SymbolDef; index: number }[] = [];
    for (let i = 0; i < symbols.length; i++) {
      if (symbols[i].file === path) out.push({ def: symbols[i], index: i });
    }
    return out;
  }, [symbols, path]);

  // Reset to rendered preview whenever opening a Markdown file (unless jumping to a specific line > 1)
  useEffect(() => {
    if (isMarkdown) {
      setMdMode(jumpTarget && jumpTarget.path === path && jumpTarget.line > 1 ? 'source' : 'preview');
    }
  }, [path, isMarkdown, jumpTarget]);

  const highlightedLines = useMemo(() => {
    if (!file || (isMarkdown && mdMode === 'preview')) return [];
    return highlightCodeWithLinks(file.content, file.lang, file.links, fileDefs);
  }, [file, fileDefs, isMarkdown, mdMode]);

  const chunks = useMemo(() => {
    const out: HighlightedLine[][] = [];
    for (let i = 0; i < highlightedLines.length; i += CHUNK_LINES) {
      out.push(highlightedLines.slice(i, i + CHUNK_LINES));
    }
    return out;
  }, [highlightedLines]);

  const bookmarkedLines = useMemo(() => {
    const set = new Set<number>();
    for (const b of bookmarks) {
      if (b.path === path && b.line !== undefined) set.add(b.line);
    }
    return set;
  }, [bookmarks, path]);

  // Active symbol for breadcrumb (the latest symbol at or above flashLine, or the first symbol in the file)
  const activeSymbol = useMemo(() => {
    if (!fileDefs.length) return undefined;
    const targetLn = flashLine ?? 1;
    let best = fileDefs[0].def;
    for (const { def } of fileDefs) {
      if (def.line <= targetLn) best = def;
      else break;
    }
    return best;
  }, [fileDefs, flashLine]);

  // Scroll to target line & flash highlight when jumping via hyperlink, search, outline, or Back/Forward
  useEffect(() => {
    if (!active || !file || !jumpTarget || jumpTarget.path !== path) return;
    const ln = Math.max(1, Math.min(jumpTarget.line, highlightedLines.length || 1));
    setFlashLine(ln);
    const frame = requestAnimationFrame(() => {
      const row = scrollerRef.current?.querySelector<HTMLElement>(`[data-ln="${ln}"]`);
      row?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    const timer = setTimeout(() => setFlashLine((cur) => (cur === ln ? null : cur)), 2400);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [active, file, jumpTarget, path, highlightedLines.length]);

  const handleLinkClick = (tok: HighlightToken, e: React.MouseEvent, forceNewTab = false) => {
    e.preventDefault();
    e.stopPropagation();
    const newTab = forceNewTab || e.metaKey || e.ctrlKey;

    if (tok.linkTarget !== undefined) {
      const target = tok.linkTarget;
      if (typeof target === 'string') {
        openFile(target, { line: 1, newTab });
        return;
      }
      if (typeof target === 'number') {
        const def = symbols[target];
        if (def) openFile(def.file, { line: def.line, newTab });
        return;
      }
      if (Array.isArray(target)) {
        if (target.length === 1) {
          const def = symbols[target[0]];
          if (def) openFile(def.file, { line: def.line, newTab });
          return;
        }
        setPopover({
          kind: 'definitions',
          symbolName: tok.text,
          defIndices: target,
          x: e.clientX,
          y: e.clientY,
        });
        return;
      }
    }

    if (tok.defIdx !== undefined) {
      setPopover({
        kind: 'references',
        defIndex: tok.defIdx,
        x: e.clientX,
        y: e.clientY,
      });
    }
  };

  const handleLineBookmark = (lineNumber: number) => {
    if (!file) return;
    const rawLine = (file.content.split(/\r?\n/)[lineNumber - 1] ?? '').trim().slice(0, 80);
    toggleBookmark(path, lineNumber, rawLine);
  };

  if (missing) {
    return (
      <div className="code-empty">
        <p>File not found in offline storage:</p>
        <code>{path}</code>
      </div>
    );
  }

  if (!file) {
    return <div className="code-empty">Loading…</div>;
  }

  const langInfo = detectLanguage(path);
  const gutterDigits = Math.max(3, String(file.lines || highlightedLines.length).length);
  const showRenderedMd = isMarkdown && mdMode === 'preview';

  const mdToggle = isMarkdown ? (
    <div className="md-mode-toggle" role="group" aria-label="Markdown view mode">
      <button className={mdMode === 'preview' ? 'on' : ''} onClick={() => setMdMode('preview')}>
        Preview
      </button>
      <button className={mdMode === 'source' ? 'on' : ''} onClick={() => setMdMode('source')}>
        Source
      </button>
    </div>
  ) : undefined;

  return (
    <div className="code-view">
      <Breadcrumbs
        path={path}
        activeSymbol={showRenderedMd ? undefined : activeSymbol}
        langLabel={langInfo.label}
        lineCount={file.lines || highlightedLines.length}
        linkCount={file.links.length}
        rightAction={mdToggle}
      />

      {showRenderedMd ? (
        <MarkdownViewer content={file.content} path={path} />
      ) : (
        <div
          className={`code-scroll ${wordWrap ? 'wrap' : 'nowrap'}`}
          ref={scrollerRef}
          style={{ '--gutter-ch': `${gutterDigits + 2}ch` } as React.CSSProperties}
        >
          <div className="code-lines" role="region" aria-label={path}>
            {chunks.map((chunk, ci) => (
              <CodeChunk
                key={ci}
                lines={chunk}
                flashLine={flashLine}
                bookmarkedLines={bookmarkedLines}
                onLinkClick={handleLinkClick}
                onToggleBookmark={handleLineBookmark}
              />
            ))}
          </div>
        </div>
      )}

      {popover && <DefinitionPopover state={popover} onClose={() => setPopover(null)} />}
    </div>
  );
}

const CodeChunk = memo(function CodeChunk({
  lines,
  flashLine,
  bookmarkedLines,
  onLinkClick,
  onToggleBookmark,
}: {
  lines: HighlightedLine[];
  flashLine: number | null;
  bookmarkedLines: Set<number>;
  onLinkClick: (tok: HighlightToken, e: React.MouseEvent, forceNewTab?: boolean) => void;
  onToggleBookmark: (lineNumber: number) => void;
}) {
  return (
    <div className="code-chunk">
      {lines.map((line) => {
        const isFlash = flashLine === line.lineNumber;
        const isBm = bookmarkedLines.has(line.lineNumber);
        return (
          <div
            key={line.lineNumber}
            data-ln={line.lineNumber}
            className={`code-line ${isFlash ? 'flash' : ''} ${isBm ? 'bookmarked' : ''}`}
          >
            <button
              className={`ln ${isBm ? 'bm' : ''}`}
              onClick={() => onToggleBookmark(line.lineNumber)}
              title={isBm ? `Remove bookmark on line ${line.lineNumber}` : `Bookmark line ${line.lineNumber}`}
              aria-label={`Line ${line.lineNumber}`}
            >
              {line.lineNumber}
            </button>
            <span className="lc">
              {line.tokens.length === 0
                ? '\n'
                : line.tokens.map((tok, ti) => (
                    <TokenSpan key={ti} tok={tok} onLinkClick={onLinkClick} />
                  ))}
            </span>
          </div>
        );
      })}
    </div>
  );
});

function TokenSpan({
  tok,
  onLinkClick,
}: {
  tok: HighlightToken;
  onLinkClick: (tok: HighlightToken, e: React.MouseEvent, forceNewTab?: boolean) => void;
}) {
  const pressRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const longPressed = useRef(false);

  if (tok.linkTarget !== undefined) {
    const isImport = typeof tok.linkTarget === 'string';
    const isMulti = Array.isArray(tok.linkTarget);
    const title = isImport
      ? `Open ${tok.linkTarget}`
      : isMulti
        ? `${(tok.linkTarget as number[]).length} definitions — click to choose`
        : 'Go to definition (⌘-click or long-press for new tab)';

    return (
      <span
        role="link"
        tabIndex={0}
        className={`${tok.cls ?? ''} code-link ${isImport ? 'is-import' : ''}`.trim()}
        title={title}
        onClick={(e) => {
          if (longPressed.current) {
            longPressed.current = false;
            return;
          }
          onLinkClick(tok, e);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            onLinkClick(tok, e as unknown as React.MouseEvent);
          }
        }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          pressRef.current = setTimeout(() => {
            longPressed.current = true;
            onLinkClick(
              tok,
              {
                preventDefault: () => {},
                stopPropagation: () => {},
                metaKey: true,
                ctrlKey: false,
                clientX: t.clientX,
                clientY: t.clientY,
              } as React.MouseEvent,
              true,
            );
          }, 500);
        }}
        onTouchEnd={() => clearTimeout(pressRef.current)}
        onTouchMove={() => clearTimeout(pressRef.current)}
      >
        {tok.text}
      </span>
    );
  }

  if (tok.defIdx !== undefined) {
    return (
      <span
        role="button"
        tabIndex={0}
        className={`${tok.cls ?? ''} code-def`.trim()}
        title="Tap to find references in project"
        onClick={(e) => onLinkClick(tok, e)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            onLinkClick(tok, e as unknown as React.MouseEvent);
          }
        }}
      >
        {tok.text}
      </span>
    );
  }

  if (tok.cls) return <span className={tok.cls}>{tok.text}</span>;
  return <>{tok.text}</>;
}
