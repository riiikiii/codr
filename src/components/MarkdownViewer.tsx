import { useEffect, useMemo, useRef } from 'react';
import { renderMarkdownHtml } from '../code/markdown.ts';
import { useStore } from '../state/store.ts';

const CALLOUT_KINDS: Record<string, string> = {
  note: 'info',
  info: 'info',
  tip: 'tip',
  important: 'important',
  warning: 'warn',
  caution: 'danger',
};

export function MarkdownViewer({ content, path }: { content: string; path: string }) {
  const paths = useStore((s) => s.paths);
  const { openFile } = useStore.getState();
  const articleRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const html = useMemo(() => renderMarkdownHtml(content, path, paths), [content, path, paths]);

  useEffect(() => {
    const el = articleRef.current;
    if (!el) return;

    // Enhance GitHub/Obsidian-style alert callouts: > [!TIP] ...
    for (const bq of el.querySelectorAll('blockquote')) {
      const first = bq.firstElementChild;
      if (!first || first.tagName !== 'P') continue;
      const m = /^\[!(\w+)\][ \t]*([^\n]*)\n?/.exec(first.textContent ?? '');
      if (!m) continue;
      const kind = m[1].toLowerCase();
      const family = CALLOUT_KINDS[kind];
      if (!family) continue;

      const walker = document.createTreeWalker(first, NodeFilter.SHOW_TEXT);
      let toStrip = m[0].length;
      while (toStrip > 0 && walker.nextNode()) {
        const node = walker.currentNode as Text;
        const cut = Math.min(toStrip, node.data.length);
        node.data = node.data.slice(cut);
        toStrip -= cut;
      }
      if (first.firstChild?.nodeName === 'BR') first.firstChild.remove();
      if (!first.textContent?.trim()) first.remove();

      const box = document.createElement('div');
      box.className = `md-callout md-callout-${family}`;
      const head = document.createElement('div');
      head.className = 'md-callout-title';
      head.textContent = m[2].trim() || kind.charAt(0).toUpperCase() + kind.slice(1);
      const body = document.createElement('div');
      body.className = 'md-callout-body';
      body.append(...bq.childNodes);
      box.append(head, body);
      bq.replaceWith(box);
    }

    // Add Copy buttons to fenced code blocks
    for (const pre of el.querySelectorAll<HTMLElement>('pre.hljs')) {
      if (pre.querySelector('.copy-code')) continue;
      const btn = document.createElement('button');
      btn.className = 'copy-code';
      btn.type = 'button';
      btn.textContent = 'Copy';
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(pre.querySelector('code')?.textContent ?? '');
          btn.textContent = 'Copied';
        } catch {
          btn.textContent = 'Failed';
        }
        setTimeout(() => (btn.textContent = 'Copy'), 1500);
      });
      pre.append(btn);
    }

    // Handle internal file links and same-document heading anchors
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest('a');
      if (!a) return;

      const codrPath = a.getAttribute('data-codr-path');
      if (codrPath) {
        e.preventDefault();
        const lineAttr = a.getAttribute('data-codr-line');
        const line = lineAttr ? Number(lineAttr) : 1;
        openFile(codrPath, { line: Number.isFinite(line) ? line : 1, newTab: e.metaKey || e.ctrlKey });
        return;
      }

      const href = a.getAttribute('href') ?? '';
      if (href.startsWith('#') && href.length > 1) {
        const id = decodeURIComponent(href.slice(1));
        const target = el.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    };

    el.addEventListener('click', onClick);
    return () => el.removeEventListener('click', onClick);
  }, [html, openFile]);

  return (
    <div className="md-scroll" ref={scrollerRef}>
      <article className="md" ref={articleRef} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
