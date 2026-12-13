import { useState } from 'react';
import { FONT_SIZES, usePrefs, type LinkStyle, type ThemePref } from '../state/prefs.ts';

const THEMES: { id: ThemePref; label: string }[] = [
  { id: 'system', label: 'Auto' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
  { id: 'warm', label: 'Warm' },
];

const LINK_STYLES: { id: LinkStyle; label: string }[] = [
  { id: 'subtle', label: 'Subtle' },
  { id: 'underlined', label: 'Underlined' },
];

export function AppearanceMenu() {
  const [open, setOpen] = useState(false);
  const { theme, fontSize, wordWrap, linkStyle, set } = usePrefs();
  const sizeIdx = Math.max(0, FONT_SIZES.indexOf(fontSize));

  return (
    <div className="appearance-wrap">
      <button
        className={`icon-btn aa-btn ${open ? 'on' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-label="Display settings"
        title="Theme, font size, wrap & link style"
      >
        Aa
      </button>
      {open && (
        <>
          <div className="popover-backdrop" onClick={() => setOpen(false)} />
          <div className="popover appearance-pop" role="dialog" aria-label="Appearance settings">
            <div className="pop-section">
              <div className="pop-label">Theme</div>
              <div className="seg-group">
                {THEMES.map((t) => (
                  <button key={t.id} className={`seg-btn ${theme === t.id ? 'on' : ''}`} onClick={() => set({ theme: t.id })}>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pop-section">
              <div className="pop-label">
                Code size <span className="muted">{fontSize}px</span>
              </div>
              <div className="size-row">
                <button
                  className="seg-btn"
                  disabled={sizeIdx <= 0}
                  onClick={() => set({ fontSize: FONT_SIZES[Math.max(0, sizeIdx - 1)] })}
                >
                  A-
                </button>
                <input
                  type="range"
                  min={0}
                  max={FONT_SIZES.length - 1}
                  step={1}
                  value={sizeIdx}
                  onChange={(e) => set({ fontSize: FONT_SIZES[Number(e.target.value)] })}
                  aria-label="Code font size"
                />
                <button
                  className="seg-btn"
                  disabled={sizeIdx >= FONT_SIZES.length - 1}
                  onClick={() => set({ fontSize: FONT_SIZES[Math.min(FONT_SIZES.length - 1, sizeIdx + 1)] })}
                >
                  A+
                </button>
              </div>
            </div>

            <div className="pop-section">
              <div className="pop-label">Clickable Links</div>
              <div className="seg-group">
                {LINK_STYLES.map((l) => (
                  <button key={l.id} className={`seg-btn ${linkStyle === l.id ? 'on' : ''}`} onClick={() => set({ linkStyle: l.id })}>
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pop-section row-between">
              <span className="pop-label" style={{ margin: 0 }}>
                Word wrap
              </span>
              <label className="switch">
                <input type="checkbox" checked={wordWrap} onChange={(e) => set({ wordWrap: e.target.checked })} />
                <span className="slider" />
              </label>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
