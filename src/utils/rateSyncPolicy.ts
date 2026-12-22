import { CurrencyRates, LocalizedText } from '../types/store';
import {
  DEFAULT_CURRENCY_RATES,
  DEFAULT_USD_TO_IRT_RATE,
  DEFAULT_USD_TO_TRY_RATE,
  sanitizeCurrencyRates,
} from './currencyLogic';

export const MIN_ACTIVE_POLL_MS = 120_000; // 120s
export const DEFAULT_ACTIVE_POLL_MS = 150_000; // 150s
export const MAX_ACTIVE_POLL_MS = 180_000; // 180s
export const MAX_BACKOFF_POLL_MS = 900_000; // 15m cap on repeated failures

export interface NetworkConnectionLike {
  saveData?: boolean;
  effectiveType?: string;
}

export interface CachedRatesEnvelope {
  rates: CurrencyRates;
  cachedAtMs: number | null;
  etag: string | null;
}

/**
 * Returns true when browser Data-Saver mode is enabled (or on ultra-constrained 2G links).
 */
export function isDataSaverActive(connection?: NetworkConnectionLike | null): boolean {
  if (!connection) return false;
  if (connection.saveData === true) return true;
  const eff = (connection.effectiveType || '').toLowerCase();
  return eff === 'slow-2g' || eff === '2g';
}

/**
 * Checks whether the locally persisted exchange-rate snapshot is still within its TTL window.
 */
export function isRateCacheFresh(
  cachedAtMs: number | null | undefined,
  ttlSeconds: number,
  nowMs: number = Date.now(),
): boolean {
  if (typeof cachedAtMs !== 'number' || !Number.isFinite(cachedAtMs) || cachedAtMs <= 0) {
    return false;
  }
  const safeTtlMs = Math.max(30, Math.min(300, Math.round(ttlSeconds || 90))) * 1000;
  const ageMs = nowMs - cachedAtMs;
  return ageMs >= 0 && ageMs < safeTtlMs;
}

export interface AutoFetchGateInput {
  isOnline: boolean;
  isDocumentHidden: boolean;
  saveData: boolean;
  manualPaused: boolean;
  cachedAtMs: number | null;
  ttlSeconds: number;
  nowMs?: number;
}

/**
 * Determines whether automatic background/resume rate sync is allowed.
 * Pauses when offline, tab/app is backgrounded, Data-Saver is active, manually paused,
 * or the local cache TTL has not yet expired.
 */
export function shouldAutoFetchRates(input: AutoFetchGateInput): boolean {
  if (!input.isOnline) return false;
  if (input.isDocumentHidden) return false;
  if (input.saveData) return false;
  if (input.manualPaused) return false;
  if (isRateCacheFresh(input.cachedAtMs, input.ttlSeconds, input.nowMs ?? Date.now())) {
    return false;
  }
  return true;
}

export interface PollDelayInput {
  ttlSeconds: number;
  consecutiveErrors: number;
  saveData: boolean;
  manualPaused: boolean;
}

/**
 * Computes the next adaptive polling delay (120–180s when active; exponential backoff on errors).
 * Returns `null` when automatic polling should remain paused (Data-Saver or manual pause).
 */
export function computeNextPollDelayMs(input: PollDelayInput): number | null {
  if (input.saveData || input.manualPaused) {
    return null;
  }
  const safeTtlSec = Math.max(60, Math.min(120, Math.round(input.ttlSeconds || 90)));
  // Active cadence stays within 120–180s (2x short TTL clamped cleanly)
  const baseMs = Math.max(MIN_ACTIVE_POLL_MS, Math.min(MAX_ACTIVE_POLL_MS, safeTtlSec * 2 * 1000));
  const errs = Math.max(0, Math.min(6, Math.floor(input.consecutiveErrors || 0)));
  if (errs === 0) {
    return baseMs;
  }
  return Math.min(MAX_BACKOFF_POLL_MS, baseMs * 2 ** errs);
}

/**
 * Parses either the ultra-light public `/api/rates.php` payload:
 *   { ok, base: "IRT", mode, rates: { USD, TRY, IRR, USD_TRY }, margin, ttl, updated_at, source, version, hash }
 * OR the full admin rates envelope:
 *   { ok, rates: { base_currency, usd_to_irt, usd_to_try, try_to_irt, ... } }
 * into a sanitized `CurrencyRates` object without re-fetching any catalog data.
 */
export function parseCompactRatesResponse(
  raw: unknown,
  fallback: CurrencyRates = DEFAULT_CURRENCY_RATES,
): CurrencyRates | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const nestedRates =
    obj.rates && typeof obj.rates === 'object' ? (obj.rates as Record<string, unknown>) : null;

  // 1. Ultra-light compact schema from GET /api/rates.php
  if (nestedRates && ('USD' in nestedRates || 'TRY' in nestedRates)) {
    const usdToIrt = Number(nestedRates.USD ?? fallback.usdToIrt ?? DEFAULT_USD_TO_IRT_RATE);
    const tryToIrtRaw = Number(nestedRates.TRY ?? 0);
    const explicitUsdTry = Number(nestedRates.USD_TRY ?? 0);
    const usdToTry =
      Number.isFinite(explicitUsdTry) && explicitUsdTry >= 1
        ? explicitUsdTry
        : Number.isFinite(tryToIrtRaw) && tryToIrtRaw > 1
        ? Number((usdToIrt / tryToIrtRaw).toFixed(4))
        : fallback.usdToTry || DEFAULT_USD_TO_TRY_RATE;
    const tryToIrt =
      Number.isFinite(tryToIrtRaw) && tryToIrtRaw > 1
        ? Number(tryToIrtRaw.toFixed(2))
        : Number((usdToIrt / Math.max(0.01, usdToTry)).toFixed(2));
    const irtToIrr = Math.max(1, Math.round(Number(nestedRates.IRR ?? 10)));
    const updatedAt = String(obj.updated_at ?? new Date().toISOString());
    const version = String(obj.version ?? obj.hash ?? '');

    return sanitizeCurrencyRates({
      baseCurrency: obj.base === 'USD' ? 'USD' : 'IRT',
      rateMode: obj.mode === 'manual' ? 'manual' : 'live',
      usdToIrt,
      usdToIrr: Math.round(usdToIrt * irtToIrr),
      usdToTry,
      tryToIrt,
      tryToIrr: Number((tryToIrt * irtToIrr).toFixed(2)),
      irtToIrr,
      marginPercent: Number(obj.margin ?? fallback.marginPercent ?? 0),
      cacheTtlSeconds: Number(obj.ttl ?? fallback.cacheTtlSeconds ?? 90),
      source: String(obj.source ?? 'live_feed'),
      cached: false,
      fetchedAt: updatedAt,
      pricingNote: fallback.pricingNote,
      updatedBy: fallback.updatedBy,
      updatedAt,
      version: version || undefined,
      hash: String(obj.hash ?? version) || undefined,
    });
  }

  // 2. Full admin/legacy schema ({ rates: { usd_to_irt, ... } } or direct flat record)
  const r = nestedRates && 'usd_to_irt' in nestedRates ? nestedRates : 'usd_to_irt' in obj ? obj : null;
  if (!r) return null;

  const noteObj = (r.pricing_note || {}) as Partial<LocalizedText>;
  const usdToIrt = Number(r.usd_to_irt ?? fallback.usdToIrt ?? DEFAULT_USD_TO_IRT_RATE);
  const usdToTry = Number(r.usd_to_try ?? fallback.usdToTry ?? DEFAULT_USD_TO_TRY_RATE);
  const tryToIrt = Number(
    r.try_to_irt ?? Number((usdToIrt / Math.max(0.01, usdToTry)).toFixed(2)),
  );
  const version = String(r.version ?? r.hash ?? '');

  return sanitizeCurrencyRates({
    baseCurrency: r.base_currency === 'USD' ? 'USD' : 'IRT',
    rateMode: r.rate_mode === 'manual' ? 'manual' : 'live',
    usdToIrt,
    usdToIrr: Number(r.usd_to_irr ?? usdToIrt * 10),
    usdToTry,
    tryToIrt,
    tryToIrr: Number(r.try_to_irr ?? Number((tryToIrt * 10).toFixed(2))),
    irtToIrr: Number(r.irt_to_irr ?? 10),
    marginPercent: Number(r.margin_percent ?? 0),
    cacheTtlSeconds: Number(r.cache_ttl_seconds ?? 90),
    source: String(r.source ?? 'live_feed'),
    cached: Boolean(r.cached),
    fetchedAt: String(r.fetched_at ?? r.updated_at ?? new Date().toISOString()),
    pricingNote: {
      fa: String(noteObj.fa ?? fallback.pricingNote.fa),
      tr: String(noteObj.tr ?? fallback.pricingNote.tr),
      en: String(noteObj.en ?? fallback.pricingNote.en),
    },
    updatedBy: String(r.updated_by ?? fallback.updatedBy ?? 'system'),
    updatedAt: String(r.updated_at ?? new Date().toISOString()),
    version: version || undefined,
    hash: String(r.hash ?? version) || undefined,
  });
}
