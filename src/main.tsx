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

const Root = /^\/(learn\/28|daily)\/?$/.test(location.pathname)
  ? React.lazy(async()=>({default:(await import('./Study.js')).Study})) : App;
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <React.Suspense fallback={<p>Turup…</p>}><Root /></React.Suspense>
  </React.StrictMode>
);
