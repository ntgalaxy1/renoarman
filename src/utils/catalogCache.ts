import {
  CatalogCacheEntry,
  CatalogPageResult,
  PaginatedCatalogQuery,
} from '../types/store';

export const DEFAULT_CATALOG_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes
export const DEFAULT_CATALOG_CACHE_MAX_ENTRIES = 24;
const SESSION_STORAGE_KEY = 'renoarman_catalog_page_cache_v1';
const LOCAL_VERSION_KEY = 'renoarman_catalog_cache_version_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface CatalogCacheOptions {
  ttlMs?: number;
  maxEntries?: number;
  storage?: StorageLike | null;
  now?: () => number;
}

function getDefaultBrowserStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const probe = '__renoarman_cache_probe__';
      window.sessionStorage.setItem(probe, '1');
      window.sessionStorage.removeItem(probe);
      return window.sessionStorage;
    }
  } catch {
    // Fall back to localStorage or memory-only in sandboxed/private iframes
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Memory-only fallback
  }
  return null;
}

/**
 * Builds a compact, deterministic cache key scoped by language, model,
 * category, normalized query, sort, stock filter, page, limit, and catalog version.
 */
export function buildCatalogCacheKey(
  query: PaginatedCatalogQuery,
  catalogVersion = 1
): string {
  const normalizedQ = query.query.trim().toLowerCase().replace(/\s+/g, ' ');
  const safePage = Math.max(1, Math.floor(query.page || 1));
  const safeLimit = Math.max(1, Math.floor(query.limit || 6));
  const sort = query.sortBy || 'featured';
  const stock = query.inStockOnly ? '1' : '0';

  return [
    `v${catalogVersion}`,
    `l:${query.lang}`,
    `m:${query.model}`,
    `c:${query.category}`,
    `s:${sort}`,
    `st:${stock}`,
    `p:${safePage}`,
    `n:${safeLimit}`,
    `q:${normalizedQ}`,
  ].join('|');
}

function isValidCacheEntry(entry: unknown): entry is CatalogCacheEntry {
  if (!entry || typeof entry !== 'object') return false;
  const candidate = entry as Partial<CatalogCacheEntry>;
  if (
    typeof candidate.key !== 'string' ||
    typeof candidate.version !== 'number' ||
    typeof candidate.cachedAt !== 'number' ||
    typeof candidate.expiresAt !== 'number' ||
    !candidate.payload ||
    typeof candidate.payload !== 'object'
  ) {
    return false;
  }
  const payload = candidate.payload as Partial<Omit<CatalogPageResult, 'fromCache'>>;
  return (
    Array.isArray(payload.items) &&
    typeof payload.total === 'number' &&
    typeof payload.page === 'number' &&
    typeof payload.limit === 'number' &&
    typeof payload.totalPages === 'number' &&
    typeof payload.hasMore === 'boolean' &&
    typeof payload.fetchedAt === 'number'
  );
}

/**
 * Bounded two-tier (in-memory LRU Map + compact sessionStorage/localStorage)
 * catalog cache engineered for slow or intermittent mobile connections.
 */
export class CatalogCache {
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly storage: StorageLike | null;
  private readonly now: () => number;
  private readonly memory = new Map<string, CatalogCacheEntry>();
  private version = 1;
  private hydrated = false;

  constructor(options: CatalogCacheOptions = {}) {
    this.ttlMs = options.ttlMs ?? DEFAULT_CATALOG_CACHE_TTL_MS;
    this.maxEntries = options.maxEntries ?? DEFAULT_CATALOG_CACHE_MAX_ENTRIES;
    this.storage = options.storage !== undefined ? options.storage : getDefaultBrowserStorage();
    this.now = options.now ?? (() => Date.now());
    this.version = this.readStoredVersion();
  }

  private readStoredVersion(): number {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(LOCAL_VERSION_KEY);
        const parsed = raw ? Number.parseInt(raw, 10) : 1;
        if (Number.isFinite(parsed) && parsed >= 1) return parsed;
      }
    } catch {
      // ignore
    }
    return 1;
  }

  private persistVersion(nextVersion: number): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LOCAL_VERSION_KEY, String(nextVersion));
      }
    } catch {
      // ignore
    }
  }

  private hydrateFromStorage(): void {
    if (this.hydrated) return;
    this.hydrated = true;
    if (!this.storage) return;

    try {
      const raw = this.storage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        this.storage.removeItem(SESSION_STORAGE_KEY);
        return;
      }

      const currentTime = this.now();
      for (const item of parsed) {
        if (
          isValidCacheEntry(item) &&
          item.version === this.version &&
          item.expiresAt > currentTime
        ) {
          this.memory.set(item.key, item);
        }
      }
      this.enforceMaxEntries();
    } catch {
      // Corrupted storage payload — purge cleanly so broken state never sticks
      try {
        this.storage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  }

  private persistToStorage(): void {
    if (!this.storage) return;
    try {
      const entries = Array.from(this.memory.values());
      if (entries.length === 0) {
        this.storage.removeItem(SESSION_STORAGE_KEY);
        return;
      }
      this.storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Storage quota exceeded: keep the newest half and retry once silently
      try {
        const half = Math.max(1, Math.floor(this.maxEntries / 2));
        while (this.memory.size > half) {
          const oldestKey = this.memory.keys().next().value;
          if (oldestKey === undefined) break;
          this.memory.delete(oldestKey);
        }
        this.storage.setItem(
          SESSION_STORAGE_KEY,
          JSON.stringify(Array.from(this.memory.values()))
        );
      } catch {
        // Stay in-memory only if storage is completely full or blocked
      }
    }
  }

  private enforceMaxEntries(): void {
    while (this.memory.size > this.maxEntries) {
      const oldestKey = this.memory.keys().next().value;
      if (oldestKey === undefined) break;
      this.memory.delete(oldestKey);
    }
  }

  getVersion(): number {
    return this.version;
  }

  get(query: PaginatedCatalogQuery): CatalogPageResult | null {
    this.hydrateFromStorage();
    const key = buildCatalogCacheKey(query, this.version);
    const entry = this.memory.get(key);
    if (!entry) return null;

    if (entry.version !== this.version || entry.expiresAt <= this.now()) {
      this.memory.delete(key);
      this.persistToStorage();
      return null;
    }

    // Refresh LRU order (delete + re-insert moves entry to most-recently-used tail)
    this.memory.delete(key);
    this.memory.set(key, entry);

    return {
      ...entry.payload,
      fromCache: true,
    };
  }

  set(
    query: PaginatedCatalogQuery,
    payload: Omit<CatalogPageResult, 'fromCache'>
  ): void {
    // Guard against storing broken/invalid payloads
    if (!Array.isArray(payload.items) || payload.limit <= 0 || payload.page <= 0) {
      return;
    }

    this.hydrateFromStorage();
    const key = buildCatalogCacheKey(query, this.version);
    const currentTime = this.now();

    const entry: CatalogCacheEntry = {
      key,
      version: this.version,
      cachedAt: currentTime,
      expiresAt: currentTime + this.ttlMs,
      payload: {
        items: payload.items,
        total: payload.total,
        page: payload.page,
        limit: payload.limit,
        totalPages: payload.totalPages,
        hasMore: payload.hasMore,
        fetchedAt: payload.fetchedAt,
      },
    };

    if (this.memory.has(key)) {
      this.memory.delete(key);
    }
    this.memory.set(key, entry);
    this.enforceMaxEntries();
    this.persistToStorage();
  }

  invalidateAll(): number {
    this.version += 1;
    this.memory.clear();
    this.hydrated = true;
    this.persistVersion(this.version);
    if (this.storage) {
      try {
        this.storage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    return this.version;
  }

  size(): number {
    this.hydrateFromStorage();
    return this.memory.size;
  }
}

// Shared singleton catalog cache used by apiService and storefront hooks
export const catalogCache = new CatalogCache();

export function invalidateCatalogCache(): number {
  return catalogCache.invalidateAll();
}
