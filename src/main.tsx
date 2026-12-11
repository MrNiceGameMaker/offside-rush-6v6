import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './styles.css';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            minHeight: '100dvh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#090d16',
            color: '#f8fafc',
            padding: 24,
            textAlign: 'center',
            gap: 12,
          }}
        >
          <h2 style={{ margin: 0, color: '#facc15' }}>Match Screen Interrupted</h2>
          <p style={{ margin: 0, fontSize: '0.86rem', color: '#cbd5e1', maxWidth: 420 }}>
            {this.state.error.message}
          </p>
          <button
            type="button"
            className="primary-btn"
            onClick={() => {
              try {
                window.localStorage.removeItem('offside_rush_active_match_v1');
              } catch {
                // Ignore
              }
              window.location.reload();
            }}
          >
            Reload Game
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>,
);

// Register PWA Service Worker & automatically check for updates on every launch!
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        reg.update().catch(() => {});
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              // New version ready — reload cleanly so the user always plays the latest build!
              window.location.reload();
            }
          });
        });
      })
      .catch(() => {});
  });
}
