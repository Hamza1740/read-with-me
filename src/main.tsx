import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource/noto-nastaliq-urdu/arabic-400.css';
import App from './App';
import './styles.css';

// Offline support: the service worker caches the app and the language pack.
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
