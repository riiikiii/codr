import { useEffect } from 'react';
import { AppShell } from './components/AppShell.tsx';
import { useStore } from './state/store.ts';

export function App() {
  useEffect(() => {
    useStore.getState().init();
  }, []);

  return <AppShell />;
}
