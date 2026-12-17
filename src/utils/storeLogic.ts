import {
  AdminPartValidationInput,
  AdminPartValidationResult,
  CartItem,
  CheckoutSubmissionInput,
  DeliveryMethod,
  FilterCriteria,
  Language,
  OrderStatus,
  PartCategoryId,
  ProfileUpdateInput,
  RegistrationInput,
  RenaultModelId,
  SparePart,
  SupplierApplicationInput,
  SupplierStatus,
  SupplierValidationResult,
  ValidationResult,
} from '../types/store';

export const CANONICAL_RENAULT_MODELS: readonly Exclude<RenaultModelId, 'all'>[] = [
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
];

export const CANONICAL_PART_CATEGORIES: readonly Exclude<PartCategoryId, 'all'>[] = [
  'engine',
  'brakes',
  'suspension',
  'filters',
  'ignition',
  'transmission',
  'body',
];

export const ORDER_STATUS_ALLOWLIST: readonly OrderStatus[] = [
  'pending',
  'paid',
  'confirmed',
  'preparing',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
];

export const SUPPLIER_STATUS_ALLOWLIST: readonly SupplierStatus[] = [
  'pending',
  'reviewed',
  'approved',
  'rejected',
];

export function getDirectionForLanguage(lang: Language): 'rtl' | 'ltr' {
  return lang === 'fa' ? 'rtl' : 'ltr';
}

export function formatPriceByLanguage(
  priceUsd: number,
  lang: Language,
  priceToman?: number
): string {
  if (lang === 'fa') {
    const toman = priceToman ?? Math.round(priceUsd * 65000);
    return `${toman.toLocaleString('fa-IR')} تومان`;
  }
  if (lang === 'tr') {
    const tryAmount = Math.round(priceUsd * 34.5);
    return `${tryAmount.toLocaleString('tr-TR')} TL`;
  }
  return `$${priceUsd.toFixed(2)}`;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Supports +98..., 09..., +90..., 05..., and international numbers with 10-15 digits
const MOBILE_CLEAN_REGEX = /^\+?[0-9]{10,15}$/;

export function normalizeLocalizedDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

export function validateRegistrationInput(
  input: RegistrationInput,
  lang: Language
): ValidationResult {
  const errors: ValidationResult['errors'] = {};

  const trimmedName = input.fullName.trim();
  const nameWords = trimmedName.split(/\s+/).filter(Boolean);
  if (trimmedName.length < 4 || trimmedName.length > 120 || nameWords.length < 2) {
    errors.fullName =
      lang === 'fa'
        ? 'لطفاً اسم و فامیل کامل خود را (حداقل دو بخش) وارد کنید.'
        : lang === 'tr'
        ? 'Lütfen adınızı ve soyadınızı eksiksiz giriniz (en az iki kelime).'
        : 'Please enter your full first and last name (at least two words).';
  }

  const normalizedPhone = normalizeLocalizedDigits(input.mobileNumber).replace(/[\s\-()]/g, '');
  if (!MOBILE_CLEAN_REGEX.test(normalizedPhone)) {
    errors.mobileNumber =
      lang === 'fa'
        ? 'شماره موبایل معتبر وارد کنید (مثال: +989123456789 یا 09123456789).'
        : lang === 'tr'
        ? 'Geçerli bir cep telefonu numarası giriniz (Örn: +905321234567 veya 05321234567).'
        : 'Enter a valid mobile number with country or area code (10–15 digits).';
  }

  const trimmedAddress = input.fullAddress.trim();
  if (trimmedAddress.length < 12 || trimmedAddress.length > 500) {
    errors.fullAddress =
      lang === 'fa'
        ? 'لطفاً آدرس کامل پستی (شهر، خیابان، پلاک و واحد) را حداقل در ۱۲ کاراکتر وارد کنید.'
        : lang === 'tr'
        ? 'Lütfen mahalle, cadde, bina/daire ve ilçe/il bilgilerini içeren tam adresinizi giriniz (en az 12 karakter).'
        : 'Please enter your complete street, building/unit, and city address (minimum 12 characters).';
  }

  const trimmedEmail = input.email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(trimmedEmail)) {
    errors.email =
      lang === 'fa'
        ? 'لطفاً یک آدرس ایمیل معتبر برای نام کاربری ورود وارد کنید.'
        : lang === 'tr'
        ? 'Lütfen giriş kullanıcı adınız için geçerli bir e-posta adresi giriniz.'
        : 'Please enter a valid email address to use as your login username.';
  }

  const pwd = input.password;
  const hasLetter = /[a-zA-Z]/.test(pwd);
  const hasDigit = /[0-9]/.test(pwd);
  if (pwd.length < 8 || pwd.length > 128 || !hasLetter || !hasDigit) {
    errors.password =
      lang === 'fa'
        ? 'پسوورد باید حداقل ۸ کاراکتر و شامل حداقل یک حرف انگلیسی و یک عدد باشد.'
        : lang === 'tr'
        ? 'Şifre en az 8 karakter olmalı, en az bir harf ve bir rakam içermelidir.'
        : 'Password must be at least 8 characters and include at least one letter and one number.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateLoginInput(
  email: string,
  password: string,
  lang: Language
): { valid: boolean; error?: string } {
  const normalizedEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return {
      valid: false,
      error:
        lang === 'fa'
          ? 'لطفاً آدرس ایمیل معتبر (نام کاربری) خود را وارد کنید.'
          : lang === 'tr'
          ? 'Lütfen geçerli bir e-posta adresi (kullanıcı adı) giriniz.'
          : 'Please enter a valid registered email username.',
    };
  }
  if (!password || password.length > 128) {
    return {
      valid: false,
      error:
        lang === 'fa'
          ? 'لطفاً پسوورد حساب کاربری خود را وارد کنید.'
          : lang === 'tr'
          ? 'Lütfen hesap şifrenizi giriniz.'
          : 'Please enter your account password.',
    };
  }
  return { valid: true };
}

export function validateForgotPasswordInput(
  email: string,
  lang: Language
): { valid: boolean; error?: string } {
  const normalizedEmail = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return {
      valid: false,
      error:
        lang === 'fa'
          ? 'لطفاً یک آدرس ایمیل معتبر برای دریافت کد بازیابی وارد کنید.'
          : lang === 'tr'
          ? 'Şifre sıfırlama kodu almak için geçerli bir e-posta adresi giriniz.'
          : 'Please enter a valid email address to receive your reset token.',
    };
  }
  return { valid: true };
}

export function validateResetPasswordInput(
  email: string,
  resetToken: string,
  newPassword: string,
  lang: Language
): { valid: boolean; error?: string } {
  const emailCheck = validateForgotPasswordInput(email, lang);
  if (!emailCheck.valid) return emailCheck;

  if (resetToken.trim().length < 6) {
    return {
      valid: false,
      error:
        lang === 'fa'
          ? 'لطفاً توکن بازیابی ارسال‌شده به ایمیل را وارد کنید.'
          : lang === 'tr'
          ? 'Lütfen e-posta adresinize gönderilen sıfırlama kodunu giriniz.'
          : 'Please enter the password reset token sent to your email.',
    };
  }

  const hasLetter = /[a-zA-Z]/.test(newPassword);
  const hasDigit = /[0-9]/.test(newPassword);
  if (newPassword.length < 8 || newPassword.length > 128 || !hasLetter || !hasDigit) {
    return {
      valid: false,
      error:
        lang === 'fa'
          ? 'پسوورد جدید باید حداقل ۸ کاراکتر و شامل حداقل یک حرف انگلیسی و یک عدد باشد.'
          : lang === 'tr'
          ? 'Yeni şifre en az 8 karakter olmalı, en az bir harf ve bir rakam içermelidir.'
          : 'New password must be at least 8 characters and include at least one letter and one number.',
    };
  }

  return { valid: true };
}

export function validateCheckoutInput(
  input: CheckoutSubmissionInput,
  cartItemCount: number,
  lang: Language
): { valid: boolean; errors: Partial<Record<'deliveryAddress' | 'contactMobile' | 'cart', string>> } {
  const errors: Partial<Record<'deliveryAddress' | 'contactMobile' | 'cart', string>> = {};

  if (cartItemCount <= 0) {
    errors.cart =
      lang === 'fa'
        ? 'سبد خرید شما خالی است.'
        : lang === 'tr'
        ? 'Alışveriş sepetiniz boş.'
        : 'Your shopping cart is empty.';
  }

  const trimmedAddress = input.deliveryAddress.trim();
  if (trimmedAddress.length < 12 || trimmedAddress.length > 500) {
    errors.deliveryAddress =
      lang === 'fa'
        ? 'لطفاً آدرس کامل تحویل سفارش را (حداقل ۱۲ کاراکتر) وارد کنید.'
        : lang === 'tr'
        ? 'Lütfen teslimat adresini eksiksiz giriniz (en az 12 karakter).'
        : 'Please enter a complete delivery address (minimum 12 characters).';
  }

  const normalizedPhone = normalizeLocalizedDigits(input.contactMobile).replace(/[\s\-()]/g, '');
  if (!MOBILE_CLEAN_REGEX.test(normalizedPhone)) {
    errors.contactMobile =
      lang === 'fa'
        ? 'شماره موبایل معتبر تحویل‌گیرنده را وارد کنید (مثال: 09123456789).'
        : lang === 'tr'
        ? 'Alıcı için geçerli bir cep telefonu numarası giriniz.'
        : 'Please enter a valid recipient mobile number (10–15 digits).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateProfileUpdateInput(
  input: ProfileUpdateInput,
  lang: Language
): ValidationResult {
  const baseResult = validateRegistrationInput(
    {
      ...input,
      email: 'valid@example.com',
      password: 'ValidPassword123',
    },
    lang
  );
  return {
    valid: Object.keys(baseResult.errors).length === 0,
    errors: baseResult.errors,
  };
}

export function validateSupplierApplicationInput(
  input: SupplierApplicationInput,
  lang: Language
): SupplierValidationResult {
  const errors: SupplierValidationResult['errors'] = {};

  if (input.companyName.trim().length < 2) {
    errors.companyName =
      lang === 'fa'
        ? 'لطفاً نام شرکت یا فروشگاه تامین‌کننده را وارد کنید.'
        : lang === 'tr'
        ? 'Lütfen firma veya mağaza adını giriniz.'
        : 'Please enter your company or store name.';
  }

  if (input.contactPerson.trim().length < 3) {
    errors.contactPerson =
      lang === 'fa'
        ? 'لطفاً نام و نام خانوادگی مسئول هماهنگی را وارد کنید.'
        : lang === 'tr'
        ? 'Lütfen yetkili kişinin adını ve soyadını giriniz.'
        : 'Please enter the contact person’s full name.';
  }

  const normalizedPhone = input.mobileNumber.replace(/[\s\-()]/g, '');
  if (!MOBILE_CLEAN_REGEX.test(normalizedPhone)) {
    errors.mobileNumber =
      lang === 'fa'
        ? 'شماره موبایل معتبر وارد کنید (مثال: 09123456789).'
        : lang === 'tr'
        ? 'Geçerli bir cep telefonu numarası giriniz.'
        : 'Please enter a valid mobile number (10–15 digits).';
  }

  const trimmedEmail = input.email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(trimmedEmail)) {
    errors.email =
      lang === 'fa'
        ? 'لطفاً آدرس ایمیل معتبر وارد کنید.'
        : lang === 'tr'
        ? 'Lütfen geçerli bir e-posta adresi giriniz.'
        : 'Please enter a valid business email address.';
  }

  if (input.city.trim().length < 2) {
    errors.city =
      lang === 'fa'
        ? 'لطفاً نام شهر محل فعالیت را وارد کنید.'
        : lang === 'tr'
        ? 'Lütfen faaliyet gösterdiğiniz şehri giriniz.'
        : 'Please enter your city of operation.';
  }

  if (!Array.isArray(input.partCategories) || input.partCategories.length === 0) {
    errors.partCategories =
      lang === 'fa'
        ? 'لطفاً حداقل یک دسته‌بندی قطعات رنو را انتخاب کنید.'
        : lang === 'tr'
        ? 'Lütfen en az bir Renault yedek parça kategorisi seçiniz.'
        : 'Please select at least one Renault spare parts category.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function filterSpareParts(parts: SparePart[], criteria: FilterCriteria): SparePart[] {
  const q = criteria.query.trim().toLowerCase();

  const filtered = parts.filter((part) => {
    if (criteria.model !== 'all' && !part.compatibleModels.includes(criteria.model)) {
      return false;
    }
    if (criteria.category !== 'all' && part.category !== criteria.category) {
      return false;
    }
    if (criteria.inStockOnly && part.stockCount <= 0) {
      return false;
    }
    if (!q) {
      return true;
    }

    const searchableFields = [
      part.oemCode,
      ...part.crossRefCodes,
      ...part.engineCodes,
      ...part.compatibleModels,
      part.name.fa,
      part.name.tr,
      part.name.en,
      part.shortDesc.fa,
      part.shortDesc.tr,
      part.shortDesc.en,
    ]
      .join(' ')
      .toLowerCase();

    return searchableFields.includes(q);
  });

  const sorted = [...filtered];
  if (criteria.sortBy === 'price-asc') {
    sorted.sort((a, b) => a.priceUsd - b.priceUsd);
  } else if (criteria.sortBy === 'price-desc') {
    sorted.sort((a, b) => b.priceUsd - a.priceUsd);
  } else if (criteria.sortBy === 'stock') {
    sorted.sort((a, b) => b.stockCount - a.stockCount);
  }

  return sorted;
}

export function paginateSpareParts(
  parts: SparePart[],
  page: number,
  limit: number
): {
  items: SparePart[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
} {
  const safeLimit = Math.max(1, Math.min(48, Math.floor(limit || 6)));
  const total = parts.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.max(1, Math.min(totalPages, Math.floor(page || 1)));
  const startIndex = (safePage - 1) * safeLimit;
  const items = parts.slice(startIndex, startIndex + safeLimit);

  return {
    items,
    total,
    page: safePage,
    limit: safeLimit,
    totalPages,
    hasMore: safePage < totalPages,
  };
}

/**
 * Merges a newly fetched page slice into already loaded items without duplicating part IDs.
 */
export function mergeIncrementalParts(
  existing: SparePart[],
  incoming: SparePart[]
): SparePart[] {
  if (existing.length === 0) return incoming;
  if (incoming.length === 0) return existing;

  const seen = new Set(existing.map((p) => p.id));
  const next = [...existing];
  for (const part of incoming) {
    if (!seen.has(part.id)) {
      seen.add(part.id);
      next.push(part);
    }
  }
  return next;
}

export function calculateCartTotals(
  cartItems: CartItem[],
  catalog: SparePart[],
  deliveryMethod: DeliveryMethod = 'standard'
) {
  const detailedItems = cartItems
    .map((item) => {
      const part = catalog.find((p) => p.id === item.partId);
      if (!part || item.quantity <= 0) return null;
      return {
        part,
        quantity: item.quantity,
        lineTotalUsd: part.priceUsd * item.quantity,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const itemCount = detailedItems.reduce((acc, item) => acc + item.quantity, 0);
  const subtotalUsd = detailedItems.reduce((acc, item) => acc + item.lineTotalUsd, 0);
  const shippingUsd =
    subtotalUsd === 0
      ? 0
      : deliveryMethod === 'express'
      ? subtotalUsd >= 250
        ? 0
        : 18
      : subtotalUsd >= 150
      ? 0
      : 12;
  const totalUsd = subtotalUsd + shippingUsd;

  return {
    detailedItems,
    itemCount,
    subtotalUsd,
    shippingUsd,
    totalUsd,
  };
}

export function resolveAppRoute(pathname: string, hash = ''): 'storefront' | 'admin' {
  const cleanPath = pathname.replace(/\/+$/, '').toLowerCase();
  const cleanHash = hash.replace(/\/+$/, '').toLowerCase();
  if (cleanPath === '/admin' || cleanPath.startsWith('/admin/') || cleanHash === '#/admin' || cleanHash.startsWith('#/admin/')) {
    return 'admin';
  }
  return 'storefront';
}

export function upsertSparePart(catalog: SparePart[], part: SparePart): SparePart[] {
  const idx = catalog.findIndex((p) => p.id === part.id);
  if (idx >= 0) {
    return catalog.map((p, i) => (i === idx ? part : p));
  }
  return [part, ...catalog];
}

export function deleteSparePartById(catalog: SparePart[], partId: string): SparePart[] {
  return catalog.filter((p) => p.id !== partId);
}

export function updatePartPricingAndStock(
  catalog: SparePart[],
  partId: string,
  updates: {
    priceUsd?: number;
    priceToman?: number;
    priceTry?: number;
    stockCount?: number;
    callForPrice?: boolean;
  }
): SparePart[] {
  return catalog.map((p) => {
    if (p.id !== partId) return p;
    return {
      ...p,
      priceUsd:
        typeof updates.priceUsd === 'number' && !Number.isNaN(updates.priceUsd) && updates.priceUsd >= 0
          ? updates.priceUsd
          : p.priceUsd,
      priceToman:
        typeof updates.priceToman === 'number' && !Number.isNaN(updates.priceToman) && updates.priceToman >= 0
          ? updates.priceToman
          : p.priceToman,
      priceTry:
        typeof updates.priceTry === 'number' && !Number.isNaN(updates.priceTry) && updates.priceTry >= 0
          ? Number(updates.priceTry.toFixed(2))
          : p.priceTry,
      stockCount:
        typeof updates.stockCount === 'number' && !Number.isNaN(updates.stockCount) && updates.stockCount >= 0
          ? Math.floor(updates.stockCount)
          : p.stockCount,
      callForPrice: typeof updates.callForPrice === 'boolean' ? updates.callForPrice : p.callForPrice,
    };
  });
}

export function validateAdminOrderStatus(status: string): status is OrderStatus {
  return (ORDER_STATUS_ALLOWLIST as readonly string[]).includes(status);
}

export function validateAdminSupplierStatus(status: string): status is SupplierStatus {
  return (SUPPLIER_STATUS_ALLOWLIST as readonly string[]).includes(status);
}

export function validateAdminWebpImagePath(raw?: string): boolean {
  if (!raw || raw.trim() === '') return true;
  const trimmed = raw.trim();
  if (trimmed.length > 255 || trimmed.includes('..') || /[\s"'<>]/.test(trimmed)) {
    return false;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return /^\/[A-Za-z0-9_/-]+\.webp$/i.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && /\.webp$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function validateAdminPartInput(
  input: AdminPartValidationInput,
  lang: Language
): AdminPartValidationResult {
  const errors: AdminPartValidationResult['errors'] = {};

  if (input.nameFa.trim().length < 2) {
    errors.nameFa =
      lang === 'fa'
        ? 'نام فارسی قطعه (حداقل ۲ کاراکتر) الزامی است.'
        : lang === 'tr'
        ? 'Farsça parça adı (en az 2 karakter) zorunludur.'
        : 'Persian part name (at least 2 characters) is required.';
  }

  if (input.nameTr.trim().length < 2) {
    errors.nameTr =
      lang === 'fa'
        ? 'نام ترکی استانبولی قطعه (حداقل ۲ کاراکتر) الزامی است.'
        : lang === 'tr'
        ? 'Türkçe parça adı (en az 2 karakter) zorunludur.'
        : 'Turkish part name (at least 2 characters) is required.';
  }

  if (input.nameEn.trim().length < 2) {
    errors.nameEn =
      lang === 'fa'
        ? 'نام انگلیسی قطعه (حداقل ۲ کاراکتر) الزامی است.'
        : lang === 'tr'
        ? 'İngilizce parça adı (en az 2 karakter) zorunludur.'
        : 'English part name (at least 2 characters) is required.';
  }

  const cleanOem = normalizeLocalizedDigits(input.oemCode).trim().toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9][A-Z0-9\-_/]{2,63}$/.test(cleanOem)) {
    errors.oemCode =
      lang === 'fa'
        ? 'کد فنی معتبر OEM وارد کنید (حداقل ۳ کاراکتر انگلیسی/عدد).'
        : lang === 'tr'
        ? 'Geçerli bir OEM parça kodu giriniz (en az 3 karakter).'
        : 'Enter a valid OEM code (3–64 alphanumeric/hyphen characters).';
  }

  const normalizedCategory = input.category.trim().toLowerCase();
  const isValidDynamicSlug =
    normalizedCategory !== 'all' && /^[a-z0-9][a-z0-9_-]{1,62}$/.test(normalizedCategory);
  if (!(CANONICAL_PART_CATEGORIES as readonly string[]).includes(normalizedCategory) && !isValidDynamicSlug) {
    errors.category =
      lang === 'fa'
        ? 'دسته‌بندی قطعه معتبر نیست.'
        : lang === 'tr'
        ? 'Geçersiz parça kategorisi.'
        : 'Select a valid spare part category.';
  }

  const validModels = Array.isArray(input.compatibleModels)
    ? input.compatibleModels.filter((m) => {
        const clean = String(m).trim().toLowerCase();
        return (
          (CANONICAL_RENAULT_MODELS as readonly string[]).includes(clean) ||
          (clean !== 'all' && /^[a-z0-9][a-z0-9_-]{1,96}$/.test(clean))
        );
      })
    : [];
  if (validModels.length === 0) {
    errors.compatibleModels =
      lang === 'fa'
        ? 'انتخاب حداقل یک مدل خودروی رنو الزامی است.'
        : lang === 'tr'
        ? 'En az bir uyumlu Renault araç modeli seçiniz.'
        : 'Select at least one compatible Renault vehicle model.';
  }

  if (typeof input.priceUsd !== 'number' || !Number.isFinite(input.priceUsd) || input.priceUsd < 0) {
    errors.priceUsd =
      lang === 'fa'
        ? 'قیمت قطعه باید عدد غیرمنفی معتبر باشد.'
        : lang === 'tr'
        ? 'Parça fiyatı negatif olmayan geçerli bir sayı olmalıdır.'
        : 'Price must be a valid non-negative decimal.';
  }

  if (
    input.priceToman !== undefined &&
    (typeof input.priceToman !== 'number' || !Number.isFinite(input.priceToman) || input.priceToman < 0)
  ) {
    errors.priceToman =
      lang === 'fa'
        ? 'قیمت تومان باید عدد صحیح غیرمنفی باشد.'
        : lang === 'tr'
        ? 'Toman fiyatı negatif olmayan tam sayı olmalıdır.'
        : 'Price (Toman) must be a non-negative integer.';
  }

  if (
    input.priceTry !== undefined &&
    (typeof input.priceTry !== 'number' || !Number.isFinite(input.priceTry) || input.priceTry < 0)
  ) {
    errors.priceTry =
      lang === 'fa'
        ? 'قیمت لیر ترکیه باید عدد غیرمنفی معتبر باشد.'
        : lang === 'tr'
        ? 'TL fiyatı negatif olmayan geçerli bir sayı olmalıdır.'
        : 'Price (TRY) must be a valid non-negative decimal.';
  }

  if (
    typeof input.stockCount !== 'number' ||
    !Number.isFinite(input.stockCount) ||
    !Number.isInteger(input.stockCount) ||
    input.stockCount < 0
  ) {
    errors.stockCount =
      lang === 'fa'
        ? 'موجودی انبار باید عدد صحیح غیرمنفی (۰ یا بیشتر) باشد.'
        : lang === 'tr'
        ? 'Stok adedi negatif olmayan bir tam sayı (0 veya üzeri) olmalıdır.'
        : 'Stock quantity must be a non-negative integer.';
  }

  if (!validateAdminWebpImagePath(input.imageUrl)) {
    errors.imageUrl =
      lang === 'fa'
        ? 'مسیر تصویر باید فایل WebP معتبر (مانند /assets/renault/prod_l90_disc.webp) باشد.'
        : lang === 'tr'
        ? 'Görsel yolu geçerli bir WebP dosyası olmalıdır (/assets/renault/prod_l90_disc.webp).'
        : 'Image path must be a safe relative or HTTPS .webp file.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}


