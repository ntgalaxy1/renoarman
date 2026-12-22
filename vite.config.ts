import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {execFile} from 'child_process';
import crypto from 'crypto';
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

/**
 * Dev-only middleware serving live exchange rates at /api/rates.php (and /api/currency/rates.php)
 * with a short-TTL in-memory cache (default 60s) fetching real-time USD/TRY from the allowlisted
 * HTTPS provider https://open.er-api.com/v6/latest/USD (graceful fallback if offline), combined
 * with the active USD/IRT Toman rate (default 298,000 IRT).
 */
function liveRatesDevMiddlewarePlugin(): Plugin {
  const ALLOWLISTED_FX_URL = 'https://open.er-api.com/v6/latest/USD';
  let state = {
    base_currency: 'IRT' as 'IRT' | 'USD',
    rate_mode: 'live' as 'live' | 'manual',
    usd_to_irt: 298000,
    usd_to_try: 38.0,
    try_to_irt: Number((298000 / 38.0).toFixed(2)),
    irt_to_irr: 10,
    margin_percent: 0,
    cache_ttl_seconds: 60,
    source: 'live_feed',
    fetched_at: new Date().toISOString(),
    fetched_unix: 0,
    pricing_note: {
      fa: 'قیمت‌ها به‌صورت لحظه‌ای از نرخ روز ارز (دلار و لیر) محاسبه شده و در فاکتور نهایی تثبیت می‌شوند.',
      tr: 'USD ve TRY fiyatları güncel canlı döviz kuru üzerinden anlık hesaplanır ve siparişte sabitlenir.',
      en: 'USD and TRY prices recalculate dynamically from live exchange rates and lock at checkout.',
    },
    updated_by: 'system',
    updated_at: new Date().toISOString(),
  };

  async function fetchLiveUsdToTry(): Promise<{ usdToTry: number | null; source: string }> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      try {
        const resp = await fetch(ALLOWLISTED_FX_URL, {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!resp.ok) return { usdToTry: null, source: '' };
        const json = (await resp.json()) as { rates?: { TRY?: number } };
        const val = Number(json?.rates?.TRY);
        if (Number.isFinite(val) && val >= 5 && val <= 500) {
          return { usdToTry: Number(val.toFixed(4)), source: 'live:open.er-api.com' };
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // offline or blocked in sandbox — fall back cleanly
    }
    return { usdToTry: null, source: '' };
  }

  function computeVersionHash(): string {
    const tryToIrt = Number((state.usd_to_irt / Math.max(0.01, state.usd_to_try)).toFixed(2));
    const material = [
      state.base_currency,
      state.rate_mode,
      state.usd_to_irt.toFixed(2),
      state.usd_to_try.toFixed(4),
      tryToIrt.toFixed(2),
      String(state.irt_to_irr),
      state.margin_percent.toFixed(2),
      state.source,
    ].join('|');
    return crypto.createHash('sha256').update(material).digest('hex').slice(0, 16);
  }

  function buildPayload(cached: boolean) {
    const tryToIrt = Number((state.usd_to_irt / Math.max(0.01, state.usd_to_try)).toFixed(2));
    const version = computeVersionHash();
    return {
      base_currency: state.base_currency,
      rate_mode: state.rate_mode,
      usd_to_irt: state.usd_to_irt,
      usd_to_irr: Math.round(state.usd_to_irt * state.irt_to_irr),
      usd_to_try: state.usd_to_try,
      try_to_irt: tryToIrt,
      try_to_irr: Number((tryToIrt * state.irt_to_irr).toFixed(2)),
      irt_to_irr: state.irt_to_irr,
      margin_percent: state.margin_percent,
      cache_ttl_seconds: state.cache_ttl_seconds,
      source: state.source,
      cached,
      fetched_at: state.fetched_at,
      pricing_note: state.pricing_note,
      updated_by: state.updated_by,
      updated_at: state.updated_at,
      version,
      hash: version,
    };
  }

  function buildCompactPublicPayload() {
    const tryToIrt = Number((state.usd_to_irt / Math.max(0.01, state.usd_to_try)).toFixed(2));
    const version = computeVersionHash();
    const ttl = Math.max(60, Math.min(120, Math.round(state.cache_ttl_seconds || 90)));
    return {
      ok: true,
      base: state.base_currency,
      mode: state.rate_mode,
      rates: {
        USD: state.usd_to_irt,
        TRY: tryToIrt,
        IRR: state.irt_to_irr,
        USD_TRY: state.usd_to_try,
      },
      margin: state.margin_percent,
      ttl,
      updated_at: state.fetched_at || state.updated_at,
      source: state.source,
      version,
      hash: version,
    };
  }

  function matchesIfNoneMatch(headerVal: string | string[] | undefined, etag: string): boolean {
    if (!headerVal) return false;
    const raw = Array.isArray(headerVal) ? headerVal.join(',') : headerVal;
    const cleanTarget = etag.replace(/^W\//i, '').trim();
    return raw.split(',').some((part) => {
      const candidate = part.trim();
      if (candidate === '*') return true;
      return candidate.replace(/^W\//i, '').trim() === cleanTarget;
    });
  }

  function readJsonBody(req: NodeJS.ReadableStream): Promise<Record<string, unknown>> {
    return new Promise((resolve) => {
      let raw = '';
      req.on('data', (chunk) => {
        raw += String(chunk);
        if (raw.length > 65536) raw = raw.slice(0, 65536);
      });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(raw || '{}');
          resolve(parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {});
        } catch {
          resolve({});
        }
      });
      req.on('error', () => resolve({}));
    });
  }

  return {
    name: 'live-rates-dev-middleware',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const fullUrl = req.url || '';
        const [pathname, queryStr = ''] = fullUrl.split('?');

        if (pathname === '/api/rates.php' || pathname === '/api/currency/rates.php') {
          const params = new URLSearchParams(queryStr);
          const forceRefresh = params.get('refresh') === '1' || params.get('refresh') === 'true';
          const nowSec = Math.floor(Date.now() / 1000);
          const ageSec = nowSec - state.fetched_unix;

          (async () => {
            if (state.rate_mode === 'live' && (forceRefresh || state.fetched_unix === 0 || ageSec >= state.cache_ttl_seconds)) {
              const live = await fetchLiveUsdToTry();
              if (live.usdToTry !== null) {
                state.usd_to_try = live.usdToTry;
                state.source = live.source;
              } else if (state.fetched_unix === 0) {
                state.source = 'fallback_default';
              }
              state.try_to_irt = Number((state.usd_to_irt / state.usd_to_try).toFixed(2));
              state.fetched_unix = nowSec;
              state.fetched_at = new Date().toISOString();
            }

            const compact = buildCompactPublicPayload();
            const etag = `"fx-${compact.version}"`;
            const ttl = compact.ttl;

            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('ETag', etag);
            res.setHeader('Vary', 'Accept-Encoding');
            res.setHeader('X-Rates-Version', compact.version);
            res.setHeader(
              'Cache-Control',
              forceRefresh
                ? 'no-cache, max-age=0, must-revalidate'
                : `public, max-age=${ttl}, stale-while-revalidate=${ttl * 2}, stale-if-error=3600`,
            );

            if (!forceRefresh && matchesIfNoneMatch(req.headers['if-none-match'], etag)) {
              res.statusCode = 304;
              res.end();
              return;
            }

            const bodyStr = JSON.stringify(compact);
            res.statusCode = 200;
            res.end(bodyStr);
          })().catch(() => {
            const compact = buildCompactPublicPayload();
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify(compact));
          });
          return;
        }

        if (
          (pathname === '/api/admin/rates/save.php' || pathname === '/api/admin/currency/save.php') &&
          req.method === 'POST'
        ) {
          readJsonBody(req).then((body) => {
            const usdToIrt = Number(body.usd_to_irt);
            const usdToTry = Number(body.usd_to_try);
            if (Number.isFinite(usdToIrt) && usdToIrt >= 1000 && usdToIrt <= 50000000) {
              state.usd_to_irt = Math.round(usdToIrt);
            }
            if (Number.isFinite(usdToTry) && usdToTry >= 1 && usdToTry <= 10000) {
              state.usd_to_try = Number(usdToTry.toFixed(4));
            }
            if (body.base_currency === 'USD' || body.base_currency === 'IRT') {
              state.base_currency = body.base_currency;
            }
            if (body.rate_mode === 'manual' || body.rate_mode === 'live') {
              state.rate_mode = body.rate_mode;
            }
            const margin = Number(body.margin_percent);
            if (Number.isFinite(margin)) {
              state.margin_percent = Math.max(-25, Math.min(50, Number(margin.toFixed(2))));
            }
            const ttl = Number(body.cache_ttl_seconds);
            if (Number.isFinite(ttl)) {
              state.cache_ttl_seconds = Math.max(30, Math.min(120, Math.round(ttl)));
            }
            if (typeof body.pricing_note_fa === 'string' && body.pricing_note_fa.trim()) {
              state.pricing_note.fa = body.pricing_note_fa.trim();
            }
            if (typeof body.pricing_note_tr === 'string' && body.pricing_note_tr.trim()) {
              state.pricing_note.tr = body.pricing_note_tr.trim();
            }
            if (typeof body.pricing_note_en === 'string' && body.pricing_note_en.trim()) {
              state.pricing_note.en = body.pricing_note_en.trim();
            }
            state.try_to_irt = Number((state.usd_to_irt / state.usd_to_try).toFixed(2));
            state.source = state.rate_mode === 'manual' ? 'manual_admin' : state.source;
            state.updated_by = 'admin@renoarman.com';
            state.updated_at = new Date().toISOString();
            state.fetched_at = state.updated_at;
            state.fetched_unix = Math.floor(Date.now() / 1000);

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: true, success: true, rates: buildPayload(false) }));
          });
          return;
        }

        if (pathname === '/api/admin/rates/refresh.php' && (req.method === 'POST' || req.method === 'GET')) {
          (async () => {
            state.rate_mode = 'live';
            const live = await fetchLiveUsdToTry();
            if (live.usdToTry !== null) {
              state.usd_to_try = live.usdToTry;
              state.source = live.source;
            } else {
              state.source = 'fallback_default';
            }
            state.try_to_irt = Number((state.usd_to_irt / state.usd_to_try).toFixed(2));
            state.fetched_unix = Math.floor(Date.now() / 1000);
            state.fetched_at = new Date().toISOString();
            state.updated_at = state.fetched_at;
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: true, success: true, rates: buildPayload(false) }));
          })();
          return;
        }

        next();
      });
    },
  };
}

/**
 * Dev-only middleware implementing the exact same Username + Password admin auth
 * contract as public/api/admin/auth/{login,logout,setup,change-password,profile}.php:
 * - Zero hardcoded passwords; first-run setup claims the primary admin username/password
 *   (or authenticates against process.env.ADMIN_PASSCODE if configured)
 * - Scrypt salted password hashing + constant-time verification
 * - HttpOnly + SameSite=Lax session cookie + CSRF token validation on mutations
 * - Brute-force lockout (5 failures -> 15 min HTTP 429) and session_version revocation
 */
function adminAuthDevMiddlewarePlugin(): Plugin {
  const COOKIE_NAME = 'renoarman_admin_session';
  const TOKEN_SECRET = process.env.APP_TOKEN_SECRET || crypto.randomBytes(32).toString('hex');
  const ENV_PASSCODE = (process.env.ADMIN_PASSCODE || '').trim();
  const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,63}$/;
  const MAX_FAILS = 5;
  const LOCKOUT_MS = 15 * 60 * 1000;

  interface DevAdminUser {
    id: number;
    username: string;
    email: string;
    fullName: string;
    passwordHash: string;
    sessionVersion: number;
    failedAttempts: number;
    lockedUntil: number;
  }

  let primaryAdmin: DevAdminUser | null = null;
  let passcodeSessionVersion = 1;
  const ipRateLimits = new Map<string, { attempts: number; lockedUntil: number }>();

  function hashPassword(plain: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  function verifyPassword(plain: string, stored: string): boolean {
    const [salt, expectedHex] = stored.split(':');
    if (!salt || !expectedHex) return false;
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  function isStrongPassword(password: string): boolean {
    return password.length >= 8 && password.length <= 128 && /[A-Za-z]/.test(password) && /[0-9]/.test(password);
  }

  function normalizeUsername(raw: unknown): string {
    return String(raw ?? '').trim().toLowerCase();
  }

  function signToken(payload: { sub: string; username: string; email: string; role: 'admin'; sv: number; exp: number }): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  function deriveCsrf(token: string): string {
    return crypto.createHmac('sha256', `${TOKEN_SECRET}|csrf`).update(token).digest('hex');
  }

  function parseCookie(cookieHeader: string | undefined, name: string): string | null {
    if (!cookieHeader) return null;
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx <= 0) continue;
      const k = part.slice(0, idx).trim();
      if (k === name) return decodeURIComponent(part.slice(idx + 1).trim());
    }
    return null;
  }

  function extractToken(req: { headers: Record<string, string | string[] | undefined> }): string | null {
    const auth = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (bearerMatch) return bearerMatch[1].trim();
    const cookieHeader = typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined;
    return parseCookie(cookieHeader, COOKIE_NAME);
  }

  function verifyToken(token: string | null): {
    sub: string;
    username: string;
    email: string;
    role: 'admin';
    sv: number;
    exp: number;
  } | null {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    try {
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
      if (!payload || payload.role !== 'admin' || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
        return null;
      }
      return payload;
    } catch {
      return null;
    }
  }

  function resolveActiveAdminSession(req: { headers: Record<string, string | string[] | undefined> }): {
    token: string;
    admin: { id: number; username: string; email: string; full_name: string; role: 'admin' };
    isPasscode: boolean;
  } | null {
    const token = extractToken(req);
    const payload = verifyToken(token);
    if (!token || !payload) return null;

    if (payload.sub === 'admin-passcode') {
      if (payload.sv !== passcodeSessionVersion) return null;
      return {
        token,
        isPasscode: true,
        admin: { id: 0, username: 'admin', email: 'admin@renoarman.com', full_name: 'RENOARMAN Admin', role: 'admin' },
      };
    }

    if (!primaryAdmin || String(primaryAdmin.id) !== String(payload.sub)) return null;
    if (primaryAdmin.sessionVersion !== payload.sv) return null;
    return {
      token,
      isPasscode: false,
      admin: {
        id: primaryAdmin.id,
        username: primaryAdmin.username,
        email: primaryAdmin.email,
        full_name: primaryAdmin.fullName,
        role: 'admin',
      },
    };
  }

  function verifyCsrf(req: { headers: Record<string, string | string[] | undefined> }, token: string): boolean {
    const provided = typeof req.headers['x-csrf-token'] === 'string' ? req.headers['x-csrf-token'].trim() : '';
    const expected = deriveCsrf(token);
    if (provided && provided.length === expected.length && crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected))) {
      return true;
    }
    const auth = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const xrw = typeof req.headers['x-requested-with'] === 'string' ? req.headers['x-requested-with'] : '';
    return auth.startsWith('Bearer ') && xrw === 'XMLHttpRequest';
  }

  function setSessionCookie(res: { setHeader: (k: string, v: string) => void }, token: string): void {
    res.setHeader(
      'Set-Cookie',
      `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${12 * 3600}; HttpOnly; SameSite=Lax`,
    );
  }

  function clearSessionCookie(res: { setHeader: (k: string, v: string) => void }): void {
    res.setHeader(
      'Set-Cookie',
      `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
    );
  }

  function sendJson(res: { statusCode: number; setHeader: (k: string, v: string) => void; end: (b: string) => void }, status: number, body: Record<string, unknown>): void {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  }

  function readJsonBody(req: NodeJS.ReadableStream): Promise<Record<string, unknown>> {
    return new Promise((resolve) => {
      let raw = '';
      req.on('data', (chunk) => {
        raw += String(chunk);
        if (raw.length > 65536) raw = raw.slice(0, 65536);
      });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(raw || '{}');
          resolve(parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {});
        } catch {
          resolve({});
        }
      });
      req.on('error', () => resolve({}));
    });
  }

  function msg(lang: string, fa: string, tr: string, en: string): string {
    return lang === 'fa' ? fa : lang === 'tr' ? tr : en;
  }

  return {
    name: 'admin-auth-dev-middleware',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const fullUrl = req.url || '';
        const [pathname, queryStr = ''] = fullUrl.split('?');
        if (!pathname.startsWith('/api/admin/auth/')) {
          return next();
        }

        const params = new URLSearchParams(queryStr);
        const queryLang = params.get('lang') || 'fa';
        const clientKey = String(req.socket?.remoteAddress || '127.0.0.1');

        // 1. GET /api/admin/auth/login.php -> check setup & session status
        if (pathname === '/api/admin/auth/login.php' && req.method === 'GET') {
          const session = resolveActiveAdminSession(req);
          const needsSetup = !primaryAdmin && !ENV_PASSCODE;
          return sendJson(res, 200, {
            ok: true,
            success: true,
            needs_setup: needsSetup,
            passcode_enabled: ENV_PASSCODE !== '',
            has_passcode_env: ENV_PASSCODE !== '',
            authenticated: Boolean(session),
            csrf_token: session ? deriveCsrf(session.token) : null,
            admin: session ? session.admin : null,
          });
        }

        // 2. POST /api/admin/auth/setup.php -> claim first admin username + password (locked once claimed)
        if (pathname === '/api/admin/auth/setup.php' && req.method === 'POST') {
          readJsonBody(req).then((body) => {
            const lang = typeof body.lang === 'string' ? body.lang : queryLang;
            if (ENV_PASSCODE !== '') {
              return sendJson(res, 403, {
                ok: false,
                error: msg(lang, 'راه‌اندازی اولیه به دلیل فعال بودن کد عبور سرور غیرفعال است.', 'Sunucu erişim kodu aktif olduğundan kurulum kapalıdır.', 'Setup is locked while ADMIN_PASSCODE is configured.'),
              });
            }
            if (primaryAdmin) {
              return sendJson(res, 409, {
                ok: false,
                error: msg(lang, 'حساب مدیر قبلاً راه‌اندازی شده است و این مسیر قفل است.', 'Yönetici hesabı zaten kurulu ve bu uç nokta kilitli.', 'Administrator account already exists; setup is locked.'),
              });
            }

            const username = normalizeUsername(body.username);
            const email = String(body.email ?? '').trim().toLowerCase() || (username ? `${username}@renoarman.ir` : '');
            const fullName = String(body.full_name ?? body.fullName ?? 'RENOARMAN Admin').trim().slice(0, 120) || 'RENOARMAN Admin';
            const password = String(body.password ?? '');
            const confirmPassword = String(body.confirm_password ?? body.confirmPassword ?? '');

            if (!USERNAME_RE.test(username)) {
              return sendJson(res, 422, {
                ok: false,
                error: msg(lang, 'نام کاربری باید ۳ تا ۶۴ کاراکتر انگلیسی (حروف کوچک، عدد، نقطه، خط تیره یا زیرخط) باشد.', 'Kullanıcı adı 3-64 karakter (küçük harf, rakam, ., _, -) olmalıdır.', 'Username must be 3–64 lowercase letters, digits, dots, hyphens, or underscores.'),
              });
            }
            if (!email.includes('@') || email.length > 160) {
              return sendJson(res, 422, {
                ok: false,
                error: msg(lang, 'ایمیل مدیر معتبر نیست.', 'Geçerli bir yönetici e-postası girin.', 'Please enter a valid admin email address.'),
              });
            }
            if (!isStrongPassword(password)) {
              return sendJson(res, 422, {
                ok: false,
                error: msg(lang, 'رمز عبور باید حداقل ۸ کاراکتر و شامل حرف انگلیسی و عدد باشد.', 'Şifre en az 8 karakter olmalı ve harf ile rakam içermelidir.', 'Password must be at least 8 characters and contain both letters and numbers.'),
              });
            }
            if (password !== confirmPassword) {
              return sendJson(res, 422, {
                ok: false,
                error: msg(lang, 'تکرار رمز عبور مطابقت ندارد.', 'Şifre tekrarı eşleşmiyor.', 'Password confirmation does not match.'),
              });
            }

            primaryAdmin = {
              id: 1,
              username,
              email,
              fullName,
              passwordHash: hashPassword(password),
              sessionVersion: 1,
              failedAttempts: 0,
              lockedUntil: 0,
            };

            const token = signToken({
              sub: String(primaryAdmin.id),
              username: primaryAdmin.username,
              email: primaryAdmin.email,
              role: 'admin',
              sv: primaryAdmin.sessionVersion,
              exp: Date.now() + 12 * 3600 * 1000,
            });
            setSessionCookie(res, token);
            return sendJson(res, 201, {
              ok: true,
              success: true,
              token,
              csrf_token: deriveCsrf(token),
              admin: {
                id: primaryAdmin.id,
                username: primaryAdmin.username,
                email: primaryAdmin.email,
                full_name: primaryAdmin.fullName,
                role: 'admin',
              },
              message: msg(lang, 'حساب مدیر اصلی با موفقیت ایجاد و مسیر راه‌اندازی قفل شد.', 'Ana yönetici hesabı oluşturuldu ve kurulum kilitlendi.', 'Primary administrator account created and setup locked.'),
            });
          });
          return;
        }

        // 3. POST /api/admin/auth/login.php -> authenticate Username (or email) + Password or server passcode
        if (pathname === '/api/admin/auth/login.php' && req.method === 'POST') {
          readJsonBody(req).then((body) => {
            const lang = typeof body.lang === 'string' ? body.lang : queryLang;
            const rawIdentifier = normalizeUsername(body.username || body.email || '');
            const password = String(body.password ?? '');
            const passcode = String(body.passcode ?? '').trim();

            const rateKey = `${clientKey}|${rawIdentifier || 'passcode'}`;
            const rl = ipRateLimits.get(rateKey);
            if (rl && rl.lockedUntil > Date.now()) {
              const mins = Math.max(1, Math.ceil((rl.lockedUntil - Date.now()) / 60000));
              return sendJson(res, 429, {
                ok: false,
                error: msg(lang, `تعداد تلاش‌های ناموفق بیش از حد مجاز است. لطفاً ${mins} دقیقه دیگر تلاش کنید.`, `Çok fazla başarısız giriş denemesi. Lütfen ${mins} dakika sonra tekrar deneyin.`, `Too many failed login attempts. Please wait ${mins} minute(s).`),
              });
            }

            if (passcode && ENV_PASSCODE) {
              const a = Buffer.from(passcode);
              const b = Buffer.from(ENV_PASSCODE);
              if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
                ipRateLimits.delete(rateKey);
                const token = signToken({
                  sub: 'admin-passcode',
                  username: 'admin',
                  email: 'admin@renoarman.com',
                  role: 'admin',
                  sv: passcodeSessionVersion,
                  exp: Date.now() + 12 * 3600 * 1000,
                });
                setSessionCookie(res, token);
                return sendJson(res, 200, {
                  ok: true,
                  success: true,
                  token,
                  csrf_token: deriveCsrf(token),
                  admin: { id: 0, username: 'admin', email: 'admin@renoarman.com', full_name: 'RENOARMAN Admin', role: 'admin' },
                });
              }
            }

            if (!rawIdentifier || !password) {
              return sendJson(res, 400, {
                ok: false,
                error: msg(lang, 'نام کاربری و رمز عبور مدیر الزامی است.', 'Yönetici kullanıcı adı ve şifresi zorunludur.', 'Admin username and password are required.'),
              });
            }

            if (primaryAdmin && primaryAdmin.lockedUntil > Date.now()) {
              const mins = Math.max(1, Math.ceil((primaryAdmin.lockedUntil - Date.now()) / 60000));
              return sendJson(res, 429, {
                ok: false,
                error: msg(lang, `حساب مدیر موقتاً قفل شده است. لطفاً ${mins} دقیقه دیگر تلاش کنید.`, `Yönetici hesabı geçici olarak kilitlendi. ${mins} dakika sonra tekrar deneyin.`, `Admin account temporarily locked. Try again in ${mins} minute(s).`),
              });
            }

            const matchesUser =
              primaryAdmin &&
              (primaryAdmin.username === rawIdentifier || primaryAdmin.email === rawIdentifier) &&
              verifyPassword(password, primaryAdmin.passwordHash);

            if (!matchesUser || !primaryAdmin) {
              const prev = ipRateLimits.get(rateKey) || { attempts: 0, lockedUntil: 0 };
              const nextAttempts = prev.attempts + 1;
              ipRateLimits.set(rateKey, {
                attempts: nextAttempts,
                lockedUntil: nextAttempts >= MAX_FAILS ? Date.now() + LOCKOUT_MS : 0,
              });
              if (primaryAdmin && (primaryAdmin.username === rawIdentifier || primaryAdmin.email === rawIdentifier)) {
                primaryAdmin.failedAttempts += 1;
                if (primaryAdmin.failedAttempts >= MAX_FAILS) {
                  primaryAdmin.lockedUntil = Date.now() + LOCKOUT_MS;
                }
              }
              return sendJson(res, 401, {
                ok: false,
                error: msg(lang, 'نام کاربری یا رمز عبور مدیر نادرست است.', 'Yönetici kullanıcı adı veya şifresi hatalı.', 'Invalid administrator username or password.'),
              });
            }

            ipRateLimits.delete(rateKey);
            primaryAdmin.failedAttempts = 0;
            primaryAdmin.lockedUntil = 0;

            const token = signToken({
              sub: String(primaryAdmin.id),
              username: primaryAdmin.username,
              email: primaryAdmin.email,
              role: 'admin',
              sv: primaryAdmin.sessionVersion,
              exp: Date.now() + 12 * 3600 * 1000,
            });
            setSessionCookie(res, token);
            return sendJson(res, 200, {
              ok: true,
              success: true,
              token,
              csrf_token: deriveCsrf(token),
              admin: {
                id: primaryAdmin.id,
                username: primaryAdmin.username,
                email: primaryAdmin.email,
                full_name: primaryAdmin.fullName,
                role: 'admin',
              },
            });
          });
          return;
        }

        // 4. POST /api/admin/auth/logout.php -> revoke session_version & clear HttpOnly cookie
        if (pathname === '/api/admin/auth/logout.php' && req.method === 'POST') {
          readJsonBody(req).then((body) => {
            const lang = typeof body.lang === 'string' ? body.lang : queryLang;
            const session = resolveActiveAdminSession(req);
            if (session) {
              if (!verifyCsrf(req, session.token)) {
                return sendJson(res, 403, {
                  ok: false,
                  error: msg(lang, 'توکن امنیتی CSRF نامعتبر است.', 'Geçersiz CSRF güvenlik belirteci.', 'Invalid CSRF security token.'),
                });
              }
              if (session.isPasscode) {
                passcodeSessionVersion += 1;
              } else if (primaryAdmin) {
                primaryAdmin.sessionVersion += 1;
              }
            }
            clearSessionCookie(res);
            return sendJson(res, 200, {
              ok: true,
              success: true,
              message: msg(lang, 'خروج امن از پنل مدیریت انجام شد.', 'Yönetici oturumu güvenli şekilde sonlandırıldı.', 'Signed out of admin session securely.'),
            });
          });
          return;
        }

        // 5. POST /api/admin/auth/change-password.php -> verify current password + atomic hash & session rotation
        if (pathname === '/api/admin/auth/change-password.php' && req.method === 'POST') {
          readJsonBody(req).then((body) => {
            const lang = typeof body.lang === 'string' ? body.lang : queryLang;
            const session = resolveActiveAdminSession(req);
            if (!session) {
              clearSessionCookie(res);
              return sendJson(res, 401, {
                ok: false,
                error: msg(lang, 'نشست مدیریت معتبر نیست. لطفاً دوباره وارد شوید.', 'Yönetici oturumu geçersiz. Lütfen tekrar giriş yapın.', 'Admin authentication required.'),
              });
            }
            if (!verifyCsrf(req, session.token)) {
              return sendJson(res, 403, {
                ok: false,
                error: msg(lang, 'توکن امنیتی CSRF نامعتبر است.', 'Geçersiz CSRF güvenlik belirteci.', 'Invalid CSRF security token.'),
              });
            }
            if (session.isPasscode || !primaryAdmin) {
              return sendJson(res, 403, {
                ok: false,
                error: msg(lang, 'کد عبور سرور فقط از طریق فایل .env قابل تغییر است.', 'Sunucu kodu yalnızca .env üzerinden değiştirilebilir.', 'Server passcode must be updated in server .env.'),
              });
            }

            const currentPassword = String(body.current_password ?? body.currentPassword ?? '');
            const newPassword = String(body.new_password ?? body.newPassword ?? '');
            const confirmPassword = String(body.confirm_password ?? body.confirmPassword ?? '');

            if (!verifyPassword(currentPassword, primaryAdmin.passwordHash)) {
              return sendJson(res, 401, {
                ok: false,
                error: msg(lang, 'رمز عبور فعلی مدیر صحیح نیست.', 'Mevcut yönetici şifresi hatalı.', 'Current admin password is incorrect.'),
              });
            }
            if (!isStrongPassword(newPassword)) {
              return sendJson(res, 422, {
                ok: false,
                error: msg(lang, 'رمز عبور جدید باید حداقل ۸ کاراکتر و شامل حرف انگلیسی و عدد باشد.', 'Yeni şifre en az 8 karakter, bir harf ve bir rakam içermelidir.', 'New password must be at least 8 characters and include letters and numbers.'),
              });
            }
            if (newPassword !== confirmPassword) {
              return sendJson(res, 422, {
                ok: false,
                error: msg(lang, 'تکرار رمز عبور جدید مطابقت ندارد.', 'Yeni şifre tekrarı eşleşmiyor.', 'New password confirmation does not match.'),
              });
            }
            if (newPassword === currentPassword) {
              return sendJson(res, 422, {
                ok: false,
                error: msg(lang, 'رمز عبور جدید باید با رمز فعلی متفاوت باشد.', 'Yeni şifre mevcut şifreden farklı olmalıdır.', 'New password must differ from current password.'),
              });
            }

            primaryAdmin.passwordHash = hashPassword(newPassword);
            primaryAdmin.sessionVersion += 1;
            const nextToken = signToken({
              sub: String(primaryAdmin.id),
              username: primaryAdmin.username,
              email: primaryAdmin.email,
              role: 'admin',
              sv: primaryAdmin.sessionVersion,
              exp: Date.now() + 12 * 3600 * 1000,
            });
            setSessionCookie(res, nextToken);
            return sendJson(res, 200, {
              ok: true,
              success: true,
              token: nextToken,
              csrf_token: deriveCsrf(nextToken),
              admin: {
                id: primaryAdmin.id,
                username: primaryAdmin.username,
                email: primaryAdmin.email,
                full_name: primaryAdmin.fullName,
                role: 'admin',
              },
              message: msg(lang, 'رمز عبور مدیر با موفقیت تغییر یافت و سایر نشست‌ها باطل شدند.', 'Yönetici şifresi güncellendi ve önceki oturumlar sonlandırıldı.', 'Admin password updated securely and older sessions revoked.'),
            });
          });
          return;
        }

        // 6. POST /api/admin/auth/profile.php -> update display name & username safely with session rotation
        if (pathname === '/api/admin/auth/profile.php' && req.method === 'POST') {
          readJsonBody(req).then((body) => {
            const lang = typeof body.lang === 'string' ? body.lang : queryLang;
            const session = resolveActiveAdminSession(req);
            if (!session) {
              clearSessionCookie(res);
              return sendJson(res, 401, {
                ok: false,
                error: msg(lang, 'نشست مدیریت معتبر نیست.', 'Yönetici oturumu geçersiz.', 'Admin authentication required.'),
              });
            }
            if (!verifyCsrf(req, session.token)) {
              return sendJson(res, 403, {
                ok: false,
                error: msg(lang, 'توکن امنیتی CSRF نامعتبر است.', 'Geçersiz CSRF güvenlik belirteci.', 'Invalid CSRF security token.'),
              });
            }
            if (session.isPasscode || !primaryAdmin) {
              return sendJson(res, 403, {
                ok: false,
                error: msg(lang, 'پروفایل حساب کد عبور سرور قابل ویرایش نیست.', 'Sunucu kodu oturumu için profil düzenlenemez.', 'Profile updates require a database admin account.'),
              });
            }

            const nextFullName = String(body.full_name ?? body.fullName ?? '').trim();
            const nextUsername = normalizeUsername(body.username);
            if (nextFullName.length < 2 || nextFullName.length > 120) {
              return sendJson(res, 422, {
                ok: false,
                error: msg(lang, 'نام نمایشی مدیر باید بین ۲ تا ۱۲۰ کاراکتر باشد.', 'Yönetici görünen adı 2 ile 120 karakter arasında olmalıdır.', 'Display name must be between 2 and 120 characters.'),
              });
            }
            if (!USERNAME_RE.test(nextUsername)) {
              return sendJson(res, 422, {
                ok: false,
                error: msg(lang, 'نام کاربری باید ۳ تا ۶۴ کاراکتر انگلیسی (حروف کوچک، عدد، نقطه، خط تیره یا زیرخط) باشد.', 'Kullanıcı adı 3-64 karakter (küçük harf, rakam, ., _, -) olmalıdır.', 'Username must be 3–64 lowercase letters, digits, dots, hyphens, or underscores.'),
              });
            }

            primaryAdmin.fullName = nextFullName;
            primaryAdmin.username = nextUsername;
            primaryAdmin.sessionVersion += 1;

            const nextToken = signToken({
              sub: String(primaryAdmin.id),
              username: primaryAdmin.username,
              email: primaryAdmin.email,
              role: 'admin',
              sv: primaryAdmin.sessionVersion,
              exp: Date.now() + 12 * 3600 * 1000,
            });
            setSessionCookie(res, nextToken);
            return sendJson(res, 200, {
              ok: true,
              success: true,
              token: nextToken,
              csrf_token: deriveCsrf(nextToken),
              admin: {
                id: primaryAdmin.id,
                username: primaryAdmin.username,
                email: primaryAdmin.email,
                full_name: primaryAdmin.fullName,
                role: 'admin',
              },
              message: msg(lang, 'نام نمایشی و نام کاربری مدیر با موفقیت به‌روزرسانی شد.', 'Yönetici görünen adı ve kullanıcı adı güncellendi.', 'Admin display name and username updated successfully.'),
            });
          });
          return;
        }

        next();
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
      adminAuthDevMiddlewarePlugin(),
      liveRatesDevMiddlewarePlugin(),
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
