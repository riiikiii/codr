import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/common';
import MarkdownIt from 'markdown-it';
import { dirName } from '../util/paths.ts';

export function isMarkdownPath(path: string): boolean {
  const lower = path.toLowerCase();
  return lower.endsWith('.md') || lower.endsWith('.mdx') || lower.endsWith('.markdown');
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function slugifyHeading(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-');
}

export function stripFrontMatter(src: string): string {
  if (!src.startsWith('---')) return src;
  const m = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.exec(src);
  return m ? src.slice(m[0].length) : src;
}

function isExternalHref(href: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//');
}

function resolvePosixPath(fromFile: string, rel: string): string {
  const clean = rel.replace(/\\/g, '/');
  if (clean.startsWith('/')) return clean.replace(/^\/+/, '');
  const baseDir = dirName(fromFile);
  const parts = [...(baseDir ? baseDir.split('/') : []), ...clean.split('/')];
  const out: string[] = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') out.pop();
    else out.push(p);
  }
  return out.join('/');
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/**
 * Renders Markdown source to sanitized HTML with highlight.js syntax highlighting,
 * heading anchor IDs, and project-internal clickable file links (including `#L42` line anchors).
 */
export function renderMarkdownHtml(
  source: string,
  currentFilePath: string,
  projectPaths: readonly string[],
): string {
  const pathExact = new Set(projectPaths);
  const pathLower = new Map(projectPaths.map((p) => [p.toLowerCase(), p]));

  const resolveProjectPath = (rawPath: string): string | null => {
    const resolved = resolvePosixPath(currentFilePath, safeDecode(rawPath));
    if (pathExact.has(resolved)) return resolved;
    const ci = pathLower.get(resolved.toLowerCase());
    if (ci) return ci;
    // Try stripping leading ./ or adding .md
    if (pathExact.has(`${resolved}.md`)) return `${resolved}.md`;
    return pathLower.get(`${resolved}.md`.toLowerCase()) ?? null;
  };

  const md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: true,
    highlight(code, lang) {
      if (lang && hljs.getLanguage(lang)) {
        try {
          return `<pre class="hljs"><code class="language-${escapeHtml(lang)}">${hljs.highlight(code, { language: lang, ignoreIllegals: true }).value}</code></pre>`;
        } catch {
          // fall through
        }
      }
      return `<pre class="hljs"><code>${escapeHtml(code)}</code></pre>`;
    },
  });

  // Add stable heading IDs so #section links work cleanly
  md.core.ruler.push('heading_ids', (state) => {
    const seen = new Map<string, number>();
    for (let i = 0; i < state.tokens.length; i++) {
      if (state.tokens[i].type !== 'heading_open') continue;
      let slug = slugifyHeading(state.tokens[i + 1]?.content ?? '');
      if (!slug) continue;
      const n = seen.get(slug) ?? 0;
      seen.set(slug, n + 1);
      if (n) slug += `-${n}`;
      state.tokens[i].attrSet('id', slug);
    }
  });

  // Rewrite internal relative links to open inside Codr (and external links in a new tab)
  const defaultLinkOpen = md.renderer.rules.link_open ?? ((t, i, o, _e, s) => s.renderToken(t, i, o));
  md.renderer.rules.link_open = (tokens, idx, opts, env, self) => {
    const tok = tokens[idx];
    const href = String(tok.attrGet('href') ?? '');
    if (href && !isExternalHref(href) && !href.startsWith('#')) {
      const [rawPath, hash = ''] = href.split('#');
      const target = resolveProjectPath(rawPath);
      if (target) {
        tok.attrSet('href', `#${target}`);
        tok.attrSet('data-codr-path', target);
        const lineMatch = /^L(\d+)/i.exec(hash);
        if (lineMatch) {
          tok.attrSet('data-codr-line', lineMatch[1]);
        } else if (hash) {
          tok.attrSet('data-codr-hash', hash);
        }
      }
    } else if (isExternalHref(href)) {
      tok.attrSet('target', '_blank');
      tok.attrSet('rel', 'noopener noreferrer');
    }
    return defaultLinkOpen(tokens, idx, opts, env, self);
  };

  const rendered = md.render(stripFrontMatter(source));

  // Sanitize in browser environments (in Node tests without DOMPurify window, return rendered directly)
  if (typeof window !== 'undefined' && typeof DOMPurify.sanitize === 'function') {
    return DOMPurify.sanitize(rendered, {
      ADD_ATTR: ['target', 'rel', 'data-codr-path', 'data-codr-line', 'data-codr-hash'],
    });
  }
  return rendered;
}
