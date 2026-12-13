import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore, type Tab } from '../state/store.ts';
import { baseName } from '../util/paths.ts';
import { FileBadge, Icon } from './Icon.tsx';

const FADE = 36;

export function TabBar() {
  const tabs = useStore((s) => s.tabs);
  const activeTabId = useStore((s) => s.activeTabId);
  const hasProject = useStore((s) => !!s.activeProjectId);
  const scroller = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ tab: Tab; x: number; y: number } | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [edges, setEdges] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setEdges((e) => (e.left === left && e.right === right ? e : { left, right }));
  }, []);

  const reveal = useCallback((smooth: boolean) => {
    const el = scroller.current;
    const tab = el?.querySelector<HTMLElement>('.tab.active');
    if (!el || !tab) return;
    const behavior = smooth ? 'smooth' : 'auto';
    const left = tab.offsetLeft - FADE;
    const right = tab.offsetLeft + tab.offsetWidth + FADE;
    if (left < el.scrollLeft) el.scrollTo({ left, behavior });
    else if (right > el.scrollLeft + el.clientWidth) el.scrollTo({ left: right - el.clientWidth, behavior });
  }, []);

  useEffect(() => reveal(true), [activeTabId, tabs.length, reveal]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      reveal(false);
      measure();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, reveal]);

  useLayoutEffect(measure, [tabs, measure]);

  const overflowing = edges.left || edges.right;

  return (
    <>
      <div className={`tabstrip ${edges.left ? 'fade-left' : ''} ${edges.right ? 'fade-right' : ''}`}>
        <div
          className="tabbar"
          ref={scroller}
          role="tablist"
          onScroll={measure}
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
          }}
        >
          {tabs.map((t) => (
            <TabButton key={t.id} tab={t} active={t.id === activeTabId} onMenu={(x, y) => setMenu({ tab: t, x, y })} />
          ))}
        </div>
      </div>

      <button
        className="icon-btn new-tab-btn"
        aria-label="New tab"
        title="New tab (⌘T)"
        disabled={!hasProject}
        onClick={() => useStore.getState().newTab()}
      >
        <Icon name="plus" size={17} />
      </button>

      {overflowing && (
        <div className="tab-count-wrap">
          <button
            className={`tab-count ${listOpen ? 'on' : ''}`}
            aria-label={`All ${tabs.length} tabs`}
            title="Open tabs"
            onClick={() => setListOpen((v) => !v)}
          >
            {tabs.length}
          </button>
          {listOpen && <TabList onClose={() => setListOpen(false)} />}
        </div>
      )}

      {menu && <TabMenu {...menu} onClose={() => setMenu(null)} />}
    </>
  );
}

function TabButton({ tab, active, onMenu }: { tab: Tab; active: boolean; onMenu: (x: number, y: number) => void }) {
  const { activateTab, closeTab } = useStore.getState();
  const press = useRef<ReturnType<typeof setTimeout>>(undefined);
  const longPressed = useRef(false);
  const title = tab.path ? baseName(tab.path) : 'New tab';

  return (
    <div
      className={`tab ${active ? 'active' : ''} ${tab.path ? '' : 'is-new'}`}
      role="tab"
      aria-selected={active}
      title={tab.path ?? 'New tab'}
      onClick={() => {
        if (longPressed.current) {
          longPressed.current = false;
          return;
        }
        activateTab(tab.id);
      }}
      onAuxClick={(e) => e.button === 1 && closeTab(tab.id)}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(e.clientX, e.clientY);
      }}
      onTouchStart={(e) => {
        const touch = e.touches[0];
        press.current = setTimeout(() => {
          longPressed.current = true;
          onMenu(touch.clientX, touch.clientY);
        }, 480);
      }}
      onTouchEnd={() => clearTimeout(press.current)}
      onTouchMove={() => clearTimeout(press.current)}
    >
      {tab.path ? <FileBadge path={tab.path} /> : <Icon name="code" size={14} className="muted" />}
      <span className="tab-title">{title}</span>
      <button
        className="tab-close"
        aria-label={`Close ${title}`}
        onClick={(e) => {
          e.stopPropagation();
          closeTab(tab.id);
        }}
      >
        <Icon name="close" size={12} strokeWidth={2.3} />
      </button>
    </div>
  );
}

function TabList({ onClose }: { onClose: () => void }) {
  const tabs = useStore((s) => s.tabs);
  const activeTabId = useStore((s) => s.activeTabId);
  const { activateTab, closeTab, closeAllTabs } = useStore.getState();

  return (
    <>
      <div className="popover-backdrop" onClick={onClose} />
      <div className="popover tab-list" role="dialog" aria-label="Open tabs">
        <div className="popover-title">{tabs.length} open tabs</div>
        <ul>
          {tabs.map((t) => (
            <li key={t.id} className={`tab-list-row ${t.id === activeTabId ? 'active' : ''}`}>
              <button
                className="tab-list-pick"
                onClick={() => {
                  activateTab(t.id);
                  onClose();
                }}
              >
                {t.path ? <FileBadge path={t.path} /> : <Icon name="code" size={14} className="muted" />}
                <span className="ellipsis">{t.path ? baseName(t.path) : 'New tab'}</span>
              </button>
              <button className="icon-btn small" aria-label="Close tab" onClick={() => closeTab(t.id)}>
                <Icon name="close" size={13} />
              </button>
            </li>
          ))}
        </ul>
        <button
          className="menu-item danger-text"
          onClick={() => {
            closeAllTabs();
            onClose();
          }}
        >
          Close all tabs
        </button>
      </div>
    </>
  );
}

function TabMenu({ tab, x, y, onClose }: { tab: Tab; x: number; y: number; onClose: () => void }) {
  const s = useStore.getState();
  const item = (label: string, fn: () => void) => (
    <button
      className="menu-item"
      onClick={() => {
        fn();
        onClose();
      }}
    >
      {label}
    </button>
  );
  return (
    <div className="menu-backdrop" onClick={onClose} onContextMenu={(e) => (e.preventDefault(), onClose())}>
      <div
        className="menu"
        style={{ left: Math.min(x, window.innerWidth - 210), top: Math.min(y + 8, window.innerHeight - 220) }}
        onClick={(e) => e.stopPropagation()}
      >
        {tab.path && item('Duplicate tab', () => s.openFile(tab.path!, { newTab: true }))}
        {tab.path && item('Pin file to Saved', () => s.toggleBookmark(tab.path!))}
        {item('New tab', () => s.newTab())}
        {item('Close tab', () => s.closeTab(tab.id))}
        {item('Close other tabs', () => s.closeOtherTabs(tab.id))}
      </div>
    </div>
  );
}
