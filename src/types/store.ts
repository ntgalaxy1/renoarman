export type Language = 'fa' | 'tr' | 'en';

export type CurrencyCode = 'IRT' | 'IRR' | 'USD' | 'TRY';

export type RateMode = 'live' | 'manual';

export interface CurrencyRates {
  baseCurrency: 'USD' | 'IRT' | 'TRY';
  rateMode: RateMode;
  usdToIrt: number;
  usdToIrr: number;
  usdToTry: number;
  tryToIrt: number;
  tryToIrr: number;
  irtToIrr: number;
  marginPercent: number;
  cacheTtlSeconds: number;
  source: string;
  cached?: boolean;
  fetchedAt: string;
  pricingNote: LocalizedText;
  updatedBy: string;
  updatedAt: string;
  version?: string;
  hash?: string;
}

export interface PartPriceHistoryRecord {
  id: number;
  partId: number;
  oemCode: string;
  partName?: LocalizedText;
  oldPriceUsd: number | null;
  newPriceUsd: number | null;
  oldPriceToman: number | null;
  newPriceToman: number | null;
  oldPriceTry: number | null;
  newPriceTry: number | null;
  oldCallForPrice?: boolean;
  newCallForPrice?: boolean;
  currencyContext?: CurrencyCode;
  changeReason: string;
  changedBy: string;
  createdAt: string;
}

export type CanonicalRenaultModelId =
  | 'all'
  | 'l90'
  | 'sandero'
  | 'megane'
  | 'stepway'
  | 'talisman'
  | 'duster'
  | 'koleos'
  | 'symbol'
  | 'fluence'
  | 'safrane'
  | 'scala'
  | 'captur';

export type RenaultModelId = CanonicalRenaultModelId | (string & {});

export type CanonicalPartCategoryId =
  | 'all'
  | 'filters'
  | 'transmission'
  | 'body'
  | 'engine'
  | 'ignition'
  | 'suspension'
  | 'brakes';

export type PartCategoryId = CanonicalPartCategoryId | (string & {});

export interface LocalizedText {
  fa: string;
  tr: string;
  en: string;
}

export type SvgDiagramType =
  | 'timing'
  | 'brakes'
  | 'suspension'
  | 'filters'
  | 'ignition'
  | 'clutch'
  | 'turbo'
  | 'radiator'
  | 'alternator';

export interface VehicleRecord {
  id: number;
  slug: string;
  name: LocalizedText;
  shortName?: LocalizedText;
  yearRange: string;
  engineSummary?: string;
  imagePath?: string | null;
  sortOrder: number;
  isActive: boolean;
  partsCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryRecord {
  id: number;
  parentId?: number | null;
  slug: string;
  name: LocalizedText;
  description?: LocalizedText;
  imagePath?: string | null;
  imageWebp?: string | null;
  accentIcon: SvgDiagramType;
  sortOrder: number;
  isActive: boolean;
  partsCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SparePart {
  dbId?: number;
  vehicleId?: number | null;
  categoryId?: number;
  id: string;
  oemCode: string;
  crossRefCodes: string[];
  category: string;
  compatibleModels: Exclude<RenaultModelId, 'all'>[];
  engineCodes: string[];
  name: LocalizedText;
  shortDesc: LocalizedText;
  specs: {
    label: LocalizedText;
    value: string;
  }[];
  priceUsd: number;
  priceToman?: number;
  priceTry?: number;
  callForPrice?: boolean;
  stockCount: number;
  origin: LocalizedText;
  imageUrl?: string;
  svgDiagramType: SvgDiagramType;
  isFeatured?: boolean;
  isActive?: boolean;
  categoryIsActive?: boolean;
  parentCategoryIsActive?: boolean;
  vehicleIsActive?: boolean;
  hiddenViaCategory?: boolean;
  hiddenViaVehicle?: boolean;
  effectiveIsActive?: boolean;
}

export interface CustomerAccount {
  id: string;
  fullName: string;
  mobileNumber: string;
  fullAddress: string;
  email: string;
  role?: 'customer' | 'admin';
  password?: string;
  createdAt: string;
}

export interface AdminUserDirectoryRecord {
  id: number;
  fullName: string;
  mobile: string;
  fullAddress: string;
  email: string;
  role: 'customer' | 'admin';
  ordersCount: number;
  totalSpentUsd: number;
  passwordStatus: 'hashed_active';
  passwordUpdatedAt: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CartItem {
  partId: string;
  quantity: number;
}

export interface OrderLineItem {
  partId: string;
  oemCode: string;
  title: LocalizedText;
  unitPriceUsd: number;
  unitPriceIrt?: number;
  unitPriceTry?: number;
  lineTotalIrt?: number;
  lineTotalTry?: number;
  quantity: number;
}

export type AppRoute = 'storefront' | 'admin';

export type DeliveryMethod = 'standard' | 'express';
export type PaymentMethod = 'online' | 'cod' | 'bank_transfer';

export type OrderStatus =
  | 'pending'
  | 'paid'
  | 'confirmed'
  | 'preparing'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type PaymentVerificationStatus = 'pending' | 'approved' | 'rejected';
export type PaymentLedgerMethod = 'online_gateway' | 'card_to_card' | 'cod';

export interface PaymentRecord {
  id: number;
  orderId: number;
  orderNumber: string;
  orderStatus: OrderStatus;
  userId?: number | null;
  referenceCode: string;
  trackingCode: string;
  currencyCode?: CurrencyCode;
  amountToman: number;
  amountIrr?: number;
  amountUsd: number;
  amountTry?: number;
  paymentMethod: PaymentLedgerMethod;
  receiptUrl?: string | null;
  payerName: string;
  payerMobile: string;
  payerEmail: string;
  status: PaymentVerificationStatus;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminLogRecord {
  id: number;
  adminEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  ipAddress?: string;
  createdAt: string;
}

export type BulkPricingAdjustmentType = 'percent' | 'fixed_usd' | 'fixed_toman' | 'fixed_try' | 'call_for_price';

export interface BulkPricingRule {
  category: string; // 'all' or category slug
  model: RenaultModelId;
  adjustmentType: BulkPricingAdjustmentType;
  value: number;
  callForPrice?: boolean;
  tomanRate?: number;
  tryRate?: number;
}

export type SupplierStatus = 'pending' | 'reviewed' | 'approved' | 'rejected';

export interface CheckoutSubmissionInput {
  deliveryAddress: string;
  contactMobile: string;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
  currencyCode?: CurrencyCode;
}

export interface CustomerOrder {
  orderDbId?: number;
  orderId: string;
  customerEmail: string;
  customerName: string;
  customerMobile: string;
  deliveryAddress: string;
  deliveryMethod?: DeliveryMethod;
  paymentMethod?: PaymentMethod;
  trackingCode?: string;
  currencyCode?: CurrencyCode;
  exchangeRateIrt?: number;
  exchangeRateTry?: number;
  exchangeRateTryIrt?: number;
  rateSource?: string;
  items: OrderLineItem[];
  subtotalUsd: number;
  shippingUsd: number;
  totalUsd: number;
  subtotalIrt?: number;
  shippingIrt?: number;
  totalIrt?: number;
  totalIrr?: number;
  totalTry?: number;
  createdAt: string;
  updatedAt?: string;
  status: OrderStatus;
}

export interface RegistrationInput {
  fullName: string;
  mobileNumber: string;
  fullAddress: string;
  email: string;
  password: string;
}

export interface ProfileUpdateInput {
  fullName: string;
  mobileNumber: string;
  fullAddress: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof RegistrationInput, string>>;
}

export type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'stock';

export interface FilterCriteria {
  query: string;
  model: RenaultModelId;
  category: PartCategoryId;
  inStockOnly?: boolean;
  sortBy?: SortOption;
}

export interface PaginatedCatalogQuery extends FilterCriteria {
  lang: Language;
  page: number;
  limit: number;
}

export interface CatalogPageResult {
  items: SparePart[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
  hasPrev?: boolean;
  fromCache: boolean;
  fetchedAt: number;
}

export interface CatalogCacheEntry {
  key: string;
  version: number;
  cachedAt: number;
  expiresAt: number;
  payload: Omit<CatalogPageResult, 'fromCache'>;
}

export interface SupplierApplicationInput {
  companyName: string;
  contactPerson: string;
  mobileNumber: string;
  email: string;
  city: string;
  partCategories: string[];
  notes?: string;
}

export interface SupplierInquiryRecord extends SupplierApplicationInput {
  dbId?: number;
  id: string;
  referenceCode: string;
  submittedAt: string;
  updatedAt?: string;
  status: SupplierStatus;
}

export interface SupplierValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof SupplierApplicationInput, string>>;
}

export interface AdminPagination {
  totalItems: number;
  totalPages: number;
  currentPage: number;
  perPage: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface AdminPartValidationInput {
  nameFa: string;
  nameTr: string;
  nameEn: string;
  oemCode: string;
  category: string;
  compatibleModels: string[];
  priceUsd: number;
  priceToman?: number;
  priceTry?: number;
  callForPrice?: boolean;
  stockCount: number;
  imageUrl?: string;
}

export interface AdminPartValidationResult {
  valid: boolean;
  errors: Partial<
    Record<
      | 'nameFa'
      | 'nameTr'
      | 'nameEn'
      | 'oemCode'
      | 'category'
      | 'compatibleModels'
      | 'priceUsd'
      | 'priceToman'
      | 'priceTry'
      | 'stockCount'
      | 'imageUrl',
      string
    >
  >;
}
