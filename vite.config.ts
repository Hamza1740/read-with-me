import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './' makes the build work from any sub-path (e.g. GitHub Pages /read-with-me/).
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // never reload by itself in the middle of reading; App shows an update banner
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'Read With Me',
        short_name: 'Read With Me',
        description: 'Read real books in a language you are learning. Offline, private, free.',
        theme_color: '#1f5f5b',
        background_color: '#fbf8f1',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // app shell + the whole language pack (~4 MB) are cached on first load
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,woff}', 'packs/**/*.json'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        // OCR engine (~7 MB) is cached the first time the user scans, not on install
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/tesseract/'),
            handler: 'CacheFirst',
            options: { cacheName: 'ocr-engine', expiration: { maxEntries: 20 } },
          },
        ],
        globIgnores: ['**/tesseract/**'],
      },
    }),
  ],
});
