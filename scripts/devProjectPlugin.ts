// Dev-only Vite plugin: indexes ./sample-project (or DEV_PROJECT_DIR) in memory
// and serves it at /__dev-project/ so you can browse a live codebase immediately in `npm run dev`.
import { existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { indexProject } from '../src/converter/indexProject.ts';
import type { CodrBundle, ProjectManifest } from '../src/converter/types.ts';

export function devProject(): Plugin {
  const root = resolve(process.env.DEV_PROJECT_DIR ?? 'sample-project');
  const displayName = process.env.DEV_PROJECT_NAME?.trim() || (process.env.DEV_PROJECT_DIR ? basename(root) : 'Sample Multi-Language Repo');
  let cached: CodrBundle | null = null;
  let byPath = new Map<string, { content: string; links: CodrBundle['files'][number]['links'] }>();

  const load = () => {
    if (!existsSync(root)) return null;
    if (!cached) {
      cached = indexProject(root, { id: 'dev-sample', name: displayName });
      byPath = new Map(cached.files.map((f) => [f.path, { content: f.content, links: f.links }]));
    }
    return cached;
  };

  return {
    name: 'codr-dev-project',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://x');
        const pathname = decodeURIComponent(url.pathname);
        if (!pathname.startsWith('/__dev-project')) return next();

        if (pathname === '/__dev-project/reindex') {
          cached = null;
        }
        const bundle = load();
        if (!bundle) {
          res.statusCode = 404;
          res.end();
          return;
        }

        if (pathname === '/__dev-project/manifest.json' || pathname === '/__dev-project/reindex') {
          const manifest: ProjectManifest = {
            version: 1,
            id: bundle.id,
            name: bundle.name,
            generatedAt: bundle.generatedAt,
            stats: bundle.stats,
            symbols: bundle.symbols,
            files: bundle.files.map(({ path, lang, size, lines, md5 }) => ({ path, lang, size, lines, md5 })),
          };
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(manifest));
          return;
        }

        if (pathname.startsWith('/__dev-project/files/')) {
          const raw = pathname.slice('/__dev-project/files/'.length);
          const filePath = raw.endsWith('.json') ? raw.slice(0, -5) : raw;
          const entry = byPath.get(filePath);
          if (!entry) {
            res.statusCode = 404;
            res.end();
            return;
          }
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(entry));
          return;
        }

        next();
      });
    },
  };
}
