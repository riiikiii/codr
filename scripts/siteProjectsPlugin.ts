// Publishes ./projects (created via `npm run convert -- <folder> --publish`) with the static site,
// mirroring Cortado's libraryPlugin.ts so GitHub Pages can host projects for incremental iPad sync.
import { cpSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { Connect, Plugin } from 'vite';

export function siteProjects(): Plugin {
  const root = resolve(process.env.PROJECTS_DIR ?? 'projects');
  let base = '/';

  const serve: Connect.NextHandleFunction = (req, res, next) => {
    if (!existsSync(root)) return next();
    const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    const prefix = `${base}projects/`;
    if (!pathname.startsWith(prefix)) return next();
    const rel = pathname.slice(prefix.length);
    const file = resolve(root, rel);
    if (!file.startsWith(root + sep)) return next();
    try {
      const data = readFileSync(file);
      if (file.endsWith('.json')) res.setHeader('Content-Type', 'application/json');
      res.end(data);
    } catch {
      res.statusCode = 404;
      res.end();
    }
  };

  return {
    name: 'codr-site-projects',
    configResolved(config) {
      base = config.base;
    },
    configureServer(server) {
      server.middlewares.use(serve);
    },
    writeBundle(options) {
      if (!existsSync(root) || !options.dir) return;
      cpSync(root, join(options.dir, 'projects'), { recursive: true });
    },
  };
}
