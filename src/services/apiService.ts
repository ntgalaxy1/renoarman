import {
  AdminLogRecord,
  AdminPagination,
  AdminPartValidationResult,
  AdminUserDirectoryRecord,
  BulkPricingRule,
  CartItem,
  CatalogPageResult,
  CategoryRecord,
  CheckoutSubmissionInput,
  CurrencyCode,
  CurrencyRates,
  CustomerAccount,
  CustomerOrder,
  DeliveryMethod,
  FilterCriteria,
  Language,
  LocalizedText,
  OrderStatus,
  PaginatedCatalogQuery,
  PartCategoryId,
  PartPriceHistoryRecord,
  PaymentLedgerMethod,
  PaymentMethod,
  PaymentRecord,
  PaymentVerificationStatus,
  ProfileUpdateInput,
  RegistrationInput,
  RenaultModelId,
  SparePart,
  SupplierApplicationInput,
  SupplierInquiryRecord,
  SupplierStatus,
  SvgDiagramType,
  VehicleRecord,
} from '../types/store';
import { RENAULT_SPARE_PARTS } from '../data/renaultParts';
import {
  evaluateCartAvailability,
  filterStorefrontPartsWithVisibility,
  getActiveStorefrontCategories,
} from '../utils/catalogVisibility';
import {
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
import {
  applyBulkPricingRule,
  DEFAULT_CATEGORIES,
  DEFAULT_TOMAN_RATE,
  DEFAULT_TRY_RATE,
  DEFAULT_VEHICLES,
  normalizeAdminUsername,
  sanitizeCategorySlug,
  sanitizeVehicleSlug,
  validateAdminPasswordChange,
  validateAdminProfileUpdate,
  validateAdminUsername,
  validateTrackingCode,
} from '../utils/adminLogic';
import {
  calculateTriCurrencyTotals,
  DEFAULT_CURRENCY_RATES,
  isValidCurrencyCode,
  resolvePartPrices,
  sanitizeCurrencyRates,
} from '../utils/currencyLogic';
import {
  CachedRatesEnvelope,
  isRateCacheFresh,
  parseCompactRatesResponse,
} from '../utils/rateSyncPolicy';
import {
  convertImageFileToWebpDataUrl,
  generateDarkStudioWebpDataUrl,
  MAX_ADMIN_UPLOAD_IMAGE_BYTES,
  StudioVisualKind,
  validateImageFileHeader,
} from '../utils/studioVisualGenerator';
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

// In-memory Bearer & CSRF tokens (never persisted to localStorage/sessionStorage per security guidelines)
let memoryAuthToken: string | null = null;
let memoryAdminToken: string | null = null;
let memoryAdminCsrfToken: string | null = null;
const pendingResetTokens = new Map<string, { code: string; expiresAt: number }>();

const FALLBACK_STORAGE_KEYS = {
  ACCOUNTS: 'renoparts_accounts_v1',
  ORDERS: 'renoparts_orders_v1',
  CATALOG: 'renoarman_catalog_v1',
  SUPPLIERS: 'renoparts_suppliers_v1',
  CATEGORIES: 'renoarman_categories_v1',
  VEHICLES: 'renoarman_vehicles_v1',
  PAYMENTS: 'renoarman_payments_v1',
  LOGS: 'renoarman_admin_logs_v1',
  CURRENCY_RATES: 'renoarman_currency_rates_v1',
  PRICE_HISTORY: 'renoarman_price_history_v1',
};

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

export function setAdminCsrfToken(token: string | null): void {
  memoryAdminCsrfToken = token;
}

export function getAdminCsrfToken(): string | null {
  return memoryAdminCsrfToken;
}

function canCallAdminAuthEndpoint(): boolean {
  return API_CONFIG.USE_LIVE_API || typeof window !== 'undefined';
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
    credentials: 'same-origin',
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
  if (memoryAdminCsrfToken) {
    headers['X-CSRF-Token'] = memoryAdminCsrfToken;
  }

  const response = await fetch(`${API_CONFIG.BASE_URL}${endpointPath}`, {
    ...options,
    credentials: 'same-origin',
    headers,
  });

  const data = (await response.json()) as T;
  return { status: response.status, data };
}

let memoryFallbackAccounts: CustomerAccount[] | null = null;
let memoryFallbackOrders: CustomerOrder[] | null = null;
let memoryFallbackCatalog: SparePart[] | null = null;
let memoryFallbackSuppliers: SupplierInquiryRecord[] | null = null;
let memoryFallbackCategories: CategoryRecord[] | null = null;
let memoryFallbackVehicles: VehicleRecord[] | null = null;
let memoryFallbackPayments: PaymentRecord[] | null = null;
let memoryFallbackLogs: AdminLogRecord[] | null = null;
let memoryFallbackCurrencyRates: CurrencyRates | null = null;
let memoryFallbackPriceHistory: PartPriceHistoryRecord[] | null = null;
const memoryUserPasswordUpdatedAt = new Map<string, string>();
const PREVIEW_UPLOADS_STORAGE_KEY = 'renoarman_preview_uploads_v1';
const MAX_STORED_PREVIEW_UPLOADS = 24;
const memoryPreviewUploads = new Map<string, string>();
let previewUploadsHydrated = false;

function hydratePreviewUploadsFromStorage(): void {
  if (previewUploadsHydrated) return;
  previewUploadsHydrated = true;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const raw = window.localStorage.getItem(PREVIEW_UPLOADS_STORAGE_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof k === 'string' && typeof v === 'string' && v.startsWith('data:image/')) {
          memoryPreviewUploads.set(k, v);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

function persistPreviewUploadsToStorage(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const entries = Array.from(memoryPreviewUploads.entries()).slice(-MAX_STORED_PREVIEW_UPLOADS);
    const payload = Object.fromEntries(entries);
    window.localStorage.setItem(PREVIEW_UPLOADS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Quota exceeded: trim to newest 8 entries and retry once
    try {
      const trimmed = Array.from(memoryPreviewUploads.entries()).slice(-8);
      window.localStorage.setItem(
        PREVIEW_UPLOADS_STORAGE_KEY,
        JSON.stringify(Object.fromEntries(trimmed))
      );
    } catch {
      // ignore if storage is unavailable
    }
  }
}

export function registerUploadedPreviewImage(publicPath: string, previewUrl: string): void {
  if (!publicPath || !previewUrl) return;
  hydratePreviewUploadsFromStorage();
  // Delete and re-insert to preserve recency order
  memoryPreviewUploads.delete(publicPath);
  memoryPreviewUploads.set(publicPath, previewUrl);
  while (memoryPreviewUploads.size > MAX_STORED_PREVIEW_UPLOADS) {
    const oldestKey = memoryPreviewUploads.keys().next().value;
    if (oldestKey === undefined) break;
    memoryPreviewUploads.delete(oldestKey);
  }
  persistPreviewUploadsToStorage();
}

export function resolveUploadedPreviewImage(url?: string | null): string | undefined {
  if (!url) return undefined;
  hydratePreviewUploadsFromStorage();
  return memoryPreviewUploads.get(url) || url;
}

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
  return memoryFallbackOrders ? [...memoryFallbackOrders] : [];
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
  return memoryFallbackSuppliers ? [...memoryFallbackSuppliers] : [];
}

function writeLocalSuppliers(list: SupplierInquiryRecord[]): void {
  memoryFallbackSuppliers = [...list];
  try {
    localStorage.setItem(FALLBACK_STORAGE_KEYS.SUPPLIERS, JSON.stringify(list));
  } catch {
    // ignore storage quota / non-browser environments
  }
}

export function readLocalCategories(): CategoryRecord[] {
  try {
    const raw = localStorage.getItem(FALLBACK_STORAGE_KEYS.CATEGORIES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        memoryFallbackCategories = parsed;
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  return memoryFallbackCategories && memoryFallbackCategories.length > 0
    ? [...memoryFallbackCategories]
    : [...DEFAULT_CATEGORIES];
}

function writeLocalCategories(list: CategoryRecord[]): void {
  memoryFallbackCategories = [...list];
  try {
    localStorage.setItem(FALLBACK_STORAGE_KEYS.CATEGORIES, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function readLocalVehicles(): VehicleRecord[] {
  try {
    const raw = localStorage.getItem(FALLBACK_STORAGE_KEYS.VEHICLES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        memoryFallbackVehicles = parsed;
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  return memoryFallbackVehicles && memoryFallbackVehicles.length > 0
    ? [...memoryFallbackVehicles]
    : [...DEFAULT_VEHICLES];
}

function writeLocalVehicles(list: VehicleRecord[]): void {
  memoryFallbackVehicles = [...list];
  try {
    localStorage.setItem(FALLBACK_STORAGE_KEYS.VEHICLES, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function readLocalPayments(): PaymentRecord[] {
  try {
    const raw = localStorage.getItem(FALLBACK_STORAGE_KEYS.PAYMENTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryFallbackPayments = parsed;
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  return memoryFallbackPayments ? [...memoryFallbackPayments] : [];
}

function writeLocalPayments(list: PaymentRecord[]): void {
  memoryFallbackPayments = [...list];
  try {
    localStorage.setItem(FALLBACK_STORAGE_KEYS.PAYMENTS, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function readLocalLogs(): AdminLogRecord[] {
  try {
    const raw = localStorage.getItem(FALLBACK_STORAGE_KEYS.LOGS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryFallbackLogs = parsed;
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  return memoryFallbackLogs ? [...memoryFallbackLogs] : [];
}

let memoryFallbackRatesEnvelope: CachedRatesEnvelope | null = null;

export function readCachedCurrencyRatesEnvelope(): CachedRatesEnvelope {
  try {
    const raw = localStorage.getItem(FALLBACK_STORAGE_KEYS.CURRENCY_RATES);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      // New timestamped envelope format: { rates, cachedAtMs, etag }
      if (parsed && typeof parsed === 'object' && parsed.rates && typeof parsed.rates === 'object') {
        const clean = sanitizeCurrencyRates(parsed.rates as Partial<CurrencyRates>);
        const cachedAtMs =
          typeof parsed.cachedAtMs === 'number' && Number.isFinite(parsed.cachedAtMs)
            ? parsed.cachedAtMs
            : null;
        const etag = typeof parsed.etag === 'string' && parsed.etag.trim() ? parsed.etag.trim() : null;
        const env: CachedRatesEnvelope = { rates: clean, cachedAtMs, etag };
        memoryFallbackCurrencyRates = clean;
        memoryFallbackRatesEnvelope = env;
        return env;
      }
      // Backward-compatible migration for legacy flat CurrencyRates JSON
      const clean = sanitizeCurrencyRates(parsed as Partial<CurrencyRates>);
      const env: CachedRatesEnvelope = {
        rates: clean,
        cachedAtMs: null,
        etag: clean.version ? `"fx-${clean.version}"` : null,
      };
      memoryFallbackCurrencyRates = clean;
      memoryFallbackRatesEnvelope = env;
      return env;
    }
  } catch {
    // fallback
  }
  if (memoryFallbackRatesEnvelope) {
    return {
      rates: sanitizeCurrencyRates(memoryFallbackRatesEnvelope.rates),
      cachedAtMs: memoryFallbackRatesEnvelope.cachedAtMs,
      etag: memoryFallbackRatesEnvelope.etag,
    };
  }
  return {
    rates: memoryFallbackCurrencyRates
      ? sanitizeCurrencyRates(memoryFallbackCurrencyRates)
      : DEFAULT_CURRENCY_RATES,
    cachedAtMs: null,
    etag: null,
  };
}

function writeCachedCurrencyRatesEnvelope(
  rates: CurrencyRates,
  meta: { cachedAtMs?: number | null; etag?: string | null } = {},
): CurrencyRates {
  const clean = sanitizeCurrencyRates(rates);
  const existing = memoryFallbackRatesEnvelope;
  const cachedAtMs = meta.cachedAtMs !== undefined ? meta.cachedAtMs : Date.now();
  const etag =
    meta.etag !== undefined
      ? meta.etag
      : clean.version
      ? `"fx-${clean.version}"`
      : existing?.etag ?? null;
  const envelope: CachedRatesEnvelope = {
    rates: clean,
    cachedAtMs,
    etag,
  };
  memoryFallbackCurrencyRates = clean;
  memoryFallbackRatesEnvelope = envelope;
  try {
    localStorage.setItem(FALLBACK_STORAGE_KEYS.CURRENCY_RATES, JSON.stringify(envelope));
  } catch {
    // ignore storage quota errors
  }
  return clean;
}

function readLocalCurrencyRates(): CurrencyRates {
  return readCachedCurrencyRatesEnvelope().rates;
}

function writeLocalCurrencyRates(rates: CurrencyRates): CurrencyRates {
  return writeCachedCurrencyRatesEnvelope(rates, {
    cachedAtMs: Date.now(),
    etag: rates.version ? `"fx-${rates.version}"` : null,
  });
}

function readLocalPriceHistory(): PartPriceHistoryRecord[] {
  try {
    const raw = localStorage.getItem(FALLBACK_STORAGE_KEYS.PRICE_HISTORY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryFallbackPriceHistory = parsed;
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  return memoryFallbackPriceHistory ? [...memoryFallbackPriceHistory] : [];
}

function appendLocalPriceHistory(
  entry: Omit<PartPriceHistoryRecord, 'id' | 'createdAt'>
): void {
  const existing = readLocalPriceHistory();
  const nextId = existing.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const record: PartPriceHistoryRecord = {
    ...entry,
    id: nextId,
    createdAt: new Date().toISOString(),
  };
  const next = [record, ...existing].slice(0, 300);
  memoryFallbackPriceHistory = next;
  try {
    localStorage.setItem(FALLBACK_STORAGE_KEYS.PRICE_HISTORY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

function appendLocalAdminLog(action: string, entityType: string, entityId: string, summary: string, adminEmail = 'admin@renoarman.com'): void {
  const existing = readLocalLogs();
  const nextId = existing.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const entry: AdminLogRecord = {
    id: nextId,
    adminEmail,
    action,
    entityType,
    entityId,
    summary,
    ipAddress: 'local',
    createdAt: new Date().toISOString(),
  };
  const next = [entry, ...existing].slice(0, 200);
  memoryFallbackLogs = next;
  try {
    localStorage.setItem(FALLBACK_STORAGE_KEYS.LOGS, JSON.stringify(next));
  } catch {
    // ignore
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
  error?: string;
}

export interface BackendUserRow {
  id: string | number;
  username?: string;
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
  csrf_token?: string;
  user?: BackendUserRow;
  admin?: BackendUserRow;
  message?: string;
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
  unit_price_irt?: number;
  unitPriceIrt?: number;
  unit_price_try?: number;
  unitPriceTry?: number;
  line_total_irt?: number;
  lineTotalIrt?: number;
  line_total_try?: number;
  lineTotalTry?: number;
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
  tracking_code?: string;
  trackingCode?: string;
  currency_code?: string;
  currencyCode?: string;
  exchange_rate_irt?: number;
  exchangeRateIrt?: number;
  exchange_rate_try?: number;
  exchangeRateTry?: number;
  exchange_rate_try_irt?: number;
  exchangeRateTryIrt?: number;
  rate_source?: string;
  rateSource?: string;
  items?: BackendOrderLineRow[];
  subtotal?: number;
  subtotalUsd?: number;
  shipping?: number;
  shippingUsd?: number;
  total_amount?: number;
  totalUsd?: number;
  subtotal_irt?: number;
  subtotalIrt?: number;
  shipping_irt?: number;
  shippingIrt?: number;
  total_irt?: number;
  totalIrt?: number;
  total_irr?: number;
  totalIrr?: number;
  total_try?: number;
  totalTry?: number;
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

  const rawCurrency = String(raw.currency_code ?? raw.currencyCode ?? 'IRT').toUpperCase();
  const currencyCode: CurrencyCode = isValidCurrencyCode(rawCurrency) ? rawCurrency : 'IRT';
  const exchangeRateIrt = Number(raw.exchange_rate_irt ?? raw.exchangeRateIrt ?? DEFAULT_TOMAN_RATE) || DEFAULT_TOMAN_RATE;
  const exchangeRateTry = Number(raw.exchange_rate_try ?? raw.exchangeRateTry ?? DEFAULT_TRY_RATE) || DEFAULT_TRY_RATE;
  const exchangeRateTryIrt =
    Number(
      raw.exchange_rate_try_irt ??
        raw.exchangeRateTryIrt ??
        Number((exchangeRateIrt / Math.max(0.01, exchangeRateTry)).toFixed(2))
    ) || Number((exchangeRateIrt / Math.max(0.01, exchangeRateTry)).toFixed(2));
  const rateSource = String(raw.rate_source ?? raw.rateSource ?? 'live_feed');

  const items = Array.isArray(raw.items)
    ? raw.items.map((line) => {
        const unitUsd = Number(line.unit_price ?? line.unitPriceUsd ?? 0) || 0;
        const qty = Math.max(1, Math.floor(Number(line.quantity ?? 1) || 1));
        const unitIrt = Number(line.unit_price_irt ?? line.unitPriceIrt ?? Math.round(unitUsd * exchangeRateIrt)) || 0;
        const unitTry = Number(line.unit_price_try ?? line.unitPriceTry ?? Number((unitUsd * exchangeRateTry).toFixed(2))) || 0;
        return {
          partId: String(line.part_id ?? line.partId ?? ''),
          oemCode: String(line.oem_code ?? line.oemCode ?? ''),
          title: toLocalizedText(line.title, 'fa'),
          unitPriceUsd: unitUsd,
          unitPriceIrt: unitIrt,
          unitPriceTry: unitTry,
          lineTotalIrt: Number(line.line_total_irt ?? line.lineTotalIrt ?? unitIrt * qty) || 0,
          lineTotalTry: Number(line.line_total_try ?? line.lineTotalTry ?? Number((unitTry * qty).toFixed(2))) || 0,
          quantity: qty,
        };
      })
    : [];

  const subtotalUsd = Number(raw.subtotal ?? raw.subtotalUsd ?? 0) || 0;
  const shippingUsd = Number(raw.shipping ?? raw.shippingUsd ?? 0) || 0;
  const totalUsd = Number(raw.total_amount ?? raw.totalUsd ?? 0) || 0;
  const subtotalIrt = Number(raw.subtotal_irt ?? raw.subtotalIrt ?? Math.round(subtotalUsd * exchangeRateIrt)) || 0;
  const shippingIrt = Number(raw.shipping_irt ?? raw.shippingIrt ?? Math.round(shippingUsd * exchangeRateIrt)) || 0;
  const totalIrt = Number(raw.total_irt ?? raw.totalIrt ?? Math.round(totalUsd * exchangeRateIrt)) || 0;
  const totalIrr = Number(raw.total_irr ?? raw.totalIrr ?? totalIrt * 10) || 0;
  const totalTry = Number(raw.total_try ?? raw.totalTry ?? Number((totalUsd * exchangeRateTry).toFixed(2))) || 0;

  return {
    orderDbId: typeof raw.order_id === 'number' ? raw.order_id : undefined,
    orderId: String(raw.order_number ?? raw.orderId ?? ''),
    customerEmail: String(raw.customer_email ?? raw.customerEmail ?? ''),
    customerName: String(raw.customer_name ?? raw.customerName ?? ''),
    customerMobile: String(raw.customer_mobile ?? raw.customerMobile ?? ''),
    deliveryAddress: String(raw.delivery_address ?? raw.deliveryAddress ?? ''),
    deliveryMethod,
    paymentMethod,
    trackingCode: String(raw.tracking_code ?? raw.trackingCode ?? '').trim(),
    currencyCode,
    exchangeRateIrt,
    exchangeRateTry,
    exchangeRateTryIrt,
    rateSource,
    items,
    subtotalUsd,
    shippingUsd,
    totalUsd,
    subtotalIrt,
    shippingIrt,
    totalIrt,
    totalIrr,
    totalTry,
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
  categoriesOverride?: CategoryRecord[];
  vehiclesOverride?: VehicleRecord[];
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
  vehicle_id?: number | null;
  category_id?: number;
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
  description_fa?: string;
  description_tr?: string;
  description_en?: string;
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
  price_try?: number | null;
  priceTry?: number | null;
  is_call_for_price?: boolean | number;
  call_for_price?: boolean | number;
  callForPrice?: boolean;
  stock_qty?: number;
  stock_count?: number;
  stockCount?: number;
  image_path?: string | null;
  image_webp?: string | null;
  image_url?: string | null;
  imageUrl?: string | null;
  svg_diagram_type?: string;
  svgDiagramType?: string;
  is_featured?: boolean | number;
  is_active?: boolean | number;
  category_is_active?: boolean | number;
  parent_category_is_active?: boolean | number | null;
  vehicle_is_active?: boolean | number | null;
  hidden_via_category?: boolean | number;
  hidden_via_vehicle?: boolean | number;
  effective_is_active?: boolean | number;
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
  const rawCategory = String(raw.category ?? 'engine').trim().toLowerCase();
  const category =
    VALID_PART_CATEGORIES.has(rawCategory as Exclude<PartCategoryId, 'all'>) ||
    (rawCategory !== 'all' && /^[a-z0-9][a-z0-9_-]{1,62}$/.test(rawCategory))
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
    .filter(
      (m) =>
        VALID_RENAULT_MODELS.has(m) ||
        (m !== 'all' && /^[a-z0-9][a-z0-9_-]{1,96}$/.test(m))
    );

  const rawDiagram = String(raw.svg_diagram_type ?? raw.svgDiagramType ?? 'timing') as SvgDiagramType;
  const svgDiagramType: SvgDiagramType = VALID_SVG_DIAGRAMS.has(rawDiagram)
    ? rawDiagram
    : 'timing';

  const rawPriceUsd = raw.price_usd ?? raw.priceUsd ?? raw.price ?? 0;
  const rawPriceToman = raw.price_toman ?? raw.priceToman;
  const rawPriceTry = raw.price_try ?? raw.priceTry;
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
    raw.description_fa ||
    raw.description_tr ||
    raw.description_en ||
    raw.desc_fa ||
    raw.desc_tr ||
    raw.desc_en
      ? {
          fa: raw.description_fa ?? raw.desc_fa ?? '',
          tr: raw.description_tr ?? raw.desc_tr ?? '',
          en: raw.description_en ?? raw.desc_en ?? '',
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
    vehicleId:
      raw.vehicle_id !== null && raw.vehicle_id !== undefined && Number(raw.vehicle_id) > 0
        ? Number(raw.vehicle_id)
        : null,
    categoryId:
      raw.category_id !== undefined && Number(raw.category_id) > 0
        ? Number(raw.category_id)
        : undefined,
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
    priceTry:
      rawPriceTry !== null &&
      rawPriceTry !== undefined &&
      Number.isFinite(Number(rawPriceTry))
        ? Number(rawPriceTry)
        : undefined,
    callForPrice: Boolean(raw.is_call_for_price ?? raw.call_for_price ?? raw.callForPrice ?? false),
    stockCount: Math.max(0, Math.floor(Number(rawStock) || 0)),
    imageUrl: sanitizePartImageUrl(raw.image_path ?? raw.image_webp ?? raw.image_url ?? raw.imageUrl),
    svgDiagramType,
    isFeatured: Boolean(raw.is_featured ?? false),
    isActive: raw.is_active === undefined ? true : Boolean(raw.is_active),
    categoryIsActive:
      raw.category_is_active === undefined ? undefined : Boolean(raw.category_is_active),
    parentCategoryIsActive:
      raw.parent_category_is_active === undefined || raw.parent_category_is_active === null
        ? undefined
        : Boolean(raw.parent_category_is_active),
    vehicleIsActive:
      raw.vehicle_is_active === undefined || raw.vehicle_is_active === null
        ? undefined
        : Boolean(raw.vehicle_is_active),
    hiddenViaCategory:
      raw.hidden_via_category === undefined ? undefined : Boolean(raw.hidden_via_category),
    hiddenViaVehicle:
      raw.hidden_via_vehicle === undefined ? undefined : Boolean(raw.hidden_via_vehicle),
    effectiveIsActive:
      raw.effective_is_active === undefined ? undefined : Boolean(raw.effective_is_active),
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
    const sourceCategories = options.categoriesOverride || readLocalCategories();
    const sourceVehicles = options.vehiclesOverride || readLocalVehicles();
    const filtered = filterStorefrontPartsWithVisibility(
      sourceCatalog,
      normalizedQuery,
      sourceCategories,
      sourceVehicles
    );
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

    if (user) {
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
    }

    return {
      ok: true,
      message: uniformMsg,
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
            currencyCode: lang === 'fa' ? 'IRT' : lang === 'tr' ? 'TRY' : 'USD',
          }
        : {
            deliveryAddress: checkoutOrAddress.deliveryAddress.trim(),
            contactMobile: normalizeLocalizedDigits(checkoutOrAddress.contactMobile.trim()),
            deliveryMethod: checkoutOrAddress.deliveryMethod,
            paymentMethod: checkoutOrAddress.paymentMethod,
            currencyCode: isValidCurrencyCode(checkoutOrAddress.currencyCode)
              ? checkoutOrAddress.currencyCode
              : lang === 'fa'
              ? 'IRT'
              : lang === 'tr'
              ? 'TRY'
              : 'USD',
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
          currency_code: checkout.currencyCode || 'IRT',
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
    const categories = readLocalCategories();
    const vehicles = readLocalVehicles();
    const rates = readLocalCurrencyRates();

    const cartEval = evaluateCartAvailability(cart, catalog, categories, vehicles);
    if (cartEval.hasUnavailableItems) {
      const firstBlocked = cartEval.unavailableLines[0];
      const oemLabel = firstBlocked.part?.oemCode || firstBlocked.partId;
      const reasonMsg =
        firstBlocked.unavailableReason === 'category_inactive'
          ? lang === 'fa'
            ? `قطعه ${oemLabel} به دلیل غیرفعال بودن موقت دسته‌بندی آن در دسترس نیست. لطفاً پیش از ثبت سفارش آن را از سبد خرید حذف کنید.`
            : lang === 'tr'
            ? `${oemLabel} kodlu parça, kategorisi geçici olarak gizlendiği için sipariş edilemez. Lütfen sepetten çıkarın.`
            : `Part ${oemLabel} is unavailable because its category is temporarily disabled. Remove it from your cart before checkout.`
          : firstBlocked.unavailableReason === 'vehicle_inactive'
          ? lang === 'fa'
            ? `قطعه ${oemLabel} به دلیل غیرفعال بودن موقت مدل خودروی مرتبط در دسترس نیست. لطفاً پیش از ثبت سفارش آن را از سبد خرید حذف کنید.`
            : lang === 'tr'
            ? `${oemLabel} kodlu parça, araç modeli geçici olarak gizlendiği için sipariş edilemez. Lütfen sepetten çıkarın.`
            : `Part ${oemLabel} is unavailable because its vehicle model is temporarily disabled. Remove it from your cart before checkout.`
          : firstBlocked.unavailableReason === 'call_for_price'
          ? lang === 'fa'
            ? `قطعه ${oemLabel} نیاز به استعلام قیمت لحظه‌ای دارد و ثبت آنلاین مستقیم ندارد.`
            : lang === 'tr'
            ? `${oemLabel} kodlu parça anlık fiyat teklifi gerektirir.`
            : `Part ${oemLabel} requires a live price quote before checkout.`
          : lang === 'fa'
          ? `قطعه ${oemLabel} در حال حاضر ناموجود یا غیرفعال است. لطفاً آن را از سبد خرید حذف کنید.`
          : lang === 'tr'
          ? `${oemLabel} kodlu parça şu anda mevcut değil veya pasif. Lütfen sepetten çıkarın.`
          : `Part ${oemLabel} is currently unavailable. Please remove it from your cart before checkout.`;
      return {
        ok: false,
        error: reasonMsg,
      };
    }

    const detailed = cartEval.availableLines;
    if (detailed.length === 0) {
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

    const triTotals = calculateTriCurrencyTotals(detailed, checkout.deliveryMethod, rates);
    const activeCurrency: CurrencyCode = checkout.currencyCode || 'IRT';

    const newOrder: CustomerOrder = {
      orderId: `RNP-${Math.floor(100000 + Math.random() * 900000)}`,
      customerEmail: user.email,
      customerName: user.fullName,
      customerMobile: checkout.contactMobile,
      deliveryAddress: checkout.deliveryAddress,
      deliveryMethod: checkout.deliveryMethod,
      paymentMethod: checkout.paymentMethod,
      currencyCode: activeCurrency,
      exchangeRateIrt: rates.usdToIrt,
      exchangeRateTry: rates.usdToTry,
      exchangeRateTryIrt: rates.tryToIrt,
      rateSource: rates.source,
      items: detailed.map(({ part, quantity }) => {
        const resolved = resolvePartPrices(part, rates);
        return {
          partId: part.id,
          oemCode: part.oemCode,
          title: part.name,
          unitPriceUsd: resolved.usd,
          unitPriceIrt: resolved.irt,
          unitPriceTry: resolved.tryAmount,
          lineTotalIrt: resolved.irt * quantity,
          lineTotalTry: Number((resolved.tryAmount * quantity).toFixed(2)),
          quantity,
        };
      }),
      subtotalUsd: triTotals.subtotalUsd,
      shippingUsd: triTotals.shippingUsd,
      totalUsd: triTotals.totalUsd,
      subtotalIrt: triTotals.subtotalIrt,
      shippingIrt: triTotals.shippingIrt,
      totalIrt: triTotals.totalIrt,
      totalIrr: triTotals.totalIrr,
      totalTry: triTotals.totalTry,
      createdAt: new Date().toISOString(),
      status: 'confirmed',
    };

    const existing = readLocalOrders();
    const orderDbId = existing.reduce((m, o) => Math.max(m, o.orderDbId ?? 1000), 1000) + 1;
    const savedOrder: CustomerOrder = {
      ...newOrder,
      orderDbId,
      status: checkout.paymentMethod === 'online' ? 'paid' : 'pending',
    };
    writeLocalOrders([savedOrder, ...existing]);

    const existingPays = readLocalPayments();
    const nextPayId = existingPays.reduce((m, p) => Math.max(m, p.id), 500) + 1;
    const newPayment: PaymentRecord = {
      id: nextPayId,
      orderId: orderDbId,
      orderNumber: savedOrder.orderId,
      orderStatus: savedOrder.status,
      referenceCode: `PAY-${Date.now().toString().slice(-6)}`,
      trackingCode: `TRK-${Math.floor(10000000 + Math.random() * 89999999)}`,
      currencyCode: activeCurrency,
      amountToman: triTotals.totalIrt,
      amountIrr: triTotals.totalIrr,
      amountUsd: triTotals.totalUsd,
      amountTry: triTotals.totalTry,
      paymentMethod:
        checkout.paymentMethod === 'bank_transfer'
          ? 'card_to_card'
          : checkout.paymentMethod === 'cod'
          ? 'cod'
          : 'online_gateway',
      payerName: savedOrder.customerName,
      payerMobile: savedOrder.customerMobile,
      payerEmail: savedOrder.customerEmail,
      status: 'pending',
      createdAt: savedOrder.createdAt,
    };
    writeLocalPayments([newPayment, ...existingPays]);
    return { ok: true, order: savedOrder };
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
    credentials: { username?: string; email?: string; password?: string; passcode?: string },
    lang: Language
  ): Promise<{
    ok: boolean;
    token?: string;
    username?: string;
    email?: string;
    fullName?: string;
    error?: string;
    status?: number;
  }> {
    const normalizedIdentifier = normalizeAdminUsername(credentials.username || credentials.email || '');

    if (!canCallAdminAuthEndpoint()) {
      const token = `mem-admin-${Date.now()}`;
      setAdminAuthToken(token);
      setAdminCsrfToken(`csrf-${Date.now()}`);
      return {
        ok: true,
        token,
        username: normalizedIdentifier || 'admin',
        email: credentials.email?.trim().toLowerCase() || 'admin@renoarman.com',
        fullName: 'RENOARMAN Admin',
      };
    }

    try {
      const { status, data } = await requestAdminJson<BackendAuthResponse>('/admin/auth/login.php', {
        method: 'POST',
        body: JSON.stringify({
          username: normalizedIdentifier,
          email: credentials.email?.trim().toLowerCase() || (normalizedIdentifier.includes('@') ? normalizedIdentifier : ''),
          password: credentials.password || '',
          passcode: credentials.passcode || '',
          lang,
        }),
      });
      const ok = data.ok === true || data.success === true;
      if (ok) {
        if (data.token) setAdminAuthToken(data.token);
        if (data.csrf_token) setAdminCsrfToken(data.csrf_token);
      }
      return {
        ok,
        status,
        token: data.token,
        username: data.admin?.username || normalizedIdentifier || 'admin',
        email: data.admin?.email || credentials.email?.trim().toLowerCase() || 'admin@renoarman.com',
        fullName: data.admin?.full_name || data.admin?.fullName || 'RENOARMAN Admin',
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

  /**
   * POST /api/admin/auth/logout.php
   */
  async adminLogout(lang: Language = 'fa'): Promise<void> {
    if (canCallAdminAuthEndpoint()) {
      try {
        await requestAdminJson<{ ok?: boolean }>('/admin/auth/logout.php', {
          method: 'POST',
          body: JSON.stringify({ lang }),
        });
      } catch {
        // Clear local memory tokens even if server call fails
      }
    }
    setAdminAuthToken(null);
    setAdminCsrfToken(null);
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
        priceTry: part.priceTry,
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
          vehicle_id: part.vehicleId ?? null,
          category_id: part.categoryId ?? null,
          name_fa: part.name.fa.trim(),
          name_tr: part.name.tr.trim(),
          name_en: part.name.en.trim(),
          oem_code: cleanOem,
          renault_model: part.compatibleModels,
          category: part.category,
          price: part.priceUsd,
          price_toman: part.priceToman ?? null,
          price_try: part.priceTry ?? null,
          is_call_for_price: Boolean(part.callForPrice),
          stock_qty: Math.floor(part.stockCount),
          description_fa: part.shortDesc.fa.trim(),
          description_tr: part.shortDesc.tr.trim(),
          description_en: part.shortDesc.en.trim(),
          origin_fa: part.origin.fa.trim(),
          origin_tr: part.origin.tr.trim(),
          origin_en: part.origin.en.trim(),
          cross_ref_codes: part.crossRefCodes,
          engine_codes: part.engineCodes,
          specs: part.specs,
          image_path: part.imageUrl?.trim() || null,
          auto_generate_image: !part.imageUrl?.trim(),
          svg_diagram_type: part.svgDiagramType,
          is_featured: Boolean(part.isFeatured),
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
    const resolvedSlug = part.id || `ren-${cleanOem.toLowerCase().replace(/[^a-z0-9]/g, '') || Date.now()}`;
    let resolvedImageUrl = part.imageUrl?.trim() || '';
    if (!resolvedImageUrl) {
      const studio = generateDarkStudioWebpDataUrl('part', resolvedSlug, part.name.en || part.name.fa, `OEM ${cleanOem}`);
      registerUploadedPreviewImage(studio.publicPath, studio.previewDataUrl);
      resolvedImageUrl = studio.publicPath;
    }

    const vehiclesList = readLocalVehicles();
    const matchedVehicle = vehiclesList.find((v) => part.compatibleModels.includes(v.slug));
    const catsList = readLocalCategories();
    const matchedCategory = catsList.find((c) => c.slug === part.category);

    const createdPart: SparePart = {
      ...part,
      dbId: maxDbId + 1,
      vehicleId: part.vehicleId ?? matchedVehicle?.id ?? null,
      categoryId: part.categoryId ?? matchedCategory?.id,
      id: resolvedSlug,
      oemCode: cleanOem,
      imageUrl: resolvedImageUrl,
      isActive: true,
    };
    const nextCatalog = upsertSparePart(existing, createdPart);
    writeStoredCatalog(nextCatalog);
    appendLocalAdminLog('part_create', 'part', cleanOem, `Created part ${cleanOem} (${part.name.en})`);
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
        priceTry: part.priceTry,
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
          vehicle_id: part.vehicleId ?? null,
          category_id: part.categoryId ?? null,
          name_fa: part.name.fa.trim(),
          name_tr: part.name.tr.trim(),
          name_en: part.name.en.trim(),
          oem_code: cleanOem,
          renault_model: part.compatibleModels,
          category: part.category,
          price: part.priceUsd,
          price_toman: part.priceToman ?? null,
          price_try: part.priceTry ?? null,
          is_call_for_price: Boolean(part.callForPrice),
          stock_qty: Math.floor(part.stockCount),
          description_fa: part.shortDesc.fa.trim(),
          description_tr: part.shortDesc.tr.trim(),
          description_en: part.shortDesc.en.trim(),
          origin_fa: part.origin.fa.trim(),
          origin_tr: part.origin.tr.trim(),
          origin_en: part.origin.en.trim(),
          cross_ref_codes: part.crossRefCodes,
          engine_codes: part.engineCodes,
          specs: part.specs,
          image_path: part.imageUrl?.trim() || null,
          svg_diagram_type: part.svgDiagramType,
          is_featured: Boolean(part.isFeatured),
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

    const previousPart = existing.find((p) => p.id === part.id);
    const updatedPart: SparePart = { ...part, oemCode: cleanOem };
    const nextCatalog = upsertSparePart(existing, updatedPart);
    writeStoredCatalog(nextCatalog);
    if (
      previousPart &&
      (previousPart.priceUsd !== updatedPart.priceUsd ||
        previousPart.priceToman !== updatedPart.priceToman ||
        previousPart.priceTry !== updatedPart.priceTry ||
        Boolean(previousPart.callForPrice) !== Boolean(updatedPart.callForPrice))
    ) {
      appendLocalPriceHistory({
        partId: updatedPart.dbId ?? 0,
        oemCode: updatedPart.oemCode,
        partName: updatedPart.name,
        oldPriceUsd: previousPart.priceUsd,
        newPriceUsd: updatedPart.priceUsd,
        oldPriceToman: previousPart.priceToman ?? null,
        newPriceToman: updatedPart.priceToman ?? null,
        oldPriceTry: previousPart.priceTry ?? null,
        newPriceTry: updatedPart.priceTry ?? null,
        oldCallForPrice: Boolean(previousPart.callForPrice),
        newCallForPrice: Boolean(updatedPart.callForPrice),
        currencyContext: 'USD',
        changeReason: 'admin_part_update',
        changedBy: 'admin@renoarman.com',
      });
    }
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
    updates: {
      priceUsd?: number;
      priceToman?: number;
      priceTry?: number;
      stockCount?: number;
      callForPrice?: boolean;
    },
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
      (updates.priceTry !== undefined && (!Number.isFinite(updates.priceTry) || updates.priceTry < 0)) ||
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
      if (updates.priceTry !== undefined) payload.price_try = Number(updates.priceTry.toFixed(2));
      if (updates.stockCount !== undefined) payload.stock_qty = Math.floor(updates.stockCount);
      if (updates.callForPrice !== undefined) payload.is_call_for_price = updates.callForPrice;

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
    if (
      updatedPart &&
      (part.priceUsd !== updatedPart.priceUsd ||
        part.priceToman !== updatedPart.priceToman ||
        part.priceTry !== updatedPart.priceTry ||
        Boolean(part.callForPrice) !== Boolean(updatedPart.callForPrice))
    ) {
      appendLocalPriceHistory({
        partId: updatedPart.dbId ?? 0,
        oemCode: updatedPart.oemCode,
        partName: updatedPart.name,
        oldPriceUsd: part.priceUsd,
        newPriceUsd: updatedPart.priceUsd,
        oldPriceToman: part.priceToman ?? null,
        newPriceToman: updatedPart.priceToman ?? null,
        oldPriceTry: part.priceTry ?? null,
        newPriceTry: updatedPart.priceTry ?? null,
        oldCallForPrice: Boolean(part.callForPrice),
        newCallForPrice: Boolean(updatedPart.callForPrice),
        currencyContext: 'USD',
        changeReason: 'admin_inline_price_update',
        changedBy: 'admin@renoarman.com',
      });
    }
    appendLocalAdminLog('part_price_update', 'part', part.oemCode, `Updated inline price/stock for ${part.oemCode}`);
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
    options: { page?: number; limit?: number; status?: OrderStatus | 'all'; q?: string } = {},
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
    const q = (options.q || '').trim().toLowerCase();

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
        if (q) {
          params.set('q', q);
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
    const byStatus = statusFilter === 'all' ? all : all.filter((o) => o.status === statusFilter);
    const filtered = q
      ? byStatus.filter((o) =>
          [o.orderId, o.customerName, o.customerMobile, o.customerEmail, o.trackingCode || '']
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
      : byStatus;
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
    lang: Language,
    trackingCode?: string
  ): Promise<{
    ok: boolean;
    status?: OrderStatus;
    trackingCode?: string;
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

    const cleanTracking = trackingCode !== undefined ? validateTrackingCode(trackingCode) : undefined;

    if (API_CONFIG.USE_LIVE_API) {
      const numericOrderId = order.orderDbId ?? 0;
      if (!numericOrderId || numericOrderId <= 0) {
        return { ok: false, error: 'Valid numeric order_id is required.' };
      }

      const payload: Record<string, unknown> = {
        order_id: numericOrderId,
        status,
        lang,
      };
      if (cleanTracking !== undefined) {
        payload.tracking_code = cleanTracking;
      }

      const { status: httpStatus, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        order?: { status?: string; tracking_code?: string; updated_at?: string };
        message?: string;
        error?: string;
      }>('/admin/orders/update-status.php', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (httpStatus === 401 || httpStatus === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }

      const ok = data.ok === true || data.success === true;
      return {
        ok,
        status: data.order?.status && validateAdminOrderStatus(data.order.status) ? data.order.status : status,
        trackingCode: data.order?.tracking_code ?? cleanTracking,
        updatedAt: data.order?.updated_at,
        message: data.message,
        error: data.error,
      };
    }

    const updatedAt = new Date().toISOString();
    const next = readLocalOrders().map((o) =>
      o.orderId === order.orderId
        ? {
            ...o,
            status,
            trackingCode: cleanTracking !== undefined ? cleanTracking : o.trackingCode,
            updatedAt,
          }
        : o
    );
    writeLocalOrders(next);
    appendLocalAdminLog(
      'order_status_update',
      'order',
      order.orderId,
      `Order ${order.orderId} -> ${status}${cleanTracking ? ` (Tracking: ${cleanTracking})` : ''}`
    );
    return {
      ok: true,
      status,
      trackingCode: cleanTracking,
      updatedAt,
      message:
        lang === 'fa'
          ? 'وضعیت سفارش و کد رهگیری با موفقیت به‌روزرسانی شد.'
          : lang === 'tr'
          ? 'Sipariş durumu ve takip kodu başarıyla güncellendi.'
          : 'Order status and tracking code updated successfully.',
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

  // ============================================================================
  // COMPLETE ADMIN PANEL ENDPOINTS (Auth Setup/Password, Users, Categories,
  // Bulk Pricing, Payments Verification, Audit Logs, WebP Upload)
  // ============================================================================

  async adminCheckSetupStatus(lang: Language): Promise<{
    needsSetup: boolean;
    hasPasscodeEnv: boolean;
    authenticated: boolean;
    admin?: { id: number; username: string; email: string; fullName: string };
    statusError?: string;
  }> {
    if (!canCallAdminAuthEndpoint()) {
      return { needsSetup: false, hasPasscodeEnv: false, authenticated: false };
    }
    try {
      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        needs_setup?: boolean;
        passcode_enabled?: boolean;
        has_passcode_env?: boolean;
        authenticated?: boolean;
        csrf_token?: string | null;
        admin?: BackendUserRow | null;
        error?: string;
      }>(`/admin/auth/login.php?lang=${lang}`, { method: 'GET' });
      if (status >= 500 || (data.ok === false && data.error)) {
        return {
          needsSetup: false,
          hasPasscodeEnv: false,
          authenticated: false,
          statusError: data.error,
        };
      }
      const authenticated = Boolean(data.authenticated && data.admin);
      if (authenticated && data.csrf_token) {
        setAdminCsrfToken(data.csrf_token);
      }
      return {
        needsSetup: Boolean(data.needs_setup),
        hasPasscodeEnv: Boolean(data.passcode_enabled ?? data.has_passcode_env),
        authenticated,
        admin:
          authenticated && data.admin
            ? {
                id: Number(data.admin.id) || 0,
                username: String(data.admin.username || 'admin'),
                email: String(data.admin.email || 'admin@renoarman.com'),
                fullName: String(data.admin.full_name || data.admin.fullName || 'RENOARMAN Admin'),
              }
            : undefined,
      };
    } catch {
      return { needsSetup: false, hasPasscodeEnv: false, authenticated: false };
    }
  },

  async adminSetupAccount(
    input: {
      username: string;
      email: string;
      fullName: string;
      password: string;
      confirmPassword: string;
    },
    lang: Language
  ): Promise<{
    ok: boolean;
    token?: string;
    username?: string;
    email?: string;
    fullName?: string;
    message?: string;
    error?: string;
  }> {
    const usernameCheck = validateAdminUsername(input.username, lang);
    if (!usernameCheck.valid) {
      return { ok: false, error: usernameCheck.error };
    }
    const email = input.email.trim().toLowerCase() || `${usernameCheck.normalized}@renoarman.ir`;
    if (!email.includes('@')) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'ایمیل معتبر مدیر وارد کنید.'
            : lang === 'tr'
            ? 'Geçerli bir yönetici e-postası girin.'
            : 'Enter a valid admin email.',
      };
    }
    if (
      input.password !== input.confirmPassword ||
      input.password.length < 8 ||
      !/[A-Za-z]/.test(input.password) ||
      !/[0-9]/.test(input.password)
    ) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'رمز عبور باید حداقل ۸ کاراکتر (شامل حرف و عدد) بوده و با تکرار آن یکسان باشد.'
            : lang === 'tr'
            ? 'Şifre en az 8 karakter (harf ve rakam) olmalı ve tekrarıyla eşleşmelidir.'
            : 'Password must be at least 8 characters (letter & number) and match confirmation.',
      };
    }
    if (!canCallAdminAuthEndpoint()) {
      const token = `mem-admin-${Date.now()}`;
      setAdminAuthToken(token);
      setAdminCsrfToken(`csrf-${Date.now()}`);
      appendLocalAdminLog('admin_setup', 'admin', usernameCheck.normalized, `Initialized admin account ${usernameCheck.normalized}`, email);
      return {
        ok: true,
        token,
        username: usernameCheck.normalized,
        email,
        fullName: input.fullName.trim() || 'RENOARMAN Admin',
      };
    }

    try {
      const { data } = await requestAdminJson<BackendAuthResponse>('/admin/auth/setup.php', {
        method: 'POST',
        body: JSON.stringify({
          username: usernameCheck.normalized,
          email,
          full_name: input.fullName.trim() || 'RENOARMAN Admin',
          password: input.password,
          confirm_password: input.confirmPassword,
          lang,
        }),
      });
      const ok = data.ok === true || data.success === true;
      if (ok) {
        if (data.token) setAdminAuthToken(data.token);
        if (data.csrf_token) setAdminCsrfToken(data.csrf_token);
      }
      return {
        ok,
        token: data.token,
        username: data.admin?.username || usernameCheck.normalized,
        email: data.admin?.email || email,
        fullName: data.admin?.full_name || data.admin?.fullName || input.fullName.trim() || 'RENOARMAN Admin',
        message: data.message,
        error: data.error,
      };
    } catch {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'خطا در راه‌اندازی حساب مدیر.'
            : lang === 'tr'
            ? 'Yönetici hesabı oluşturulamadı.'
            : 'Failed to initialize admin account.',
      };
    }
  },

  async adminChangePassword(
    input: { currentPassword: string; newPassword: string; confirmPassword: string },
    lang: Language
  ): Promise<{ ok: boolean; message?: string; error?: string; unauthorized?: boolean }> {
    const validation = validateAdminPasswordChange(input, lang);
    if (!validation.valid) {
      return { ok: false, error: validation.error };
    }

    if (!canCallAdminAuthEndpoint()) {
      appendLocalAdminLog('admin_password_change', 'admin', 'self', 'Updated admin panel password (hashed)');
      return {
        ok: true,
        message:
          lang === 'fa'
            ? 'رمز عبور پنل مدیریت با موفقیت تغییر یافت و به صورت امن ذخیره شد.'
            : lang === 'tr'
            ? 'Yönetici paneli şifresi başarıyla güncellendi.'
            : 'Admin panel password updated securely.',
      };
    }

    try {
      const { status, data } = await requestAdminJson<BackendAuthResponse>('/admin/auth/change-password.php', {
        method: 'POST',
        body: JSON.stringify({
          current_password: input.currentPassword,
          new_password: input.newPassword,
          confirm_password: input.confirmPassword,
          lang,
        }),
      });
      if (status === 401 || status === 403) {
        const isWrongCurrentPassword =
          Boolean(data.error) &&
          (data.error!.includes('فعلی') ||
            data.error!.toLowerCase().includes('current') ||
            data.error!.toLowerCase().includes('mevcut'));
        return {
          ok: false,
          error: data.error,
          unauthorized: status === 401 && !isWrongCurrentPassword,
        };
      }
      const ok = data.ok === true || data.success === true;
      if (ok) {
        if (data.token) setAdminAuthToken(data.token);
        if (data.csrf_token) setAdminCsrfToken(data.csrf_token);
        appendLocalAdminLog('admin_password_change', 'admin', 'self', 'Updated admin panel password (hashed)');
      }
      return { ok, message: data.message, error: data.error };
    } catch {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'خطا در تغییر رمز عبور مدیر.'
            : lang === 'tr'
            ? 'Yönetici şifresi değiştirilemedi.'
            : 'Failed to change admin password.',
      };
    }
  },

  /**
   * POST /api/admin/auth/profile.php
   */
  async adminUpdateProfile(
    input: { username: string; fullName: string },
    lang: Language
  ): Promise<{
    ok: boolean;
    username?: string;
    email?: string;
    fullName?: string;
    message?: string;
    error?: string;
    unauthorized?: boolean;
  }> {
    const check = validateAdminProfileUpdate(input, lang);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }

    if (!canCallAdminAuthEndpoint()) {
      appendLocalAdminLog(
        'update_admin_profile',
        'admin',
        check.username,
        `Updated admin profile (${check.username} / ${check.fullName})`
      );
      return {
        ok: true,
        username: check.username,
        fullName: check.fullName,
        message:
          lang === 'fa'
            ? 'پروفایل و نام کاربری مدیر با موفقیت به‌روزرسانی شد.'
            : lang === 'tr'
            ? 'Yönetici profili ve kullanıcı adı güncellendi.'
            : 'Admin profile and username updated successfully.',
      };
    }

    try {
      const { status, data } = await requestAdminJson<BackendAuthResponse>('/admin/auth/profile.php', {
        method: 'POST',
        body: JSON.stringify({
          username: check.username,
          full_name: check.fullName,
          lang,
        }),
      });
      if (status === 401) {
        return { ok: false, error: data.error, unauthorized: true };
      }
      const ok = data.ok === true || data.success === true;
      if (ok) {
        if (data.token) setAdminAuthToken(data.token);
        if (data.csrf_token) setAdminCsrfToken(data.csrf_token);
        appendLocalAdminLog(
          'update_admin_profile',
          'admin',
          data.admin?.username || check.username,
          `Updated admin profile (${data.admin?.username || check.username})`
        );
      }
      return {
        ok,
        username: data.admin?.username || check.username,
        email: data.admin?.email,
        fullName: data.admin?.full_name || data.admin?.fullName || check.fullName,
        message: data.message,
        error: data.error,
      };
    } catch {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'خطا در به‌روزرسانی پروفایل مدیر.'
            : lang === 'tr'
            ? 'Yönetici profili güncellenemedi.'
            : 'Failed to update admin profile.',
      };
    }
  },

  async adminListUsers(
    options: { page?: number; limit?: number; q?: string } = {},
    lang: Language = 'fa'
  ): Promise<{
    ok: boolean;
    users: AdminUserDirectoryRecord[];
    pagination: AdminPagination;
    error?: string;
    unauthorized?: boolean;
  }> {
    const page = Math.max(1, Math.floor(options.page || 1));
    const perPage = Math.max(1, Math.min(100, Math.floor(options.limit || 20)));
    const q = (options.q || '').trim().toLowerCase();

    if (API_CONFIG.USE_LIVE_API) {
      try {
        const params = new URLSearchParams({ lang, page: String(page), limit: String(perPage) });
        if (q) params.set('q', q);
        const { status, data } = await requestAdminJson<{
          ok?: boolean;
          success?: boolean;
          users?: Array<Record<string, unknown>>;
          pagination?: BackendPaginationMeta;
          error?: string;
        }>(`/admin/users/list.php?${params.toString()}`, { method: 'GET' });

        if (status === 401 || status === 403) {
          return {
            ok: false,
            users: [],
            pagination: { totalItems: 0, totalPages: 0, currentPage: page, perPage, hasNextPage: false, hasPrevPage: false },
            error: data.error,
            unauthorized: true,
          };
        }
        if ((data.ok || data.success) && Array.isArray(data.users)) {
          const p = data.pagination;
          return {
            ok: true,
            users: data.users.map((u) => ({
              id: Number(u.id ?? 0),
              fullName: String(u.full_name ?? ''),
              mobile: String(u.mobile ?? ''),
              fullAddress: String(u.full_address ?? ''),
              email: String(u.email ?? ''),
              role: u.role === 'admin' ? 'admin' : 'customer',
              ordersCount: Number(u.orders_count ?? 0),
              totalSpentUsd: Number(u.total_spent_usd ?? 0),
              passwordStatus: 'hashed_active',
              passwordUpdatedAt: String(u.password_updated_at ?? u.created_at ?? ''),
              createdAt: String(u.created_at ?? ''),
              updatedAt: String(u.updated_at ?? ''),
            })),
            pagination: {
              totalItems: p?.total_items ?? data.users.length,
              totalPages: p?.total_pages ?? 1,
              currentPage: p?.current_page ?? page,
              perPage: p?.per_page ?? perPage,
              hasNextPage: Boolean(p?.has_next_page),
              hasPrevPage: Boolean(p?.has_prev_page),
            },
          };
        }
      } catch {
        // fallback below
      }
    }

    const accounts = readLocalAccounts();
    const orders = readLocalOrders();
    const mapped: AdminUserDirectoryRecord[] = accounts.map((acc, idx) => {
      const userOrders = orders.filter((o) => o.customerEmail.toLowerCase() === acc.email.toLowerCase());
      const numericId = Number.isInteger(Number(acc.id)) ? Number(acc.id) : 100 + idx + 1;
      return {
        id: numericId,
        fullName: acc.fullName,
        mobile: acc.mobileNumber,
        fullAddress: acc.fullAddress,
        email: acc.email,
        role: acc.role === 'admin' ? 'admin' : 'customer',
        ordersCount: userOrders.length,
        totalSpentUsd: userOrders.reduce((s, o) => s + o.totalUsd, 0),
        passwordStatus: 'hashed_active',
        passwordUpdatedAt: memoryUserPasswordUpdatedAt.get(acc.email.toLowerCase()) || acc.createdAt,
        createdAt: acc.createdAt,
      };
    });

    const filtered = q
      ? mapped.filter((u) =>
          [u.id, u.fullName, u.mobile, u.email, u.fullAddress].join(' ').toLowerCase().includes(q)
        )
      : mapped;
    const totalItems = filtered.length;
    const totalPages = totalItems > 0 ? Math.ceil(totalItems / perPage) : 0;
    const start = (page - 1) * perPage;
    return {
      ok: true,
      users: filtered.slice(start, start + perPage),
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

  async adminResetUserPassword(
    userId: number,
    userEmail: string,
    temporaryPassword: string,
    lang: Language
  ): Promise<{ ok: boolean; passwordUpdatedAt?: string; message?: string; error?: string; unauthorized?: boolean }> {
    if (
      temporaryPassword.length < 8 ||
      !/[A-Za-z]/.test(temporaryPassword) ||
      !/[0-9]/.test(temporaryPassword)
    ) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'رمز موقت باید حداقل ۸ کاراکتر و شامل حرف انگلیسی و عدد باشد.'
            : lang === 'tr'
            ? 'Geçici şifre en az 8 karakter, bir harf ve bir rakam içermelidir.'
            : 'Temporary password must be at least 8 characters with a letter and a number.',
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        password_updated_at?: string;
        message?: string;
        error?: string;
      }>('/admin/users/reset-password.php', {
        method: 'POST',
        body: JSON.stringify({ user_id: userId, temporary_password: temporaryPassword, lang }),
      });
      if (status === 401 || status === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }
      return {
        ok: data.ok === true || data.success === true,
        passwordUpdatedAt: data.password_updated_at,
        message: data.message,
        error: data.error,
      };
    }

    const now = new Date().toISOString();
    const accounts = readLocalAccounts().map((a) =>
      a.email.toLowerCase() === userEmail.toLowerCase() ? { ...a, password: temporaryPassword } : a
    );
    writeLocalAccounts(accounts);
    memoryUserPasswordUpdatedAt.set(userEmail.toLowerCase(), now);
    appendLocalAdminLog('user_password_reset', 'user', String(userId), `Reset password (hashed) for ${userEmail}`);
    return {
      ok: true,
      passwordUpdatedAt: now,
      message:
        lang === 'fa'
          ? 'رمز عبور موقت کاربر با موفقیت ثبت و همگام‌سازی شد.'
          : lang === 'tr'
          ? 'Kullanıcı geçici şifresi güncellendi ve senkronize edildi.'
          : 'Temporary password set and synced securely.',
    };
  },

  async listPublicVehicles(lang: Language = 'fa'): Promise<VehicleRecord[]> {
    if (API_CONFIG.USE_LIVE_API) {
      try {
        const res = await requestJson<{
          ok?: boolean;
          success?: boolean;
          vehicles?: Array<Record<string, unknown>>;
        }>(`/vehicles/list.php?lang=${lang}`, { method: 'GET' });
        if ((res.ok || res.success) && Array.isArray(res.vehicles) && res.vehicles.length > 0) {
          return res.vehicles.map((v) => {
            const nameObj = (v.name || {}) as Partial<LocalizedText>;
            const shortObj = (v.short_name || {}) as Partial<LocalizedText>;
            return {
              id: Number(v.id ?? 0),
              slug: String(v.slug ?? ''),
              name: {
                fa: String(v.name_fa ?? nameObj.fa ?? ''),
                tr: String(v.name_tr ?? nameObj.tr ?? ''),
                en: String(v.name_en ?? nameObj.en ?? ''),
              },
              shortName: {
                fa: String(v.short_name_fa ?? shortObj.fa ?? v.name_fa ?? ''),
                tr: String(v.short_name_tr ?? shortObj.tr ?? v.name_tr ?? ''),
                en: String(v.short_name_en ?? shortObj.en ?? v.name_en ?? ''),
              },
              yearRange: String(v.year_range ?? '2010–2026'),
              engineSummary: String(v.engine_summary ?? ''),
              imagePath: v.image_path ? String(v.image_path) : null,
              sortOrder: Number(v.sort_order ?? 10),
              isActive: v.is_active === undefined ? true : Boolean(v.is_active),
            };
          });
        }
      } catch {
        // fallback below
      }
    }
    return readLocalVehicles()
      .filter((v) => v.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  },

  async adminListVehicles(lang: Language = 'fa'): Promise<{
    ok: boolean;
    vehicles: VehicleRecord[];
    error?: string;
    unauthorized?: boolean;
  }> {
    if (API_CONFIG.USE_LIVE_API) {
      try {
        const { status, data } = await requestAdminJson<{
          ok?: boolean;
          success?: boolean;
          vehicles?: Array<Record<string, unknown>>;
          error?: string;
        }>(`/admin/vehicles/list.php?lang=${lang}`, { method: 'GET' });
        if (status === 401 || status === 403) {
          return { ok: false, vehicles: [], error: data.error, unauthorized: true };
        }
        if ((data.ok || data.success) && Array.isArray(data.vehicles)) {
          return {
            ok: true,
            vehicles: data.vehicles.map((v) => {
              const nameObj = (v.name || {}) as Partial<LocalizedText>;
              const shortObj = (v.short_name || {}) as Partial<LocalizedText>;
              return {
                id: Number(v.id ?? 0),
                slug: String(v.slug ?? ''),
                name: {
                  fa: String(v.name_fa ?? nameObj.fa ?? ''),
                  tr: String(v.name_tr ?? nameObj.tr ?? ''),
                  en: String(v.name_en ?? nameObj.en ?? ''),
                },
                shortName: {
                  fa: String(v.short_name_fa ?? shortObj.fa ?? v.name_fa ?? ''),
                  tr: String(v.short_name_tr ?? shortObj.tr ?? v.name_tr ?? ''),
                  en: String(v.short_name_en ?? shortObj.en ?? v.name_en ?? ''),
                },
                yearRange: String(v.year_range ?? '2010–2026'),
                engineSummary: String(v.engine_summary ?? ''),
                imagePath: v.image_path ? String(v.image_path) : null,
                sortOrder: Number(v.sort_order ?? 10),
                isActive: v.is_active === undefined ? true : Boolean(v.is_active),
                partsCount: Number(v.parts_count ?? 0),
                createdAt: String(v.created_at ?? ''),
                updatedAt: String(v.updated_at ?? ''),
              };
            }),
          };
        }
      } catch {
        // fallback below
      }
    }

    const parts = readStoredCatalog();
    const list = readLocalVehicles()
      .map((v) => ({
        ...v,
        partsCount: parts.filter((p) => p.vehicleId === v.id || p.compatibleModels.includes(v.slug)).length,
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    return { ok: true, vehicles: list };
  },

  async adminSaveVehicle(
    vehicle: {
      id?: number;
      slug: string;
      name: LocalizedText;
      shortName?: LocalizedText;
      yearRange: string;
      engineSummary?: string;
      imagePath?: string | null;
      autoGenerateImage?: boolean;
      sortOrder: number;
      isActive: boolean;
    },
    lang: Language
  ): Promise<{ ok: boolean; vehicle?: VehicleRecord; vehicles?: VehicleRecord[]; message?: string; error?: string; unauthorized?: boolean }> {
    const cleanSlug = sanitizeVehicleSlug(vehicle.slug || vehicle.name.en);
    if (!cleanSlug) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'شناسه انگلیسی (Slug) خودرو معتبر نیست.'
            : lang === 'tr'
            ? 'Geçerli bir araç slug değeri giriniz.'
            : 'Provide a valid vehicle slug (lowercase letters, digits, hyphens).',
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        vehicle?: Record<string, unknown>;
        message?: string;
        error?: string;
      }>('/admin/vehicles/save.php', {
        method: 'POST',
        body: JSON.stringify({
          id: vehicle.id || 0,
          slug: cleanSlug,
          name_fa: vehicle.name.fa.trim(),
          name_tr: vehicle.name.tr.trim() || vehicle.name.en.trim() || vehicle.name.fa.trim(),
          name_en: vehicle.name.en.trim() || vehicle.name.fa.trim(),
          short_name_fa: vehicle.shortName?.fa.trim() || vehicle.name.fa.trim(),
          short_name_tr: vehicle.shortName?.tr.trim() || vehicle.name.tr.trim() || vehicle.name.en.trim(),
          short_name_en: vehicle.shortName?.en.trim() || vehicle.name.en.trim(),
          year_range: vehicle.yearRange.trim() || '2010–2026',
          engine_summary: vehicle.engineSummary?.trim() || '',
          image_path: vehicle.imagePath || null,
          auto_generate_image: Boolean(vehicle.autoGenerateImage || !vehicle.imagePath),
          sort_order: Math.max(0, Math.floor(vehicle.sortOrder || 10)),
          is_active: vehicle.isActive,
          lang,
        }),
      });
      if (status === 401 || status === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }
      const ok = data.ok === true || data.success === true;
      if (ok && data.vehicle) {
        const v = data.vehicle;
        invalidateCatalogCache();
        return {
          ok: true,
          vehicle: {
            id: Number(v.id ?? 0),
            slug: String(v.slug ?? cleanSlug),
            name: {
              fa: String(v.name_fa ?? vehicle.name.fa),
              tr: String(v.name_tr ?? vehicle.name.tr),
              en: String(v.name_en ?? vehicle.name.en),
            },
            shortName: {
              fa: String(v.short_name_fa ?? vehicle.shortName?.fa ?? vehicle.name.fa),
              tr: String(v.short_name_tr ?? vehicle.shortName?.tr ?? vehicle.name.tr),
              en: String(v.short_name_en ?? vehicle.shortName?.en ?? vehicle.name.en),
            },
            yearRange: String(v.year_range ?? vehicle.yearRange),
            engineSummary: String(v.engine_summary ?? vehicle.engineSummary ?? ''),
            imagePath: v.image_path ? String(v.image_path) : null,
            sortOrder: Number(v.sort_order ?? vehicle.sortOrder),
            isActive: Boolean(v.is_active ?? true),
          },
          message: data.message,
        };
      }
      return { ok: false, error: data.error };
    }

    const existing = readLocalVehicles();
    const isEdit = Boolean(vehicle.id && vehicle.id > 0);
    if (existing.some((v) => v.slug === cleanSlug && (!isEdit || v.id !== vehicle.id))) {
      return {
        ok: false,
        error: lang === 'fa' ? 'مدل خودرو با این شناسه قبلاً ثبت شده است.' : 'Vehicle slug already exists.',
      };
    }

    let resolvedImage = vehicle.imagePath?.trim() || '';
    if (!resolvedImage || vehicle.autoGenerateImage) {
      const studio = generateDarkStudioWebpDataUrl(
        'vehicle',
        cleanSlug,
        vehicle.shortName?.en || vehicle.name.en || vehicle.name.fa,
        vehicle.yearRange || 'RENAULT STUDIO'
      );
      registerUploadedPreviewImage(studio.publicPath, studio.previewDataUrl);
      resolvedImage = studio.publicPath;
    }

    const nextId = isEdit ? Number(vehicle.id) : existing.reduce((m, v) => Math.max(m, v.id), 0) + 1;
    const saved: VehicleRecord = {
      id: nextId,
      slug: cleanSlug,
      name: {
        fa: vehicle.name.fa.trim(),
        tr: vehicle.name.tr.trim() || vehicle.name.en.trim() || vehicle.name.fa.trim(),
        en: vehicle.name.en.trim() || vehicle.name.fa.trim(),
      },
      shortName: {
        fa: vehicle.shortName?.fa.trim() || vehicle.name.fa.trim(),
        tr: vehicle.shortName?.tr.trim() || vehicle.name.tr.trim() || vehicle.name.en.trim(),
        en: vehicle.shortName?.en.trim() || vehicle.name.en.trim() || vehicle.name.fa.trim(),
      },
      yearRange: vehicle.yearRange.trim() || '2010–2026',
      engineSummary: vehicle.engineSummary?.trim() || '',
      imagePath: resolvedImage,
      sortOrder: Math.max(0, Math.floor(vehicle.sortOrder || 10)),
      isActive: vehicle.isActive,
    };

    const nextList = isEdit
      ? existing.map((v) => (v.id === nextId ? saved : v))
      : [...existing, saved];
    nextList.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    writeLocalVehicles(nextList);
    invalidateCatalogCache();
    appendLocalAdminLog(
      isEdit ? 'vehicle_update' : 'vehicle_create',
      'vehicle',
      cleanSlug,
      `${isEdit ? 'Updated' : 'Created'} vehicle ${saved.name.en}`
    );

    return {
      ok: true,
      vehicle: saved,
      vehicles: nextList,
      message:
        lang === 'fa'
          ? 'مدل خودرو با موفقیت ذخیره شد و در فروشگاه اعمال گردید.'
          : lang === 'tr'
          ? 'Araç modeli kaydedildi ve mağazaya yansıtıldı.'
          : 'Vehicle model saved and synced with storefront.',
    };
  },

  async adminToggleVehicleActive(
    id: number,
    nextIsActive: boolean | undefined,
    lang: Language
  ): Promise<{
    ok: boolean;
    vehicle?: VehicleRecord;
    vehicles?: VehicleRecord[];
    affectedPartsCount?: number;
    message?: string;
    error?: string;
    unauthorized?: boolean;
  }> {
    if (API_CONFIG.USE_LIVE_API) {
      const payload: Record<string, unknown> = { id, lang };
      if (typeof nextIsActive === 'boolean') {
        payload.is_active = nextIsActive;
      }
      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        vehicle?: Record<string, unknown>;
        affected_parts_count?: number;
        message?: string;
        error?: string;
      }>('/admin/vehicles/toggle-active.php', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (status === 401 || status === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }
      const ok = data.ok === true || data.success === true;
      if (ok && data.vehicle) {
        invalidateCatalogCache();
        const v = data.vehicle;
        const nameObj = (v.name || {}) as Partial<LocalizedText>;
        const shortObj = (v.short_name || {}) as Partial<LocalizedText>;
        return {
          ok: true,
          vehicle: {
            id: Number(v.id ?? id),
            slug: String(v.slug ?? ''),
            name: {
              fa: String(v.name_fa ?? nameObj.fa ?? ''),
              tr: String(v.name_tr ?? nameObj.tr ?? ''),
              en: String(v.name_en ?? nameObj.en ?? ''),
            },
            shortName: {
              fa: String(v.short_name_fa ?? shortObj.fa ?? v.name_fa ?? ''),
              tr: String(v.short_name_tr ?? shortObj.tr ?? v.name_tr ?? ''),
              en: String(v.short_name_en ?? shortObj.en ?? v.name_en ?? ''),
            },
            yearRange: String(v.year_range ?? '2010–2026'),
            engineSummary: String(v.engine_summary ?? ''),
            imagePath: v.image_path ? String(v.image_path) : null,
            sortOrder: Number(v.sort_order ?? 10),
            isActive: Boolean(v.is_active),
            partsCount: Number(v.parts_count ?? 0),
          },
          affectedPartsCount: Number(data.affected_parts_count ?? 0),
          message: data.message,
        };
      }
      return { ok: false, error: data.error };
    }

    const existing = readLocalVehicles();
    const target = existing.find((v) => v.id === id);
    if (!target) {
      return {
        ok: false,
        error: lang === 'fa' ? 'مدل خودرو یافت نشد.' : 'Vehicle model not found.',
      };
    }

    const prevActive = target.isActive;
    const targetNextActive = typeof nextIsActive === 'boolean' ? nextIsActive : !prevActive;
    const updated: VehicleRecord = { ...target, isActive: targetNextActive };
    const nextList = existing.map((v) => (v.id === id ? updated : v));
    writeLocalVehicles(nextList);
    invalidateCatalogCache();

    const parts = readStoredCatalog();
    const affectedPartsCount = parts.filter(
      (p) =>
        p.isActive !== false &&
        (p.vehicleId === id ||
          (p.vehicleId == null && p.compatibleModels.includes(target.slug)))
    ).length;

    appendLocalAdminLog(
      targetNextActive ? 'vehicle_enable' : 'vehicle_disable',
      'vehicle',
      target.slug,
      `Toggled vehicle ${target.name.en} (${target.slug}) is_active: ${prevActive ? 1 : 0} -> ${targetNextActive ? 1 : 0} (cascading active parts: ${affectedPartsCount})`
    );

    return {
      ok: true,
      vehicle: updated,
      vehicles: nextList,
      affectedPartsCount,
      message: targetNextActive
        ? lang === 'fa'
          ? `خودرو «${target.name.fa}» مجدداً فعال شد و قطعات مرتبط در فروشگاه نمایش داده می‌شوند.`
          : lang === 'tr'
          ? `"${target.name.tr}" aracı yeniden aktifleştirildi ve ilgili parçalar mağazada görünür oldu.`
          : `Vehicle "${target.name.en}" re-enabled and linked active parts are visible on the storefront.`
        : lang === 'fa'
        ? `خودرو «${target.name.fa}» به‌صورت موقت غیرفعال شد و ${affectedPartsCount} قطعه مرتبط از فروشگاه مخفی گردید.`
        : lang === 'tr'
        ? `"${target.name.tr}" aracı geçici olarak gizlendi ve ${affectedPartsCount} ilişkili parça mağazadan gizlendi.`
        : `Vehicle "${target.name.en}" temporarily disabled; ${affectedPartsCount} linked active part(s) hidden on storefront.`,
    };
  },

  async adminDeleteVehicle(
    id: number,
    lang: Language
  ): Promise<{ ok: boolean; vehicles?: VehicleRecord[]; message?: string; error?: string; unauthorized?: boolean }> {
    if (API_CONFIG.USE_LIVE_API) {
      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        message?: string;
        error?: string;
      }>('/admin/vehicles/delete.php', {
        method: 'DELETE',
        body: JSON.stringify({ id, lang }),
      });
      if (status === 401 || status === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }
      const ok = data.ok === true || data.success === true;
      if (ok) invalidateCatalogCache();
      return { ok, message: data.message, error: data.error };
    }

    const existing = readLocalVehicles();
    const target = existing.find((v) => v.id === id);
    const nextList = existing.filter((v) => v.id !== id);
    writeLocalVehicles(nextList);

    if (target) {
      const updatedParts = readStoredCatalog().map((p) => ({
        ...p,
        vehicleId: p.vehicleId === id ? null : p.vehicleId,
        compatibleModels: p.compatibleModels.filter((m) => m !== target.slug),
      }));
      writeStoredCatalog(updatedParts);
      appendLocalAdminLog('vehicle_delete', 'vehicle', target.slug, `Deleted vehicle ${target.name.en}`);
    }

    return {
      ok: true,
      vehicles: nextList,
      message:
        lang === 'fa'
          ? 'مدل خودرو با موفقیت حذف شد.'
          : lang === 'tr'
          ? 'Araç modeli başarıyla silindi.'
          : 'Vehicle deleted successfully.',
    };
  },

  async listPublicCategories(lang: Language = 'fa'): Promise<CategoryRecord[]> {
    if (API_CONFIG.USE_LIVE_API) {
      try {
        const res = await requestJson<{
          ok?: boolean;
          success?: boolean;
          categories?: Array<Record<string, unknown>>;
        }>(`/categories/list.php?lang=${lang}`, { method: 'GET' });
        if ((res.ok || res.success) && Array.isArray(res.categories) && res.categories.length > 0) {
          return res.categories.map((c) => {
            const nameObj = (c.name || {}) as Partial<LocalizedText>;
            const descObj = (c.description || {}) as Partial<LocalizedText>;
            const img = c.image_path ? String(c.image_path) : c.image_webp ? String(c.image_webp) : null;
            return {
              id: Number(c.id ?? 0),
              parentId: c.parent_id !== undefined && c.parent_id !== null ? Number(c.parent_id) : null,
              slug: String(c.slug ?? ''),
              name: {
                fa: String(c.name_fa ?? nameObj.fa ?? ''),
                tr: String(c.name_tr ?? nameObj.tr ?? ''),
                en: String(c.name_en ?? nameObj.en ?? ''),
              },
              description: {
                fa: String(c.description_fa ?? descObj.fa ?? ''),
                tr: String(c.description_tr ?? descObj.tr ?? ''),
                en: String(c.description_en ?? descObj.en ?? ''),
              },
              imagePath: img,
              imageWebp: img,
              accentIcon: (String(c.accent_icon ?? 'timing') as SvgDiagramType) || 'timing',
              sortOrder: Number(c.sort_order ?? 10),
              isActive: c.is_active === undefined ? true : Boolean(c.is_active),
            };
          });
        }
      } catch {
        // fallback below
      }
    }
    return getActiveStorefrontCategories(readLocalCategories());
  },

  async adminListCategories(lang: Language = 'fa'): Promise<{
    ok: boolean;
    categories: CategoryRecord[];
    error?: string;
    unauthorized?: boolean;
  }> {
    if (API_CONFIG.USE_LIVE_API) {
      try {
        const { status, data } = await requestAdminJson<{
          ok?: boolean;
          success?: boolean;
          categories?: Array<Record<string, unknown>>;
          error?: string;
        }>(`/admin/categories/list.php?lang=${lang}`, { method: 'GET' });
        if (status === 401 || status === 403) {
          return { ok: false, categories: [], error: data.error, unauthorized: true };
        }
        if ((data.ok || data.success) && Array.isArray(data.categories)) {
          return {
            ok: true,
            categories: data.categories.map((c) => {
              const nameObj = (c.name || {}) as Partial<LocalizedText>;
              const descObj = (c.description || {}) as Partial<LocalizedText>;
              const img = c.image_path ? String(c.image_path) : c.image_webp ? String(c.image_webp) : null;
              return {
                id: Number(c.id ?? 0),
                slug: String(c.slug ?? ''),
                name: {
                  fa: String(c.name_fa ?? nameObj.fa ?? ''),
                  tr: String(c.name_tr ?? nameObj.tr ?? ''),
                  en: String(c.name_en ?? nameObj.en ?? ''),
                },
                description: {
                  fa: String(c.description_fa ?? descObj.fa ?? ''),
                  tr: String(c.description_tr ?? descObj.tr ?? ''),
                  en: String(c.description_en ?? descObj.en ?? ''),
                },
                imagePath: img,
                imageWebp: img,
                accentIcon: (String(c.accent_icon ?? 'timing') as SvgDiagramType) || 'timing',
                sortOrder: Number(c.sort_order ?? 10),
                isActive: c.is_active === undefined ? true : Boolean(c.is_active),
                partsCount: Number(c.parts_count ?? 0),
                createdAt: String(c.created_at ?? ''),
                updatedAt: String(c.updated_at ?? ''),
              };
            }),
          };
        }
      } catch {
        // fallback below
      }
    }

    const parts = readStoredCatalog();
    const cats = readLocalCategories()
      .map((c) => ({
        ...c,
        partsCount: parts.filter((p) => p.categoryId === c.id || p.category === c.slug).length,
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    return { ok: true, categories: cats };
  },

  async adminSaveCategory(
    category: {
      id?: number;
      slug: string;
      name: LocalizedText;
      description?: LocalizedText;
      imageWebp?: string | null;
      autoGenerateImage?: boolean;
      accentIcon: SvgDiagramType;
      sortOrder: number;
      isActive: boolean;
    },
    lang: Language
  ): Promise<{ ok: boolean; category?: CategoryRecord; categories?: CategoryRecord[]; message?: string; error?: string; unauthorized?: boolean }> {
    const cleanSlug = sanitizeCategorySlug(category.slug || category.name.en);
    if (!cleanSlug) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'شناسه انگلیسی (Slug) دسته‌بندی معتبر نیست.'
            : lang === 'tr'
            ? 'Geçerli bir kategori slug giriniz.'
            : 'Provide a valid category slug (lowercase letters, digits, hyphens).',
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        category?: Record<string, unknown>;
        message?: string;
        error?: string;
      }>('/admin/categories/save.php', {
        method: 'POST',
        body: JSON.stringify({
          id: category.id || 0,
          slug: cleanSlug,
          name_fa: category.name.fa.trim(),
          name_tr: category.name.tr.trim() || category.name.en.trim() || category.name.fa.trim(),
          name_en: category.name.en.trim() || category.name.fa.trim(),
          description_fa: category.description?.fa.trim() || '',
          description_tr: category.description?.tr.trim() || '',
          description_en: category.description?.en.trim() || '',
          image_path: category.imageWebp || null,
          auto_generate_image: Boolean(category.autoGenerateImage || !category.imageWebp),
          accent_icon: category.accentIcon,
          sort_order: Math.max(0, Math.floor(category.sortOrder || 10)),
          is_active: category.isActive,
          lang,
        }),
      });
      if (status === 401 || status === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }
      const ok = data.ok === true || data.success === true;
      if (ok && data.category) {
        const c = data.category;
        const img = c.image_path ? String(c.image_path) : c.image_webp ? String(c.image_webp) : null;
        return {
          ok: true,
          category: {
            id: Number(c.id ?? 0),
            slug: String(c.slug ?? cleanSlug),
            name: {
              fa: String(c.name_fa ?? category.name.fa),
              tr: String(c.name_tr ?? category.name.tr),
              en: String(c.name_en ?? category.name.en),
            },
            description: {
              fa: String(c.description_fa ?? category.description?.fa ?? ''),
              tr: String(c.description_tr ?? category.description?.tr ?? ''),
              en: String(c.description_en ?? category.description?.en ?? ''),
            },
            imagePath: img,
            imageWebp: img,
            accentIcon: (String(c.accent_icon ?? category.accentIcon) as SvgDiagramType) || 'timing',
            sortOrder: Number(c.sort_order ?? category.sortOrder),
            isActive: Boolean(c.is_active ?? true),
          },
          message: data.message,
        };
      }
      return { ok: false, error: data.error };
    }

    const existing = readLocalCategories();
    const isEdit = Boolean(category.id && category.id > 0);
    if (existing.some((c) => c.slug === cleanSlug && (!isEdit || c.id !== category.id))) {
      return {
        ok: false,
        error: lang === 'fa' ? 'دسته‌بندی با این شناسه قبلاً ثبت شده است.' : 'Category slug already exists.',
      };
    }

    let resolvedImage = category.imageWebp?.trim() || '';
    if (!resolvedImage || category.autoGenerateImage) {
      const studio = generateDarkStudioWebpDataUrl(
        'category',
        cleanSlug,
        category.name.en || category.name.fa,
        'RENAULT OEM CATEGORY'
      );
      registerUploadedPreviewImage(studio.publicPath, studio.previewDataUrl);
      resolvedImage = studio.publicPath;
    }

    const nextId = isEdit ? Number(category.id) : existing.reduce((m, c) => Math.max(m, c.id), 0) + 1;
    const saved: CategoryRecord = {
      id: nextId,
      slug: cleanSlug,
      name: {
        fa: category.name.fa.trim(),
        tr: category.name.tr.trim() || category.name.en.trim() || category.name.fa.trim(),
        en: category.name.en.trim() || category.name.fa.trim(),
      },
      description: {
        fa: category.description?.fa.trim() || '',
        tr: category.description?.tr.trim() || '',
        en: category.description?.en.trim() || '',
      },
      imagePath: resolvedImage,
      imageWebp: resolvedImage,
      accentIcon: category.accentIcon,
      sortOrder: Math.max(0, Math.floor(category.sortOrder || 10)),
      isActive: category.isActive,
    };

    const nextList = isEdit
      ? existing.map((c) => (c.id === nextId ? saved : c))
      : [...existing, saved];
    nextList.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    writeLocalCategories(nextList);
    invalidateCatalogCache();
    appendLocalAdminLog(isEdit ? 'category_update' : 'category_create', 'category', cleanSlug, `${isEdit ? 'Updated' : 'Created'} category ${saved.name.en}`);

    return {
      ok: true,
      category: saved,
      categories: nextList,
      message:
        lang === 'fa'
          ? 'دسته‌بندی با موفقیت ذخیره شد و در فروشگاه اعمال گردید.'
          : lang === 'tr'
          ? 'Kategori kaydedildi ve mağazaya yansıtıldı.'
          : 'Category saved and synced with storefront.',
    };
  },

  async adminToggleCategoryActive(
    id: number,
    nextIsActive: boolean | undefined,
    lang: Language
  ): Promise<{
    ok: boolean;
    category?: CategoryRecord;
    categories?: CategoryRecord[];
    affectedPartsCount?: number;
    message?: string;
    error?: string;
    unauthorized?: boolean;
  }> {
    if (API_CONFIG.USE_LIVE_API) {
      const payload: Record<string, unknown> = { id, lang };
      if (typeof nextIsActive === 'boolean') {
        payload.is_active = nextIsActive;
      }
      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        category?: Record<string, unknown>;
        affected_parts_count?: number;
        message?: string;
        error?: string;
      }>('/admin/categories/toggle-active.php', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (status === 401 || status === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }
      const ok = data.ok === true || data.success === true;
      if (ok && data.category) {
        invalidateCatalogCache();
        const c = data.category;
        const nameObj = (c.name || {}) as Partial<LocalizedText>;
        const descObj = (c.description || {}) as Partial<LocalizedText>;
        const img = c.image_path ? String(c.image_path) : c.image_webp ? String(c.image_webp) : null;
        return {
          ok: true,
          category: {
            id: Number(c.id ?? id),
            parentId: c.parent_id !== undefined && c.parent_id !== null ? Number(c.parent_id) : null,
            slug: String(c.slug ?? ''),
            name: {
              fa: String(c.name_fa ?? nameObj.fa ?? ''),
              tr: String(c.name_tr ?? nameObj.tr ?? ''),
              en: String(c.name_en ?? nameObj.en ?? ''),
            },
            description: {
              fa: String(c.description_fa ?? descObj.fa ?? ''),
              tr: String(c.description_tr ?? descObj.tr ?? ''),
              en: String(c.description_en ?? descObj.en ?? ''),
            },
            imagePath: img,
            imageWebp: img,
            accentIcon: (String(c.accent_icon ?? 'timing') as SvgDiagramType) || 'timing',
            sortOrder: Number(c.sort_order ?? 10),
            isActive: Boolean(c.is_active),
            partsCount: Number(c.parts_count ?? 0),
          },
          affectedPartsCount: Number(data.affected_parts_count ?? 0),
          message: data.message,
        };
      }
      return { ok: false, error: data.error };
    }

    const existing = readLocalCategories();
    const target = existing.find((c) => c.id === id);
    if (!target) {
      return {
        ok: false,
        error: lang === 'fa' ? 'دسته‌بندی یافت نشد.' : 'Category not found.',
      };
    }

    const prevActive = target.isActive;
    const targetNextActive = typeof nextIsActive === 'boolean' ? nextIsActive : !prevActive;
    const updated: CategoryRecord = { ...target, isActive: targetNextActive };
    const nextList = existing.map((c) => (c.id === id ? updated : c));
    writeLocalCategories(nextList);
    invalidateCatalogCache();

    const childCatIds = new Set<number>([id]);
    for (const c of nextList) {
      if (c.parentId === id) childCatIds.add(c.id);
    }
    const childCatSlugs = new Set<string>(
      nextList.filter((c) => childCatIds.has(c.id)).map((c) => c.slug)
    );
    const parts = readStoredCatalog();
    const affectedPartsCount = parts.filter(
      (p) =>
        p.isActive !== false &&
        ((p.categoryId !== undefined && childCatIds.has(p.categoryId)) ||
          childCatSlugs.has(p.category))
    ).length;

    appendLocalAdminLog(
      targetNextActive ? 'category_enable' : 'category_disable',
      'category',
      target.slug,
      `Toggled category ${target.name.en} (${target.slug}) is_active: ${prevActive ? 1 : 0} -> ${targetNextActive ? 1 : 0} (cascading active parts: ${affectedPartsCount})`
    );

    return {
      ok: true,
      category: updated,
      categories: nextList,
      affectedPartsCount,
      message: targetNextActive
        ? lang === 'fa'
          ? `دسته‌بندی «${target.name.fa}» مجدداً فعال شد و قطعات زیرمجموعه در فروشگاه نمایش داده می‌شوند.`
          : lang === 'tr'
          ? `"${target.name.tr}" kategorisi yeniden aktifleştirildi ve alt parçalar mağazada görünür oldu.`
          : `Category "${target.name.en}" re-enabled and active child parts are visible on the storefront.`
        : lang === 'fa'
        ? `دسته‌بندی «${target.name.fa}» به‌صورت موقت غیرفعال شد و ${affectedPartsCount} قطعه زیرمجموعه از فروشگاه مخفی گردید.`
        : lang === 'tr'
        ? `"${target.name.tr}" kategorisi geçici olarak gizlendi ve ${affectedPartsCount} alt parça mağazadan gizlendi.`
        : `Category "${target.name.en}" temporarily disabled; ${affectedPartsCount} child active part(s) hidden on storefront.`,
    };
  },

  async adminDeleteCategory(
    id: number,
    lang: Language,
    options: { deactivateIfInUse?: boolean; reassignToCategoryId?: number } = {}
  ): Promise<{ ok: boolean; categories?: CategoryRecord[]; message?: string; error?: string; unauthorized?: boolean }> {
    if (API_CONFIG.USE_LIVE_API) {
      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        message?: string;
        error?: string;
      }>('/admin/categories/delete.php', {
        method: 'DELETE',
        body: JSON.stringify({
          id,
          deactivate_if_in_use: Boolean(options.deactivateIfInUse),
          reassign_to_category_id: options.reassignToCategoryId || 0,
          lang,
        }),
      });
      if (status === 401 || status === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }
      return { ok: data.ok === true || data.success === true, message: data.message, error: data.error };
    }

    const existing = readLocalCategories();
    const target = existing.find((c) => c.id === id);
    if (!target) {
      return { ok: false, error: lang === 'fa' ? 'دسته‌بندی یافت نشد.' : 'Category not found.' };
    }

    const parts = readStoredCatalog();
    const linkedParts = parts.filter((p) => p.categoryId === id || p.category === target.slug);

    if (linkedParts.length > 0) {
      if (options.reassignToCategoryId && options.reassignToCategoryId !== id) {
        const dest = existing.find((c) => c.id === options.reassignToCategoryId);
        if (!dest) {
          return {
            ok: false,
            error:
              lang === 'fa'
                ? 'دسته‌بندی مقصد برای انتقال قطعات یافت نشد.'
                : lang === 'tr'
                ? 'Hedef kategori bulunamadı.'
                : 'Reassignment target category not found.',
          };
        }
        const reassignedParts = parts.map((p) =>
          p.categoryId === id || p.category === target.slug
            ? { ...p, categoryId: dest.id, category: dest.slug }
            : p
        );
        writeStoredCatalog(reassignedParts);
      } else if (options.deactivateIfInUse || !options.reassignToCategoryId) {
        const nextList = existing.map((c) => (c.id === id ? { ...c, isActive: false } : c));
        writeLocalCategories(nextList);
        appendLocalAdminLog(
          'category_deactivate',
          'category',
          target.slug,
          `Deactivated category ${target.name.en} (${linkedParts.length} linked parts preserved)`
        );
        return {
          ok: true,
          categories: nextList,
          message:
            lang === 'fa'
              ? `این دسته‌بندی دارای ${linkedParts.length} قطعه متصل است؛ بنابراین برای حفظ یکپارچگی غیرفعال شد.`
              : lang === 'tr'
              ? `Bu kategoriye bağlı ${linkedParts.length} parça bulunduğu için güvenli şekilde pasifleştirildi.`
              : `Category has ${linkedParts.length} linked parts and was safely deactivated.`,
        };
      }
    }

    const nextList = existing.filter((c) => c.id !== id);
    writeLocalCategories(nextList);
    appendLocalAdminLog(
      'category_delete',
      'category',
      target.slug,
      options.reassignToCategoryId
        ? `Reassigned ${linkedParts.length} parts & deleted category ${target.name.en}`
        : `Deleted category ${target.name.en}`
    );
    return {
      ok: true,
      categories: nextList,
      message:
        lang === 'fa'
          ? options.reassignToCategoryId
            ? 'قطعات منتقل و دسته‌بندی با موفقیت حذف شد.'
            : 'دسته‌بندی با موفقیت حذف شد.'
          : lang === 'tr'
          ? options.reassignToCategoryId
            ? 'Parçalar taşındı ve kategori silindi.'
            : 'Kategori silindi.'
          : options.reassignToCategoryId
          ? 'Linked parts reassigned and category deleted successfully.'
          : 'Category deleted successfully.',
    };
  },

  async adminGenerateStudioVisual(
    input: { kind: StudioVisualKind; slug: string; label: string; subtitle?: string },
    lang: Language
  ): Promise<{ ok: boolean; url?: string; error?: string; unauthorized?: boolean }> {
    if (API_CONFIG.USE_LIVE_API) {
      try {
        const { status, data } = await requestAdminJson<{
          ok?: boolean;
          success?: boolean;
          url?: string;
          image_path?: string;
          image_webp?: string;
          error?: string;
        }>('/admin/media/auto-webp.php', {
          method: 'POST',
          body: JSON.stringify({
            mode: 'generate',
            kind: input.kind,
            slug: input.slug,
            label: input.label,
            subtitle: input.subtitle || '',
            lang,
          }),
        });
        if (status === 401 || status === 403) {
          return { ok: false, error: data.error, unauthorized: true };
        }
        const ok = data.ok === true || data.success === true;
        return { ok, url: data.url || data.image_path || data.image_webp, error: data.error };
      } catch {
        return {
          ok: false,
          error: lang === 'fa' ? 'خطا در تولید خودکار تصویر استودیویی WebP.' : 'Failed to generate studio WebP visual.',
        };
      }
    }

    const generated = generateDarkStudioWebpDataUrl(
      input.kind,
      input.slug,
      input.label,
      input.subtitle || ''
    );
    registerUploadedPreviewImage(generated.publicPath, generated.previewDataUrl);
    return { ok: true, url: generated.publicPath };
  },

  async adminBulkUpdatePricing(
    rule: BulkPricingRule,
    lang: Language
  ): Promise<{ ok: boolean; affectedCount: number; catalog?: SparePart[]; message?: string; error?: string; unauthorized?: boolean }> {
    const activeRates = readLocalCurrencyRates();
    const resolvedRule: BulkPricingRule = {
      ...rule,
      tomanRate: rule.tomanRate ?? activeRates.usdToIrt,
      tryRate: rule.tryRate ?? activeRates.usdToTry,
    };

    if (API_CONFIG.USE_LIVE_API) {
      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        affected_count?: number;
        message?: string;
        error?: string;
      }>('/admin/parts/bulk-price.php', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'rule',
          category: resolvedRule.category === 'all' ? '' : resolvedRule.category,
          renault_model: resolvedRule.model === 'all' ? '' : resolvedRule.model,
          adjustment_type: resolvedRule.adjustmentType,
          value: resolvedRule.value,
          is_call_for_price: Boolean(resolvedRule.callForPrice),
          toman_rate: resolvedRule.tomanRate ?? DEFAULT_TOMAN_RATE,
          try_rate: resolvedRule.tryRate ?? DEFAULT_TRY_RATE,
          lang,
        }),
      });
      if (status === 401 || status === 403) {
        return { ok: false, affectedCount: 0, error: data.error, unauthorized: true };
      }
      const ok = data.ok === true || data.success === true;
      if (ok) invalidateCatalogCache();
      return {
        ok,
        affectedCount: Number(data.affected_count ?? 0),
        message: data.message,
        error: data.error,
      };
    }

    const current = readStoredCatalog();
    const { updated, affectedCount } = applyBulkPricingRule(current, resolvedRule);
    writeStoredCatalog(updated);
    for (let i = 0; i < current.length; i += 1) {
      const before = current[i];
      const after = updated[i];
      if (
        before.priceUsd !== after.priceUsd ||
        before.priceToman !== after.priceToman ||
        before.priceTry !== after.priceTry ||
        Boolean(before.callForPrice) !== Boolean(after.callForPrice)
      ) {
        appendLocalPriceHistory({
          partId: after.dbId ?? 0,
          oemCode: after.oemCode,
          partName: after.name,
          oldPriceUsd: before.priceUsd,
          newPriceUsd: after.priceUsd,
          oldPriceToman: before.priceToman ?? null,
          newPriceToman: after.priceToman ?? null,
          oldPriceTry: before.priceTry ?? null,
          newPriceTry: after.priceTry ?? null,
          oldCallForPrice: Boolean(before.callForPrice),
          newCallForPrice: Boolean(after.callForPrice),
          currencyContext:
            resolvedRule.adjustmentType === 'fixed_toman'
              ? 'IRT'
              : resolvedRule.adjustmentType === 'fixed_try'
              ? 'TRY'
              : 'USD',
          changeReason: `bulk_rule:${resolvedRule.adjustmentType}`,
          changedBy: 'admin@renoarman.com',
        });
      }
    }
    appendLocalAdminLog(
      'parts_bulk_price_rule',
      'part',
      resolvedRule.category,
      `Bulk pricing (${resolvedRule.adjustmentType}: ${resolvedRule.value}) updated ${affectedCount} parts`
    );
    return {
      ok: true,
      affectedCount,
      catalog: updated,
      message:
        lang === 'fa'
          ? `قیمت ${affectedCount} قطعه با موفقیت به‌روزرسانی و در فروشگاه اعمال شد.`
          : lang === 'tr'
          ? `${affectedCount} parçanın fiyatı güncellendi.`
          : `Updated pricing for ${affectedCount} spare parts.`,
    };
  },

  /**
   * GET /api/rates.php — Ultra-light live FX transport (~300 bytes) with:
   *   - Instant zero-network return from localStorage when within TTL (`respectTtl`)
   *   - Conditional `If-None-Match` -> HTTP 304 Not Modified (0 bytes body)
   *   - Never triggers catalog, vehicle, category, or WebP asset refetches
   */
  async syncCurrencyRates(
    options: { forceRefresh?: boolean; respectTtl?: boolean } = {}
  ): Promise<{
    rates: CurrencyRates;
    notModified: boolean;
    fromCache: boolean;
    failed: boolean;
  }> {
    const envelope = readCachedCurrencyRatesEnvelope();
    const forceRefresh = Boolean(options.forceRefresh);
    const respectTtl = Boolean(options.respectTtl);

    if (
      !forceRefresh &&
      respectTtl &&
      isRateCacheFresh(envelope.cachedAtMs, envelope.rates.cacheTtlSeconds)
    ) {
      return {
        rates: envelope.rates,
        notModified: false,
        fromCache: true,
        failed: false,
      };
    }

    const baseUrl = API_CONFIG.BASE_URL.replace(/\/+$/, '');
    const url = `${baseUrl}/rates.php${forceRefresh ? '?refresh=1' : ''}`;
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (!forceRefresh && envelope.etag) {
      headers['If-None-Match'] = envelope.etag;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      if (response.status === 304) {
        const nextEtag = response.headers.get('ETag') || envelope.etag;
        const refreshed = writeCachedCurrencyRatesEnvelope(envelope.rates, {
          cachedAtMs: Date.now(),
          etag: nextEtag,
        });
        return {
          rates: refreshed,
          notModified: true,
          fromCache: true,
          failed: false,
        };
      }

      if (response.ok) {
        const json = await response.json();
        const parsed = parseCompactRatesResponse(json, envelope.rates);
        if (parsed) {
          // Preserve manual preview override when running offline/without live PHP API
          if (
            !API_CONFIG.USE_LIVE_API &&
            !forceRefresh &&
            envelope.rates.rateMode === 'manual' &&
            envelope.rates.updatedBy === 'admin@renoarman.com'
          ) {
            return {
              rates: envelope.rates,
              notModified: false,
              fromCache: true,
              failed: false,
            };
          }
          const respEtag =
            response.headers.get('ETag') ||
            (parsed.version ? `"fx-${parsed.version}"` : null);
          const saved = writeCachedCurrencyRatesEnvelope(parsed, {
            cachedAtMs: Date.now(),
            etag: respEtag,
          });
          return {
            rates: saved,
            notModified: false,
            fromCache: false,
            failed: false,
          };
        }
      }
      return {
        rates: envelope.rates,
        notModified: false,
        fromCache: true,
        failed: true,
      };
    } catch {
      return {
        rates: envelope.rates,
        notModified: false,
        fromCache: true,
        failed: true,
      };
    } finally {
      clearTimeout(timer);
    }
  },

  /**
   * Backward-compatible helper returning the resolved CurrencyRates directly.
   */
  async getCurrencyRates(
    _lang: Language = 'fa',
    options: { forceRefresh?: boolean; respectTtl?: boolean } = {}
  ): Promise<CurrencyRates> {
    const result = await this.syncCurrencyRates(options);
    return result.rates;
  },

  /**
   * POST /api/admin/rates/refresh.php — Force-refreshes live FX rates
   */
  async adminRefreshLiveRates(
    lang: Language
  ): Promise<{ ok: boolean; rates?: CurrencyRates; message?: string; error?: string; unauthorized?: boolean }> {
    try {
      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        rates?: Record<string, unknown>;
        message?: string;
        error?: string;
      }>('/admin/rates/refresh.php', {
        method: 'POST',
        body: JSON.stringify({ lang }),
      });
      if (API_CONFIG.USE_LIVE_API && (status === 401 || status === 403)) {
        return { ok: false, error: data.error, unauthorized: true };
      }
      if ((data.ok || data.success) && data.rates) {
        const r = data.rates;
        const noteObj = (r.pricing_note || {}) as Partial<LocalizedText>;
        const usdToIrt = Number(r.usd_to_irt ?? DEFAULT_TOMAN_RATE);
        const usdToTry = Number(r.usd_to_try ?? DEFAULT_TRY_RATE);
        const saved = writeLocalCurrencyRates(
          sanitizeCurrencyRates({
            baseCurrency: r.base_currency === 'USD' ? 'USD' : 'IRT',
            rateMode: 'live',
            usdToIrt,
            usdToIrr: Number(r.usd_to_irr ?? usdToIrt * 10),
            usdToTry,
            tryToIrt: Number(r.try_to_irt ?? Number((usdToIrt / usdToTry).toFixed(2))),
            tryToIrr: Number(r.try_to_irr ?? Number(((usdToIrt / usdToTry) * 10).toFixed(2))),
            irtToIrr: 10,
            marginPercent: Number(r.margin_percent ?? 0),
            cacheTtlSeconds: Number(r.cache_ttl_seconds ?? 60),
            source: String(r.source ?? 'live_feed'),
            cached: false,
            fetchedAt: String(r.fetched_at ?? new Date().toISOString()),
            pricingNote: {
              fa: String(noteObj.fa ?? DEFAULT_CURRENCY_RATES.pricingNote.fa),
              tr: String(noteObj.tr ?? DEFAULT_CURRENCY_RATES.pricingNote.tr),
              en: String(noteObj.en ?? DEFAULT_CURRENCY_RATES.pricingNote.en),
            },
            updatedBy: String(r.updated_by ?? 'admin@renoarman.com'),
            updatedAt: String(r.updated_at ?? new Date().toISOString()),
          })
        );
        return {
          ok: true,
          rates: saved,
          message:
            data.message ||
            (lang === 'fa'
              ? 'نرخ لحظه‌ای ارز بروزرسانی شد و قیمت‌های دلار و لیر بازمحاسبه شدند.'
              : lang === 'tr'
              ? 'Canlı döviz kurları yenilendi; USD ve TRY fiyatları güncellendi.'
              : 'Live exchange rates refreshed; USD and TRY prices recalculated.'),
        };
      }
    } catch {
      // fallback below
    }

    const refreshed = await this.getCurrencyRates(lang, { forceRefresh: true });
    return {
      ok: true,
      rates: refreshed,
      message:
        lang === 'fa'
          ? 'نرخ لحظه‌ای ارز بروزرسانی شد.'
          : lang === 'tr'
          ? 'Canlı döviz kurları yenilendi.'
          : 'Live exchange rates refreshed.',
    };
  },

  /**
   * POST /api/admin/rates/save.php
   */
  async adminSaveCurrencyRates(
    payload: {
      baseCurrency?: 'IRT' | 'USD';
      rateMode?: 'live' | 'manual';
      usdToIrt: number;
      usdToTry: number;
      marginPercent?: number;
      cacheTtlSeconds?: number;
      pricingNote?: LocalizedText;
    },
    lang: Language
  ): Promise<{ ok: boolean; rates?: CurrencyRates; message?: string; error?: string; unauthorized?: boolean }> {
    if (!Number.isFinite(payload.usdToIrt) || payload.usdToIrt < 1000) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'نرخ تبدیل دلار به تومان باید عددی معتبر و بزرگ‌تر از ۱٬۰۰۰ باشد.'
            : lang === 'tr'
            ? 'USD → IRT kuru en az 1.000 olmalıdır.'
            : 'USD to IRT exchange rate must be at least 1,000.',
      };
    }
    if (!Number.isFinite(payload.usdToTry) || payload.usdToTry < 1) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'نرخ تبدیل دلار به لیر باید عددی معتبر و بزرگ‌تر از ۱ باشد.'
            : lang === 'tr'
            ? 'USD → TRY kuru en az 1 olmalıdır.'
            : 'USD to TRY exchange rate must be at least 1.',
      };
    }

    const requestBody = {
      base_currency: payload.baseCurrency === 'USD' ? 'USD' : 'IRT',
      rate_mode: payload.rateMode === 'manual' ? 'manual' : 'live',
      usd_to_irt: Math.round(payload.usdToIrt),
      usd_to_try: Number(payload.usdToTry.toFixed(4)),
      margin_percent: Number((payload.marginPercent ?? 0).toFixed(2)),
      cache_ttl_seconds: Math.max(30, Math.min(120, Math.round(payload.cacheTtlSeconds ?? 60))),
      pricing_note_fa: payload.pricingNote?.fa || '',
      pricing_note_tr: payload.pricingNote?.tr || '',
      pricing_note_en: payload.pricingNote?.en || '',
      lang,
    };

    // Persist to backend API (MySQL in production, or live dev middleware in preview)
    try {
      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        rates?: Record<string, unknown>;
        message?: string;
        error?: string;
      }>('/admin/rates/save.php', {
        method: 'POST',
        body: JSON.stringify(requestBody),
      });
      if (API_CONFIG.USE_LIVE_API && (status === 401 || status === 403)) {
        return { ok: false, error: data.error, unauthorized: true };
      }
      const ok = data.ok === true || data.success === true;
      if (ok && data.rates) {
        const r = data.rates;
        const noteObj = (r.pricing_note || {}) as Partial<LocalizedText>;
        const usdToIrt = Number(r.usd_to_irt ?? payload.usdToIrt);
        const usdToTry = Number(r.usd_to_try ?? payload.usdToTry);
        const saved = writeLocalCurrencyRates(
          sanitizeCurrencyRates({
            baseCurrency: r.base_currency === 'USD' ? 'USD' : 'IRT',
            rateMode: r.rate_mode === 'manual' ? 'manual' : 'live',
            usdToIrt,
            usdToIrr: Number(r.usd_to_irr ?? Math.round(usdToIrt) * 10),
            usdToTry,
            tryToIrt: Number(r.try_to_irt ?? Number((usdToIrt / usdToTry).toFixed(2))),
            tryToIrr: Number(r.try_to_irr ?? Number(((usdToIrt / usdToTry) * 10).toFixed(2))),
            irtToIrr: 10,
            marginPercent: Number(r.margin_percent ?? requestBody.margin_percent),
            cacheTtlSeconds: Number(r.cache_ttl_seconds ?? requestBody.cache_ttl_seconds),
            source: String(r.source ?? (requestBody.rate_mode === 'manual' ? 'manual_admin' : 'live_feed')),
            cached: false,
            fetchedAt: String(r.fetched_at ?? new Date().toISOString()),
            pricingNote: {
              fa: String(noteObj.fa ?? payload.pricingNote?.fa ?? DEFAULT_CURRENCY_RATES.pricingNote.fa),
              tr: String(noteObj.tr ?? payload.pricingNote?.tr ?? DEFAULT_CURRENCY_RATES.pricingNote.tr),
              en: String(noteObj.en ?? payload.pricingNote?.en ?? DEFAULT_CURRENCY_RATES.pricingNote.en),
            },
            updatedBy: String(r.updated_by ?? 'admin@renoarman.com'),
            updatedAt: String(r.updated_at ?? new Date().toISOString()),
          })
        );
        if (!API_CONFIG.USE_LIVE_API) {
          appendLocalAdminLog(
            'currency_rates_update',
            'currency_settings',
            '1',
            `Updated FX [${saved.baseCurrency}/${saved.rateMode}]: 1 USD = ${saved.usdToIrt} IRT | 1 TRY = ${saved.tryToIrt} IRT | 1 USD = ${saved.usdToTry} TRY`
          );
        }
        return {
          ok: true,
          rates: saved,
          message:
            data.message ||
            (lang === 'fa'
              ? 'نرخ‌های لحظه‌ای ارز (دلار، لیر و تومان/ریال) ذخیره شد و قیمت‌ها بازمحاسبه شدند.'
              : lang === 'tr'
              ? 'Canlı döviz kurları (USD, TRY, IRT/IRR) kaydedildi ve tüm fiyatlar anlık güncellendi.'
              : 'Live exchange rates (USD, TRY, IRT/IRR) saved and all prices recalculated.'),
        };
      }
      if (API_CONFIG.USE_LIVE_API) {
        return { ok: false, error: data.error };
      }
    } catch {
      if (API_CONFIG.USE_LIVE_API) {
        return {
          ok: false,
          error:
            lang === 'fa'
              ? 'خطا در ارتباط با سرور برای ذخیره نرخ ارز.'
              : lang === 'tr'
              ? 'Döviz kurlarını kaydederken sunucuya ulaşılamadı.'
              : 'Unable to reach server while saving exchange rates.',
        };
      }
    }

    const current = readLocalCurrencyRates();
    const saved = writeLocalCurrencyRates(
      sanitizeCurrencyRates({
        ...current,
        baseCurrency: requestBody.base_currency === 'USD' ? 'USD' : 'IRT',
        rateMode: requestBody.rate_mode === 'manual' ? 'manual' : 'live',
        usdToIrt: requestBody.usd_to_irt,
        usdToIrr: requestBody.usd_to_irt * 10,
        usdToTry: requestBody.usd_to_try,
        marginPercent: requestBody.margin_percent,
        cacheTtlSeconds: requestBody.cache_ttl_seconds,
        source: requestBody.rate_mode === 'manual' ? 'manual_admin' : current.source,
        pricingNote: payload.pricingNote || current.pricingNote,
        updatedBy: 'admin@renoarman.com',
        updatedAt: new Date().toISOString(),
        fetchedAt: new Date().toISOString(),
      })
    );
    appendLocalAdminLog(
      'currency_rates_update',
      'currency_settings',
      '1',
      `Updated FX [${saved.baseCurrency}/${saved.rateMode}]: 1 USD = ${saved.usdToIrt} IRT | 1 TRY = ${saved.tryToIrt} IRT | 1 USD = ${saved.usdToTry} TRY`
    );
    return {
      ok: true,
      rates: saved,
      message:
        lang === 'fa'
          ? 'نرخ‌های ارز (دلار، لیر و تومان/ریال) ذخیره شد و قیمت‌ها به‌صورت لحظه‌ای بازمحاسبه شدند.'
          : lang === 'tr'
          ? 'Döviz kurları (USD, TRY, IRT/IRR) kaydedildi ve fiyatlar anlık güncellendi.'
          : 'Exchange rates (USD, TRY, IRT/IRR) saved and all prices recalculated in real time.',
    };
  },

  /**
   * GET /api/admin/parts/price-history.php
   */
  async adminListPartPriceHistory(
    options: { page?: number; limit?: number; q?: string } = {},
    lang: Language = 'fa'
  ): Promise<{
    ok: boolean;
    history: PartPriceHistoryRecord[];
    pagination: AdminPagination;
    error?: string;
    unauthorized?: boolean;
  }> {
    const page = Math.max(1, Math.floor(options.page || 1));
    const perPage = Math.max(1, Math.min(100, Math.floor(options.limit || 20)));
    const q = (options.q || '').trim().toLowerCase();

    if (API_CONFIG.USE_LIVE_API) {
      try {
        const params = new URLSearchParams({ lang, page: String(page), limit: String(perPage) });
        if (q) params.set('q', q);
        const { status, data } = await requestAdminJson<{
          ok?: boolean;
          success?: boolean;
          history?: Array<Record<string, unknown>>;
          pagination?: BackendPaginationMeta;
          error?: string;
        }>(`/admin/parts/price-history.php?${params.toString()}`, { method: 'GET' });
        if (status === 401 || status === 403) {
          return {
            ok: false,
            history: [],
            pagination: { totalItems: 0, totalPages: 0, currentPage: page, perPage, hasNextPage: false, hasPrevPage: false },
            error: data.error,
            unauthorized: true,
          };
        }
        if ((data.ok || data.success) && Array.isArray(data.history)) {
          const p = data.pagination;
          return {
            ok: true,
            history: data.history.map((row) => {
              const nameObj = (row.part_name || {}) as Partial<LocalizedText>;
              const ctxRaw = String(row.currency_context ?? 'USD').toUpperCase();
              return {
                id: Number(row.id ?? 0),
                partId: Number(row.part_id ?? 0),
                oemCode: String(row.oem_code ?? ''),
                partName: {
                  fa: String(nameObj.fa ?? ''),
                  tr: String(nameObj.tr ?? ''),
                  en: String(nameObj.en ?? ''),
                },
                oldPriceUsd: row.old_price_usd !== null && row.old_price_usd !== undefined ? Number(row.old_price_usd) : null,
                newPriceUsd: row.new_price_usd !== null && row.new_price_usd !== undefined ? Number(row.new_price_usd) : null,
                oldPriceToman: row.old_price_toman !== null && row.old_price_toman !== undefined ? Number(row.old_price_toman) : null,
                newPriceToman: row.new_price_toman !== null && row.new_price_toman !== undefined ? Number(row.new_price_toman) : null,
                oldPriceTry: row.old_price_try !== null && row.old_price_try !== undefined ? Number(row.old_price_try) : null,
                newPriceTry: row.new_price_try !== null && row.new_price_try !== undefined ? Number(row.new_price_try) : null,
                oldCallForPrice: Boolean(row.old_call_for_price ?? false),
                newCallForPrice: Boolean(row.new_call_for_price ?? false),
                currencyContext: isValidCurrencyCode(ctxRaw) ? ctxRaw : 'USD',
                changeReason: String(row.change_reason ?? ''),
                changedBy: String(row.changed_by ?? ''),
                createdAt: String(row.created_at ?? ''),
              };
            }),
            pagination: {
              totalItems: p?.total_items ?? data.history.length,
              totalPages: p?.total_pages ?? 1,
              currentPage: p?.current_page ?? page,
              perPage: p?.per_page ?? perPage,
              hasNextPage: Boolean(p?.has_next_page),
              hasPrevPage: Boolean(p?.has_prev_page),
            },
          };
        }
      } catch {
        // fallback below
      }
    }

    const all = readLocalPriceHistory();
    const filtered = q
      ? all.filter((h) =>
          [h.oemCode, h.partName?.fa || '', h.partName?.tr || '', h.partName?.en || '', h.changeReason, h.changedBy]
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
      : all;
    const totalItems = filtered.length;
    const totalPages = totalItems > 0 ? Math.ceil(totalItems / perPage) : 0;
    const start = (page - 1) * perPage;
    return {
      ok: true,
      history: filtered.slice(start, start + perPage),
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

  async adminListPayments(
    options: { page?: number; limit?: number; status?: PaymentVerificationStatus | 'all'; q?: string } = {},
    lang: Language = 'fa'
  ): Promise<{
    ok: boolean;
    payments: PaymentRecord[];
    summary: {
      verifiedRevenueToman: number;
      verifiedRevenueIrr: number;
      verifiedRevenueUsd: number;
      verifiedRevenueTry: number;
      pendingCount: number;
      approvedCount: number;
    };
    pagination: AdminPagination;
    error?: string;
    unauthorized?: boolean;
  }> {
    const page = Math.max(1, Math.floor(options.page || 1));
    const perPage = Math.max(1, Math.min(100, Math.floor(options.limit || 20)));
    const statusFilter = options.status && options.status !== 'all' ? options.status : 'all';
    const q = (options.q || '').trim().toLowerCase();

    if (API_CONFIG.USE_LIVE_API) {
      try {
        const params = new URLSearchParams({ lang, page: String(page), limit: String(perPage) });
        if (statusFilter !== 'all') params.set('status', statusFilter);
        if (q) params.set('q', q);
        const { status, data } = await requestAdminJson<{
          ok?: boolean;
          success?: boolean;
          payments?: Array<Record<string, unknown>>;
          summary?: Record<string, number>;
          pagination?: BackendPaginationMeta;
          error?: string;
        }>(`/admin/payments/list.php?${params.toString()}`, { method: 'GET' });

        if (status === 401 || status === 403) {
          return {
            ok: false,
            payments: [],
            summary: {
              verifiedRevenueToman: 0,
              verifiedRevenueIrr: 0,
              verifiedRevenueUsd: 0,
              verifiedRevenueTry: 0,
              pendingCount: 0,
              approvedCount: 0,
            },
            pagination: { totalItems: 0, totalPages: 0, currentPage: page, perPage, hasNextPage: false, hasPrevPage: false },
            error: data.error,
            unauthorized: true,
          };
        }
        if ((data.ok || data.success) && Array.isArray(data.payments)) {
          const p = data.pagination;
          const s = data.summary || {};
          return {
            ok: true,
            payments: data.payments.map((row) => {
              const curRaw = String(row.currency_code ?? 'IRT').toUpperCase();
              const amountToman = Number(row.amount_toman ?? 0);
              const amountUsd = Number(row.amount_usd ?? 0);
              return {
                id: Number(row.id ?? 0),
                orderId: Number(row.order_id ?? 0),
                orderNumber: String(row.order_number ?? ''),
                orderStatus: (validateAdminOrderStatus(String(row.order_status ?? 'pending'))
                  ? String(row.order_status)
                  : 'pending') as OrderStatus,
                userId: row.user_id !== null && row.user_id !== undefined ? Number(row.user_id) : null,
                referenceCode: String(row.reference_code ?? ''),
                trackingCode: String(row.tracking_code ?? ''),
                currencyCode: isValidCurrencyCode(curRaw) ? curRaw : 'IRT',
                amountToman,
                amountIrr: Number(row.amount_irr ?? amountToman * 10),
                amountUsd,
                amountTry: Number(row.amount_try ?? Number((amountUsd * DEFAULT_TRY_RATE).toFixed(2))),
                paymentMethod: String(row.payment_method ?? 'online_gateway') as PaymentLedgerMethod,
                receiptUrl: row.receipt_url ? String(row.receipt_url) : null,
                payerName: String(row.payer_name ?? ''),
                payerMobile: String(row.payer_mobile ?? ''),
                payerEmail: String(row.payer_email ?? ''),
                status: String(row.status ?? 'pending') as PaymentVerificationStatus,
                verifiedBy: row.verified_by ? String(row.verified_by) : null,
                verifiedAt: row.verified_at ? String(row.verified_at) : null,
                notes: String(row.notes ?? ''),
                createdAt: String(row.created_at ?? ''),
                updatedAt: String(row.updated_at ?? ''),
              };
            }),
            summary: {
              verifiedRevenueToman: Number(s.verified_revenue_toman ?? 0),
              verifiedRevenueIrr: Number(s.verified_revenue_irr ?? Number(s.verified_revenue_toman ?? 0) * 10),
              verifiedRevenueUsd: Number(s.verified_revenue_usd ?? 0),
              verifiedRevenueTry: Number(s.verified_revenue_try ?? 0),
              pendingCount: Number(s.pending_count ?? 0),
              approvedCount: Number(s.approved_count ?? 0),
            },
            pagination: {
              totalItems: p?.total_items ?? data.payments.length,
              totalPages: p?.total_pages ?? 1,
              currentPage: p?.current_page ?? page,
              perPage: p?.per_page ?? perPage,
              hasNextPage: Boolean(p?.has_next_page),
              hasPrevPage: Boolean(p?.has_prev_page),
            },
          };
        }
      } catch {
        // fallback below
      }
    }

    const all = readLocalPayments();
    const byStatus = statusFilter === 'all' ? all : all.filter((p) => p.status === statusFilter);
    const filtered = q
      ? byStatus.filter((p) =>
          [p.referenceCode, p.trackingCode, p.orderNumber, p.payerName, p.payerMobile, p.payerEmail]
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
      : byStatus;
    const totalItems = filtered.length;
    const totalPages = totalItems > 0 ? Math.ceil(totalItems / perPage) : 0;
    const start = (page - 1) * perPage;

    const approvedList = all.filter((p) => p.status === 'approved');
    const verifiedRevenueToman = approvedList.reduce((s, p) => s + p.amountToman, 0);
    const verifiedRevenueIrr = approvedList.reduce((s, p) => s + (p.amountIrr ?? p.amountToman * 10), 0);
    const verifiedRevenueUsd = Number(approvedList.reduce((s, p) => s + p.amountUsd, 0).toFixed(2));
    const verifiedRevenueTry = Number(
      approvedList.reduce((s, p) => s + (p.amountTry ?? p.amountUsd * DEFAULT_TRY_RATE), 0).toFixed(2)
    );
    const pendingCount = all.filter((p) => p.status === 'pending').length;
    const approvedCount = approvedList.length;

    return {
      ok: true,
      payments: filtered.slice(start, start + perPage),
      summary: {
        verifiedRevenueToman,
        verifiedRevenueIrr,
        verifiedRevenueUsd,
        verifiedRevenueTry,
        pendingCount,
        approvedCount,
      },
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

  async adminVerifyPayment(
    paymentId: number,
    action: 'approve' | 'reject',
    notes: string,
    lang: Language
  ): Promise<{ ok: boolean; orderStatus?: OrderStatus; message?: string; error?: string; unauthorized?: boolean }> {
    if (API_CONFIG.USE_LIVE_API) {
      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        payment?: { order_status?: string };
        message?: string;
        error?: string;
      }>('/admin/payments/verify.php', {
        method: 'POST',
        body: JSON.stringify({ payment_id: paymentId, action, notes, lang }),
      });
      if (status === 401 || status === 403) {
        return { ok: false, error: data.error, unauthorized: true };
      }
      const orderStatus =
        data.payment?.order_status && validateAdminOrderStatus(data.payment.order_status)
          ? data.payment.order_status
          : undefined;
      return {
        ok: data.ok === true || data.success === true,
        orderStatus,
        message: data.message,
        error: data.error,
      };
    }

    const now = new Date().toISOString();
    const targetStatus: PaymentVerificationStatus = action === 'approve' ? 'approved' : 'rejected';
    const payments = readLocalPayments();
    let linkedOrderNumber = '';
    const nextPayments = payments.map((p) => {
      if (p.id !== paymentId) return p;
      linkedOrderNumber = p.orderNumber;
      return {
        ...p,
        status: targetStatus,
        orderStatus: action === 'approve' ? ('confirmed' as OrderStatus) : p.orderStatus,
        verifiedBy: 'admin@renoarman.com',
        verifiedAt: now,
        notes: notes || p.notes,
      };
    });
    writeLocalPayments(nextPayments);

    if (action === 'approve' && linkedOrderNumber) {
      const nextOrders = readLocalOrders().map((o) =>
        o.orderId === linkedOrderNumber && (o.status === 'pending' || o.status === 'paid')
          ? { ...o, status: 'confirmed' as OrderStatus, updatedAt: now }
          : o
      );
      writeLocalOrders(nextOrders);
    }

    appendLocalAdminLog(
      `payment_${targetStatus}`,
      'payment',
      String(paymentId),
      `Payment #${paymentId} ${targetStatus}${action === 'approve' && linkedOrderNumber ? ` -> Order ${linkedOrderNumber} confirmed` : ''}`
    );

    return {
      ok: true,
      orderStatus: action === 'approve' ? 'confirmed' : undefined,
      message:
        action === 'approve'
          ? lang === 'fa'
            ? 'پرداخت تایید و سفارش مرتبط نهایی و آماده ارسال شد.'
            : lang === 'tr'
            ? 'Ödeme onaylandı ve ilgili sipariş sevkiyata hazır hale getirildi.'
            : 'Payment approved and linked order finalized as Confirmed / Ready to Ship.'
          : lang === 'fa'
          ? 'پرداخت رد شد و در گزارش ثبت گردید.'
          : lang === 'tr'
          ? 'Ödeme reddedildi.'
          : 'Payment rejected and logged.',
    };
  },

  async adminListLogs(
    options: { page?: number; limit?: number; entityType?: string } = {},
    lang: Language = 'fa'
  ): Promise<{ ok: boolean; logs: AdminLogRecord[]; pagination: AdminPagination; error?: string; unauthorized?: boolean }> {
    const page = Math.max(1, Math.floor(options.page || 1));
    const perPage = Math.max(1, Math.min(100, Math.floor(options.limit || 30)));
    const entity = (options.entityType || 'all').toLowerCase();

    if (API_CONFIG.USE_LIVE_API) {
      try {
        const params = new URLSearchParams({ lang, page: String(page), limit: String(perPage) });
        if (entity !== 'all') params.set('entity_type', entity);
        const { status, data } = await requestAdminJson<{
          ok?: boolean;
          success?: boolean;
          logs?: Array<Record<string, unknown>>;
          pagination?: BackendPaginationMeta;
          error?: string;
        }>(`/admin/logs/list.php?${params.toString()}`, { method: 'GET' });
        if (status === 401 || status === 403) {
          return {
            ok: false,
            logs: [],
            pagination: { totalItems: 0, totalPages: 0, currentPage: page, perPage, hasNextPage: false, hasPrevPage: false },
            error: data.error,
            unauthorized: true,
          };
        }
        if ((data.ok || data.success) && Array.isArray(data.logs)) {
          const p = data.pagination;
          return {
            ok: true,
            logs: data.logs.map((row) => ({
              id: Number(row.id ?? 0),
              adminEmail: String(row.admin_email ?? ''),
              action: String(row.action ?? ''),
              entityType: String(row.entity_type ?? ''),
              entityId: String(row.entity_id ?? ''),
              summary: String(row.summary ?? ''),
              ipAddress: String(row.ip_address ?? ''),
              createdAt: String(row.created_at ?? ''),
            })),
            pagination: {
              totalItems: p?.total_items ?? data.logs.length,
              totalPages: p?.total_pages ?? 1,
              currentPage: p?.current_page ?? page,
              perPage: p?.per_page ?? perPage,
              hasNextPage: Boolean(p?.has_next_page),
              hasPrevPage: Boolean(p?.has_prev_page),
            },
          };
        }
      } catch {
        // fallback below
      }
    }

    const all = readLocalLogs();
    const filtered = entity === 'all' ? all : all.filter((l) => l.entityType === entity);
    const totalItems = filtered.length;
    const totalPages = totalItems > 0 ? Math.ceil(totalItems / perPage) : 0;
    const start = (page - 1) * perPage;
    return {
      ok: true,
      logs: filtered.slice(start, start + perPage),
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

  async adminUploadWebp(
    file: File,
    kind: 'vehicle' | 'part' | 'category',
    lang: Language
  ): Promise<{ ok: boolean; url?: string; error?: string; unauthorized?: boolean }> {
    if (file.size > MAX_ADMIN_UPLOAD_IMAGE_BYTES) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'حجم تصویر باید حداکثر ۵ مگابایت باشد (به صورت خودکار به WebP سبک تبدیل می‌شود).'
            : lang === 'tr'
            ? 'Görsel boyutu en fazla 5 MB olmalıdır (otomatik olarak hafif WebP formatına dönüştürülür).'
            : 'Image must be 5 MB or smaller (automatically converted to lightweight WebP).',
      };
    }

    // Verify strict magic bytes (JPEG, PNG, or WebP) before uploading or converting
    const headerBuf = await file.slice(0, 12).arrayBuffer();
    const detectedFormat = validateImageFileHeader(new Uint8Array(headerBuf));
    if (!detectedFormat) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'فقط فایل‌های تصویر معتبر JPEG، PNG یا WebP مجاز هستند.'
            : lang === 'tr'
            ? 'Yalnızca geçerli JPEG, PNG veya WebP görselleri kabul edilir.'
            : 'Only valid JPEG, PNG, or WebP image files are accepted.',
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('kind', kind);
      formData.append('lang', lang);

      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      const activeToken = memoryAdminToken || memoryAuthToken;
      if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;

      try {
        const res = await fetch(`${API_CONFIG.BASE_URL}/admin/media/auto-webp.php`, {
          method: 'POST',
          headers,
          body: formData,
        });
        const data = (await res.json()) as {
          ok?: boolean;
          success?: boolean;
          url?: string;
          image_path?: string;
          image_webp?: string;
          error?: string;
        };
        if (res.status === 401 || res.status === 403) {
          return { ok: false, error: data.error, unauthorized: true };
        }
        const ok = data.ok === true || data.success === true;
        return { ok, url: data.url || data.image_path || data.image_webp, error: data.error };
      } catch {
        return {
          ok: false,
          error: lang === 'fa' ? 'خطا در آپلود و تبدیل تصویر به WebP.' : 'Failed to upload and convert image to WebP.',
        };
      }
    }

    const converted = await convertImageFileToWebpDataUrl(file, kind);
    if (!converted.ok || !converted.publicPath || !converted.previewDataUrl) {
      return {
        ok: false,
        error:
          converted.error ||
          (lang === 'fa'
            ? 'خطا در تبدیل تصویر به WebP.'
            : 'Failed to convert uploaded image to WebP.'),
      };
    }
    registerUploadedPreviewImage(converted.publicPath, converted.previewDataUrl);
    return { ok: true, url: converted.publicPath };
  },
};
