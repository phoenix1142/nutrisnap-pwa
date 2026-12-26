import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Неочікувана помилка інтерфейсу',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100dvh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            textAlign: 'center',
            background: '#0a0c0b',
            color: '#f1f5f2',
            gap: 12,
          }}
        >
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Потрібно оновити сторінку</h2>
          <p style={{ margin: 0, fontSize: '0.86rem', color: '#98a69f', maxWidth: 320 }}>
            {this.state.message}
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => window.location.reload()}
          >
            Оновити NutriSnap
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch(() => {});
  });
}

// Strip one-time cache-buster param ?_r=... from URL if recovery ran
try {
  if (window.location.search.includes('_r=')) {
    const url = new URL(window.location.href);
    url.searchParams.delete('_r');
    window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
  }
} catch {
  // ignore
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
);
