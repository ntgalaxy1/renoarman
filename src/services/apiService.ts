import {
  AdminPagination,
  AdminPartValidationResult,
  CartItem,
  CatalogPageResult,
  CheckoutSubmissionInput,
  CustomerAccount,
  CustomerOrder,
  DeliveryMethod,
  FilterCriteria,
  Language,
  LocalizedText,
  OrderStatus,
  PaginatedCatalogQuery,
  PartCategoryId,
  PaymentMethod,
  ProfileUpdateInput,
  RegistrationInput,
  RenaultModelId,
  SparePart,
  SupplierApplicationInput,
  SupplierInquiryRecord,
  SupplierStatus,
  SvgDiagramType,
} from '../types/store';
import { RENAULT_SPARE_PARTS } from '../data/renaultParts';
import {
  calculateCartTotals,
  deleteSparePartById,
  filterSpareParts,
  normalizeLocalizedDigits,
  paginateSpareParts,
  updatePartPricingAndStock,
  upsertSparePart,
  validateAdminOrderStatus,
  validateAdminPartInput,
  validateAdminSupplierStatus,
  validateCheckoutInput,
  validateForgotPasswordInput,
  validateLoginInput,
  validateProfileUpdateInput,
  validateRegistrationInput,
  validateResetPasswordInput,
  validateSupplierApplicationInput,
} from '../utils/storeLogic';
import { catalogCache, invalidateCatalogCache } from '../utils/catalogCache';
import { env } from '../config/env';

/**
 * RENOARMAN (رنوآرمان) — Centralized REST API Service Layer
 * Reads validated `VITE_*` configuration from `src/config/env.ts` with silent
 * safe preview fallback defaults (`useLiveApi: false`, `useLiveAi: false`, `apiBaseUrl: '/api'`).
 */
export const API_CONFIG = {
  USE_LIVE_API: env.useLiveApi,
  USE_LIVE_AI: env.useLiveAi,
  BASE_URL: env.apiBaseUrl,
  SEARCH_DEBOUNCE_MS: 300,
  CATALOG_PAGE_SIZE: 6,
};

// In-memory Bearer tokens (never persisted to localStorage/sessionStorage per security guidelines)
let memoryAuthToken: string | null = null;
let memoryAdminToken: string | null = null;
const pendingResetTokens = new Map<string, { code: string; expiresAt: number }>();

const FALLBACK_STORAGE_KEYS = {
  ACCOUNTS: 'renoparts_accounts_v1',
  ORDERS: 'renoparts_orders_v1',
  CATALOG: 'renohadaf_catalog_v1',
  SUPPLIERS: 'renoparts_suppliers_v1',
};

const SEED_ORDERS: CustomerOrder[] = [
  {
    orderDbId: 1001,
    orderId: 'RNP-842190',
    customerEmail: 'amir.karimi@renohadaf.com',
    customerName: 'امیر کریمی',
    customerMobile: '09124851120',
    deliveryAddress: 'تهران، سعادت‌آباد، بلوار دریا، پلاک ۳۴، واحد ۶',
    deliveryMethod: 'standard',
    paymentMethod: 'online',
    items: [
      {
        partId: 'ren-130c17529r',
        oemCode: '130C17529R',
        title: {
          fa: 'کیت کامل تسمه تایم و واترپمپ اصلی رنو',
          tr: 'Orijinal Renault Triger Kayışı ve Devirdaim Pompası Seti',
          en: 'Genuine Renault OEM Timing Belt & Water Pump Kit',
        },
        unitPriceUsd: 138,
        quantity: 1,
      },
    ],
    subtotalUsd: 138,
    shippingUsd: 12,
    totalUsd: 150,
    createdAt: '2026-11-28T10:25:00.000Z',
    updatedAt: '2026-11-28T10:25:00.000Z',
    status: 'preparing',
  },
];

const SEED_SUPPLIERS: SupplierInquiryRecord[] = [
  {
    dbId: 1,
    id: 'sup-seed-1',
    referenceCode: 'SUP-734120',
    companyName: 'بازرگانی قطعات اصلی پارس رنو',
    contactPerson: 'حسین رضایی',
    mobileNumber: '09123344556',
    email: 'import@renohadaf.com',
    city: 'تهران',
    partCategories: ['engine', 'brakes', 'suspension'],
    notes: 'واردکننده مستقیم قطعات اصلی رنو مگان، تالیسمان و کولئوس از فرانسه',
    submittedAt: '2026-11-29T14:10:00.000Z',
    status: 'pending',
  },
];

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export function setAdminAuthToken(token: string | null): void {
  memoryAdminToken = token;
}

export function getAdminAuthToken(): string | null {
  return memoryAdminToken;
}

async function requestJson<T>(
  endpointPath: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (memoryAuthToken) {
    headers['Authorization'] = `Bearer ${memoryAuthToken}`;
  }

  const response = await fetch(`${API_CONFIG.BASE_URL}${endpointPath}`, {
    ...options,
    headers,
  });

  const data = await response.json();
  return data as T;
}

async function requestAdminJson<T>(
  endpointPath: string,
  options: RequestInit = {}
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers as Record<string, string> | undefined),
  };

  const activeToken = memoryAdminToken || memoryAuthToken;
  if (activeToken) {
    headers['Authorization'] = `Bearer ${activeToken}`;
  }

  const response = await fetch(`${API_CONFIG.BASE_URL}${endpointPath}`, {
    ...options,
    headers,
  });

  const data = (await response.json()) as T;
  return { status: response.status, data };
}

let memoryFallbackAccounts: CustomerAccount[] | null = null;
let memoryFallbackOrders: CustomerOrder[] | null = null;
let memoryFallbackCatalog: SparePart[] | null = null;
let memoryFallbackSuppliers: SupplierInquiryRecord[] | null = null;

function readLocalAccounts(): CustomerAccount[] {
  try {
    const raw = localStorage.getItem(FALLBACK_STORAGE_KEYS.ACCOUNTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryFallbackAccounts = parsed;
        return parsed;
      }
    }
  } catch {
    // fallback to in-memory mirror when localStorage is unavailable
  }
  return memoryFallbackAccounts ? [...memoryFallbackAccounts] : [];
}

function writeLocalAccounts(accounts: CustomerAccount[]): void {
  memoryFallbackAccounts = [...accounts];
  try {
    localStorage.setItem(FALLBACK_STORAGE_KEYS.ACCOUNTS, JSON.stringify(accounts));
  } catch {
    // ignore storage quota / non-browser environments
  }
}

function readLocalOrders(): CustomerOrder[] {
  try {
    const raw = localStorage.getItem(FALLBACK_STORAGE_KEYS.ORDERS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryFallbackOrders = parsed;
        return parsed;
      }
    }
  } catch {
    // fallback to in-memory mirror when localStorage is unavailable
  }
  return memoryFallbackOrders ? [...memoryFallbackOrders] : [...SEED_ORDERS];
}

function writeLocalOrders(orders: CustomerOrder[]): void {
  memoryFallbackOrders = [...orders];
  try {
    localStorage.setItem(FALLBACK_STORAGE_KEYS.ORDERS, JSON.stringify(orders));
  } catch {
    // ignore storage quota / non-browser environments
  }
}

export function readStoredCatalog(): SparePart[] {
  try {
    const raw = localStorage.getItem(FALLBACK_STORAGE_KEYS.CATALOG);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        memoryFallbackCatalog = parsed;
        return parsed;
      }
    }
  } catch {
    // fallback to in-memory mirror when localStorage is unavailable
  }
  return memoryFallbackCatalog && memoryFallbackCatalog.length > 0
    ? [...memoryFallbackCatalog]
    : RENAULT_SPARE_PARTS;
}

export function writeStoredCatalog(parts: SparePart[]): void {
  memoryFallbackCatalog = [...parts];
  try {
    localStorage.setItem(FALLBACK_STORAGE_KEYS.CATALOG, JSON.stringify(parts));
  } catch {
    // ignore storage quota / non-browser environments
  }
  invalidateCatalogCache();
}

export function resetStoredCatalog(): SparePart[] {
  memoryFallbackCatalog = null;
  try {
    localStorage.removeItem(FALLBACK_STORAGE_KEYS.CATALOG);
  } catch {
    // ignore storage quota / non-browser environments
  }
  invalidateCatalogCache();
  return RENAULT_SPARE_PARTS;
}

function readLocalSuppliers(): SupplierInquiryRecord[] {
  try {
    const raw = localStorage.getItem(FALLBACK_STORAGE_KEYS.SUPPLIERS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const normalized = parsed.map((item, idx) => ({
          ...item,
          id: item.id || `sup-${idx}-${item.referenceCode || Date.now()}`,
          status: item.status || 'pending',
        }));
        memoryFallbackSuppliers = normalized;
        return normalized;
      }
    }
  } catch {
    // fallback to in-memory mirror when localStorage is unavailable
  }
  return memoryFallbackSuppliers ? [...memoryFallbackSuppliers] : [...SEED_SUPPLIERS];
}

function writeLocalSuppliers(list: SupplierInquiryRecord[]): void {
  memoryFallbackSuppliers = [...list];
  try {
    localStorage.setItem(FALLBACK_STORAGE_KEYS.SUPPLIERS, JSON.stringify(list));
  } catch {
    // ignore storage quota / non-browser environments
  }
}

export interface ApiAuthResponse {
  ok: boolean;
  token?: string;
  user?: CustomerAccount;
  error?: string;
  fieldErrors?: Partial<Record<keyof RegistrationInput, string>>;
}

export interface ApiMessageResponse {
  ok: boolean;
  message?: string;
  previewResetToken?: string;
  error?: string;
}

export interface BackendUserRow {
  id: string | number;
  full_name?: string;
  fullName?: string;
  mobile?: string;
  mobileNumber?: string;
  full_address?: string;
  fullAddress?: string;
  email: string;
  role?: 'customer' | 'admin';
  created_at?: string;
  createdAt?: string;
}

export interface BackendAuthResponse {
  ok?: boolean;
  success?: boolean;
  token?: string;
  user?: BackendUserRow;
  admin?: BackendUserRow;
  error?: string;
  fieldErrors?: Partial<Record<keyof RegistrationInput, string>>;
}

export interface BackendOrderLineRow {
  part_id?: string;
  partId?: string;
  oem_code?: string;
  oemCode?: string;
  title?: Partial<LocalizedText> | string;
  unit_price?: number;
  unitPriceUsd?: number;
  quantity?: number;
}

export interface BackendOrderRow {
  order_id?: number;
  order_number?: string;
  orderId?: string;
  customer_email?: string;
  customerEmail?: string;
  customer_name?: string;
  customerName?: string;
  customer_mobile?: string;
  customerMobile?: string;
  delivery_address?: string;
  deliveryAddress?: string;
  delivery_method?: string;
  deliveryMethod?: string;
  payment_method?: string;
  paymentMethod?: string;
  items?: BackendOrderLineRow[];
  subtotal?: number;
  subtotalUsd?: number;
  shipping?: number;
  shippingUsd?: number;
  total_amount?: number;
  totalUsd?: number;
  created_at?: string;
  createdAt?: string;
  updated_at?: string;
  updatedAt?: string;
  status?: string;
}

export interface BackendSupplierRow {
  id: number | string;
  reference_code?: string;
  referenceCode?: string;
  company_name?: string;
  companyName?: string;
  contact_person?: string;
  contactPerson?: string;
  mobile?: string;
  mobileNumber?: string;
  email?: string;
  city?: string;
  part_categories?: string[] | string;
  partCategories?: string[];
  notes?: string;
  status?: string;
  created_at?: string;
  submittedAt?: string;
  updated_at?: string;
}

/**
 * Normalizes a PHP snake_case user payload (or legacy camelCase object) into
 * a safe CustomerAccount without ever retaining password hashes.
 */
export function normalizeBackendUser(raw: BackendUserRow): CustomerAccount {
  return {
    id: String(raw.id ?? ''),
    fullName: String(raw.full_name ?? raw.fullName ?? '').trim(),
    mobileNumber: String(raw.mobile ?? raw.mobileNumber ?? '').trim(),
    fullAddress: String(raw.full_address ?? raw.fullAddress ?? '').trim(),
    email: String(raw.email ?? '').trim().toLowerCase(),
    role: raw.role === 'admin' ? 'admin' : 'customer',
    createdAt: String(raw.created_at ?? raw.createdAt ?? new Date().toISOString()),
  };
}

/**
 * Normalizes a PHP snake_case order payload from POST /api/orders/create.php,
 * GET /api/orders/list.php, or GET /api/admin/orders/list.php into CustomerOrder.
 */
export function normalizeBackendOrder(raw: BackendOrderRow): CustomerOrder {
  const rawDelivery = String(raw.delivery_method ?? raw.deliveryMethod ?? 'standard');
  const deliveryMethod: DeliveryMethod = rawDelivery === 'express' ? 'express' : 'standard';

  const rawPayment = String(raw.payment_method ?? raw.paymentMethod ?? 'online');
  const paymentMethod: PaymentMethod =
    rawPayment === 'cod' || rawPayment === 'bank_transfer' ? rawPayment : 'online';

  const rawStatus = String(raw.status ?? 'confirmed').toLowerCase();
  const status: OrderStatus = validateAdminOrderStatus(rawStatus) ? rawStatus : 'confirmed';

  const items = Array.isArray(raw.items)
    ? raw.items.map((line) => ({
        partId: String(line.part_id ?? line.partId ?? ''),
        oemCode: String(line.oem_code ?? line.oemCode ?? ''),
        title: toLocalizedText(line.title, 'fa'),
        unitPriceUsd: Number(line.unit_price ?? line.unitPriceUsd ?? 0) || 0,
        quantity: Math.max(1, Math.floor(Number(line.quantity ?? 1) || 1)),
      }))
    : [];

  return {
    orderDbId: typeof raw.order_id === 'number' ? raw.order_id : undefined,
    orderId: String(raw.order_number ?? raw.orderId ?? ''),
    customerEmail: String(raw.customer_email ?? raw.customerEmail ?? ''),
    customerName: String(raw.customer_name ?? raw.customerName ?? ''),
    customerMobile: String(raw.customer_mobile ?? raw.customerMobile ?? ''),
    deliveryAddress: String(raw.delivery_address ?? raw.deliveryAddress ?? ''),
    deliveryMethod,
    paymentMethod,
    items,
    subtotalUsd: Number(raw.subtotal ?? raw.subtotalUsd ?? 0) || 0,
    shippingUsd: Number(raw.shipping ?? raw.shippingUsd ?? 0) || 0,
    totalUsd: Number(raw.total_amount ?? raw.totalUsd ?? 0) || 0,
    createdAt: String(raw.created_at ?? raw.createdAt ?? new Date().toISOString()),
    updatedAt: raw.updated_at || raw.updatedAt ? String(raw.updated_at ?? raw.updatedAt) : undefined,
    status,
  };
}

/**
 * Normalizes a PHP snake_case supplier application row from GET /api/admin/suppliers/list.php.
 */
export function normalizeBackendSupplier(raw: BackendSupplierRow): SupplierInquiryRecord {
  const rawCats = raw.part_categories ?? raw.partCategories ?? [];
  const partCategories = Array.isArray(rawCats)
    ? rawCats.map(String).filter(Boolean)
    : typeof rawCats === 'string'
    ? rawCats
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean)
    : [];

  const rawStatus = String(raw.status ?? 'pending').toLowerCase();
  const status: SupplierStatus = validateAdminSupplierStatus(rawStatus) ? rawStatus : 'pending';
  const numericId = typeof raw.id === 'number' ? raw.id : Number.isInteger(Number(raw.id)) ? Number(raw.id) : undefined;

  return {
    dbId: numericId && numericId > 0 ? numericId : undefined,
    id: String(raw.id ?? raw.reference_code ?? ''),
    referenceCode: String(raw.reference_code ?? raw.referenceCode ?? ''),
    companyName: String(raw.company_name ?? raw.companyName ?? ''),
    contactPerson: String(raw.contact_person ?? raw.contactPerson ?? ''),
    mobileNumber: String(raw.mobile ?? raw.mobileNumber ?? ''),
    email: String(raw.email ?? ''),
    city: String(raw.city ?? ''),
    partCategories,
    notes: String(raw.notes ?? ''),
    submittedAt: String(raw.created_at ?? raw.submittedAt ?? new Date().toISOString()),
    updatedAt: raw.updated_at ? String(raw.updated_at) : undefined,
    status,
  };
}

export interface ListPartsPageOptions {
  catalogOverride?: SparePart[];
  forceRefresh?: boolean;
  signal?: AbortSignal;
}

export interface BackendPaginationMeta {
  total_items: number;
  total_pages: number;
  current_page: number;
  per_page: number;
  has_next_page: boolean;
  has_prev_page: boolean;
}

export interface BackendLocalizedSpec {
  label: string | Partial<LocalizedText>;
  value: string;
}

export interface BackendPartRow {
  db_id?: number;
  id: string | number;
  slug?: string;
  oem_code?: string;
  oemCode?: string;
  cross_ref_codes?: string[];
  crossRefCodes?: string[];
  category?: string;
  renault_model?: string;
  compatible_models?: string[];
  compatibleModels?: string[];
  engine_codes?: string[];
  engineCodes?: string[];
  name?: string | Partial<LocalizedText>;
  name_fa?: string;
  name_tr?: string;
  name_en?: string;
  short_desc?: string | Partial<LocalizedText>;
  shortDesc?: string | Partial<LocalizedText>;
  desc_fa?: string;
  desc_tr?: string;
  desc_en?: string;
  origin?: string | Partial<LocalizedText>;
  origin_fa?: string;
  origin_tr?: string;
  origin_en?: string;
  specs?: BackendLocalizedSpec[];
  price?: number;
  price_usd?: number;
  priceUsd?: number;
  price_toman?: number | null;
  priceToman?: number | null;
  stock_qty?: number;
  stock_count?: number;
  stockCount?: number;
  image_webp?: string | null;
  image_url?: string | null;
  imageUrl?: string | null;
  svg_diagram_type?: string;
  svgDiagramType?: string;
  is_active?: boolean | number;
}

export interface BackendPartsListResponse {
  success?: boolean;
  ok?: boolean;
  lang?: Language;
  items?: BackendPartRow[];
  parts?: BackendPartRow[];
  pagination?: BackendPaginationMeta;
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
  hasMore?: boolean;
  error?: string;
}

const VALID_PART_CATEGORIES = new Set<Exclude<PartCategoryId, 'all'>>([
  'engine',
  'brakes',
  'suspension',
  'filters',
  'ignition',
  'transmission',
  'body',
]);

const VALID_RENAULT_MODELS = new Set<Exclude<RenaultModelId, 'all'>>([
  'l90',
  'sandero',
  'megane',
  'stepway',
  'talisman',
  'duster',
  'koleos',
  'symbol',
  'fluence',
  'safrane',
  'scala',
  'captur',
]);

const VALID_SVG_DIAGRAMS = new Set<SvgDiagramType>([
  'timing',
  'brakes',
  'suspension',
  'filters',
  'ignition',
  'clutch',
  'turbo',
  'radiator',
  'alternator',
]);

/**
 * Allows only safe relative asset paths (/...) or https:// image URLs.
 */
export function sanitizePartImageUrl(rawUrl: unknown): string | undefined {
  if (typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function toLocalizedText(
  raw: string | Partial<LocalizedText> | undefined,
  activeLang: Language
): LocalizedText {
  if (typeof raw === 'string') {
    const clean = raw.trim();
    return { fa: clean, tr: clean, en: clean };
  }
  if (raw && typeof raw === 'object') {
    const fallback = String(raw[activeLang] ?? raw.fa ?? raw.en ?? raw.tr ?? '').trim();
    return {
      fa: String(raw.fa ?? fallback).trim(),
      tr: String(raw.tr ?? fallback).trim(),
      en: String(raw.en ?? fallback).trim(),
    };
  }
  return { fa: '', tr: '', en: '' };
}

/**
 * Normalizes a compact localized backend part row (snake_case from PHP PDO)
 * or a legacy trilingual camelCase row into the storefront SparePart model.
 */
export function normalizeBackendPart(raw: BackendPartRow, activeLang: Language): SparePart {
  const rawCategory = String(raw.category ?? 'engine').toLowerCase() as Exclude<
    PartCategoryId,
    'all'
  >;
  const category: Exclude<PartCategoryId, 'all'> = VALID_PART_CATEGORIES.has(rawCategory)
    ? rawCategory
    : 'engine';

  const rawModels = Array.isArray(raw.compatible_models)
    ? raw.compatible_models
    : Array.isArray(raw.compatibleModels)
    ? raw.compatibleModels
    : typeof raw.renault_model === 'string'
    ? raw.renault_model.split(',').map((m) => m.trim())
    : [];
  const compatibleModels = rawModels
    .map((m) => String(m).trim().toLowerCase() as Exclude<RenaultModelId, 'all'>)
    .filter((m) => VALID_RENAULT_MODELS.has(m));

  const rawDiagram = String(raw.svg_diagram_type ?? raw.svgDiagramType ?? 'timing') as SvgDiagramType;
  const svgDiagramType: SvgDiagramType = VALID_SVG_DIAGRAMS.has(rawDiagram)
    ? rawDiagram
    : 'timing';

  const rawPriceUsd = raw.price_usd ?? raw.priceUsd ?? raw.price ?? 0;
  const rawPriceToman = raw.price_toman ?? raw.priceToman;
  const rawStock = raw.stock_qty ?? raw.stock_count ?? raw.stockCount ?? 0;

  const parsedDbId =
    typeof raw.db_id === 'number' && raw.db_id > 0
      ? raw.db_id
      : typeof raw.id === 'number' && raw.id > 0
      ? raw.id
      : undefined;

  const resolvedId =
    typeof raw.slug === 'string' && raw.slug.trim() !== ''
      ? raw.slug.trim()
      : String(raw.id ?? '');

  const nameSource: string | Partial<LocalizedText> | undefined =
    raw.name_fa || raw.name_tr || raw.name_en
      ? {
          fa: raw.name_fa ?? '',
          tr: raw.name_tr ?? '',
          en: raw.name_en ?? '',
        }
      : raw.name;

  const descSource: string | Partial<LocalizedText> | undefined =
    raw.desc_fa || raw.desc_tr || raw.desc_en
      ? {
          fa: raw.desc_fa ?? '',
          tr: raw.desc_tr ?? '',
          en: raw.desc_en ?? '',
        }
      : raw.short_desc ?? raw.shortDesc;

  const originSource: string | Partial<LocalizedText> | undefined =
    raw.origin_fa || raw.origin_tr || raw.origin_en
      ? {
          fa: raw.origin_fa ?? '',
          tr: raw.origin_tr ?? '',
          en: raw.origin_en ?? '',
        }
      : raw.origin;

  return {
    dbId: parsedDbId,
    id: resolvedId,
    oemCode: String(raw.oem_code ?? raw.oemCode ?? ''),
    crossRefCodes: Array.isArray(raw.cross_ref_codes)
      ? raw.cross_ref_codes.map(String)
      : Array.isArray(raw.crossRefCodes)
      ? raw.crossRefCodes.map(String)
      : [],
    category,
    compatibleModels,
    engineCodes: Array.isArray(raw.engine_codes)
      ? raw.engine_codes.map(String)
      : Array.isArray(raw.engineCodes)
      ? raw.engineCodes.map(String)
      : [],
    name: toLocalizedText(nameSource, activeLang),
    shortDesc: toLocalizedText(descSource, activeLang),
    origin: toLocalizedText(originSource, activeLang),
    specs: Array.isArray(raw.specs)
      ? raw.specs.map((spec) => ({
          label: toLocalizedText(spec.label, activeLang),
          value: String(spec.value ?? ''),
        }))
      : [],
    priceUsd: Number.isFinite(Number(rawPriceUsd)) ? Number(rawPriceUsd) : 0,
    priceToman:
      rawPriceToman !== null &&
      rawPriceToman !== undefined &&
      Number.isFinite(Number(rawPriceToman))
        ? Number(rawPriceToman)
        : undefined,
    stockCount: Math.max(0, Math.floor(Number(rawStock) || 0)),
    imageUrl: sanitizePartImageUrl(raw.image_webp ?? raw.image_url ?? raw.imageUrl),
    svgDiagramType,
    isActive: raw.is_active === undefined ? true : Boolean(raw.is_active),
  };
}

/**
 * Maps the standardized GET /api/parts/list.php JSON response:
 *   { success, lang, items, pagination: { total_items, total_pages, current_page, per_page, has_next_page, has_prev_page } }
 * (as well as legacy { ok, parts } payloads) into CatalogPageResult.
 */
export function mapBackendPartsResponse(
  res: BackendPartsListResponse,
  fallbackQuery: PaginatedCatalogQuery
): Omit<CatalogPageResult, 'fromCache'> | null {
  const isSuccessful = res.success === true || res.ok === true;
  const rawList = Array.isArray(res.items)
    ? res.items
    : Array.isArray(res.parts)
    ? res.parts
    : null;

  if (!isSuccessful || !rawList) {
    return null;
  }

  const activeLang: Language =
    res.lang === 'fa' || res.lang === 'tr' || res.lang === 'en' ? res.lang : fallbackQuery.lang;
  const normalizedItems = rawList.map((row) => normalizeBackendPart(row, activeLang));

  // Standardized pagination contract from GET /api/parts/list.php
  if (res.pagination && typeof res.pagination.total_items === 'number') {
    const total = Math.max(0, Math.floor(res.pagination.total_items));
    const perPage = Math.max(
      1,
      Math.min(50, Math.floor(res.pagination.per_page || fallbackQuery.limit))
    );
    const currentPage = Math.max(1, Math.floor(res.pagination.current_page || fallbackQuery.page));
    const totalPages =
      typeof res.pagination.total_pages === 'number'
        ? Math.max(0, Math.floor(res.pagination.total_pages))
        : total > 0
        ? Math.ceil(total / perPage)
        : 0;

    return {
      items: normalizedItems,
      total,
      page: currentPage,
      limit: perPage,
      totalPages,
      hasMore:
        typeof res.pagination.has_next_page === 'boolean'
          ? res.pagination.has_next_page
          : totalPages > 0 && currentPage < totalPages,
      hasPrev:
        typeof res.pagination.has_prev_page === 'boolean'
          ? res.pagination.has_prev_page
          : totalPages > 0 && currentPage > 1,
      fetchedAt: Date.now(),
    };
  }

  // Legacy flat-field paginated response compatibility
  if (
    typeof res.total === 'number' &&
    typeof res.page === 'number' &&
    typeof res.limit === 'number'
  ) {
    const total = Math.max(0, Math.floor(res.total));
    const perPage = Math.max(1, Math.min(50, Math.floor(res.limit)));
    const currentPage = Math.max(1, Math.floor(res.page));
    const totalPages =
      typeof res.totalPages === 'number'
        ? Math.max(0, Math.floor(res.totalPages))
        : total > 0
        ? Math.ceil(total / perPage)
        : 0;

    return {
      items: normalizedItems,
      total,
      page: currentPage,
      limit: perPage,
      totalPages,
      hasMore:
        typeof res.hasMore === 'boolean'
          ? res.hasMore
          : totalPages > 0 && currentPage < totalPages,
      hasPrev: totalPages > 0 && currentPage > 1,
      fetchedAt: Date.now(),
    };
  }

  // Unpaginated legacy fallback
  const paged = paginateSpareParts(normalizedItems, fallbackQuery.page, fallbackQuery.limit);
  return {
    ...paged,
    hasPrev: paged.page > 1 && paged.total > 0,
    fetchedAt: Date.now(),
  };
}

/**
 * Builds the canonical paginated parts REST query URL:
 * /parts/list.php?lang=fa|tr|en&model=...&category=...&q=...&page=1&limit=6&in_stock=0&sort=featured
 */
export function buildPartsListUrl(query: PaginatedCatalogQuery): string {
  const safePage = Math.max(1, Math.floor(query.page || 1));
  const safeLimit = Math.max(1, Math.min(50, Math.floor(query.limit || API_CONFIG.CATALOG_PAGE_SIZE)));
  const params = new URLSearchParams({
    lang: query.lang,
    model: query.model,
    category: query.category,
    q: query.query.trim(),
    page: String(safePage),
    limit: String(safeLimit),
    in_stock: query.inStockOnly ? '1' : '0',
    sort: query.sortBy || 'featured',
  });
  return `/parts/list.php?${params.toString()}`;
}

export const apiService = {
  /**
   * Synchronous read from the lightweight client cache so revisiting a page,
   * model, category, or language renders immediately with zero flicker.
   */
  getCachedPartsPage(query: PaginatedCatalogQuery): CatalogPageResult | null {
    return catalogCache.get(query);
  },

  /**
   * Paginated & cache-backed catalog fetch:
   * GET /api/parts/list.php?lang=fa|tr|en&model=...&category=...&q=...&page=1&limit=6&in_stock=0&sort=featured
   */
  async listPartsPage(
    query: PaginatedCatalogQuery,
    options: ListPartsPageOptions = {}
  ): Promise<CatalogPageResult> {
    const safeLimit = Math.max(
      1,
      Math.min(50, Math.floor(query.limit || API_CONFIG.CATALOG_PAGE_SIZE))
    );
    const safePage = Math.max(1, Math.floor(query.page || 1));
    const normalizedQuery: PaginatedCatalogQuery = {
      ...query,
      query: query.query.trim(),
      page: safePage,
      limit: safeLimit,
      sortBy: query.sortBy || 'featured',
      inStockOnly: Boolean(query.inStockOnly),
    };

    if (!options.forceRefresh) {
      const cached = catalogCache.get(normalizedQuery);
      if (cached) {
        return cached;
      }
    }

    if (API_CONFIG.USE_LIVE_API) {
      try {
        const res = await requestJson<BackendPartsListResponse>(
          buildPartsListUrl(normalizedQuery),
          {
            method: 'GET',
            signal: options.signal,
          }
        );

        const mapped = mapBackendPartsResponse(res, normalizedQuery);
        if (mapped) {
          catalogCache.set(normalizedQuery, mapped);
          return { ...mapped, fromCache: false };
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
        // Seamless preview/offline fallback if cPanel PHP backend is unreachable
      }
    }

    const sourceCatalog = options.catalogOverride || readStoredCatalog();
    const filtered = filterSpareParts(sourceCatalog, normalizedQuery);
    const paged = paginateSpareParts(filtered, safePage, safeLimit);
    const payload: Omit<CatalogPageResult, 'fromCache'> = {
      ...paged,
      hasPrev: paged.page > 1 && paged.total > 0,
      fetchedAt: Date.now(),
    };

    catalogCache.set(normalizedQuery, payload);
    return {
      ...payload,
      fromCache: false,
    };
  },

  /**
   * Backward-compatible full-list helper (wraps listPartsPage with safe max limit).
   */
  async listParts(
    criteria: FilterCriteria,
    lang: Language,
    catalogOverride?: SparePart[]
  ): Promise<SparePart[]> {
    const result = await this.listPartsPage(
      {
        ...criteria,
        lang,
        page: 1,
        limit: 50,
      },
      { catalogOverride }
    );
    return result.items;
  },

  /**
   * POST /api/auth/register.php
   */
  async register(input: RegistrationInput, lang: Language): Promise<ApiAuthResponse> {
    const normalizedInput: RegistrationInput = {
      fullName: input.fullName.trim(),
      mobileNumber: normalizeLocalizedDigits(input.mobileNumber.trim()),
      fullAddress: input.fullAddress.trim(),
      email: input.email.trim().toLowerCase(),
      password: input.password,
    };

    const clientValidation = validateRegistrationInput(normalizedInput, lang);
    if (!clientValidation.valid) {
      return {
        ok: false,
        fieldErrors: clientValidation.errors,
        error: Object.values(clientValidation.errors)[0],
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const res = await requestJson<BackendAuthResponse>('/auth/register.php', {
        method: 'POST',
        body: JSON.stringify({
          full_name: normalizedInput.fullName,
          mobile: normalizedInput.mobileNumber,
          full_address: normalizedInput.fullAddress,
          email: normalizedInput.email,
          password: normalizedInput.password,
          lang,
        }),
      });
      const ok = res.ok === true || res.success === true;
      if (ok && res.token) {
        setAuthToken(res.token);
      }
      return {
        ok,
        token: res.token,
        user: res.user ? normalizeBackendUser(res.user) : undefined,
        error: res.error,
        fieldErrors: res.fieldErrors,
      };
    }

    const accounts = readLocalAccounts();
    if (accounts.some((a) => a.email.toLowerCase() === normalizedInput.email)) {
      return {
        ok: false,
        fieldErrors: {
          email:
            lang === 'fa'
              ? 'این آدرس ایمیل قبلاً ثبت شده است. لطفاً از بخش ورود استفاده کنید.'
              : lang === 'tr'
              ? 'Bu e-posta adresi zaten kayıtlı. Lütfen giriş sekmesini kullanın.'
              : 'This email address is already registered. Please sign in instead.',
        },
        error:
          lang === 'fa'
            ? 'این آدرس ایمیل قبلاً ثبت شده است. لطفاً از بخش ورود استفاده کنید.'
            : lang === 'tr'
            ? 'Bu e-posta adresi zaten kayıtlı. Lütfen giriş sekmesini kullanın.'
            : 'This email address is already registered. Please sign in instead.',
      };
    }

    const newAccount: CustomerAccount = {
      id: `cust-${Date.now()}`,
      fullName: normalizedInput.fullName,
      mobileNumber: normalizedInput.mobileNumber,
      fullAddress: normalizedInput.fullAddress,
      email: normalizedInput.email,
      password: normalizedInput.password,
      createdAt: new Date().toISOString(),
    };

    writeLocalAccounts([...accounts, newAccount]);
    const token = `mem-tok-${Date.now()}`;
    setAuthToken(token);
    const { password: _omitted, ...publicUser } = newAccount;
    return { ok: true, token, user: publicUser };
  },

  /**
   * POST /api/auth/login.php
   */
  async login(email: string, password: string, lang: Language): Promise<ApiAuthResponse> {
    const normalizedEmail = email.trim().toLowerCase();
    const clientValidation = validateLoginInput(normalizedEmail, password, lang);
    if (!clientValidation.valid) {
      return {
        ok: false,
        error: clientValidation.error,
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const res = await requestJson<BackendAuthResponse>('/auth/login.php', {
        method: 'POST',
        body: JSON.stringify({ email: normalizedEmail, password, lang }),
      });
      const ok = res.ok === true || res.success === true;
      if (ok && res.token) {
        setAuthToken(res.token);
      }
      return {
        ok,
        token: res.token,
        user: res.user ? normalizeBackendUser(res.user) : undefined,
        error: res.error,
      };
    }

    const accounts = readLocalAccounts();
    const user = accounts.find(
      (a) => a.email.toLowerCase() === normalizedEmail && a.password === password
    );
    if (!user) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'ایمیل (نام کاربری) یا پسوورد وارد شده صحیح نیست.'
            : lang === 'tr'
            ? 'E-posta (kullanıcı adı) veya şifre hatalı.'
            : 'Invalid email username or password.',
      };
    }

    const token = `mem-tok-${Date.now()}`;
    setAuthToken(token);
    const { password: _omitted, ...publicUser } = user;
    return { ok: true, token, user: publicUser };
  },

  /**
   * POST /api/auth/forgot-password.php
   */
  async forgotPassword(email: string, lang: Language): Promise<ApiMessageResponse> {
    const normalizedEmail = email.trim().toLowerCase();
    const clientValidation = validateForgotPasswordInput(normalizedEmail, lang);
    if (!clientValidation.valid) {
      return {
        ok: false,
        error: clientValidation.error,
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const res = await requestJson<ApiMessageResponse & { success?: boolean }>(
        '/auth/forgot-password.php',
        {
          method: 'POST',
          body: JSON.stringify({ email: normalizedEmail, lang }),
        }
      );
      return {
        ok: res.ok === true || res.success === true,
        message: res.message,
        previewResetToken: res.previewResetToken,
        error: res.error,
      };
    }

    const accounts = readLocalAccounts();
    const user = accounts.find((a) => a.email.toLowerCase() === normalizedEmail);
    const uniformMsg =
      lang === 'fa'
        ? 'اگر حساب کاربری با این ایمیل ثبت شده باشد، کد بازیابی رمز عبور (معتبر به مدت ۱۵ دقیقه) به ایمیل شما ارسال شد.'
        : lang === 'tr'
        ? 'Bu e-posta adresiyle kayıtlı bir hesap varsa, 15 dakika geçerli şifre sıfırlama kodu e-posta adresinize gönderildi.'
        : 'If an account exists for this email address, a time-limited password reset token (valid for 15 minutes) has been sent.';

    if (!user) {
      return {
        ok: true,
        message: uniformMsg,
      };
    }

    const bytes = new Uint8Array(8);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i += 1) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    const code = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    pendingResetTokens.set(normalizedEmail, {
      code,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });

    return {
      ok: true,
      previewResetToken: code,
      message:
        lang === 'fa'
          ? `${uniformMsg} (کد پیش‌نمایش: ${code})`
          : lang === 'tr'
          ? `${uniformMsg} (Önizleme Kodu: ${code})`
          : `${uniformMsg} (Preview Token: ${code})`,
    };
  },

  /**
   * POST /api/auth/reset-password.php
   */
  async resetPassword(
    email: string,
    resetToken: string,
    newPassword: string,
    lang: Language
  ): Promise<ApiMessageResponse> {
    const normalizedEmail = email.trim().toLowerCase();
    const cleanToken = resetToken.trim();

    const clientValidation = validateResetPasswordInput(
      normalizedEmail,
      cleanToken,
      newPassword,
      lang
    );
    if (!clientValidation.valid) {
      return {
        ok: false,
        error: clientValidation.error,
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const res = await requestJson<ApiMessageResponse & { success?: boolean }>(
        '/auth/reset-password.php',
        {
          method: 'POST',
          body: JSON.stringify({
            email: normalizedEmail,
            reset_token: cleanToken,
            new_password: newPassword,
            lang,
          }),
        }
      );
      return {
        ok: res.ok === true || res.success === true,
        message: res.message,
        error: res.error,
      };
    }

    const accounts = readLocalAccounts();
    const account = accounts.find((a) => a.email.toLowerCase() === normalizedEmail);
    const stored = pendingResetTokens.get(normalizedEmail);
    if (!account || !stored || stored.code !== cleanToken || stored.expiresAt < Date.now()) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'کد بازیابی وارد شده نامعتبر یا منقضی است. لطفاً ابتدا درخواست کد جدید دهید.'
            : lang === 'tr'
            ? 'Sıfırlama kodu geçersiz veya süresi dolmuş. Lütfen yeni bir kod isteyin.'
            : 'Invalid or expired password reset token. Please request a new reset token.',
      };
    }

    writeLocalAccounts(
      accounts.map((a) =>
        a.email.toLowerCase() === normalizedEmail ? { ...a, password: newPassword } : a
      )
    );
    pendingResetTokens.delete(normalizedEmail);

    return {
      ok: true,
      message:
        lang === 'fa'
          ? 'پسوورد حساب شما با موفقیت تغییر یافت. اکنون می‌توانید وارد شوید.'
          : lang === 'tr'
          ? 'Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz.'
          : 'Your password has been reset. You may now sign in with your Email and new password.',
    };
  },

  /**
   * GET /api/profile/update.php
   */
  async getProfile(lang: Language): Promise<ApiAuthResponse> {
    if (!API_CONFIG.USE_LIVE_API) {
      return { ok: false };
    }
    const res = await requestJson<BackendAuthResponse>(`/profile/update.php?lang=${lang}`, {
      method: 'GET',
    });
    const ok = res.ok === true || res.success === true;
    return {
      ok,
      user: res.user ? normalizeBackendUser(res.user) : undefined,
      error: res.error,
    };
  },

  /**
   * POST /api/profile/update.php
   */
  async updateProfile(
    currentEmail: string,
    input: ProfileUpdateInput,
    lang: Language
  ): Promise<ApiAuthResponse> {
    const normalizedInput: ProfileUpdateInput = {
      fullName: input.fullName.trim(),
      mobileNumber: normalizeLocalizedDigits(input.mobileNumber.trim()),
      fullAddress: input.fullAddress.trim(),
    };

    const validation = validateProfileUpdateInput(normalizedInput, lang);
    if (!validation.valid) {
      return {
        ok: false,
        fieldErrors: validation.errors,
        error: Object.values(validation.errors)[0],
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const res = await requestJson<BackendAuthResponse>('/profile/update.php', {
        method: 'POST',
        body: JSON.stringify({
          full_name: normalizedInput.fullName,
          mobile: normalizedInput.mobileNumber,
          full_address: normalizedInput.fullAddress,
          lang,
        }),
      });
      const ok = res.ok === true || res.success === true;
      return {
        ok,
        user: res.user ? normalizeBackendUser(res.user) : undefined,
        error: res.error,
        fieldErrors: res.fieldErrors,
      };
    }

    const accounts = readLocalAccounts();
    let updatedUser: CustomerAccount | undefined;
    const next = accounts.map((a) => {
      if (a.email.toLowerCase() === currentEmail.toLowerCase()) {
        updatedUser = {
          ...a,
          fullName: normalizedInput.fullName,
          mobileNumber: normalizedInput.mobileNumber,
          fullAddress: normalizedInput.fullAddress,
        };
        return updatedUser;
      }
      return a;
    });
    writeLocalAccounts(next);
    if (!updatedUser) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'حساب کاربری معتبر یافت نشد.'
            : lang === 'tr'
            ? 'Geçerli müşteri hesabı bulunamadı.'
            : 'Customer account not found.',
      };
    }
    const { password: _omitted, ...publicUser } = updatedUser;
    return { ok: true, user: publicUser };
  },

  /**
   * POST /api/orders/create.php
   */
  async createOrder(
    user: CustomerAccount,
    checkoutOrAddress: string | CheckoutSubmissionInput,
    cart: CartItem[],
    lang: Language
  ): Promise<{ ok: boolean; order?: CustomerOrder; error?: string }> {
    const checkout: CheckoutSubmissionInput =
      typeof checkoutOrAddress === 'string'
        ? {
            deliveryAddress: checkoutOrAddress.trim(),
            contactMobile: normalizeLocalizedDigits(user.mobileNumber.trim()),
            deliveryMethod: 'standard',
            paymentMethod: 'online',
          }
        : {
            deliveryAddress: checkoutOrAddress.deliveryAddress.trim(),
            contactMobile: normalizeLocalizedDigits(checkoutOrAddress.contactMobile.trim()),
            deliveryMethod: checkoutOrAddress.deliveryMethod,
            paymentMethod: checkoutOrAddress.paymentMethod,
          };

    const validation = validateCheckoutInput(checkout, cart.length, lang);
    if (!validation.valid) {
      return {
        ok: false,
        error: Object.values(validation.errors)[0],
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const res = await requestJson<{
        ok?: boolean;
        success?: boolean;
        order?: BackendOrderRow;
        error?: string;
      }>('/orders/create.php', {
        method: 'POST',
        body: JSON.stringify({
          delivery_address: checkout.deliveryAddress,
          contact_mobile: checkout.contactMobile,
          delivery_method: checkout.deliveryMethod,
          payment_method: checkout.paymentMethod,
          items: cart.map((item) => ({
            part_id: item.partId,
            quantity: item.quantity,
          })),
          lang,
        }),
      });
      const ok = res.ok === true || res.success === true;
      return {
        ok,
        order: res.order ? normalizeBackendOrder(res.order) : undefined,
        error: res.error,
      };
    }

    const catalog = readStoredCatalog();
    const totals = calculateCartTotals(cart, catalog, checkout.deliveryMethod);
    if (totals.detailedItems.length === 0) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'سبد خرید شما خالی است.'
            : lang === 'tr'
            ? 'Alışveriş sepetiniz boş.'
            : 'Your shopping cart is empty.',
      };
    }

    const newOrder: CustomerOrder = {
      orderId: `RNP-${Math.floor(100000 + Math.random() * 900000)}`,
      customerEmail: user.email,
      customerName: user.fullName,
      customerMobile: checkout.contactMobile,
      deliveryAddress: checkout.deliveryAddress,
      deliveryMethod: checkout.deliveryMethod,
      paymentMethod: checkout.paymentMethod,
      items: totals.detailedItems.map(({ part, quantity }) => ({
        partId: part.id,
        oemCode: part.oemCode,
        title: part.name,
        unitPriceUsd: part.priceUsd,
        quantity,
      })),
      subtotalUsd: totals.subtotalUsd,
      shippingUsd: totals.shippingUsd,
      totalUsd: totals.totalUsd,
      createdAt: new Date().toISOString(),
      status: 'confirmed',
    };

    const existing = readLocalOrders();
    writeLocalOrders([newOrder, ...existing]);
    return { ok: true, order: newOrder };
  },

  /**
   * GET /api/orders/list.php
   */
  async getMyOrders(userEmail: string, lang: Language): Promise<CustomerOrder[]> {
    if (API_CONFIG.USE_LIVE_API) {
      try {
        const res = await requestJson<{
          ok?: boolean;
          success?: boolean;
          orders?: BackendOrderRow[];
        }>(`/orders/list.php?lang=${lang}`, { method: 'GET' });
        if ((res.ok === true || res.success === true) && Array.isArray(res.orders)) {
          return res.orders.map(normalizeBackendOrder);
        }
      } catch {
        // fallback
      }
    }
    return readLocalOrders().filter(
      (o) => o.customerEmail.toLowerCase() === userEmail.toLowerCase()
    );
  },

  /**
   * POST /api/admin/auth/login.php
   */
  async adminLogin(
    credentials: { email?: string; password?: string; passcode?: string },
    lang: Language
  ): Promise<{ ok: boolean; token?: string; email?: string; error?: string; status?: number }> {
    if (!API_CONFIG.USE_LIVE_API) {
      const token = `mem-admin-${Date.now()}`;
      setAdminAuthToken(token);
      return {
        ok: true,
        token,
        email: credentials.email?.trim().toLowerCase() || 'admin@renoarman.com',
      };
    }

    try {
      const { status, data } = await requestAdminJson<BackendAuthResponse>('/admin/auth/login.php', {
        method: 'POST',
        body: JSON.stringify({
          email: credentials.email?.trim().toLowerCase() || '',
          password: credentials.password || '',
          passcode: credentials.passcode || '',
          lang,
        }),
      });
      const ok = data.ok === true || data.success === true;
      if (ok && data.token) {
        setAdminAuthToken(data.token);
      }
      return {
        ok,
        status,
        token: data.token,
        email: data.admin?.email || credentials.email?.trim().toLowerCase(),
        error: data.error,
      };
    } catch {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'عدم امکان ارتباط با سرور مدیریت.'
            : lang === 'tr'
            ? 'Yönetici sunucusuna bağlanılamadı.'
            : 'Unable to reach admin authentication server.',
      };
    }
  },

  adminLogout(): void {
    setAdminAuthToken(null);
  },

  /**
   * GET /api/admin/parts/list.php
   */
  async adminListParts(
    options: { page?: number; limit?: number; q?: string; includeInactive?: boolean } = {},
    lang: Language = 'fa'
  ): Promise<{
    ok: boolean;
    items: SparePart[];
    pagination: AdminPagination;
    error?: string;
    unauthorized?: boolean;
  }> {
    const page = Math.max(1, Math.floor(options.page || 1));
    const perPage = Math.max(1, Math.min(100, Math.floor(options.limit || 50)));
    const q = (options.q || '').trim();

    if (API_CONFIG.USE_LIVE_API) {
      try {
        const params = new URLSearchParams({
          lang,
          page: String(page),
          limit: String(perPage),
          include_inactive: options.includeInactive ? '1' : '0',
        });
        if (q) params.set('q', q);

        const { status, data } = await requestAdminJson<{
          ok?: boolean;
          success?: boolean;
          items?: BackendPartRow[];
          pagination?: BackendPaginationMeta;
          error?: string;
        }>(`/admin/parts/list.php?${params.toString()}`, { method: 'GET' });

        if (status === 401 || status === 403) {
          return {
            ok: false,
            items: [],
            pagination: { totalItems: 0, totalPages: 0, currentPage: page, perPage, hasNextPage: false, hasPrevPage: false },
            error: data.error,
            unauthorized: true,
          };
        }

        if ((data.ok || data.success) && Array.isArray(data.items)) {
          const p = data.pagination;
          return {
            ok: true,
            items: data.items.map((row) => normalizeBackendPart(row, lang)),
            pagination: {
              totalItems: p?.total_items ?? data.items.length,
              totalPages: p?.total_pages ?? 1,
              currentPage: p?.current_page ?? page,
              perPage: p?.per_page ?? perPage,
              hasNextPage: Boolean(p?.has_next_page),
              hasPrevPage: Boolean(p?.has_prev_page),
            },
          };
        }
        return {
          ok: false,
          items: [],
          pagination: { totalItems: 0, totalPages: 0, currentPage: page, perPage, hasNextPage: false, hasPrevPage: false },
          error: data.error,
        };
      } catch {
        // fallback below if backend unreachable
      }
    }

    const all = readStoredCatalog();
    const filtered = q
      ? filterSpareParts(all, { query: q, model: 'all', category: 'all' })
      : all;
    const totalItems = filtered.length;
    const totalPages = totalItems > 0 ? Math.ceil(totalItems / perPage) : 0;
    const start = (page - 1) * perPage;
    const items = filtered.slice(start, start + perPage);
    return {
      ok: true,
      items,
      pagination: {
        totalItems,
        totalPages,
        currentPage: page,
        perPage,
        hasNextPage: totalPages > 0 && page < totalPages,
        hasPrevPage: totalPages > 0 && page > 1,
      },
    };
  },

  /**
   * POST /api/admin/parts/create.php
   */
  async adminCreatePart(
    part: SparePart,
    lang: Language
  ): Promise<{
    ok: boolean;
    part?: SparePart;
    catalog?: SparePart[];
    message?: string;
    error?: string;
    fieldErrors?: AdminPartValidationResult['errors'];
    unauthorized?: boolean;
  }> {
    const validation = validateAdminPartInput(
      {
        nameFa: part.name.fa,
        nameTr: part.name.tr,
        nameEn: part.name.en,
        oemCode: part.oemCode,
        category: part.category,
        compatibleModels: part.compatibleModels,
        priceUsd: part.priceUsd,
        priceToman: part.priceToman,
        stockCount: part.stockCount,
        imageUrl: part.imageUrl,
      },
      lang
    );

    if (!validation.valid) {
      return {
        ok: false,
        fieldErrors: validation.errors,
        error: Object.values(validation.errors)[0],
      };
    }

    const cleanOem = normalizeLocalizedDigits(part.oemCode).trim().toUpperCase().replace(/\s+/g, '');

    if (API_CONFIG.USE_LIVE_API) {
      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        part?: BackendPartRow;
        message?: string;
        error?: string;
        fieldErrors?: Record<string, string>;
      }>('/admin/parts/create.php', {
        method: 'POST',
        body: JSON.stringify({
          name_fa: part.name.fa.trim(),
          name_tr: part.name.tr.trim(),
          name_en: part.name.en.trim(),
          oem_code: cleanOem,
          renault_model: part.compatibleModels,
          category: part.category,
          price: part.priceUsd,
          price_toman: part.priceToman ?? null,
          stock_qty: Math.floor(part.stockCount),
          desc_fa: part.shortDesc.fa.trim(),
          desc_tr: part.shortDesc.tr.trim(),
          desc_en: part.shortDesc.en.trim(),
          origin_fa: part.origin.fa.trim(),
          origin_tr: part.origin.tr.trim(),
          origin_en: part.origin.en.trim(),
          cross_ref_codes: part.crossRefCodes,
          engine_codes: part.engineCodes,
          specs: part.specs,
          image_webp: part.imageUrl?.trim() || null,
          svg_diagram_type: part.svgDiagramType,
          is_active: part.isActive ?? true,
          lang,
        }),
      });

      if (status === 401 || status === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }

      const ok = data.ok === true || data.success === true;
      if (ok && data.part) {
        invalidateCatalogCache();
        return {
          ok: true,
          part: normalizeBackendPart(data.part, lang),
          message: data.message,
        };
      }
      return {
        ok: false,
        error: data.error,
      };
    }

    const existing = readStoredCatalog();
    if (existing.some((p) => p.oemCode.toUpperCase() === cleanOem)) {
      return {
        ok: false,
        fieldErrors: {
          oemCode:
            lang === 'fa'
              ? 'قطعه با این کد فنی (OEM) قبلاً در سیستم ثبت شده است.'
              : lang === 'tr'
              ? 'Bu OEM parça koduna sahip bir ürün zaten kayıtlı.'
              : 'A spare part with this OEM code already exists.',
        },
        error:
          lang === 'fa'
            ? 'قطعه با این کد فنی (OEM) قبلاً در سیستم ثبت شده است.'
            : lang === 'tr'
            ? 'Bu OEM parça koduna sahip bir ürün zaten kayıtlı.'
            : 'A spare part with this OEM code already exists.',
      };
    }

    const maxDbId = existing.reduce((max, p, idx) => Math.max(max, p.dbId ?? idx + 1), 0);
    const createdPart: SparePart = {
      ...part,
      dbId: maxDbId + 1,
      id: part.id || `ren-${cleanOem.toLowerCase().replace(/[^a-z0-9]/g, '') || Date.now()}`,
      oemCode: cleanOem,
      isActive: true,
    };
    const nextCatalog = upsertSparePart(existing, createdPart);
    writeStoredCatalog(nextCatalog);
    return {
      ok: true,
      part: createdPart,
      catalog: nextCatalog,
      message:
        lang === 'fa'
          ? 'قطعه جدید با موفقیت ثبت شد.'
          : lang === 'tr'
          ? 'Yeni yedek parça başarıyla kaydedildi.'
          : 'Spare part created successfully.',
    };
  },

  /**
   * POST/PUT /api/admin/parts/update.php
   */
  async adminUpdatePart(
    part: SparePart,
    lang: Language
  ): Promise<{
    ok: boolean;
    part?: SparePart;
    catalog?: SparePart[];
    message?: string;
    error?: string;
    fieldErrors?: AdminPartValidationResult['errors'];
    unauthorized?: boolean;
  }> {
    const validation = validateAdminPartInput(
      {
        nameFa: part.name.fa,
        nameTr: part.name.tr,
        nameEn: part.name.en,
        oemCode: part.oemCode,
        category: part.category,
        compatibleModels: part.compatibleModels,
        priceUsd: part.priceUsd,
        priceToman: part.priceToman,
        stockCount: part.stockCount,
        imageUrl: part.imageUrl,
      },
      lang
    );

    if (!validation.valid) {
      return {
        ok: false,
        fieldErrors: validation.errors,
        error: Object.values(validation.errors)[0],
      };
    }

    const cleanOem = normalizeLocalizedDigits(part.oemCode).trim().toUpperCase().replace(/\s+/g, '');

    if (API_CONFIG.USE_LIVE_API) {
      const numericId = part.dbId ?? (Number.isInteger(Number(part.id)) ? Number(part.id) : 0);
      if (!numericId || numericId <= 0) {
        return {
          ok: false,
          error:
            lang === 'fa'
              ? 'شناسه عددی معتبر قطعه برای ویرایش یافت نشد.'
              : lang === 'tr'
              ? 'Güncelleme için geçerli parça kimliği bulunamadı.'
              : 'Valid numeric part ID is required for update.',
        };
      }

      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        part?: BackendPartRow;
        message?: string;
        error?: string;
      }>('/admin/parts/update.php', {
        method: 'PUT',
        body: JSON.stringify({
          id: numericId,
          name_fa: part.name.fa.trim(),
          name_tr: part.name.tr.trim(),
          name_en: part.name.en.trim(),
          oem_code: cleanOem,
          renault_model: part.compatibleModels,
          category: part.category,
          price: part.priceUsd,
          price_toman: part.priceToman ?? null,
          stock_qty: Math.floor(part.stockCount),
          desc_fa: part.shortDesc.fa.trim(),
          desc_tr: part.shortDesc.tr.trim(),
          desc_en: part.shortDesc.en.trim(),
          origin_fa: part.origin.fa.trim(),
          origin_tr: part.origin.tr.trim(),
          origin_en: part.origin.en.trim(),
          cross_ref_codes: part.crossRefCodes,
          engine_codes: part.engineCodes,
          specs: part.specs,
          image_webp: part.imageUrl?.trim() || null,
          svg_diagram_type: part.svgDiagramType,
          is_active: part.isActive ?? true,
          lang,
        }),
      });

      if (status === 401 || status === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }

      const ok = data.ok === true || data.success === true;
      if (ok && data.part) {
        invalidateCatalogCache();
        return {
          ok: true,
          part: normalizeBackendPart(data.part, lang),
          message: data.message,
        };
      }
      return { ok: false, error: data.error };
    }

    const existing = readStoredCatalog();
    if (existing.some((p) => p.id !== part.id && p.oemCode.toUpperCase() === cleanOem)) {
      return {
        ok: false,
        fieldErrors: {
          oemCode:
            lang === 'fa'
              ? 'این کد فنی (OEM) به قطعه دیگری اختصاص دارد.'
              : lang === 'tr'
              ? 'Bu OEM parça kodu başka bir ürüne ait.'
              : 'This OEM code is already assigned to another part.',
        },
        error:
          lang === 'fa'
            ? 'این کد فنی (OEM) به قطعه دیگری اختصاص دارد.'
            : lang === 'tr'
            ? 'Bu OEM parça kodu başka bir ürüne ait.'
            : 'This OEM code is already assigned to another part.',
      };
    }

    const updatedPart: SparePart = { ...part, oemCode: cleanOem };
    const nextCatalog = upsertSparePart(existing, updatedPart);
    writeStoredCatalog(nextCatalog);
    return {
      ok: true,
      part: updatedPart,
      catalog: nextCatalog,
      message:
        lang === 'fa'
          ? 'تغییرات قطعه با موفقیت ذخیره شد.'
          : lang === 'tr'
          ? 'Parça bilgileri başarıyla güncellendi.'
          : 'Spare part updated successfully.',
    };
  },

  /**
   * Inline price/stock patch -> POST /api/admin/parts/update.php
   */
  async adminPatchPartPricingAndStock(
    part: SparePart,
    updates: { priceUsd?: number; priceToman?: number; stockCount?: number },
    lang: Language
  ): Promise<{
    ok: boolean;
    part?: SparePart;
    catalog?: SparePart[];
    error?: string;
    unauthorized?: boolean;
  }> {
    if (
      (updates.priceUsd !== undefined && (!Number.isFinite(updates.priceUsd) || updates.priceUsd < 0)) ||
      (updates.priceToman !== undefined && (!Number.isFinite(updates.priceToman) || updates.priceToman < 0)) ||
      (updates.stockCount !== undefined &&
        (!Number.isFinite(updates.stockCount) || !Number.isInteger(updates.stockCount) || updates.stockCount < 0))
    ) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'مقادیر قیمت و موجودی انبار باید غیرمنفی و معتبر باشند.'
            : lang === 'tr'
            ? 'Fiyat ve stok değerleri negatif olmayan geçerli sayılar olmalıdır.'
            : 'Price and stock values must be valid non-negative numbers.',
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const numericId = part.dbId ?? (Number.isInteger(Number(part.id)) ? Number(part.id) : 0);
      if (!numericId || numericId <= 0) {
        return { ok: false, error: 'Valid numeric part ID is required.' };
      }

      const payload: Record<string, unknown> = { id: numericId, lang };
      if (updates.priceUsd !== undefined) payload.price = updates.priceUsd;
      if (updates.priceToman !== undefined) payload.price_toman = Math.floor(updates.priceToman);
      if (updates.stockCount !== undefined) payload.stock_qty = Math.floor(updates.stockCount);

      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        part?: BackendPartRow;
        error?: string;
      }>('/admin/parts/update.php', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (status === 401 || status === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }
      const ok = data.ok === true || data.success === true;
      if (ok && data.part) {
        invalidateCatalogCache();
        return { ok: true, part: normalizeBackendPart(data.part, lang) };
      }
      return { ok: false, error: data.error };
    }

    const nextCatalog = updatePartPricingAndStock(readStoredCatalog(), part.id, updates);
    writeStoredCatalog(nextCatalog);
    const updatedPart = nextCatalog.find((p) => p.id === part.id);
    return { ok: true, part: updatedPart, catalog: nextCatalog };
  },

  /**
   * POST/DELETE /api/admin/parts/delete.php
   */
  async adminDeletePart(
    part: SparePart,
    lang: Language
  ): Promise<{
    ok: boolean;
    mode?: 'deleted' | 'deactivated';
    catalog?: SparePart[];
    message?: string;
    error?: string;
    unauthorized?: boolean;
  }> {
    if (API_CONFIG.USE_LIVE_API) {
      const numericId = part.dbId ?? (Number.isInteger(Number(part.id)) ? Number(part.id) : 0);
      if (!numericId || numericId <= 0) {
        return { ok: false, error: 'Valid numeric part ID is required.' };
      }

      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        mode?: 'deleted' | 'deactivated';
        message?: string;
        error?: string;
      }>('/admin/parts/delete.php', {
        method: 'DELETE',
        body: JSON.stringify({ id: numericId, lang }),
      });

      if (status === 401 || status === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }

      const ok = data.ok === true || data.success === true;
      if (ok) {
        invalidateCatalogCache();
        return { ok: true, mode: data.mode || 'deleted', message: data.message };
      }
      return { ok: false, error: data.error };
    }

    const nextCatalog = deleteSparePartById(readStoredCatalog(), part.id);
    writeStoredCatalog(nextCatalog);
    return {
      ok: true,
      mode: 'deleted',
      catalog: nextCatalog,
      message:
        lang === 'fa'
          ? 'قطعه با موفقیت حذف شد.'
          : lang === 'tr'
          ? 'Yedek parça başarıyla silindi.'
          : 'Spare part deleted successfully.',
    };
  },

  /**
   * GET /api/admin/orders/list.php
   */
  async adminListOrders(
    options: { page?: number; limit?: number; status?: OrderStatus | 'all' } = {},
    lang: Language = 'fa'
  ): Promise<{
    ok: boolean;
    orders: CustomerOrder[];
    pagination: AdminPagination;
    error?: string;
    unauthorized?: boolean;
  }> {
    const page = Math.max(1, Math.floor(options.page || 1));
    const perPage = Math.max(1, Math.min(50, Math.floor(options.limit || 20)));
    const statusFilter = options.status && options.status !== 'all' ? options.status : 'all';

    if (API_CONFIG.USE_LIVE_API) {
      try {
        const params = new URLSearchParams({
          lang,
          page: String(page),
          limit: String(perPage),
        });
        if (statusFilter !== 'all') {
          params.set('status', statusFilter);
        }

        const { status, data } = await requestAdminJson<{
          ok?: boolean;
          success?: boolean;
          orders?: BackendOrderRow[];
          pagination?: BackendPaginationMeta;
          error?: string;
        }>(`/admin/orders/list.php?${params.toString()}`, { method: 'GET' });

        if (status === 401 || status === 403) {
          return {
            ok: false,
            orders: [],
            pagination: { totalItems: 0, totalPages: 0, currentPage: page, perPage, hasNextPage: false, hasPrevPage: false },
            error: data.error,
            unauthorized: true,
          };
        }

        if ((data.ok || data.success) && Array.isArray(data.orders)) {
          const p = data.pagination;
          return {
            ok: true,
            orders: data.orders.map(normalizeBackendOrder),
            pagination: {
              totalItems: p?.total_items ?? data.orders.length,
              totalPages: p?.total_pages ?? 1,
              currentPage: p?.current_page ?? page,
              perPage: p?.per_page ?? perPage,
              hasNextPage: Boolean(p?.has_next_page),
              hasPrevPage: Boolean(p?.has_prev_page),
            },
          };
        }
        return {
          ok: false,
          orders: [],
          pagination: { totalItems: 0, totalPages: 0, currentPage: page, perPage, hasNextPage: false, hasPrevPage: false },
          error: data.error,
        };
      } catch {
        // fallback below
      }
    }

    const all = readLocalOrders();
    const filtered = statusFilter === 'all' ? all : all.filter((o) => o.status === statusFilter);
    const totalItems = filtered.length;
    const totalPages = totalItems > 0 ? Math.ceil(totalItems / perPage) : 0;
    const start = (page - 1) * perPage;
    return {
      ok: true,
      orders: filtered.slice(start, start + perPage),
      pagination: {
        totalItems,
        totalPages,
        currentPage: page,
        perPage,
        hasNextPage: totalPages > 0 && page < totalPages,
        hasPrevPage: totalPages > 0 && page > 1,
      },
    };
  },

  /**
   * POST /api/admin/orders/update-status.php
   */
  async adminUpdateOrderStatus(
    order: Pick<CustomerOrder, 'orderDbId' | 'orderId'>,
    status: OrderStatus,
    lang: Language
  ): Promise<{
    ok: boolean;
    status?: OrderStatus;
    updatedAt?: string;
    message?: string;
    error?: string;
    unauthorized?: boolean;
  }> {
    if (!validateAdminOrderStatus(status)) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'وضعیت سفارش انتخاب‌شده مجاز نیست.'
            : lang === 'tr'
            ? 'Seçilen sipariş durumu geçersiz.'
            : 'Invalid order status value.',
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const numericOrderId = order.orderDbId ?? 0;
      if (!numericOrderId || numericOrderId <= 0) {
        return { ok: false, error: 'Valid numeric order_id is required.' };
      }

      const { status: httpStatus, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        order?: { status?: string; updated_at?: string };
        message?: string;
        error?: string;
      }>('/admin/orders/update-status.php', {
        method: 'POST',
        body: JSON.stringify({
          order_id: numericOrderId,
          status,
          lang,
        }),
      });

      if (httpStatus === 401 || httpStatus === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }

      const ok = data.ok === true || data.success === true;
      return {
        ok,
        status: data.order?.status && validateAdminOrderStatus(data.order.status) ? data.order.status : status,
        updatedAt: data.order?.updated_at,
        message: data.message,
        error: data.error,
      };
    }

    const updatedAt = new Date().toISOString();
    const next = readLocalOrders().map((o) =>
      o.orderId === order.orderId ? { ...o, status, updatedAt } : o
    );
    writeLocalOrders(next);
    return {
      ok: true,
      status,
      updatedAt,
      message:
        lang === 'fa'
          ? 'وضعیت سفارش با موفقیت به‌روزرسانی شد.'
          : lang === 'tr'
          ? 'Sipariş durumu başarıyla güncellendi.'
          : 'Order status updated successfully.',
    };
  },

  /**
   * GET /api/admin/suppliers/list.php
   */
  async adminListSuppliers(
    options: { page?: number; limit?: number; status?: SupplierStatus | 'all' } = {},
    lang: Language = 'fa'
  ): Promise<{
    ok: boolean;
    suppliers: SupplierInquiryRecord[];
    pagination: AdminPagination;
    error?: string;
    unauthorized?: boolean;
  }> {
    const page = Math.max(1, Math.floor(options.page || 1));
    const perPage = Math.max(1, Math.min(50, Math.floor(options.limit || 20)));
    const statusFilter = options.status && options.status !== 'all' ? options.status : 'all';

    if (API_CONFIG.USE_LIVE_API) {
      try {
        const params = new URLSearchParams({
          lang,
          page: String(page),
          limit: String(perPage),
        });
        if (statusFilter !== 'all') {
          params.set('status', statusFilter);
        }

        const { status, data } = await requestAdminJson<{
          ok?: boolean;
          success?: boolean;
          suppliers?: BackendSupplierRow[];
          pagination?: BackendPaginationMeta;
          error?: string;
        }>(`/admin/suppliers/list.php?${params.toString()}`, { method: 'GET' });

        if (status === 401 || status === 403) {
          return {
            ok: false,
            suppliers: [],
            pagination: { totalItems: 0, totalPages: 0, currentPage: page, perPage, hasNextPage: false, hasPrevPage: false },
            error: data.error,
            unauthorized: true,
          };
        }

        if ((data.ok || data.success) && Array.isArray(data.suppliers)) {
          const p = data.pagination;
          return {
            ok: true,
            suppliers: data.suppliers.map(normalizeBackendSupplier),
            pagination: {
              totalItems: p?.total_items ?? data.suppliers.length,
              totalPages: p?.total_pages ?? 1,
              currentPage: p?.current_page ?? page,
              perPage: p?.per_page ?? perPage,
              hasNextPage: Boolean(p?.has_next_page),
              hasPrevPage: Boolean(p?.has_prev_page),
            },
          };
        }
        return {
          ok: false,
          suppliers: [],
          pagination: { totalItems: 0, totalPages: 0, currentPage: page, perPage, hasNextPage: false, hasPrevPage: false },
          error: data.error,
        };
      } catch {
        // fallback below
      }
    }

    const all = [...readLocalSuppliers()].sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
    const filtered = statusFilter === 'all' ? all : all.filter((s) => s.status === statusFilter);
    const totalItems = filtered.length;
    const totalPages = totalItems > 0 ? Math.ceil(totalItems / perPage) : 0;
    const start = (page - 1) * perPage;
    return {
      ok: true,
      suppliers: filtered.slice(start, start + perPage),
      pagination: {
        totalItems,
        totalPages,
        currentPage: page,
        perPage,
        hasNextPage: totalPages > 0 && page < totalPages,
        hasPrevPage: totalPages > 0 && page > 1,
      },
    };
  },

  /**
   * POST /api/admin/suppliers/update-status.php
   */
  async adminUpdateSupplierStatus(
    supplier: Pick<SupplierInquiryRecord, 'dbId' | 'id'>,
    status: SupplierStatus,
    lang: Language
  ): Promise<{
    ok: boolean;
    status?: SupplierStatus;
    error?: string;
    unauthorized?: boolean;
  }> {
    if (!validateAdminSupplierStatus(status)) {
      return { ok: false, error: 'Invalid supplier status.' };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const numericId = supplier.dbId ?? (Number.isInteger(Number(supplier.id)) ? Number(supplier.id) : 0);
      if (!numericId || numericId <= 0) {
        return { ok: false, error: 'Valid numeric supplier_id is required.' };
      }

      const { status: httpStatus, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        error?: string;
      }>('/admin/suppliers/update-status.php', {
        method: 'POST',
        body: JSON.stringify({ supplier_id: numericId, status, lang }),
      });

      if (httpStatus === 401 || httpStatus === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }

      return { ok: data.ok === true || data.success === true, status, error: data.error };
    }

    const next = readLocalSuppliers().map((s) =>
      s.id === supplier.id ? { ...s, status, updatedAt: new Date().toISOString() } : s
    );
    writeLocalSuppliers(next);
    return { ok: true, status };
  },

  /**
   * Backward-compatible local helpers (used by preview bootstrap)
   */
  listAllOrders(): CustomerOrder[] {
    return readLocalOrders();
  },

  updateOrderStatus(orderId: string, status: OrderStatus): CustomerOrder[] {
    const next = readLocalOrders().map((o) => (o.orderId === orderId ? { ...o, status } : o));
    writeLocalOrders(next);
    return next;
  },

  listSupplierInquiries(): SupplierInquiryRecord[] {
    return readLocalSuppliers();
  },

  updateSupplierStatus(id: string, status: SupplierStatus): SupplierInquiryRecord[] {
    const next = readLocalSuppliers().map((s) => (s.id === id ? { ...s, status } : s));
    writeLocalSuppliers(next);
    return next;
  },

  /**
   * POST /api/suppliers/apply.php
   */
  async applySupplier(
    input: SupplierApplicationInput,
    lang: Language
  ): Promise<{
    ok: boolean;
    referenceCode?: string;
    message?: string;
    error?: string;
    fieldErrors?: Partial<Record<keyof SupplierApplicationInput, string>>;
  }> {
    const validation = validateSupplierApplicationInput(input, lang);
    if (!validation.valid) {
      return {
        ok: false,
        fieldErrors: validation.errors,
        error: Object.values(validation.errors)[0],
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      try {
        return await requestJson('/suppliers/apply.php', {
          method: 'POST',
          body: JSON.stringify({
            company_name: input.companyName.trim(),
            contact_person: input.contactPerson.trim(),
            mobile_number: input.mobileNumber.trim(),
            email: input.email.trim().toLowerCase(),
            city: input.city.trim(),
            part_categories: input.partCategories,
            notes: input.notes?.trim() || '',
            lang,
          }),
        });
      } catch {
        // fallback if PHP endpoint is not deployed yet
      }
    }

    const referenceCode = `SUP-${Math.floor(100000 + Math.random() * 900000)}`;
    const list = readLocalSuppliers();
    const record: SupplierInquiryRecord = {
      ...input,
      id: `sup-${Date.now()}`,
      referenceCode,
      submittedAt: new Date().toISOString(),
      status: 'pending',
    };
    writeLocalSuppliers([record, ...list]);

    return {
      ok: true,
      referenceCode,
      message:
        lang === 'fa'
          ? `درخواست همکاری تامین‌کننده با کد پیگیری ${referenceCode} با موفقیت ثبت شد. کارشناسان بازرگانی رنوآرمان با شما تماس خواهند گرفت.`
          : lang === 'tr'
          ? `Tedarikçi başvurunuz ${referenceCode} takip koduyla başarıyla kaydedildi. RENOARMAN ticari ekibimiz sizinle iletişime geçecektir.`
          : `Your supplier application has been submitted with reference code ${referenceCode}. Our RENOARMAN procurement team will contact you shortly.`,
    };
  },
};
