import { describe, expect, it } from 'vitest';
import { highlightCodeWithLinks, splitHljsHtmlToLines } from './highlight.ts';
import type { CodeLinkTuple, SymbolDef } from '../converter/types.ts';

describe('syntax highlight + link overlay', () => {
  it('preserves multi-line comment classes across line splits', () => {
    const lines = splitHljsHtmlToLines('<span class="hljs-comment">/* line 1\nline 2 */</span>\nconst x = 1;');
    expect(lines).toHaveLength(3);
    expect(lines[0][0]).toEqual({ text: '/* line 1', cls: 'hljs-comment' });
    expect(lines[1][0]).toEqual({ text: 'line 2 */', cls: 'hljs-comment' });
    expect(lines[2][0]).toEqual({ text: 'const x = 1;' });
  });

  it('overlays clickable links and definition spans at exact columns without altering text', () => {
    const src = `import { Order } from './order';
export class Service {
  run(o: Order) { return o; }
}`;
    const links: CodeLinkTuple[] = [
      [1, 9, 5, 0], // Order in import
      [1, 23, 7, 'order.ts'], // ./order
      [3, 9, 5, 0], // Order in parameter
    ];
    const fileDefs: { def: SymbolDef; index: number }[] = [
      {
        index: 1,
        def: { name: 'Service', kind: 'class', file: 'service.ts', line: 2, col: 13 },
      },
    ];

    const rendered = highlightCodeWithLinks(src, 'typescript', links, fileDefs);
    expect(rendered).toHaveLength(4);

    // Every line's joined token text must equal the exact original source line
    const originalLines = src.split('\n');
    for (let i = 0; i < originalLines.length; i++) {
      expect(rendered[i].tokens.map((t) => t.text).join('')).toBe(originalLines[i]);
    }

    // Verify link targets attached to exact tokens
    const line1Links = rendered[0].tokens.filter((t) => t.linkTarget !== undefined);
    expect(line1Links.map((t) => [t.text, t.linkTarget])).toEqual([
      ['Order', 0],
      ['./order', 'order.ts'],
    ]);

    const line2Defs = rendered[1].tokens.filter((t) => t.defIdx !== undefined);
    expect(line2Defs.map((t) => [t.text, t.defIdx])).toEqual([['Service', 1]]);

    const line3Links = rendered[2].tokens.filter((t) => t.linkTarget !== undefined);
    expect(line3Links.map((t) => [t.text, t.linkTarget])).toEqual([['Order', 0]]);
  });
});
