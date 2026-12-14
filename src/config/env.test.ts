import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLIENT_ENV_CACHE_KEY,
  clearPreviewEnvCache,
  DEFAULT_CLIENT_ENV,
  normalizeApiBaseUrl,
  parseBooleanEnv,
  persistPreviewEnvCache,
  resolveClientEnv,
  StorageLike,
} from './env';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('resolveClientEnv falls back silently to safe preview defaults without prompting', () => {
  const storage = createMemoryStorage();
  const cfg = resolveClientEnv({}, storage);

  assert.equal(cfg.useLiveApi, false);
  assert.equal(cfg.useLiveAi, false);
  assert.equal(cfg.apiBaseUrl, '/api');
  assert.equal(cfg.mode, 'preview');
  assert.equal(cfg.isConfigured, true);
  assert.equal(cfg.shouldPromptEnv, false);
});

test('resolveClientEnv reads explicit VITE_* values and persists non-secret preview cache', () => {
  const storage = createMemoryStorage();
  const first = resolveClientEnv(
    {
      VITE_USE_LIVE_API: 'true',
      VITE_USE_LIVE_AI: 'true',
      VITE_API_BASE_URL: 'https://api.renoarman.com/v1/',
    },
    storage
  );

  assert.equal(first.useLiveApi, true);
  assert.equal(first.useLiveAi, true);
  assert.equal(first.apiBaseUrl, 'https://api.renoarman.com/v1');
  assert.equal(first.mode, 'live');
  assert.equal(first.shouldPromptEnv, false);

  // Subsequent reload with empty env reuses cached non-secret configuration cleanly
  const reloaded = resolveClientEnv({}, storage);
  assert.equal(reloaded.useLiveApi, true);
  assert.equal(reloaded.useLiveAi, true);
  assert.equal(reloaded.apiBaseUrl, 'https://api.renoarman.com/v1');

  // Explicit env values always override cached values
  const overridden = resolveClientEnv(
    {
      VITE_USE_LIVE_API: 'false',
      VITE_USE_LIVE_AI: 'false',
      VITE_API_BASE_URL: '/api',
    },
    storage
  );
  assert.equal(overridden.useLiveApi, false);
  assert.equal(overridden.useLiveAi, false);
  assert.equal(overridden.apiBaseUrl, '/api');
  assert.equal(overridden.mode, 'preview');
});

test('normalizeApiBaseUrl blocks unsafe schemes and protocol-relative URLs', () => {
  assert.equal(normalizeApiBaseUrl('/api/'), '/api');
  assert.equal(normalizeApiBaseUrl('https://renoarman.com/api///'), 'https://renoarman.com/api');
  assert.equal(normalizeApiBaseUrl('javascript:alert(1)'), DEFAULT_CLIENT_ENV.apiBaseUrl);
  assert.equal(normalizeApiBaseUrl('data:text/html,boom'), DEFAULT_CLIENT_ENV.apiBaseUrl);
  assert.equal(normalizeApiBaseUrl('//evil.example/api'), DEFAULT_CLIENT_ENV.apiBaseUrl);
  assert.equal(normalizeApiBaseUrl('   '), DEFAULT_CLIENT_ENV.apiBaseUrl);
});

test('parseBooleanEnv handles truthy, falsy, and invalid strings deterministically', () => {
  assert.equal(parseBooleanEnv('true', false), true);
  assert.equal(parseBooleanEnv('1', false), true);
  assert.equal(parseBooleanEnv('FALSE', true), false);
  assert.equal(parseBooleanEnv('0', true), false);
  assert.equal(parseBooleanEnv('invalid', false), false);
  assert.equal(parseBooleanEnv(undefined, true), true);
});

test('client env cache strips unknown or server-only secret fields and supports clear', () => {
  const storage = createMemoryStorage();
  storage.setItem(
    CLIENT_ENV_CACHE_KEY,
    JSON.stringify({
      useLiveApi: false,
      apiBaseUrl: '/custom-api/',
      DB_PASS: 'should-never-surface',
      DB_HOST: 'localhost',
    })
  );

  const resolved = resolveClientEnv({}, storage);
  assert.equal(resolved.apiBaseUrl, '/custom-api');
  assert.equal('DB_PASS' in resolved, false);
  assert.equal('DB_HOST' in resolved, false);

  persistPreviewEnvCache({ useLiveAi: true }, storage);
  assert.equal(resolveClientEnv({}, storage).useLiveAi, true);

  clearPreviewEnvCache(storage);
  assert.equal(resolveClientEnv({}, storage).apiBaseUrl, '/api');
});
