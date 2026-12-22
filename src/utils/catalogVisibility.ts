import {
  CartItem,
  CategoryRecord,
  FilterCriteria,
  SparePart,
  VehicleRecord,
} from '../types/store';
import { filterSpareParts } from './storeLogic';

export type PartVisibilityReason =
  | 'active'
  | 'part_inactive'
  | 'category_inactive'
  | 'vehicle_inactive';

export interface PartVisibilityResolution {
  visibleOnStorefront: boolean;
  hiddenByPart: boolean;
  hiddenByCategory: boolean;
  hiddenByParentCategory: boolean;
  hiddenByVehicle: boolean;
  reason: PartVisibilityReason;
}

export type CartItemUnavailableReason =
  | 'missing'
  | 'part_inactive'
  | 'category_inactive'
  | 'vehicle_inactive'
  | 'out_of_stock'
  | 'call_for_price';

export interface EvaluatedCartLine {
  partId: string;
  quantity: number;
  part: SparePart | null;
  available: boolean;
  unavailableReason: CartItemUnavailableReason | null;
  visibility: PartVisibilityResolution | null;
}

export interface CartAvailabilitySummary {
  lines: EvaluatedCartLine[];
  availableLines: Array<{ part: SparePart; quantity: number }>;
  unavailableLines: EvaluatedCartLine[];
  hasUnavailableItems: boolean;
}

/**
 * Checks whether a category AND all of its ancestor categories (via parentId)
 * are active. Guards against accidental circular parentId references.
 */
export function isCategoryEffectivelyActive(
  category: CategoryRecord | undefined | null,
  categories: CategoryRecord[]
): { active: boolean; selfInactive: boolean; ancestorInactive: boolean } {
  if (!category) {
    return { active: true, selfInactive: false, ancestorInactive: false };
  }
  if (!category.isActive) {
    return { active: false, selfInactive: true, ancestorInactive: false };
  }

  const byId = new Map<number, CategoryRecord>();
  for (const c of categories) {
    byId.set(c.id, c);
  }

  const visited = new Set<number>([category.id]);
  let currentParentId = category.parentId ?? null;
  while (currentParentId !== null && currentParentId > 0) {
    if (visited.has(currentParentId)) {
      break;
    }
    visited.add(currentParentId);
    const parent = byId.get(currentParentId);
    if (!parent) {
      break;
    }
    if (!parent.isActive) {
      return { active: false, selfInactive: false, ancestorInactive: true };
    }
    currentParentId = parent.parentId ?? null;
  }

  return { active: true, selfInactive: false, ancestorInactive: false };
}

/**
 * Returns only categories that are active and whose parent hierarchy is active.
 */
export function getActiveStorefrontCategories(categories: CategoryRecord[]): CategoryRecord[] {
  return categories
    .filter((c) => isCategoryEffectivelyActive(c, categories).active)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}

/**
 * Returns only active vehicles for storefront selectors and filters.
 */
export function getActiveStorefrontVehicles(vehicles: VehicleRecord[]): VehicleRecord[] {
  return vehicles
    .filter((v) => v.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}

/**
 * Resolves storefront visibility for a spare part without mutating part.isActive.
 * Mirrors the exact PHP PDO SQL rule in public/api/parts/query_helpers.php:
 *   - hidden if parts.is_active = 0
 *   - hidden if assigned category (or any parent category) has is_active = 0
 *   - hidden if assigned vehicle (vehicleId) has is_active = 0, OR if the part
 *     maps to known vehicles via compatibleModels and ALL matched vehicles are inactive.
 */
export function resolvePartVisibility(
  part: SparePart,
  categories: CategoryRecord[] = [],
  vehicles: VehicleRecord[] = []
): PartVisibilityResolution {
  const hiddenByPart = part.isActive === false;

  // 1. Category & parent category resolution
  let hiddenByCategory = false;
  let hiddenByParentCategory = false;
  if (categories.length > 0) {
    const matchedCategory =
      (part.categoryId !== undefined
        ? categories.find((c) => c.id === part.categoryId)
        : undefined) || categories.find((c) => c.slug === part.category);

    if (matchedCategory) {
      const catCheck = isCategoryEffectivelyActive(matchedCategory, categories);
      hiddenByCategory = !catCheck.active;
      hiddenByParentCategory = catCheck.ancestorInactive;
    } else if (
      part.hiddenViaCategory === true ||
      part.categoryIsActive === false ||
      part.parentCategoryIsActive === false
    ) {
      hiddenByCategory = true;
      hiddenByParentCategory = part.parentCategoryIsActive === false;
    }
  } else if (
    part.hiddenViaCategory === true ||
    part.categoryIsActive === false ||
    part.parentCategoryIsActive === false
  ) {
    hiddenByCategory = true;
    hiddenByParentCategory = part.parentCategoryIsActive === false;
  }

  // 2. Vehicle resolution (primary vehicleId FK + compatibleModels mapping)
  let hiddenByVehicle = false;
  if (vehicles.length > 0) {
    if (part.vehicleId !== undefined && part.vehicleId !== null && part.vehicleId > 0) {
      const primaryVehicle = vehicles.find((v) => v.id === part.vehicleId);
      if (primaryVehicle && !primaryVehicle.isActive) {
        hiddenByVehicle = true;
      }
    }

    if (!hiddenByVehicle && part.compatibleModels.length > 0) {
      const vehicleBySlug = new Map<string, VehicleRecord>();
      for (const v of vehicles) {
        vehicleBySlug.set(v.slug.toLowerCase(), v);
      }
      const matchedVehicles = part.compatibleModels
        .map((slug) => vehicleBySlug.get(String(slug).toLowerCase()))
        .filter((v): v is VehicleRecord => Boolean(v));

      if (matchedVehicles.length > 0 && matchedVehicles.every((v) => !v.isActive)) {
        hiddenByVehicle = true;
      }
    }
  } else if (part.hiddenViaVehicle === true || part.vehicleIsActive === false) {
    hiddenByVehicle = true;
  }

  const visibleOnStorefront = !hiddenByPart && !hiddenByCategory && !hiddenByVehicle;
  const reason: PartVisibilityReason = hiddenByPart
    ? 'part_inactive'
    : hiddenByCategory
    ? 'category_inactive'
    : hiddenByVehicle
    ? 'vehicle_inactive'
    : 'active';

  return {
    visibleOnStorefront,
    hiddenByPart,
    hiddenByCategory,
    hiddenByParentCategory,
    hiddenByVehicle,
    reason,
  };
}

/**
 * Filters spare parts for public storefront catalog & search, enforcing
 * cascading vehicle and category visibility before standard query/sort filters.
 */
export function filterStorefrontPartsWithVisibility(
  parts: SparePart[],
  criteria: FilterCriteria,
  categories: CategoryRecord[] = [],
  vehicles: VehicleRecord[] = []
): SparePart[] {
  if (criteria.category !== 'all' && categories.length > 0) {
    const selectedCat = categories.find((c) => c.slug === criteria.category);
    if (selectedCat && !isCategoryEffectivelyActive(selectedCat, categories).active) {
      return [];
    }
  }

  if (criteria.model !== 'all' && vehicles.length > 0) {
    const selectedVeh = vehicles.find(
      (v) => v.slug.toLowerCase() === String(criteria.model).toLowerCase()
    );
    if (selectedVeh && !selectedVeh.isActive) {
      return [];
    }
  }

  const visibleOnly = parts.filter(
    (part) => resolvePartVisibility(part, categories, vehicles).visibleOnStorefront
  );

  return filterSpareParts(visibleOnly, criteria);
}

/**
 * Evaluates every persisted cart item against the current catalog, categories,
 * and vehicles so hidden/disabled items are flagged and block checkout until
 * removed or re-enabled.
 */
export function evaluateCartAvailability(
  cart: CartItem[],
  catalog: SparePart[],
  categories: CategoryRecord[] = [],
  vehicles: VehicleRecord[] = []
): CartAvailabilitySummary {
  const lines: EvaluatedCartLine[] = [];
  const availableLines: Array<{ part: SparePart; quantity: number }> = [];
  const unavailableLines: EvaluatedCartLine[] = [];

  for (const item of cart) {
    if (item.quantity <= 0) continue;
    const part = catalog.find((p) => p.id === item.partId) || null;
    if (!part) {
      const missingLine: EvaluatedCartLine = {
        partId: item.partId,
        quantity: item.quantity,
        part: null,
        available: false,
        unavailableReason: 'missing',
        visibility: null,
      };
      lines.push(missingLine);
      unavailableLines.push(missingLine);
      continue;
    }

    const visibility = resolvePartVisibility(part, categories, vehicles);
    let unavailableReason: CartItemUnavailableReason | null = null;
    if (!visibility.visibleOnStorefront) {
      unavailableReason = visibility.reason === 'active' ? 'part_inactive' : visibility.reason;
    } else if (part.callForPrice) {
      unavailableReason = 'call_for_price';
    } else if (part.stockCount <= 0) {
      unavailableReason = 'out_of_stock';
    }

    const line: EvaluatedCartLine = {
      partId: item.partId,
      quantity: item.quantity,
      part,
      available: unavailableReason === null,
      unavailableReason,
      visibility,
    };
    lines.push(line);
    if (line.available) {
      availableLines.push({ part, quantity: item.quantity });
    } else {
      unavailableLines.push(line);
    }
  }

  return {
    lines,
    availableLines,
    unavailableLines,
    hasUnavailableItems: unavailableLines.length > 0,
  };
}
