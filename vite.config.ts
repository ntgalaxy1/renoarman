import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {execFile} from 'child_process';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {promisify} from 'util';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const execFileAsync = promisify(execFile);
const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

/**
 * Dev-only safety plugin that prevents stale browser service workers or cached
 * dev HTML from invoking `@vite-plugin-pwa/pwa-entry-point-loaded` (which calls
 * `import.meta.hot.send()` and crashes when `DISABLE_HMR=true`).
 */
function devPwaCleanupPlugin(): Plugin {
  const noopModule = 'export default function registerDevSW() {}\n';
  const cleanupSw = [
    "self.addEventListener('install', () => { self.skipWaiting(); });",
    "self.addEventListener('activate', (event) => {",
    '  event.waitUntil((async () => {',
    '    const keys = await caches.keys();',
    '    await Promise.all(keys.map((key) => caches.delete(key)));',
    '    await self.registration.unregister();',
    '  })());',
    '});',
  ].join('\n');

  return {
    name: 'dev-pwa-cleanup',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        if (pathname === '/@vite-plugin-pwa/pwa-entry-point-loaded') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(noopModule);
          return;
        }
        if (pathname === '/dev-sw.js' || pathname === '/sw.js') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(cleanupSw);
          return;
        }
        next();
      });
    },
  };
}

/**
 * Dev-only middleware serving generated release ZIP packages from /release/
 * at /downloads/<filename>.zip so the admin can download web, GitHub & Android
 * release archives directly from the AI Studio preview without bundling them
 * into dist/. Automatically rebuilds the requested archive on demand if the
 * ephemeral /release/ directory was cleared after a container restart.
 */
function serveReleaseDownloadsPlugin(): Plugin {
  const rootDir = ROOT_DIR;
  const releaseDir = path.resolve(rootDir, 'release');
  const safeReleasePattern = /^\/downloads\/(renoarman-[a-zA-Z0-9._-]+\.(?:zip|apk|aab))$/;
  const inFlightBuilds = new Map<string, Promise<void>>();

  function getContentType(fileName: string): string {
    if (fileName.endsWith('.apk')) return 'application/vnd.android.package-archive';
    if (fileName.endsWith('.aab')) return 'application/octet-stream';
    return 'application/zip';
  }

  async function ensureReleaseArchive(fileName: string, filePath: string): Promise<void> {
    if (fs.existsSync(filePath)) return;
    if (!fileName.endsWith('.zip')) return;

    let buildPromise = inFlightBuilds.get(fileName);
    if (!buildPromise) {
      buildPromise = (async () => {
        if (fileName === 'renoarman-github.zip') {
          await execFileAsync(process.execPath, [path.join(rootDir, 'scripts/package-github-repo.mjs')], {
            cwd: rootDir,
          });
        } else if (fileName === 'renoarman-web-release.zip') {
          await execFileAsync(process.execPath, [path.join(rootDir, 'scripts/package-web-release.mjs')], {
            cwd: rootDir,
          });
        } else if (/^renoarman-android-v[0-9.]+\.zip$/.test(fileName)) {
          await execFileAsync(process.execPath, [path.join(rootDir, 'scripts/package-android-release.mjs')], {
            cwd: rootDir,
          });
        }
      })().finally(() => {
        inFlightBuilds.delete(fileName);
      });
      inFlightBuilds.set(fileName, buildPromise);
    }

    await buildPromise;
  }

  return {
    name: 'serve-release-downloads',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = (req.url || '').split('?')[0];
        const match = safeReleasePattern.exec(rawUrl);
        if (!match) return next();

        const fileName = match[1];
        const filePath = path.join(releaseDir, fileName);
        if (!filePath.startsWith(releaseDir + path.sep)) {
          res.statusCode = 400;
          res.end('Invalid filename');
          return;
        }

        ensureReleaseArchive(fileName, filePath)
          .then(() => {
            if (!fs.existsSync(filePath)) {
              res.statusCode = 404;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(
                JSON.stringify({
                  error: 'Release file not found.',
                }),
              );
              return;
            }
            const stat = fs.statSync(filePath);
            res.statusCode = 200;
            res.setHeader('Content-Type', getContentType(fileName));
            res.setHeader('Content-Length', String(stat.size));
            res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
            res.setHeader('Cache-Control', 'no-store');
            fs.createReadStream(filePath).pipe(res);
          })
          .catch((err: unknown) => {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(
              JSON.stringify({
                error: err instanceof Error ? err.message : 'Failed to build release archive.',
              }),
            );
          });
      });
    },
  };
}

export default defineConfig(({command}) => {
  return {
    // Strictly restrict browser-exposed environment variables to VITE_* only
    envPrefix: 'VITE_',
    plugins: [
      devPwaCleanupPlugin(),
      serveReleaseDownloadsPlugin(),
      react(),
      tailwindcss(),
      VitePWA({
        disable: command === 'serve',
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
          navigateFallback: null,
          // Never precache index.html so newly uploaded cPanel releases always load fresh HTML immediately
          globPatterns: [],
          runtimeCaching: [
            {
              // Always fetch fresh HTML from the server first; fall back to cache only when offline
              urlPattern: ({request}) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'renoarman-pages-v2',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // Hashed JS/CSS bundles are immutable; cache on first use for 0-byte repeat visits
              urlPattern: ({sameOrigin, url}) =>
                sameOrigin && /^\/assets\/.*\.(js|css)$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'renoarman-assets-v2',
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
              // Revalidate WebP/PNG/SVG assets in the background so updated images appear promptly
              urlPattern: ({sameOrigin, url}) =>
                sameOrigin && /^\/assets\/.*\.(webp|png|svg)$/i.test(url.pathname),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'renoarman-media-v2',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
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
        '@': ROOT_DIR,
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
