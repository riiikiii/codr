// Publishes ./projects (created via `npm run convert -- <folder> --publish`) with the static site,
// mirroring Cortado's libraryPlugin.ts so GitHub Pages can host projects for incremental iPad sync.
// Always provides an empty projects/index.json when no hosted projects exist so the app never logs a 404.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { Connect, Plugin } from 'vite';

const EMPTY_INDEX = JSON.stringify({ projects: [] });

export function siteProjects(): Plugin {
  const root = resolve(process.env.PROJECTS_DIR ?? 'projects');
  let base = '/';

  const serve: Connect.NextHandleFunction = (req, res, next) => {
    const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    const prefix = `${base}projects/`;
    if (!pathname.startsWith(prefix)) return next();
    const rel = pathname.slice(prefix.length);

    if (rel === 'index.json' && (!existsSync(root) || !existsSync(join(root, 'index.json')))) {
      res.setHeader('Content-Type', 'application/json');
      res.end(EMPTY_INDEX);
      return;
    }

    if (!existsSync(root)) return next();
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
      if (!options.dir) return;
      const outProjects = join(options.dir, 'projects');
      if (existsSync(root)) {
        cpSync(root, outProjects, { recursive: true });
      }
      if (!existsSync(join(outProjects, 'index.json'))) {
        mkdirSync(outProjects, { recursive: true });
        writeFileSync(join(outProjects, 'index.json'), EMPTY_INDEX);
      }
    },
  };
}
