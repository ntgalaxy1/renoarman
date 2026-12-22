import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeNextPollDelayMs,
  isDataSaverActive,
  isRateCacheFresh,
  MAX_ACTIVE_POLL_MS,
  MAX_BACKOFF_POLL_MS,
  MIN_ACTIVE_POLL_MS,
  parseCompactRatesResponse,
  shouldAutoFetchRates,
} from './rateSyncPolicy';
import { resolvePartPrices } from './currencyLogic';

test('isRateCacheFresh enforces TTL window for zero-network cold starts', () => {
  const now = 1_700_000_000_000;
  assert.equal(isRateCacheFresh(null, 90, now), false);
  assert.equal(isRateCacheFresh(0, 90, now), false);
  assert.equal(isRateCacheFresh(now - 30_000, 90, now), true);
  assert.equal(isRateCacheFresh(now - 89_999, 90, now), true);
  assert.equal(isRateCacheFresh(now - 90_000, 90, now), false);
  assert.equal(isRateCacheFresh(now - 120_000, 90, now), false);
});

test('isDataSaverActive detects Save-Data and ultra-slow 2G links', () => {
  assert.equal(isDataSaverActive(undefined), false);
  assert.equal(isDataSaverActive({ saveData: false, effectiveType: '4g' }), false);
  assert.equal(isDataSaverActive({ saveData: true, effectiveType: '4g' }), true);
  assert.equal(isDataSaverActive({ saveData: false, effectiveType: '2g' }), true);
  assert.equal(isDataSaverActive({ saveData: false, effectiveType: 'slow-2g' }), true);
});

test('shouldAutoFetchRates pauses when hidden, offline, Save-Data, paused, or TTL fresh', () => {
  const now = 1_700_000_000_000;
  const expiredAt = now - 120_000;
  const freshAt = now - 15_000;

  // Active, online, expired -> allow auto fetch
  assert.equal(
    shouldAutoFetchRates({
      isOnline: true,
      isDocumentHidden: false,
      saveData: false,
      manualPaused: false,
      cachedAtMs: expiredAt,
      ttlSeconds: 90,
      nowMs: now,
    }),
    true,
  );

  // Fresh cache -> skip network call completely
  assert.equal(
    shouldAutoFetchRates({
      isOnline: true,
      isDocumentHidden: false,
      saveData: false,
      manualPaused: false,
      cachedAtMs: freshAt,
      ttlSeconds: 90,
      nowMs: now,
    }),
    false,
  );

  // Hidden tab -> pause
  assert.equal(
    shouldAutoFetchRates({
      isOnline: true,
      isDocumentHidden: true,
      saveData: false,
      manualPaused: false,
      cachedAtMs: expiredAt,
      ttlSeconds: 90,
      nowMs: now,
    }),
    false,
  );

  // Save-Data enabled -> pause
  assert.equal(
    shouldAutoFetchRates({
      isOnline: true,
      isDocumentHidden: false,
      saveData: true,
      manualPaused: false,
      cachedAtMs: expiredAt,
      ttlSeconds: 90,
      nowMs: now,
    }),
    false,
  );

  // Offline -> pause
  assert.equal(
    shouldAutoFetchRates({
      isOnline: false,
      isDocumentHidden: false,
      saveData: false,
      manualPaused: false,
      cachedAtMs: expiredAt,
      ttlSeconds: 90,
      nowMs: now,
    }),
    false,
  );

  // Manually paused -> pause
  assert.equal(
    shouldAutoFetchRates({
      isOnline: true,
      isDocumentHidden: false,
      saveData: false,
      manualPaused: true,
      cachedAtMs: expiredAt,
      ttlSeconds: 90,
      nowMs: now,
    }),
    false,
  );
});

test('computeNextPollDelayMs stays within 120-180s active, backs off on errors, and pauses on Save-Data', () => {
  // Data-Saver or manual pause disables automatic polling
  assert.equal(
    computeNextPollDelayMs({ ttlSeconds: 90, consecutiveErrors: 0, saveData: true, manualPaused: false }),
    null,
  );
  assert.equal(
    computeNextPollDelayMs({ ttlSeconds: 90, consecutiveErrors: 0, saveData: false, manualPaused: true }),
    null,
  );

  // Active healthy cadence stays cleanly inside [120s, 180s]
  const at60 = computeNextPollDelayMs({ ttlSeconds: 60, consecutiveErrors: 0, saveData: false, manualPaused: false });
  const at90 = computeNextPollDelayMs({ ttlSeconds: 90, consecutiveErrors: 0, saveData: false, manualPaused: false });
  const at120 = computeNextPollDelayMs({ ttlSeconds: 120, consecutiveErrors: 0, saveData: false, manualPaused: false });
  assert.equal(at60, MIN_ACTIVE_POLL_MS);
  assert.equal(at90, MAX_ACTIVE_POLL_MS);
  assert.equal(at120, MAX_ACTIVE_POLL_MS);

  // Exponential backoff on errors capped at MAX_BACKOFF_POLL_MS (15m)
  const err1 = computeNextPollDelayMs({ ttlSeconds: 60, consecutiveErrors: 1, saveData: false, manualPaused: false });
  const err2 = computeNextPollDelayMs({ ttlSeconds: 60, consecutiveErrors: 2, saveData: false, manualPaused: false });
  const err5 = computeNextPollDelayMs({ ttlSeconds: 60, consecutiveErrors: 5, saveData: false, manualPaused: false });
  assert.equal(err1, 240_000);
  assert.equal(err2, 480_000);
  assert.equal(err5, MAX_BACKOFF_POLL_MS);
});

test('parseCompactRatesResponse parses ultra-light ~300-byte payload and recalculates USD/TRY in memory', () => {
  const compactPayload = {
    ok: true,
    base: 'IRT',
    mode: 'live',
    rates: {
      USD: 298000,
      TRY: 7842.11,
      IRR: 10,
      USD_TRY: 38,
    },
    margin: 0,
    ttl: 90,
    updated_at: '2026-12-21T21:00:00Z',
    source: 'live:open.er-api.com',
    version: 'a1b2c3d4e5f60789',
    hash: 'a1b2c3d4e5f60789',
  };

  // Payload must remain ultra-light (well under 1 KB)
  const byteSize = Buffer.byteLength(JSON.stringify(compactPayload), 'utf8');
  assert.ok(byteSize < 1024, `Compact payload should stay under 1 KB, got ${byteSize} bytes`);

  const parsed = parseCompactRatesResponse(compactPayload);
  assert.ok(parsed);
  assert.equal(parsed.baseCurrency, 'IRT');
  assert.equal(parsed.usdToIrt, 298000);
  assert.equal(parsed.usdToIrr, 2980000);
  assert.equal(parsed.usdToTry, 38);
  assert.equal(parsed.tryToIrt, 7842.11);
  assert.equal(parsed.version, 'a1b2c3d4e5f60789');
  assert.equal(parsed.hash, 'a1b2c3d4e5f60789');

  // Recalculate in memory from cached IRT price without touching catalog
  const part = { priceUsd: 0, priceToman: 2980000 };
  const resolved = resolvePartPrices(part, parsed);
  assert.equal(resolved.irt, 2980000);
  assert.equal(resolved.irr, 29800000);
  assert.equal(resolved.usd, 10);
  assert.equal(resolved.tryAmount, 380);
});
