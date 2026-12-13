import { create } from 'zustand';

export type ThemePref = 'system' | 'dark' | 'light' | 'warm';
export type Theme = Exclude<ThemePref, 'system'>;
export type LinkStyle = 'subtle' | 'underlined';

export interface Prefs {
  theme: ThemePref;
  fontSize: number;
  wordWrap: boolean;
  linkStyle: LinkStyle;
}

const KEY = 'codr.prefs';
export const FONT_SIZES = [8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20];
const DEFAULTS: Prefs = { theme: 'system', fontSize: 14, wordWrap: false, linkStyle: 'subtle' };
const THEME_COLORS: Record<Theme, string> = {
  dark: '#141720',
  light: '#f3f5f8',
  warm: '#eee6d8',
};

function load(): Prefs {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>) };
  } catch {
    return DEFAULTS;
  }
}

const darkQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

export function resolveTheme(pref: ThemePref): Theme {
  return pref === 'system' ? (darkQuery?.matches ? 'dark' : 'light') : pref;
}

interface PrefsState extends Prefs {
  resolved: Theme;
  set(patch: Partial<Prefs>): void;
}

export const usePrefs = create<PrefsState>((set, get) => {
  const initial = load();
  return {
    ...initial,
    resolved: resolveTheme(initial.theme),
    set(patch) {
      const next = { ...get(), ...patch };
      const prefs: Prefs = {
        theme: next.theme,
        fontSize: next.fontSize,
        wordWrap: next.wordWrap,
        linkStyle: next.linkStyle,
      };
      try {
        localStorage.setItem(KEY, JSON.stringify(prefs));
      } catch {
        // Ignore storage quota issues
      }
      set({ ...prefs, resolved: resolveTheme(prefs.theme) });
    },
  };
});

function apply(p: PrefsState) {
  const root = document.documentElement;
  root.dataset.theme = p.resolved;
  root.dataset.links = p.linkStyle;
  root.style.setProperty('--code-size', `${p.fontSize}px`);
  for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    m.content = THEME_COLORS[p.resolved];
    m.removeAttribute('media');
  }
}

if (typeof document !== 'undefined') {
  apply(usePrefs.getState());
  usePrefs.subscribe(apply);
  darkQuery?.addEventListener('change', () => {
    const s = usePrefs.getState();
    if (s.theme === 'system') usePrefs.setState({ resolved: resolveTheme('system') });
  });
}
