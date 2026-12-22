import test from 'node:test';
import assert from 'node:assert/strict';
import { CategoryRecord, SparePart, VehicleRecord } from '../types/store';
import {
  evaluateCartAvailability,
  filterStorefrontPartsWithVisibility,
  getActiveStorefrontCategories,
  getActiveStorefrontVehicles,
  isCategoryEffectivelyActive,
  resolvePartVisibility,
} from './catalogVisibility';

function makeCategory(overrides: Partial<CategoryRecord> & Pick<CategoryRecord, 'id' | 'slug'>): CategoryRecord {
  return {
    id: overrides.id,
    parentId: overrides.parentId ?? null,
    slug: overrides.slug,
    name: overrides.name ?? { fa: overrides.slug, tr: overrides.slug, en: overrides.slug },
    description: overrides.description ?? { fa: '', tr: '', en: '' },
    imageWebp: null,
    accentIcon: 'timing',
    sortOrder: overrides.sortOrder ?? overrides.id,
    isActive: overrides.isActive ?? true,
  };
}

function makeVehicle(overrides: Partial<VehicleRecord> & Pick<VehicleRecord, 'id' | 'slug'>): VehicleRecord {
  return {
    id: overrides.id,
    slug: overrides.slug,
    name: overrides.name ?? { fa: overrides.slug, tr: overrides.slug, en: overrides.slug },
    shortName: overrides.shortName ?? { fa: overrides.slug, tr: overrides.slug, en: overrides.slug },
    yearRange: '2015–2024',
    engineSummary: 'K4M 1.6L',
    imagePath: null,
    sortOrder: overrides.sortOrder ?? overrides.id,
    isActive: overrides.isActive ?? true,
  };
}

function makePart(overrides: Partial<SparePart> & Pick<SparePart, 'id' | 'category'>): SparePart {
  return {
    id: overrides.id,
    oemCode: overrides.oemCode ?? '7700123456',
    crossRefCodes: [],
    name: overrides.name ?? { fa: overrides.id, tr: overrides.id, en: overrides.id },
    shortDesc: { fa: 'شرح', tr: 'Açıklama', en: 'Desc' },
    category: overrides.category,
    categoryId: overrides.categoryId,
    vehicleId: overrides.vehicleId ?? null,
    compatibleModels: overrides.compatibleModels ?? ['megane'],
    engineCodes: ['K4M'],
    priceUsd: 50,
    priceToman: 5000000,
    priceTry: 1700,
    stockCount: overrides.stockCount ?? 8,
    callForPrice: overrides.callForPrice ?? false,
    isActive: overrides.isActive ?? true,
    origin: { fa: 'فرانسه', tr: 'Fransa', en: 'France' },
    svgDiagramType: 'timing',
    specs: [],
  };
}

test('disabling a category cascades to direct parts and child subcategories without mutating part.isActive', () => {
  const categories: CategoryRecord[] = [
    makeCategory({ id: 1, slug: 'brakes', isActive: false }),
    makeCategory({ id: 10, parentId: 1, slug: 'brake-pads', isActive: true }),
    makeCategory({ id: 2, slug: 'engine', isActive: true }),
  ];
  const vehicles: VehicleRecord[] = [makeVehicle({ id: 1, slug: 'megane', isActive: true })];

  const directBrakePart = makePart({
    id: 'p-disc',
    category: 'brakes',
    categoryId: 1,
    vehicleId: 1,
    isActive: true,
  });
  const childBrakePadPart = makePart({
    id: 'p-pad',
    category: 'brake-pads',
    categoryId: 10,
    vehicleId: 1,
    isActive: true,
  });
  const enginePart = makePart({
    id: 'p-eng',
    category: 'engine',
    categoryId: 2,
    vehicleId: 1,
    isActive: true,
  });

  // Direct category disabled
  const directVis = resolvePartVisibility(directBrakePart, categories, vehicles);
  assert.equal(directVis.visibleOnStorefront, false);
  assert.equal(directVis.hiddenByCategory, true);
  assert.equal(directVis.hiddenByParentCategory, false);
  assert.equal(directVis.reason, 'category_inactive');
  assert.equal(directBrakePart.isActive, true); // non-destructive

  // Child subcategory inherits parent disable state
  const childVis = resolvePartVisibility(childBrakePadPart, categories, vehicles);
  assert.equal(childVis.visibleOnStorefront, false);
  assert.equal(childVis.hiddenByCategory, true);
  assert.equal(childVis.hiddenByParentCategory, true);
  assert.equal(childBrakePadPart.isActive, true); // non-destructive

  // Active storefront category list excludes both disabled parent and its child
  const activeCats = getActiveStorefrontCategories(categories);
  assert.deepEqual(
    activeCats.map((c) => c.slug),
    ['engine']
  );

  // Storefront catalog hides both brake parts and keeps engine part
  const visibleParts = filterStorefrontPartsWithVisibility(
    [directBrakePart, childBrakePadPart, enginePart],
    {
      query: '',
      model: 'all',
      category: 'all',
      inStockOnly: false,
      sortBy: 'featured',
    },
    categories,
    vehicles
  );
  assert.deepEqual(
    visibleParts.map((p) => p.id),
    ['p-eng']
  );

  // Filtering directly by disabled category returns empty
  const disabledCatQuery = filterStorefrontPartsWithVisibility(
    [directBrakePart, childBrakePadPart, enginePart],
    {
      query: '',
      model: 'all',
      category: 'brakes',
      inStockOnly: false,
      sortBy: 'featured',
    },
    categories,
    vehicles
  );
  assert.equal(disabledCatQuery.length, 0);
});

test('re-enabling a category restores active parts while keeping individually inactive parts hidden', () => {
  const categories = [makeCategory({ id: 1, slug: 'brakes', isActive: true })];
  const vehicles = [makeVehicle({ id: 1, slug: 'megane', isActive: true })];

  const activePart = makePart({ id: 'p-active', category: 'brakes', categoryId: 1, isActive: true });
  const individuallyDisabledPart = makePart({
    id: 'p-off',
    category: 'brakes',
    categoryId: 1,
    isActive: false,
  });

  const activeVis = resolvePartVisibility(activePart, categories, vehicles);
  assert.equal(activeVis.visibleOnStorefront, true);

  const offVis = resolvePartVisibility(individuallyDisabledPart, categories, vehicles);
  assert.equal(offVis.visibleOnStorefront, false);
  assert.equal(offVis.hiddenByPart, true);
  assert.equal(offVis.reason, 'part_inactive');
});

test('disabling a vehicle hides vehicle-scoped parts and parts whose mapped compatible models are all disabled', () => {
  const categories = [makeCategory({ id: 1, slug: 'engine', isActive: true })];
  const vehicles: VehicleRecord[] = [
    makeVehicle({ id: 1, slug: 'megane', isActive: false }),
    makeVehicle({ id: 2, slug: 'clio', isActive: true }),
  ];

  // Primary vehicleId = 1 (disabled Megane) -> hidden
  const meganeScoped = makePart({
    id: 'p-megane',
    category: 'engine',
    categoryId: 1,
    vehicleId: 1,
    compatibleModels: ['megane', 'clio'],
  });
  // No vehicleId, but ONLY compatible with disabled Megane -> hidden
  const meganeMappedOnly = makePart({
    id: 'p-megane-map',
    category: 'engine',
    categoryId: 1,
    vehicleId: null,
    compatibleModels: ['megane'],
  });
  // No vehicleId, compatible with disabled Megane + active Clio -> remains visible for Clio
  const multiModelPart = makePart({
    id: 'p-multi',
    category: 'engine',
    categoryId: 1,
    vehicleId: null,
    compatibleModels: ['megane', 'clio'],
  });

  assert.equal(resolvePartVisibility(meganeScoped, categories, vehicles).hiddenByVehicle, true);
  assert.equal(resolvePartVisibility(meganeScoped, categories, vehicles).visibleOnStorefront, false);
  assert.equal(meganeScoped.isActive, true);

  assert.equal(resolvePartVisibility(meganeMappedOnly, categories, vehicles).hiddenByVehicle, true);
  assert.equal(resolvePartVisibility(multiModelPart, categories, vehicles).visibleOnStorefront, true);

  // Active vehicle selector excludes disabled Megane
  assert.deepEqual(
    getActiveStorefrontVehicles(vehicles).map((v) => v.slug),
    ['clio']
  );

  // Storefront search filtering by disabled model returns empty
  const byDisabledModel = filterStorefrontPartsWithVisibility(
    [meganeScoped, meganeMappedOnly, multiModelPart],
    {
      query: '',
      model: 'megane',
      category: 'all',
      inStockOnly: false,
      sortBy: 'featured',
    },
    categories,
    vehicles
  );
  assert.equal(byDisabledModel.length, 0);
});

test('isCategoryEffectivelyActive guards safely against circular parentId graphs', () => {
  const cyclic: CategoryRecord[] = [
    makeCategory({ id: 1, parentId: 2, slug: 'a', isActive: true }),
    makeCategory({ id: 2, parentId: 1, slug: 'b', isActive: true }),
  ];
  assert.equal(isCategoryEffectivelyActive(cyclic[0], cyclic).active, true);
});

test('evaluateCartAvailability flags hidden cart items and blocks checkout until removed or re-enabled', () => {
  const categories = [
    makeCategory({ id: 1, slug: 'brakes', isActive: false }),
    makeCategory({ id: 2, slug: 'engine', isActive: true }),
  ];
  const vehicles = [
    makeVehicle({ id: 1, slug: 'megane', isActive: false }),
    makeVehicle({ id: 2, slug: 'clio', isActive: true }),
  ];
  const catalog = [
    makePart({ id: 'p-cat-off', category: 'brakes', categoryId: 1, vehicleId: 2 }),
    makePart({ id: 'p-veh-off', category: 'engine', categoryId: 2, vehicleId: 1 }),
    makePart({ id: 'p-ok', category: 'engine', categoryId: 2, vehicleId: 2, compatibleModels: ['clio'] }),
  ];

  const evaluation = evaluateCartAvailability(
    [
      { partId: 'p-cat-off', quantity: 1 },
      { partId: 'p-veh-off', quantity: 2 },
      { partId: 'p-ok', quantity: 1 },
    ],
    catalog,
    categories,
    vehicles
  );

  assert.equal(evaluation.hasUnavailableItems, true);
  assert.equal(evaluation.unavailableLines.length, 2);
  assert.equal(evaluation.availableLines.length, 1);
  assert.equal(evaluation.availableLines[0].part.id, 'p-ok');
  assert.equal(
    evaluation.unavailableLines.find((l) => l.partId === 'p-cat-off')?.unavailableReason,
    'category_inactive'
  );
  assert.equal(
    evaluation.unavailableLines.find((l) => l.partId === 'p-veh-off')?.unavailableReason,
    'vehicle_inactive'
  );

  // Removing unavailable items clears the checkout block
  const afterRemoval = evaluateCartAvailability(
    [{ partId: 'p-ok', quantity: 1 }],
    catalog,
    categories,
    vehicles
  );
  assert.equal(afterRemoval.hasUnavailableItems, false);
  assert.equal(afterRemoval.availableLines.length, 1);

  // Re-enabling both category and vehicle restores all cart items cleanly
  const restored = evaluateCartAvailability(
    [
      { partId: 'p-cat-off', quantity: 1 },
      { partId: 'p-veh-off', quantity: 2 },
    ],
    catalog,
    categories.map((c) => ({ ...c, isActive: true })),
    vehicles.map((v) => ({ ...v, isActive: true }))
  );
  assert.equal(restored.hasUnavailableItems, false);
  assert.equal(restored.availableLines.length, 2);
});
