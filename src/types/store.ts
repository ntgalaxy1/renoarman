export type Language = 'fa' | 'tr' | 'en';

export type RenaultModelId =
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

export type PartCategoryId =
  | 'all'
  | 'filters'
  | 'transmission'
  | 'body'
  | 'engine'
  | 'ignition'
  | 'suspension'
  | 'brakes';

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

export interface SparePart {
  dbId?: number;
  id: string;
  oemCode: string;
  crossRefCodes: string[];
  category: Exclude<PartCategoryId, 'all'>;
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
  stockCount: number;
  origin: LocalizedText;
  imageUrl?: string;
  svgDiagramType: SvgDiagramType;
  isActive?: boolean;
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

export interface CartItem {
  partId: string;
  quantity: number;
}

export interface OrderLineItem {
  partId: string;
  oemCode: string;
  title: LocalizedText;
  unitPriceUsd: number;
  quantity: number;
}

export type AppRoute = 'storefront' | 'admin';

export type DeliveryMethod = 'standard' | 'express';
export type PaymentMethod = 'online' | 'cod' | 'bank_transfer';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type SupplierStatus = 'pending' | 'reviewed' | 'approved' | 'rejected';

export interface CheckoutSubmissionInput {
  deliveryAddress: string;
  contactMobile: string;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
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
  items: OrderLineItem[];
  subtotalUsd: number;
  shippingUsd: number;
  totalUsd: number;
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
      | 'stockCount'
      | 'imageUrl',
      string
    >
  >;
}
