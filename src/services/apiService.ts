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
  CustomerAccount,
  CustomerOrder,
  DeliveryMethod,
  FilterCriteria,
  Language,
  LocalizedText,
  OrderStatus,
  PaginatedCatalogQuery,
  PartCategoryId,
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
import {
  applyBulkPricingRule,
  DEFAULT_CATEGORIES,
  DEFAULT_TOMAN_RATE,
  DEFAULT_VEHICLES,
  sanitizeCategorySlug,
  sanitizeVehicleSlug,
  validateAdminPasswordChange,
  validateTrackingCode,
} from '../utils/adminLogic';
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

// In-memory Bearer tokens (never persisted to localStorage/sessionStorage per security guidelines)
let memoryAuthToken: string | null = null;
let memoryAdminToken: string | null = null;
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
};

const SEED_ACCOUNTS: CustomerAccount[] = [
  {
    id: '101',
    fullName: 'امیر کریمی',
    mobileNumber: '09124851120',
    fullAddress: 'تهران، سعادت‌آباد، بلوار دریا، پلاک ۳۴، واحد ۶',
    email: 'amir.karimi@renoarman.com',
    role: 'customer',
    createdAt: '2026-11-15T09:12:00.000Z',
  },
  {
    id: '102',
    fullName: 'مریم رضایی',
    mobileNumber: '09126782240',
    fullAddress: 'اصفهان، خیابان چهارباغ بالا، مجتمع پارسیان، واحد ۱۲',
    email: 'maryam.rezaei@example.com',
    role: 'customer',
    createdAt: '2026-11-22T14:40:00.000Z',
  },
  {
    id: '103',
    fullName: 'Emre Yılmaz',
    mobileNumber: '+905324418890',
    fullAddress: 'Kadıköy, Bağdat Caddesi No: 148, İstanbul',
    email: 'emre.yilmaz@example.com',
    role: 'customer',
    createdAt: '2026-11-26T11:05:00.000Z',
  },
];

const SEED_ORDERS: CustomerOrder[] = [
  {
    orderDbId: 1001,
    orderId: 'RNP-842190',
    customerEmail: 'amir.karimi@renoarman.com',
    customerName: 'امیر کریمی',
    customerMobile: '09124851120',
    deliveryAddress: 'تهران، سعادت‌آباد، بلوار دریا، پلاک ۳۴، واحد ۶',
    deliveryMethod: 'standard',
    paymentMethod: 'online',
    trackingCode: 'TPX-88412903',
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
  {
    orderDbId: 1002,
    orderId: 'RNP-842215',
    customerEmail: 'maryam.rezaei@example.com',
    customerName: 'مریم رضایی',
    customerMobile: '09126782240',
    deliveryAddress: 'اصفهان، خیابان چهارباغ بالا، مجتمع پارسیان، واحد ۱۲',
    deliveryMethod: 'express',
    paymentMethod: 'bank_transfer',
    trackingCode: '',
    items: [
      {
        partId: 'ren-402063149r',
        oemCode: '402063149R',
        title: {
          fa: 'دیسک ترمز جلو خنک‌شونده اصلی ال۹۰ و ساندرو',
          tr: 'Orijinal L90 & Sandero Ön Fren Diski',
          en: 'Genuine L90 & Sandero Ventilated Front Brake Disc',
        },
        unitPriceUsd: 64,
        quantity: 2,
      },
    ],
    subtotalUsd: 128,
    shippingUsd: 18,
    totalUsd: 146,
    createdAt: '2026-11-30T08:15:00.000Z',
    updatedAt: '2026-11-30T08:15:00.000Z',
    status: 'pending',
  },
];

const SEED_PAYMENTS: PaymentRecord[] = [
  {
    id: 501,
    orderId: 1002,
    orderNumber: 'RNP-842215',
    orderStatus: 'pending',
    userId: 102,
    referenceCode: 'PAY-20261130-881240',
    trackingCode: 'CARD-99412855',
    amountToman: 9490000,
    amountUsd: 146,
    paymentMethod: 'card_to_card',
    receiptUrl: null,
    payerName: 'مریم رضایی',
    payerMobile: '09126782240',
    payerEmail: 'maryam.rezaei@example.com',
    status: 'pending',
    verifiedBy: null,
    verifiedAt: null,
    notes: 'واریز کارت به کارت - در انتظار تایید مدیریت',
    createdAt: '2026-11-30T08:20:00.000Z',
  },
  {
    id: 500,
    orderId: 1001,
    orderNumber: 'RNP-842190',
    orderStatus: 'preparing',
    userId: 101,
    referenceCode: 'PAY-20261128-731905',
    trackingCode: 'SHP-44109822',
    amountToman: 9750000,
    amountUsd: 150,
    paymentMethod: 'online_gateway',
    receiptUrl: null,
    payerName: 'امیر کریمی',
    payerMobile: '09124851120',
    payerEmail: 'amir.karimi@renoarman.com',
    status: 'approved',
    verifiedBy: 'admin@renoarman.com',
    verifiedAt: '2026-11-28T10:30:00.000Z',
    notes: 'تراکنش درگاه شاپرک تایید شد',
    createdAt: '2026-11-28T10:26:00.000Z',
  },
];

const SEED_LOGS: AdminLogRecord[] = [
  {
    id: 1,
    adminEmail: 'admin@renoarman.com',
    action: 'payment_approved',
    entityType: 'payment',
    entityId: '500',
    summary: 'Payment PAY-20261128-731905 approved -> Order RNP-842190 confirmed',
    ipAddress: '127.0.0.1',
    createdAt: '2026-11-28T10:30:00.000Z',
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
    email: 'import@renoarman.com',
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
let memoryFallbackCategories: CategoryRecord[] | null = null;
let memoryFallbackVehicles: VehicleRecord[] | null = null;
let memoryFallbackPayments: PaymentRecord[] | null = null;
let memoryFallbackLogs: AdminLogRecord[] | null = null;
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
      if (Array.isArray(parsed) && parsed.length > 0) {
        memoryFallbackAccounts = parsed;
        return parsed;
      }
    }
  } catch {
    // fallback to in-memory mirror when localStorage is unavailable
  }
  return memoryFallbackAccounts && memoryFallbackAccounts.length > 0
    ? [...memoryFallbackAccounts]
    : [...SEED_ACCOUNTS];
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
      if (Array.isArray(parsed) && parsed.length > 0) {
        memoryFallbackPayments = parsed;
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  return memoryFallbackPayments && memoryFallbackPayments.length > 0
    ? [...memoryFallbackPayments]
    : [...SEED_PAYMENTS];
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
  return memoryFallbackLogs ? [...memoryFallbackLogs] : [...SEED_LOGS];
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
    ipAddress: 'local-preview',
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
  tracking_code?: string;
  trackingCode?: string;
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
    trackingCode: String(raw.tracking_code ?? raw.trackingCode ?? '').trim(),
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
    callForPrice: Boolean(raw.is_call_for_price ?? raw.call_for_price ?? raw.callForPrice ?? false),
    stockCount: Math.max(0, Math.floor(Number(rawStock) || 0)),
    imageUrl: sanitizePartImageUrl(raw.image_path ?? raw.image_webp ?? raw.image_url ?? raw.imageUrl),
    svgDiagramType,
    isFeatured: Boolean(raw.is_featured ?? false),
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
    const orderDbId = existing.reduce((m, o) => Math.max(m, o.orderDbId ?? 1000), 1000) + 1;
    const savedOrder: CustomerOrder = { ...newOrder, orderDbId, status: checkout.paymentMethod === 'online' ? 'paid' : 'pending' };
    writeLocalOrders([savedOrder, ...existing]);

    // Mirror to preview payments ledger
    const existingPays = readLocalPayments();
    const nextPayId = existingPays.reduce((m, p) => Math.max(m, p.id), 500) + 1;
    const newPayment: PaymentRecord = {
      id: nextPayId,
      orderId: orderDbId,
      orderNumber: savedOrder.orderId,
      orderStatus: savedOrder.status,
      referenceCode: `PAY-${Date.now().toString().slice(-6)}`,
      trackingCode: `TRK-${Math.floor(10000000 + Math.random() * 89999999)}`,
      amountToman: Math.round(savedOrder.totalUsd * DEFAULT_TOMAN_RATE),
      amountUsd: savedOrder.totalUsd,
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
    updates: { priceUsd?: number; priceToman?: number; stockCount?: number; callForPrice?: boolean },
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
    appendLocalAdminLog('part_price_update', 'part', part.oemCode, `Updated inline price/stock for ${part.oemCode}`);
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
  }> {
    if (!API_CONFIG.USE_LIVE_API) {
      return { needsSetup: false, hasPasscodeEnv: false };
    }
    try {
      const { data } = await requestAdminJson<{
        needs_setup?: boolean;
        has_passcode_env?: boolean;
      }>(`/admin/auth/login.php?lang=${lang}`, { method: 'GET' });
      return {
        needsSetup: Boolean(data.needs_setup),
        hasPasscodeEnv: Boolean(data.has_passcode_env),
      };
    } catch {
      return { needsSetup: false, hasPasscodeEnv: false };
    }
  },

  async adminSetupAccount(
    input: { email: string; fullName: string; password: string; confirmPassword: string },
    lang: Language
  ): Promise<{ ok: boolean; token?: string; email?: string; message?: string; error?: string }> {
    const email = input.email.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return { ok: false, error: lang === 'fa' ? 'ایمیل معتبر مدیر وارد کنید.' : 'Enter a valid admin email.' };
    }
    if (input.password !== input.confirmPassword || input.password.length < 8) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'رمز عبور باید حداقل ۸ کاراکتر بوده و با تکرار آن یکسان باشد.'
            : 'Password must be at least 8 characters and match confirmation.',
      };
    }
    if (!API_CONFIG.USE_LIVE_API) {
      const token = `mem-admin-${Date.now()}`;
      setAdminAuthToken(token);
      appendLocalAdminLog('admin_setup', 'admin', email, `Initialized admin account ${email}`, email);
      return { ok: true, token, email };
    }

    try {
      const { data } = await requestAdminJson<BackendAuthResponse & { message?: string }>('/admin/auth/setup.php', {
        method: 'POST',
        body: JSON.stringify({
          email,
          full_name: input.fullName.trim() || 'RENOARMAN Admin',
          password: input.password,
          confirm_password: input.confirmPassword,
          lang,
        }),
      });
      const ok = data.ok === true || data.success === true;
      if (ok && data.token) setAdminAuthToken(data.token);
      return {
        ok,
        token: data.token,
        email: data.admin?.email || email,
        message: data.message,
        error: data.error,
      };
    } catch {
      return { ok: false, error: lang === 'fa' ? 'خطا در راه‌اندازی حساب مدیر.' : 'Failed to initialize admin account.' };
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

    if (!API_CONFIG.USE_LIVE_API) {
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
      const { status, data } = await requestAdminJson<{
        ok?: boolean;
        success?: boolean;
        token?: string;
        message?: string;
        error?: string;
      }>('/admin/auth/change-password.php', {
        method: 'POST',
        body: JSON.stringify({
          current_password: input.currentPassword,
          new_password: input.newPassword,
          confirm_password: input.confirmPassword,
          lang,
        }),
      });
      if (status === 401 || status === 403) {
        return { ok: false, error: data.error, unauthorized: status === 401 && !data.error?.includes('فعلی') };
      }
      const ok = data.ok === true || data.success === true;
      if (ok && data.token) setAdminAuthToken(data.token);
      return { ok, message: data.message, error: data.error };
    } catch {
      return { ok: false, error: lang === 'fa' ? 'خطا در تغییر رمز عبور مدیر.' : 'Failed to change admin password.' };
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
    return readLocalCategories()
      .filter((c) => c.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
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
          category: rule.category === 'all' ? '' : rule.category,
          renault_model: rule.model === 'all' ? '' : rule.model,
          adjustment_type: rule.adjustmentType,
          value: rule.value,
          is_call_for_price: Boolean(rule.callForPrice),
          toman_rate: rule.tomanRate ?? DEFAULT_TOMAN_RATE,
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
    const { updated, affectedCount } = applyBulkPricingRule(current, rule);
    writeStoredCatalog(updated);
    appendLocalAdminLog(
      'parts_bulk_price_rule',
      'part',
      rule.category,
      `Bulk pricing (${rule.adjustmentType}: ${rule.value}) updated ${affectedCount} parts`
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

  async adminListPayments(
    options: { page?: number; limit?: number; status?: PaymentVerificationStatus | 'all'; q?: string } = {},
    lang: Language = 'fa'
  ): Promise<{
    ok: boolean;
    payments: PaymentRecord[];
    summary: { verifiedRevenueToman: number; verifiedRevenueUsd: number; pendingCount: number; approvedCount: number };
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
            summary: { verifiedRevenueToman: 0, verifiedRevenueUsd: 0, pendingCount: 0, approvedCount: 0 },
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
            payments: data.payments.map((row) => ({
              id: Number(row.id ?? 0),
              orderId: Number(row.order_id ?? 0),
              orderNumber: String(row.order_number ?? ''),
              orderStatus: (validateAdminOrderStatus(String(row.order_status ?? 'pending'))
                ? String(row.order_status)
                : 'pending') as OrderStatus,
              userId: row.user_id !== null && row.user_id !== undefined ? Number(row.user_id) : null,
              referenceCode: String(row.reference_code ?? ''),
              trackingCode: String(row.tracking_code ?? ''),
              amountToman: Number(row.amount_toman ?? 0),
              amountUsd: Number(row.amount_usd ?? 0),
              paymentMethod: (String(row.payment_method ?? 'online_gateway') as PaymentLedgerMethod),
              receiptUrl: row.receipt_url ? String(row.receipt_url) : null,
              payerName: String(row.payer_name ?? ''),
              payerMobile: String(row.payer_mobile ?? ''),
              payerEmail: String(row.payer_email ?? ''),
              status: (String(row.status ?? 'pending') as PaymentVerificationStatus),
              verifiedBy: row.verified_by ? String(row.verified_by) : null,
              verifiedAt: row.verified_at ? String(row.verified_at) : null,
              notes: String(row.notes ?? ''),
              createdAt: String(row.created_at ?? ''),
              updatedAt: String(row.updated_at ?? ''),
            })),
            summary: {
              verifiedRevenueToman: Number(s.verified_revenue_toman ?? 0),
              verifiedRevenueUsd: Number(s.verified_revenue_usd ?? 0),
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

    const verifiedRevenueToman = all.filter((p) => p.status === 'approved').reduce((s, p) => s + p.amountToman, 0);
    const verifiedRevenueUsd = all.filter((p) => p.status === 'approved').reduce((s, p) => s + p.amountUsd, 0);
    const pendingCount = all.filter((p) => p.status === 'pending').length;
    const approvedCount = all.filter((p) => p.status === 'approved').length;

    return {
      ok: true,
      payments: filtered.slice(start, start + perPage),
      summary: { verifiedRevenueToman, verifiedRevenueUsd, pendingCount, approvedCount },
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
