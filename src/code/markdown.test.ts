import { describe, expect, it } from 'vitest';
import { isMarkdownPath, renderMarkdownHtml, stripFrontMatter } from './markdown.ts';

describe('markdown rendering', () => {
  it('detects markdown extensions', () => {
    expect(isMarkdownPath('README.md')).toBe(true);
    expect(isMarkdownPath('docs/Guide.MDX')).toBe(true);
    expect(isMarkdownPath('src/App.tsx')).toBe(false);
  });

  it('strips YAML front matter', () => {
    const src = '---\ntitle: Hello\n---\n\n# Heading';
    expect(stripFrontMatter(src)).toBe('\n# Heading');
  });

  it('renders headings with IDs, highlights fenced code, and rewrites internal project links with line anchors', () => {
    const src = `# Getting Started

See [OrderService](csharp/Services/OrderService.cs#L14) and [external](https://example.com).

\`\`\`ts
const x: number = 42;
\`\`\`
`;
    const html = renderMarkdownHtml(src, 'README.md', ['README.md', 'csharp/Services/OrderService.cs']);
    expect(html).toContain('<h1 id="getting-started">Getting Started</h1>');
    expect(html).toContain('data-codr-path="csharp/Services/OrderService.cs"');
    expect(html).toContain('data-codr-line="14"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('<pre class="hljs"><code class="language-ts">');
  });
});
