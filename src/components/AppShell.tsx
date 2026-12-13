import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store.ts';
import { AppearanceMenu } from './AppearanceMenu.tsx';
import { CodeViewer } from './CodeViewer.tsx';
import { Home } from './Home.tsx';
import { Icon } from './Icon.tsx';
import { OutlineSheet } from './OutlineSheet.tsx';
import { ProjectModal } from './ProjectModal.tsx';
import { QuickSwitcher } from './QuickSwitcher.tsx';
import { SettingsSheet } from './SettingsSheet.tsx';
import { Sidebar } from './Sidebar.tsx';
import { TabBar } from './TabBar.tsx';

const WIDE = 900; // iPad mini landscape is 1133pt, portrait 744pt
const WIDTH_KEY = 'codr.sidebarWidth';

function useWide() {
  const [wide, setWide] = useState(() => window.innerWidth >= WIDE);
  useEffect(() => {
    const on = () => setWide(window.innerWidth >= WIDE);
    addEventListener('resize', on);
    return () => removeEventListener('resize', on);
  }, []);
  return wide;
}

const isTyping = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
};

export function AppShell() {
  const wide = useWide();
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const activeProjectId = useStore((s) => s.activeProjectId);
  const tabs = useStore((s) => s.tabs);
  const activeTabId = useStore((s) => s.activeTabId);
  const bookmarks = useStore((s) => s.bookmarks);
  const historyIndex = useStore((s) => s.historyIndex);
  const historyLen = useStore((s) => s.history.length);
  const toast = useStore((s) => s.toast);

  const { setSidebarOpen, setQuickOpen, setOutlineOpen, goBack, goForward, toggleBookmark, importBundle } = useStore.getState();

  const [width, setWidth] = useState(() => Number(localStorage.getItem(WIDTH_KEY)) || 290);
  const [dragOver, setDragOver] = useState(false);

  const activeTab = tabs.find((t) => t.id === activeTabId);
  const activePath = activeTab?.path ?? null;
  const isPinned = activePath ? bookmarks.some((b) => b.path === activePath && b.line === undefined) : false;

  // Adapt sidebar when rotating iPad between landscape and portrait
  const firstWide = useRef(true);
  useEffect(() => {
    if (firstWide.current) {
      firstWide.current = false;
      return;
    }
    setSidebarOpen(wide);
  }, [wide, setSidebarOpen]);

  // Global keyboard shortcuts (desktop & iPad with keyboard)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const s = useStore.getState();
      if (mod && (e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'p')) {
        e.preventDefault();
        s.setQuickOpen(true, 'files');
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        s.setOutlineOpen(!s.outlineOpen);
      } else if (mod && e.key.toLowerCase() === 't' && s.activeProjectId) {
        e.preventDefault();
        s.newTab();
      } else if (mod && e.key === '\\') {
        e.preventDefault();
        s.setSidebarOpen(!s.sidebarOpen);
      } else if (mod && e.key.toLowerCase() === 'w' && s.activeTabId) {
        e.preventDefault();
        s.closeTab(s.activeTabId);
      } else if (e.ctrlKey && e.key === 'Tab' && s.tabs.length > 1) {
        e.preventDefault();
        const i = s.tabs.findIndex((t) => t.id === s.activeTabId);
        const n = (i + (e.shiftKey ? -1 : 1) + s.tabs.length) % s.tabs.length;
        s.activateTab(s.tabs[n].id);
      } else if (e.altKey && e.key === 'ArrowLeft' && !isTyping(e)) {
        e.preventDefault();
        s.goBack();
      } else if (e.altKey && e.key === 'ArrowRight' && !isTyping(e)) {
        e.preventDefault();
        s.goForward();
      } else if (e.key === 'Escape' && s.sidebarOpen && window.innerWidth < WIDE && !s.quickOpen && !s.projectModalOpen && !s.settingsOpen && !s.outlineOpen) {
        s.setSidebarOpen(false);
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  // Swipe from left edge to open sidebar in portrait
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const edgeHandlers = {
    onTouchStart: (e: React.TouchEvent) => (swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }),
    onTouchMove: (e: React.TouchEvent) => {
      const s = swipe.current;
      if (!s) return;
      const dx = e.touches[0].clientX - s.x;
      if (dx > 50 && Math.abs(e.touches[0].clientY - s.y) < 40) {
        setSidebarOpen(true);
        swipe.current = null;
      }
    },
    onTouchEnd: () => (swipe.current = null),
  };

  // Swipe left on open overlay sidebar to close
  const closeTouch = useRef<number | null>(null);

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const clamp = (x: number) => Math.max(230, Math.min(480, startW + x - startX));
    document.documentElement.classList.add('resizing');
    const move = (ev: PointerEvent) => setWidth(clamp(ev.clientX));
    const up = (ev: PointerEvent) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      document.documentElement.classList.remove('resizing');
      localStorage.setItem(WIDTH_KEY, String(clamp(ev.clientX)));
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  };

  const overlay = !wide;
  const sbWidth = overlay ? Math.min(340, window.innerWidth - 52) : width;

  return (
    <div
      className={`app ${overlay ? 'narrow' : 'wide'} ${sidebarOpen ? 'sb-open' : 'sb-closed'}`}
      style={{ '--sb-w': `${sbWidth}px` } as React.CSSProperties}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) importBundle(file);
      }}
    >
      <div className="edge-strip" aria-hidden="true" />
      {overlay && <div className={`scrim ${sidebarOpen ? 'on' : ''}`} onClick={() => setSidebarOpen(false)} />}

      <aside
        className="sidebar"
        aria-hidden={!sidebarOpen}
        inert={!sidebarOpen}
        onTouchStart={(e) => (closeTouch.current = e.touches[0].clientX)}
        onTouchMove={(e) => {
          if (overlay && closeTouch.current !== null && closeTouch.current - e.touches[0].clientX > 70) {
            setSidebarOpen(false);
            closeTouch.current = null;
          }
        }}
      >
        <Sidebar />
        {!overlay && <div className="resizer" onPointerDown={startResize} />}
      </aside>

      <main className="main">
        <header className="topbar">
          <button className="icon-btn" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="Toggle sidebar" title="Sidebar (⌘\)">
            <Icon name="sidebar" size={18} />
          </button>

          <div className="nav-history">
            <button
              className="icon-btn small"
              disabled={historyIndex <= 0}
              onClick={goBack}
              aria-label="Go back"
              title="Back (⌥←)"
            >
              <Icon name="back" size={17} />
            </button>
            <button
              className="icon-btn small"
              disabled={historyIndex < 0 || historyIndex >= historyLen - 1}
              onClick={goForward}
              aria-label="Go forward"
              title="Forward (⌥→)"
            >
              <Icon name="forward" size={17} />
            </button>
          </div>

          <TabBar />

          <div className="topbar-actions">
            {activePath && (
              <>
                <button
                  className={`icon-btn ${isPinned ? 'on' : ''}`}
                  onClick={() => toggleBookmark(activePath)}
                  aria-label={isPinned ? 'Unpin file' : 'Pin file'}
                  title={isPinned ? 'Unpin file' : 'Pin file to Saved'}
                >
                  <Icon name={isPinned ? 'bookmark-filled' : 'bookmark'} size={17} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => setOutlineOpen(true)}
                  aria-label="File symbol outline"
                  title="Symbol outline (⇧⌘O)"
                >
                  <Icon name="outline" size={17} />
                </button>
              </>
            )}
            <AppearanceMenu />
            <button
              className="icon-btn"
              disabled={!activeProjectId}
              onClick={() => setQuickOpen(true, 'files')}
              aria-label="Quick open and search"
              title="Quick Open / Symbols / Search (⌘K)"
            >
              <Icon name="search" size={17} />
            </button>
          </div>
        </header>

        <div className="viewer-stack">
          {activeProjectId && activePath ? (
            <CodeViewer key={`${activeProjectId}:${activeTabId}:${activePath}`} projectId={activeProjectId} path={activePath} active />
          ) : (
            <Home />
          )}
          {overlay && !sidebarOpen && <div className="edge-swipe" {...edgeHandlers} />}
        </div>
      </main>

      <QuickSwitcher />
      <OutlineSheet />
      <ProjectModal />
      <SettingsSheet />

      {dragOver && (
        <div className="drop-overlay">
          <div className="drop-overlay-card">
            <Icon name="upload" size={32} />
            <strong>Drop .codr.gz or .codr.json bundle to import</strong>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" role="status" key={toast.id}>
          {toast.message}
        </div>
      )}
    </div>
  );
}
