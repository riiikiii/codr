import type { SymbolKind } from '../converter/types.ts';
import { extName } from '../util/paths.ts';

export type IconName =
  | 'sidebar'
  | 'search'
  | 'files'
  | 'bookmark'
  | 'bookmark-filled'
  | 'chevron'
  | 'folder'
  | 'folder-open'
  | 'file'
  | 'plus'
  | 'close'
  | 'back'
  | 'forward'
  | 'outline'
  | 'settings'
  | 'sync'
  | 'upload'
  | 'download'
  | 'trash'
  | 'code'
  | 'wrap'
  | 'link'
  | 'check'
  | 'external';

export function Icon({
  name,
  size = 18,
  className = '',
  strokeWidth = 1.8,
}: {
  name: IconName;
  size?: number;
  className?: string;
  strokeWidth?: number;
}) {
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: `icon ${className}`.trim(),
    'aria-hidden': true,
  };

  switch (name) {
    case 'sidebar':
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <line x1="9" y1="4" x2="9" y2="20" />
        </svg>
      );
    case 'search':
      return (
        <svg {...props}>
          <circle cx="11" cy="11" r="7" />
          <line x1="20" y1="20" x2="16.2" y2="16.2" />
        </svg>
      );
    case 'files':
      return (
        <svg {...props}>
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <polyline points="14 3 14 8 19 8" />
        </svg>
      );
    case 'bookmark':
      return (
        <svg {...props}>
          <path d="M6 4h12a1 1 0 0 1 1 1v16l-7-4.5L5 21V5a1 1 0 0 1 1-1z" />
        </svg>
      );
    case 'bookmark-filled':
      return (
        <svg {...props} fill="currentColor">
          <path d="M6 4h12a1 1 0 0 1 1 1v16l-7-4.5L5 21V5a1 1 0 0 1 1-1z" />
        </svg>
      );
    case 'chevron':
      return (
        <svg {...props}>
          <polyline points="9 6 15 12 9 18" />
        </svg>
      );
    case 'folder':
      return (
        <svg {...props}>
          <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z" />
        </svg>
      );
    case 'folder-open':
      return (
        <svg {...props}>
          <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5V10H5.5a1.5 1.5 0 0 0-1.45 1.13L3 15.5z" />
          <path d="M4.05 11.13A1.5 1.5 0 0 1 5.5 10h15l-1.65 7.73A1.5 1.5 0 0 1 17.38 19H4.5A1.5 1.5 0 0 1 3 17.5z" />
        </svg>
      );
    case 'file':
      return (
        <svg {...props}>
          <path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9z" />
          <polyline points="13 3 13 9 19 9" />
        </svg>
      );
    case 'plus':
      return (
        <svg {...props}>
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
      );
    case 'close':
      return (
        <svg {...props}>
          <line x1="6" y1="6" x2="18" y2="18" />
          <line x1="18" y1="6" x2="6" y2="18" />
        </svg>
      );
    case 'back':
      return (
        <svg {...props}>
          <polyline points="15 18 9 12 15 6" />
        </svg>
      );
    case 'forward':
      return (
        <svg {...props}>
          <polyline points="9 18 15 12 9 6" />
        </svg>
      );
    case 'outline':
      return (
        <svg {...props}>
          <line x1="4" y1="6" x2="20" y2="6" />
          <line x1="8" y1="12" x2="20" y2="12" />
          <line x1="8" y1="18" x2="17" y2="18" />
          <circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
          <circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
    case 'sync':
      return (
        <svg {...props}>
          <path d="M21 12a9 9 0 0 0-15.5-6.3L3 8" />
          <polyline points="3 3 3 8 8 8" />
          <path d="M3 12a9 9 0 0 0 15.5 6.3L21 16" />
          <polyline points="21 21 21 16 16 16" />
        </svg>
      );
    case 'upload':
      return (
        <svg {...props}>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>
      );
    case 'download':
      return (
        <svg {...props}>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
      );
    case 'trash':
      return (
        <svg {...props}>
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          <path d="M10 11v6" />
          <path d="M14 11v6" />
          <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
        </svg>
      );
    case 'code':
      return (
        <svg {...props}>
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
        </svg>
      );
    case 'wrap':
      return (
        <svg {...props}>
          <line x1="3" y1="6" x2="21" y2="6" />
          <path d="M3 12h15a3 3 0 0 1 0 6h-4" />
          <polyline points="16 15 13 18 16 21" />
          <line x1="3" y1="18" x2="9" y2="18" />
        </svg>
      );
    case 'link':
      return (
        <svg {...props}>
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
      );
    case 'check':
      return (
        <svg {...props}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
      );
    case 'external':
      return (
        <svg {...props}>
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          <polyline points="15 3 21 3 21 9" />
          <line x1="10" y1="14" x2="21" y2="3" />
        </svg>
      );
  }
}

/** Compact colored language badge for file rows and tabs (VS Code style). */
export function FileBadge({ path }: { path: string }) {
  const ext = extName(path);
  let text = '•';
  let cls = 'lang-default';

  switch (ext) {
    case '.cs':
    case '.csx':
      text = 'C#';
      cls = 'lang-cs';
      break;
    case '.ts':
    case '.mts':
    case '.cts':
      text = 'TS';
      cls = 'lang-ts';
      break;
    case '.tsx':
      text = 'TX';
      cls = 'lang-ts';
      break;
    case '.js':
    case '.mjs':
    case '.cjs':
    case '.jsx':
      text = 'JS';
      cls = 'lang-js';
      break;
    case '.java':
      text = 'JV';
      cls = 'lang-java';
      break;
    case '.py':
    case '.pyi':
      text = 'PY';
      cls = 'lang-py';
      break;
    case '.rs':
      text = 'RS';
      cls = 'lang-rs';
      break;
    case '.go':
      text = 'GO';
      cls = 'lang-go';
      break;
    case '.json':
    case '.jsonc':
      text = '{}';
      cls = 'lang-json';
      break;
    case '.md':
    case '.mdx':
      text = 'MD';
      cls = 'lang-md';
      break;
    case '.css':
    case '.scss':
    case '.less':
      text = '#';
      cls = 'lang-css';
      break;
    case '.html':
    case '.htm':
    case '.xml':
    case '.csproj':
    case '.svg':
      text = '<>';
      cls = 'lang-xml';
      break;
    case '.yaml':
    case '.yml':
    case '.toml':
      text = 'YM';
      cls = 'lang-yaml';
      break;
    case '.sql':
      text = 'SQ';
      cls = 'lang-sql';
      break;
    case '.sh':
    case '.bash':
    case '.ps1':
      text = '$_';
      cls = 'lang-sh';
      break;
  }

  return (
    <span className={`file-badge ${cls}`} aria-hidden="true">
      {text}
    </span>
  );
}

/** Compact VS Code-style symbol kind badge (C = class, I = interface, S = struct, F = function, M = method, etc.). */
export function SymbolBadge({ kind }: { kind: SymbolKind }) {
  const map: Record<SymbolKind, { ch: string; cls: string }> = {
    class: { ch: 'C', cls: 'sym-class' },
    interface: { ch: 'I', cls: 'sym-interface' },
    type: { ch: 'T', cls: 'sym-type' },
    struct: { ch: 'S', cls: 'sym-struct' },
    trait: { ch: 'R', cls: 'sym-trait' },
    enum: { ch: 'E', cls: 'sym-enum' },
    function: { ch: 'ƒ', cls: 'sym-func' },
    method: { ch: 'm', cls: 'sym-method' },
    module: { ch: 'M', cls: 'sym-mod' },
  };
  const info = map[kind];
  return (
    <span className={`sym-badge ${info.cls}`} title={kind} aria-hidden="true">
      {info.ch}
    </span>
  );
}

export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="brand-mark" aria-hidden="true">
      <defs>
        <linearGradient id="codrGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#0ea5e9" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#codrGrad)" />
      <path d="M24 22L13 32L24 42" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M40 22L51 32L40 42" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <line x1="35" y1="18" x2="29" y2="46" stroke="#c7d2fe" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
