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
}

export interface CustomerAccount {
  id: string;
  fullName: string;
  mobileNumber: string;
  fullAddress: string;
  email: string;
  password: string;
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

export interface CustomerOrder {
  orderId: string;
  customerEmail: string;
  customerName: string;
  customerMobile: string;
  deliveryAddress: string;
  items: OrderLineItem[];
  subtotalUsd: number;
  shippingUsd: number;
  totalUsd: number;
  createdAt: string;
  status: 'confirmed' | 'preparing';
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
