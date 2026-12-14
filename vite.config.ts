import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

/**
 * Dev-only middleware serving generated release ZIP packages from /release/
 * at /downloads/<filename>.zip so the admin can download web & Android release
 * archives directly from the AI Studio preview without bundling them into dist/.
 */
function serveReleaseDownloadsPlugin(): Plugin {
  const releaseDir = path.resolve(__dirname, 'release');
  const safeZipPattern = /^\/downloads\/((?:renohadaf|renoarman)-[a-zA-Z0-9._-]+\.zip)$/;

  return {
    name: 'serve-release-downloads',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = (req.url || '').split('?')[0];
        const match = safeZipPattern.exec(rawUrl);
        if (!match) return next();

        const fileName = match[1];
        const filePath = path.join(releaseDir, fileName);
        if (!filePath.startsWith(releaseDir + path.sep) || !fs.existsSync(filePath)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Release archive not found. Run npm run release:all first.' }));
          return;
        }

        const stat = fs.statSync(filePath);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.setHeader('Cache-Control', 'no-store');
        fs.createReadStream(filePath).pipe(res);
      });
    },
  };
}

export default defineConfig(() => {
  return {
    // Strictly restrict browser-exposed environment variables to VITE_* only
    envPrefix: 'VITE_',
    plugins: [
      serveReleaseDownloadsPlugin(),
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'RENOARMAN | رنوآرمان — فروشگاه قطعات رنو',
          short_name: 'RENOARMAN',
          description:
            'تخصصی‌ترین فروشگاه قطعات و لوازم یدکی رنو در ایران — Trilingual (Persian, Turkish, English) Renault OEM spare parts storefront & PWA.',
          theme_color: '#0D0D0D',
          background_color: '#0D0D0D',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          // Precache only the tiny core shell so first-time mobile visitors never
          // waste data downloading lazy admin/Firebase chunks or unseen images.
          globPatterns: ['**/*.{css,html,ico,svg}'],
          runtimeCaching: [
            {
              // Hashed JS bundles are immutable; cache on first use for 0-byte repeat visits
              urlPattern: ({sameOrigin, url}) =>
                sameOrigin && /^\/assets\/.*\.js$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'renoarman-js-chunks-v1',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // Cache viewed WebP/PNG/SVG assets locally for 30 days
              urlPattern: ({sameOrigin, url}) =>
                sameOrigin && /^\/assets\/.*\.(webp|png|svg)$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'renoarman-media-cache-v1',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // NetworkFirst with 4s timeout for backend catalog/order APIs
              urlPattern: ({sameOrigin, url}) =>
                sameOrigin && url.pathname.startsWith('/api/'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'renoarman-api-cache-v1',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 5,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    build: {
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
              return 'vendor-firebase';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'vendor-icons';
            }
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/scheduler/')
            ) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
