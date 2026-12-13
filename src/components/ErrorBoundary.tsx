import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Codr render error:', error, info.componentStack);
  }

  private handleResetCache = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // ignore
    }
    location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        style={{
          minHeight: '100%',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          background: 'var(--bg, #0f1117)',
          color: 'var(--text, #e6ebf5)',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: 460,
            width: '100%',
            padding: 20,
            borderRadius: 12,
            border: '1px solid var(--border-strong, rgba(255,255,255,0.16))',
            background: 'var(--surface, #141720)',
          }}
        >
          <h2 style={{ margin: '0 0 8px', fontSize: 18 }}>Something went wrong</h2>
          <p style={{ margin: '0 0 12px', fontSize: 13, opacity: 0.8 }}>
            Your offline codebases in IndexedDB are safe. Try reloading or clearing the app cache.
          </p>
          <pre
            style={{
              margin: '0 0 16px',
              padding: 10,
              borderRadius: 8,
              background: 'rgba(0,0,0,0.25)',
              fontSize: 12,
              overflowX: 'auto',
              whiteSpace: 'pre-wrap',
            }}
          >
            {this.state.error.message}
          </pre>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn primary"
              onClick={() => location.reload()}
              style={{ padding: '8px 14px', borderRadius: 6, background: '#60a5fa', color: '#09111f', border: 'none', cursor: 'pointer' }}
            >
              Reload
            </button>
            <button
              className="btn"
              onClick={this.handleResetCache}
              style={{ padding: '8px 14px', borderRadius: 6, background: 'rgba(255,255,255,0.1)', color: 'inherit', border: 'none', cursor: 'pointer' }}
            >
              Clear App Cache &amp; Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
