/// <reference types="vitest" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { devProject } from './scripts/devProjectPlugin.ts';
import { siteProjects } from './scripts/siteProjectsPlugin.ts';

export default defineConfig(({ command, isPreview }) => ({
  // GitHub Pages serves the app from /<repo>/. Override with BASE_PATH if needed.
  base: command === 'build' || isPreview ? (process.env.BASE_PATH ?? '/codr/') : '/',
  plugins: [
    react(),
    devProject(),
    siteProjects(),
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
