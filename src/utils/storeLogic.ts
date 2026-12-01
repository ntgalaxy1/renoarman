import {
  CartItem,
  FilterCriteria,
  Language,
  ProfileUpdateInput,
  RegistrationInput,
  SparePart,
  ValidationResult,
} from '../types/store';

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

export function validateRegistrationInput(
  input: RegistrationInput,
  lang: Language
): ValidationResult {
  const errors: ValidationResult['errors'] = {};

  const trimmedName = input.fullName.trim();
  const nameWords = trimmedName.split(/\s+/).filter(Boolean);
  if (trimmedName.length < 4 || nameWords.length < 2) {
    errors.fullName =
      lang === 'fa'
        ? 'لطفاً اسم و فامیل کامل خود را (حداقل دو بخش) وارد کنید.'
        : lang === 'tr'
        ? 'Lütfen adınızı ve soyadınızı eksiksiz giriniz (en az iki kelime).'
        : 'Please enter your full first and last name (at least two words).';
  }

  const normalizedPhone = input.mobileNumber.replace(/[\s\-()]/g, '');
  if (!MOBILE_CLEAN_REGEX.test(normalizedPhone)) {
    errors.mobileNumber =
      lang === 'fa'
        ? 'شماره موبایل معتبر وارد کنید (مثال: +989123456789 یا 09123456789).'
        : lang === 'tr'
        ? 'Geçerli bir cep telefonu numarası giriniz (Örn: +905321234567 veya 05321234567).'
        : 'Enter a valid mobile number with country or area code (10–15 digits).';
  }

  const trimmedAddress = input.fullAddress.trim();
  if (trimmedAddress.length < 12) {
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
  if (pwd.length < 8 || !hasLetter || !hasDigit) {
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

export function calculateCartTotals(cartItems: CartItem[], catalog: SparePart[]) {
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
  const shippingUsd = subtotalUsd === 0 ? 0 : subtotalUsd >= 150 ? 0 : 12;
  const totalUsd = subtotalUsd + shippingUsd;

  return {
    detailedItems,
    itemCount,
    subtotalUsd,
    shippingUsd,
    totalUsd,
  };
}
