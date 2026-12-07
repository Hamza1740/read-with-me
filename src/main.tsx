import { Capacitor } from '@capacitor/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource/noto-nastaliq-urdu/arabic-400.css';
import App from './App';
import './styles.css';

// Offline support: the service worker caches the app and the language pack.
// When a new version is ready, App shows a banner instead of reloading mid-reading.
// The Android/iOS app already has every file inside it, so it skips the service worker.
if (!Capacitor.isNativePlatform()) {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      window.dispatchEvent(new CustomEvent('rwm-update-ready', { detail: () => updateSW(true) }));
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
