import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Workbox } from 'workbox-window';
import { App } from './App.tsx';
import './state/prefs.ts';
import './styles.css';

// Register Service Worker so Codr launches 100% offline from the iPad Home Screen.
if ('serviceWorker' in navigator) {
  const swUrl = import.meta.env.DEV ? '/dev-sw.js?dev-sw' : `${import.meta.env.BASE_URL}sw.js`;
  const wb = new Workbox(swUrl, { type: import.meta.env.DEV ? 'module' : 'classic' });
  wb.register()
    .then((reg) => {
      if (!navigator.serviceWorker.controller && reg?.active) {
        reg.active.postMessage({ type: 'CLAIM' });
      }
    })
    .catch(() => {});
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
