import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCatalogCacheKey,
  CatalogCache,
  invalidateCatalogCache,
  StorageLike,
} from './catalogCache';
import { mergeIncrementalParts, paginateSpareParts } from './storeLogic';
import { RENAULT_SPARE_PARTS } from '../data/renaultParts';
import {
  apiService,
  buildPartsListUrl,
  mapBackendPartsResponse,
  normalizeBackendPart,
  sanitizePartImageUrl,
  writeStoredCatalog,
} from '../services/apiService';
import { PaginatedCatalogQuery } from '../types/store';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key) {
      return store.get(key) ?? null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

test('paginateSpareParts slices cleanly with clamped bounds and accurate hasMore flags', () => {
  const p1 = paginateSpareParts(RENAULT_SPARE_PARTS, 1, 6);
  assert.equal(p1.items.length, 6);
  assert.equal(p1.total, RENAULT_SPARE_PARTS.length);
  assert.equal(p1.page, 1);
  assert.equal(p1.totalPages, 2);
  assert.equal(p1.hasMore, true);

  const p2 = paginateSpareParts(RENAULT_SPARE_PARTS, 2, 6);
  assert.equal(p2.items.length, RENAULT_SPARE_PARTS.length - 6);
  assert.equal(p2.page, 2);
  assert.equal(p2.hasMore, false);

  // Out-of-range page clamps safely to last valid page
  const clamped = paginateSpareParts(RENAULT_SPARE_PARTS, 99, 6);
  assert.equal(clamped.page, 2);
  assert.equal(clamped.hasMore, false);
});

test('mergeIncrementalParts appends new page items without duplicating existing IDs', () => {
  const page1 = RENAULT_SPARE_PARTS.slice(0, 6);
  const overlappingPage2 = [RENAULT_SPARE_PARTS[5], ...RENAULT_SPARE_PARTS.slice(6)];
  const merged = mergeIncrementalParts(page1, overlappingPage2);

  assert.equal(merged.length, RENAULT_SPARE_PARTS.length);
  assert.equal(new Set(merged.map((p) => p.id)).size, RENAULT_SPARE_PARTS.length);
});

test('buildCatalogCacheKey normalizes whitespace/casing and separates lang, model, category, and page', () => {
  const q1: PaginatedCatalogQuery = {
    lang: 'fa',
    model: 'l90',
    category: 'engine',
    query: '  K4M  1.6  ',
    sortBy: 'featured',
    inStockOnly: false,
    page: 1,
    limit: 6,
  };
  const q2: PaginatedCatalogQuery = {
    ...q1,
    query: 'k4m 1.6',
  };
  const qTr: PaginatedCatalogQuery = { ...q1, lang: 'tr' };
  const qPage2: PaginatedCatalogQuery = { ...q1, page: 2 };

  assert.equal(buildCatalogCacheKey(q1), buildCatalogCacheKey(q2));
  assert.notEqual(buildCatalogCacheKey(q1), buildCatalogCacheKey(qTr));
  assert.notEqual(buildCatalogCacheKey(q1), buildCatalogCacheKey(qPage2));
});

test('CatalogCache enforces TTL expiry, bounded LRU eviction, and corrupted storage recovery', () => {
  let clock = 1_000_000;
  const storage = createMemoryStorage();
  const cache = new CatalogCache({
    ttlMs: 60_000,
    maxEntries: 2,
    storage,
    now: () => clock,
  });

  const makeQuery = (page: number): PaginatedCatalogQuery => ({
    lang: 'fa',
    model: 'all',
    category: 'all',
    query: '',
    sortBy: 'featured',
    inStockOnly: false,
    page,
    limit: 3,
  });

  const payloadFor = (page: number) => ({
    ...paginateSpareParts(RENAULT_SPARE_PARTS, page, 3),
    fetchedAt: clock,
  });

  cache.set(makeQuery(1), payloadFor(1));
  cache.set(makeQuery(2), payloadFor(2));
  assert.equal(cache.size(), 2);

  // Touch page 1 so page 2 becomes LRU
  const hit1 = cache.get(makeQuery(1));
  assert.ok(hit1 && hit1.fromCache === true);

  // Inserting page 3 evicts LRU entry (page 2)
  cache.set(makeQuery(3), payloadFor(3));
  assert.equal(cache.size(), 2);
  assert.equal(cache.get(makeQuery(2)), null);
  assert.ok(cache.get(makeQuery(1)));
  assert.ok(cache.get(makeQuery(3)));

  // Advance clock beyond TTL -> entries expire automatically
  clock += 61_000;
  assert.equal(cache.get(makeQuery(1)), null);

  // Corrupted storage payload is purged cleanly on hydrate
  const badStorage = createMemoryStorage();
  badStorage.setItem('renoarman_catalog_page_cache_v1', '{broken-json');
  const resilientCache = new CatalogCache({ storage: badStorage, now: () => clock });
  assert.equal(resilientCache.get(makeQuery(1)), null);
  assert.equal(badStorage.getItem('renoarman_catalog_page_cache_v1'), null);
});

test('buildPartsListUrl serializes trilingual, filter, and pagination query parameters cleanly', () => {
  const url = buildPartsListUrl({
    lang: 'tr',
    model: 'megane',
    category: 'brakes',
    query: '402060010R',
    inStockOnly: true,
    sortBy: 'price-asc',
    page: 2,
    limit: 6,
  });

  assert.equal(
    url,
    '/parts/list.php?lang=tr&model=megane&category=brakes&q=402060010R&page=2&limit=6&in_stock=1&sort=price-asc'
  );
});

test('apiService.listPartsPage serves cached slices on repeat visits and invalidates on refresh or catalog write', async () => {
  invalidateCatalogCache();

  const query: PaginatedCatalogQuery = {
    lang: 'fa',
    model: 'all',
    category: 'all',
    query: '',
    inStockOnly: false,
    sortBy: 'featured',
    page: 1,
    limit: 6,
  };

  const first = await apiService.listPartsPage(query, {
    catalogOverride: RENAULT_SPARE_PARTS,
  });
  assert.equal(first.fromCache, false);
  assert.equal(first.items.length, 6);
  assert.equal(first.total, RENAULT_SPARE_PARTS.length);
  assert.equal(first.hasMore, true);

  // Repeat call for same query serves instantaneously from cache
  const second = await apiService.listPartsPage(query, {
    catalogOverride: RENAULT_SPARE_PARTS,
  });
  assert.equal(second.fromCache, true);
  assert.equal(second.items.length, 6);

  // Manual forceRefresh bypasses cache
  const refreshed = await apiService.listPartsPage(query, {
    catalogOverride: RENAULT_SPARE_PARTS,
    forceRefresh: true,
  });
  assert.equal(refreshed.fromCache, false);

  // Admin catalog write invalidates cache automatically
  writeStoredCatalog(RENAULT_SPARE_PARTS);
  assert.equal(apiService.getCachedPartsPage(query), null);
});

test('mapBackendPartsResponse maps standardized PHP LIMIT/OFFSET JSON contract with compact localized items', () => {
  const query: PaginatedCatalogQuery = {
    lang: 'fa',
    model: 'megane',
    category: 'body',
    query: '',
    inStockOnly: true,
    sortBy: 'featured',
    page: 2,
    limit: 6,
  };

  const mapped = mapBackendPartsResponse(
    {
      success: true,
      lang: 'fa',
      items: [
        {
          id: 'ren-963010191r',
          oem_code: '963010191R',
          cross_ref_codes: ['963020183R'],
          category: 'body',
          compatible_models: ['megane', 'fluence', 'clio-5', 'bad model!', 'all'],
          engine_codes: ['K4M 1.6 16V'],
          name: 'آینه بغل مگان',
          short_desc: 'آینه بغل کامل برقی رنو مگان',
          origin: 'اصلی فرانسه / ترکیه (Renault Mais)',
          specs: [{ label: 'مکانیزم تنظیم', value: 'Electric Motor' }],
          price_usd: 68,
          price_toman: 2900000,
          stock_count: 16,
          image_url: '/assets/renault/prod_megane_mirror.webp',
          svg_diagram_type: 'alternator',
        },
      ],
      pagination: {
        total_items: 14,
        total_pages: 3,
        current_page: 2,
        per_page: 6,
        has_next_page: true,
        has_prev_page: true,
      },
    },
    query
  );

  assert.ok(mapped);
  assert.equal(mapped.total, 14);
  assert.equal(mapped.totalPages, 3);
  assert.equal(mapped.page, 2);
  assert.equal(mapped.limit, 6);
  assert.equal(mapped.hasMore, true);
  assert.equal(mapped.hasPrev, true);
  assert.equal(mapped.items.length, 1);
  assert.equal(mapped.items[0].oemCode, '963010191R');
  assert.equal(mapped.items[0].name.fa, 'آینه بغل مگان');
  assert.equal(mapped.items[0].priceToman, 2900000);
  assert.deepEqual(mapped.items[0].compatibleModels, ['megane', 'fluence', 'clio-5']);
  assert.equal(mapped.items[0].imageUrl, '/assets/renault/prod_megane_mirror.webp');
});

test('mapBackendPartsResponse handles empty total_pages=0 and rejects unsafe image URLs cleanly', () => {
  const emptyMapped = mapBackendPartsResponse(
    {
      success: true,
      lang: 'en',
      items: [],
      pagination: {
        total_items: 0,
        total_pages: 0,
        current_page: 1,
        per_page: 12,
        has_next_page: false,
        has_prev_page: false,
      },
    },
    {
      lang: 'en',
      model: 'captur',
      category: 'all',
      query: 'nonexistent',
      inStockOnly: false,
      sortBy: 'featured',
      page: 1,
      limit: 12,
    }
  );

  assert.ok(emptyMapped);
  assert.equal(emptyMapped.total, 0);
  assert.equal(emptyMapped.totalPages, 0);
  assert.equal(emptyMapped.hasMore, false);
  assert.equal(emptyMapped.hasPrev, false);

  assert.equal(sanitizePartImageUrl('/assets/renault/prod_l90_disc.webp'), '/assets/renault/prod_l90_disc.webp');
  assert.equal(sanitizePartImageUrl('https://cdn.example.com/part.webp'), 'https://cdn.example.com/part.webp');
  assert.equal(sanitizePartImageUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizePartImageUrl('//evil.example.com/x.png'), undefined);
  assert.equal(sanitizePartImageUrl('data:text/html,<script>alert(1)</script>'), undefined);

  const normalized = normalizeBackendPart(
    {
      id: 'ren-test',
      oem_code: 'TEST123',
      category: '../bad cat!',
      image_url: 'javascript:alert(1)',
      price_usd: 15,
      stock_count: -5,
    },
    'tr'
  );
  assert.equal(normalized.category, 'engine');
  assert.equal(normalized.imageUrl, undefined);
  assert.equal(normalized.stockCount, 0);

  const dynamicCatPart = normalizeBackendPart(
    {
      id: 'ren-dyn-test',
      oem_code: 'DYN12345',
      category: 'front-suspension',
      price_usd: 25,
      stock_count: 4,
    },
    'fa'
  );
  assert.equal(dynamicCatPart.category, 'front-suspension');
});

