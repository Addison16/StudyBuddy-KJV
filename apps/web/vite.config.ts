import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Study Buddy',
        short_name: 'Study Buddy',
        description: 'A KJV study Bible with notes, highlights, studies and answers.',
        theme_color: '#7B2D26',
        background_color: '#FAF6EE',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,woff,webp,svg,png,ico}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/healthz/, /^\/auth\/callback/, /^\/study-buddy-connect\.(mjs|exe)/],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        // Recordings a person chose to keep (Listen, "Keep for offline") are answered from the device,
        // including the range requests a player makes. Others stream from archive.org as usual.
        runtimeCaching: [
          {
            // The 1881 chart uses immutable local JPEG tiles. Keep only those
            // visited or explicitly downloaded, never prefetch all of them.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/adams-') && url.pathname.endsWith('.jpeg'),
            handler: 'CacheFirst',
            options: { cacheName: 'sb-adams', cacheableResponse: { statuses: [200] } },
          },
          {
            // The Bible places map and the timeline: kept after they are first fetched, refreshed in the background.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && (url.pathname === '/api/v1/places' || url.pathname === '/api/v1/timeline'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'sb-places', cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: ({ url }) => /(^|\.)archive\.org$/.test(url.hostname) && url.pathname.startsWith('/download/'),
            handler: 'CacheFirst',
            // Only whole files saved by "Keep for offline" are kept; the player's own partial responses never are.
            options: { cacheName: 'sb-audio', rangeRequests: true, plugins: [{ cacheWillUpdate: async () => null }] },
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://localhost:8080', changeOrigin: false }, '/healthz': 'http://localhost:8080' },
  },
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 1500 },
});
