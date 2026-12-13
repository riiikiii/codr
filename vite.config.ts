/// <reference types="vitest" />
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { devProject } from './scripts/devProjectPlugin.ts';
import { siteProjects } from './scripts/siteProjectsPlugin.ts';

/**
 * Inlines the small built stylesheet directly into index.html during generateBundle
 * (before VitePWA computes its precache manifest) so CSS can never 404, fail CORS,
 * or desync from index.html across refreshes or service worker updates.
 */
function inlineCss(): Plugin {
  let base = '/';
  return {
    name: 'codr-inline-css',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      base = config.base;
    },
    generateBundle(_options, bundle) {
      const htmlAsset = bundle['index.html'];
      if (!htmlAsset || htmlAsset.type !== 'asset' || typeof htmlAsset.source !== 'string') return;
      const linkRe = /<link\s+rel="stylesheet"[^>]*href="([^"]+\.css)"[^>]*>/g;
      const removed: string[] = [];
      htmlAsset.source = htmlAsset.source.replace(linkRe, (tag, href: string) => {
        const key = href.startsWith(base) ? href.slice(base.length) : href.replace(/^\/+/, '');
        const cssAsset = bundle[key];
        if (!cssAsset || cssAsset.type !== 'asset') return tag;
        const cssText = typeof cssAsset.source === 'string' ? cssAsset.source : Buffer.from(cssAsset.source).toString('utf8');
        removed.push(key);
        return `<style>${cssText}</style>`;
      });
      for (const key of removed) delete bundle[key];
    },
  };
}

export default defineConfig(({ command, isPreview }) => ({
  // GitHub Pages serves the app from /<repo>/. Override with BASE_PATH if needed.
  base: command === 'build' || isPreview ? (process.env.BASE_PATH ?? '/codr/') : '/',
  build: {
    cssTarget: ['safari15', 'chrome100'],
  },
  plugins: [
    react(),
    devProject(),
    siteProjects(),
    inlineCss(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: false,
      devOptions: { enabled: true, type: 'module' },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,jpg,woff2}'],
        // Hosted projects are synced into IndexedDB on demand, not precached in SW cache.
        globIgnores: ['projects/**'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
      manifest: {
        name: 'Codr',
        short_name: 'Codr',
        description: 'Offline-first iPad codebase explorer with syntax highlighting and clickable symbol navigation.',
        display: 'standalone',
        orientation: 'any',
        background_color: '#141720',
        theme_color: '#141720',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
}));
