import { features } from '../shared/features.js';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App.js';
import './styles/app.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration failed or unsupported in current context
    });
  });
}

class Recovery extends React.Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="panel stack" role="alert">
        <h1>Turup couldn’t open this page</h1>
        <p>
          Check your connection and reload for the latest version. Your multiplayer seat may still be
          available.
        </p>
        <button className="btn btn-primary" onClick={() => location.reload()}>
          Reload Turup
        </button>
      </main>
    );
  }
}

const Root = features.party && /^\/tv(?:\/cast)?\/?$/.test(location.pathname)
  ? React.lazy(() => import('./components/PartyScreen.js'))
  : /^\/(learn\/28|daily)\/?$/.test(location.pathname)
  ? React.lazy(async () => ({ default: (await import('./Study.js')).Study }))
  : App;
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Recovery>
      <React.Suspense fallback={<p>Turup…</p>}>
        <Root />
      </React.Suspense>
    </Recovery>
  </React.StrictMode>,
);
