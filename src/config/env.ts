/**
 * Centralized Client Environment Configuration (RENOARMAN / رنوآرمان)
 *
 * Security & Persistence Guarantees:
 * - Only public `VITE_*` variables are ever read on the client (`VITE_USE_LIVE_API`,
 *   `VITE_USE_LIVE_AI`, `VITE_API_BASE_URL`).
 * - Server-only secrets (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`,
 *   `ALLOWED_ORIGIN`, `SMTP_FROM`, `APP_TOKEN_SECRET`) live strictly on the PHP backend
 *   (`public/api/config.php` & `database/cpanel.env.example`) and are never read or bundled here.
 * - Reads `import.meta.env` first, persists non-secret runtime values cleanly in a lightweight
 *   cache across reloads, and falls back silently to safe preview defaults without ever
 *   triggering or blocking on an environment variable prompt modal.
 */

export interface ClientEnvConfig {
  /** Whether to route API calls to the live cPanel PHP/MySQL backend (`/api/*.php`). */
  useLiveApi: boolean;
  /** Optional live AI toggle (`VITE_USE_LIVE_AI`); defaults silently to `false` in preview/local mode. */
  useLiveAi: boolean;
  /** Sanitized base URL/path for backend REST endpoints (defaults to `/api`). */
  apiBaseUrl: string;
  /** Active operating mode derived from live API configuration. */
  mode: 'live' | 'preview';
  /** True when safe defaults or explicit environment values are ready (never blocks rendering). */
  isConfigured: true;
  /** Always false so the app never blocks or re-opens an environment setup modal. */
  shouldPromptEnv: false;
}

export interface RawClientEnvInput {
  VITE_USE_LIVE_API?: string | boolean;
  VITE_USE_LIVE_AI?: string | boolean;
  VITE_API_BASE_URL?: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const CLIENT_ENV_CACHE_KEY = 'renoarman_client_env_cache_v1';

export const DEFAULT_CLIENT_ENV: Readonly<ClientEnvConfig> = Object.freeze({
  useLiveApi: false,
  useLiveAi: false,
  apiBaseUrl: '/api',
  mode: 'preview',
  isConfigured: true,
  shouldPromptEnv: false,
});

interface CachedPreviewEnv {
  useLiveApi?: boolean;
  useLiveAi?: boolean;
  apiBaseUrl?: string;
}

/**
 * Parses string/boolean environment flags safely with a deterministic fallback.
 */
export function parseBooleanEnv(
  value: string | boolean | undefined | null,
  fallback = false
): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return fallback;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes' || normalized === 'on') {
    return true;
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'no' || normalized === 'off') {
    return false;
  }
  return fallback;
}

/**
 * Validates and normalizes `VITE_API_BASE_URL`.
 * Allows relative paths starting with a single `/` or `http://` / `https://` URLs.
 * Rejects protocol-relative URLs (`//...`) and unsafe schemes (`javascript:`, `data:`, etc.).
 */
export function normalizeApiBaseUrl(
  value: string | undefined | null,
  fallback = DEFAULT_CLIENT_ENV.apiBaseUrl
): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;

  // Allow safe relative paths like "/api" or "/v1/api" (reject "//evil.example")
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    const cleaned = trimmed.replace(/\/+$/, '');
    return cleaned || '/';
  }

  // Allow explicit http/https origins only
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed.replace(/\/+$/, '');
    }
  } catch {
    return fallback;
  }

  return fallback;
}

function getSafeBrowserStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Restricted iframe / private mode storage fallback
  }
  return null;
}

function readCachedPreviewEnv(storage: StorageLike | null): CachedPreviewEnv {
  if (!storage) return {};
  try {
    const raw = storage.getItem(CLIENT_ENV_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};

    // Strictly whitelist only non-secret client keys
    const out: CachedPreviewEnv = {};
    if (typeof parsed.useLiveApi === 'boolean') out.useLiveApi = parsed.useLiveApi;
    if (typeof parsed.useLiveAi === 'boolean') out.useLiveAi = parsed.useLiveAi;
    if (typeof parsed.apiBaseUrl === 'string' && parsed.apiBaseUrl.trim()) {
      out.apiBaseUrl = normalizeApiBaseUrl(parsed.apiBaseUrl);
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Persists non-secret client preview configuration (never stores passwords/secrets).
 */
export function persistPreviewEnvCache(
  patch: Partial<Pick<ClientEnvConfig, 'useLiveApi' | 'useLiveAi' | 'apiBaseUrl'>>,
  storage: StorageLike | null = getSafeBrowserStorage()
): CachedPreviewEnv {
  const existing = readCachedPreviewEnv(storage);
  const next: CachedPreviewEnv = {
    ...existing,
    ...(typeof patch.useLiveApi === 'boolean' ? { useLiveApi: patch.useLiveApi } : {}),
    ...(typeof patch.useLiveAi === 'boolean' ? { useLiveAi: patch.useLiveAi } : {}),
    ...(typeof patch.apiBaseUrl === 'string'
      ? { apiBaseUrl: normalizeApiBaseUrl(patch.apiBaseUrl) }
      : {}),
  };

  if (storage) {
    try {
      storage.setItem(CLIENT_ENV_CACHE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or SecurityError silently
    }
  }

  return next;
}

export function clearPreviewEnvCache(
  storage: StorageLike | null = getSafeBrowserStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(CLIENT_ENV_CACHE_KEY);
  } catch {
    // Ignore restricted storage errors
  }
}

function readViteImportMetaEnv(): RawClientEnvInput {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env) {
      const meta = import.meta.env as Record<string, string | boolean | undefined>;
      return {
        VITE_USE_LIVE_API: meta.VITE_USE_LIVE_API,
        VITE_USE_LIVE_AI: meta.VITE_USE_LIVE_AI,
        VITE_API_BASE_URL:
          typeof meta.VITE_API_BASE_URL === 'string' ? meta.VITE_API_BASE_URL : undefined,
      };
    }
  } catch {
    // Safe fallback outside Vite runtime (e.g. Node unit tests)
  }
  return {};
}

function hasExplicitValue(value: string | boolean | undefined | null): boolean {
  if (typeof value === 'boolean') return true;
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Resolves the active client environment with strict precedence:
 * 1. Explicit `import.meta.env.VITE_*` runtime values (highest priority)
 * 2. Cached session/preview configuration (if previously persisted)
 * 3. Safe silent preview defaults (`useLiveApi: false`, `useLiveAi: false`, `apiBaseUrl: '/api'`)
 */
export function resolveClientEnv(
  rawEnv: RawClientEnvInput = readViteImportMetaEnv(),
  storage: StorageLike | null = getSafeBrowserStorage()
): ClientEnvConfig {
  const cached = readCachedPreviewEnv(storage);

  const hasEnvLiveApi = hasExplicitValue(rawEnv.VITE_USE_LIVE_API);
  const hasEnvLiveAi = hasExplicitValue(rawEnv.VITE_USE_LIVE_AI);
  const hasEnvBaseUrl = hasExplicitValue(rawEnv.VITE_API_BASE_URL);

  const useLiveApi = hasEnvLiveApi
    ? parseBooleanEnv(rawEnv.VITE_USE_LIVE_API, DEFAULT_CLIENT_ENV.useLiveApi)
    : cached.useLiveApi ?? DEFAULT_CLIENT_ENV.useLiveApi;

  const useLiveAi = hasEnvLiveAi
    ? parseBooleanEnv(rawEnv.VITE_USE_LIVE_AI, DEFAULT_CLIENT_ENV.useLiveAi)
    : cached.useLiveAi ?? DEFAULT_CLIENT_ENV.useLiveAi;

  const apiBaseUrl = hasEnvBaseUrl
    ? normalizeApiBaseUrl(rawEnv.VITE_API_BASE_URL, DEFAULT_CLIENT_ENV.apiBaseUrl)
    : cached.apiBaseUrl ?? DEFAULT_CLIENT_ENV.apiBaseUrl;

  // Persist explicit runtime flags silently so values remain stable across preview reloads
  if (storage && (hasEnvLiveApi || hasEnvLiveAi || hasEnvBaseUrl)) {
    persistPreviewEnvCache({ useLiveApi, useLiveAi, apiBaseUrl }, storage);
  }

  return Object.freeze({
    useLiveApi,
    useLiveAi,
    apiBaseUrl,
    mode: useLiveApi ? 'live' : 'preview',
    isConfigured: true,
    shouldPromptEnv: false,
  });
}

/**
 * Singleton resolved client configuration used across the storefront and admin views.
 */
export const env: ClientEnvConfig = resolveClientEnv();
