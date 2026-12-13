import { useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { AppShell } from './components/AppShell.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { useStore } from './state/store.ts';

export function App() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      registerSW({ immediate: true });
      navigator.serviceWorker.ready
        .then((reg) => {
          if (!navigator.serviceWorker.controller && reg.active) {
            reg.active.postMessage({ type: 'CLAIM' });
          }
        })
        .catch(() => {});
    }
    void useStore.getState().init();
  }, []);

  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
