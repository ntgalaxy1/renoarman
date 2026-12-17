import { CurrencyCode, CurrencyRates, DeliveryMethod, Language, SparePart } from '../types/store';

export const DEFAULT_USD_TO_IRT_RATE = 65000;
export const DEFAULT_USD_TO_TRY_RATE = 34.5;
export const DEFAULT_IRT_TO_IRR_MULTIPLIER = 10;

export const STANDARD_SHIPPING_USD = 12;
export const EXPRESS_SHIPPING_USD = 18;
export const FREE_SHIPPING_THRESHOLD_USD = 150;

export const DEFAULT_CURRENCY_RATES: CurrencyRates = {
  baseCurrency: 'USD',
  usdToIrt: DEFAULT_USD_TO_IRT_RATE,
  usdToIrr: DEFAULT_USD_TO_IRT_RATE * DEFAULT_IRT_TO_IRR_MULTIPLIER,
  usdToTry: DEFAULT_USD_TO_TRY_RATE,
  irtToIrr: DEFAULT_IRT_TO_IRR_MULTIPLIER,
  pricingNote: {
    fa: 'قیمت‌گذاری شفاف بر پایه نرخ رسمی ارز فروشگاه (۱ دلار = ۶۵٬۰۰۰ تومان / ۶۵۰٬۰۰۰ ریال و ۳۴٫۵۰ لیر). قیمت‌های ثابت مدیریتی به‌صورت مشخص نمایش داده می‌شوند.',
    tr: 'Şeffaf fiyatlandırma mağazanın güncel döviz kuruna göre hesaplanır (1 USD = 34,50 TRY · 65.000 IRT / 650.000 IRR). Yönetici sabit fiyatları açıkça belirtilir.',
    en: 'Transparent pricing derived from official store exchange rates (1 USD = 65,000 IRT / 650,000 IRR · 34.50 TRY). Admin fixed currency overrides are explicitly labeled.',
  },
  updatedBy: 'system',
  updatedAt: '2026-12-17T00:00:00Z',
};

export const CURRENCY_OPTIONS: {
  code: CurrencyCode;
  symbol: string;
  shortLabel: { fa: string; tr: string; en: string };
  fullLabel: { fa: string; tr: string; en: string };
}[] = [
  {
    code: 'IRT',
    symbol: 'تومان',
    shortLabel: { fa: 'تومان', tr: 'IRT', en: 'IRT' },
    fullLabel: { fa: 'تومان ایران (IRT)', tr: 'İran Tomanı (IRT)', en: 'Iranian Toman (IRT)' },
  },
  {
    code: 'IRR',
    symbol: 'ریال',
    shortLabel: { fa: 'ریال', tr: 'IRR', en: 'IRR' },
    fullLabel: { fa: 'ریال ایران (IRR)', tr: 'İran Riyali (IRR)', en: 'Iranian Rial (IRR)' },
  },
  {
    code: 'USD',
    symbol: '$',
    shortLabel: { fa: 'دلار $', tr: 'USD $', en: 'USD $' },
    fullLabel: { fa: 'دلار آمریکا (USD)', tr: 'ABD Doları (USD)', en: 'US Dollar (USD)' },
  },
  {
    code: 'TRY',
    symbol: '₺',
    shortLabel: { fa: 'لیر ₺', tr: 'TRY ₺', en: 'TRY ₺' },
    fullLabel: { fa: 'لیر ترکیه (TRY)', tr: 'Türk Lirası (TRY)', en: 'Turkish Lira (TRY)' },
  },
];

export function isValidCurrencyCode(value: unknown): value is CurrencyCode {
  return value === 'IRT' || value === 'IRR' || value === 'USD' || value === 'TRY';
}

export function getDefaultCurrencyForLanguage(lang: Language): CurrencyCode {
  if (lang === 'fa') return 'IRT';
  if (lang === 'tr') return 'TRY';
  return 'USD';
}

export function sanitizeCurrencyRates(raw?: Partial<CurrencyRates> | null): CurrencyRates {
  const usdToIrt =
    raw && typeof raw.usdToIrt === 'number' && Number.isFinite(raw.usdToIrt) && raw.usdToIrt >= 1000
      ? Math.round(raw.usdToIrt)
      : DEFAULT_USD_TO_IRT_RATE;
  const usdToTry =
    raw && typeof raw.usdToTry === 'number' && Number.isFinite(raw.usdToTry) && raw.usdToTry >= 1
      ? Number(raw.usdToTry.toFixed(4))
      : DEFAULT_USD_TO_TRY_RATE;
  const irtToIrr = DEFAULT_IRT_TO_IRR_MULTIPLIER;

  return {
    baseCurrency: 'USD',
    usdToIrt,
    usdToIrr: usdToIrt * irtToIrr,
    usdToTry,
    irtToIrr,
    pricingNote: raw?.pricingNote
      ? {
          fa: raw.pricingNote.fa || DEFAULT_CURRENCY_RATES.pricingNote.fa,
          tr: raw.pricingNote.tr || DEFAULT_CURRENCY_RATES.pricingNote.tr,
          en: raw.pricingNote.en || DEFAULT_CURRENCY_RATES.pricingNote.en,
        }
      : DEFAULT_CURRENCY_RATES.pricingNote,
    updatedBy: raw?.updatedBy || DEFAULT_CURRENCY_RATES.updatedBy,
    updatedAt: raw?.updatedAt || DEFAULT_CURRENCY_RATES.updatedAt,
  };
}

export interface ResolvedPartPrices {
  usd: number;
  irt: number;
  irr: number;
  tryAmount: number;
  isTomanOverride: boolean;
  isTryOverride: boolean;
}

/**
 * Resolves exact unit pricing in all 4 supported display units (USD, IRT, IRR, TRY).
 * Uses explicit admin currency overrides when set and valid (> 0); otherwise computes
 * deterministically from base USD price and active official exchange rates.
 */
export function resolvePartPrices(
  part: Pick<SparePart, 'priceUsd' | 'priceToman' | 'priceTry'>,
  rates: CurrencyRates = DEFAULT_CURRENCY_RATES
): ResolvedPartPrices {
  const safeRates = sanitizeCurrencyRates(rates);
  const usd = Number.isFinite(part.priceUsd) && part.priceUsd >= 0 ? Number(part.priceUsd.toFixed(2)) : 0;

  const autoIrt = Math.round(usd * safeRates.usdToIrt);
  const hasExplicitToman =
    typeof part.priceToman === 'number' && Number.isFinite(part.priceToman) && part.priceToman > 0;
  const irt = hasExplicitToman ? Math.round(part.priceToman as number) : autoIrt;
  const irr = irt * safeRates.irtToIrr;
  const isTomanOverride = hasExplicitToman && Math.abs(irt - autoIrt) >= 1000;

  const autoTry = Number((usd * safeRates.usdToTry).toFixed(2));
  const hasExplicitTry =
    typeof part.priceTry === 'number' && Number.isFinite(part.priceTry) && part.priceTry > 0;
  const tryAmount = hasExplicitTry ? Number((part.priceTry as number).toFixed(2)) : autoTry;
  const isTryOverride = hasExplicitTry && Math.abs(tryAmount - autoTry) >= 0.5;

  return {
    usd,
    irt,
    irr,
    tryAmount,
    isTomanOverride,
    isTryOverride,
  };
}

export function convertUsdAmount(
  amountUsd: number,
  currency: CurrencyCode,
  rates: CurrencyRates = DEFAULT_CURRENCY_RATES
): number {
  const safeRates = sanitizeCurrencyRates(rates);
  const usd = Number.isFinite(amountUsd) && amountUsd >= 0 ? amountUsd : 0;
  if (currency === 'USD') return Number(usd.toFixed(2));
  if (currency === 'TRY') return Number((usd * safeRates.usdToTry).toFixed(2));
  const irt = Math.round(usd * safeRates.usdToIrt);
  return currency === 'IRR' ? irt * safeRates.irtToIrr : irt;
}

export function formatCurrencyAmount(
  amount: number,
  currency: CurrencyCode,
  lang: Language
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === 'USD') {
    const formatted = safe.toLocaleString('en-US', {
      minimumFractionDigits: Number.isInteger(safe) ? 0 : 2,
      maximumFractionDigits: 2,
    });
    return `$${formatted}`;
  }
  if (currency === 'TRY') {
    const locale = lang === 'tr' ? 'tr-TR' : 'en-US';
    const formatted = safe.toLocaleString(locale, {
      minimumFractionDigits: Number.isInteger(safe) ? 0 : 2,
      maximumFractionDigits: 2,
    });
    return lang === 'fa' ? `${formatted} لیر` : `₺${formatted}`;
  }
  if (currency === 'IRR') {
    const rounded = Math.round(safe);
    if (lang === 'fa') {
      return `${rounded.toLocaleString('fa-IR')} ریال`;
    }
    return `${rounded.toLocaleString('en-US')} IRR`;
  }
  // IRT (Toman)
  const rounded = Math.round(safe);
  if (lang === 'fa') {
    return `${rounded.toLocaleString('fa-IR')} تومان`;
  }
  return `${rounded.toLocaleString('en-US')} IRT`;
}

export function formatPartPrimaryPrice(
  part: Pick<SparePart, 'priceUsd' | 'priceToman' | 'priceTry' | 'callForPrice'>,
  currency: CurrencyCode,
  lang: Language,
  rates: CurrencyRates = DEFAULT_CURRENCY_RATES
): string {
  if (part.callForPrice) {
    if (lang === 'fa') return 'استعلام قیمت لحظه‌ای';
    if (lang === 'tr') return 'Anlık Fiyat Sorunuz';
    return 'Call for Price';
  }
  const resolved = resolvePartPrices(part, rates);
  if (currency === 'IRT') return formatCurrencyAmount(resolved.irt, 'IRT', lang);
  if (currency === 'IRR') return formatCurrencyAmount(resolved.irr, 'IRR', lang);
  if (currency === 'TRY') return formatCurrencyAmount(resolved.tryAmount, 'TRY', lang);
  return formatCurrencyAmount(resolved.usd, 'USD', lang);
}

export function formatPartSecondaryReference(
  part: Pick<SparePart, 'priceUsd' | 'priceToman' | 'priceTry' | 'callForPrice'>,
  activeCurrency: CurrencyCode,
  lang: Language,
  rates: CurrencyRates = DEFAULT_CURRENCY_RATES
): string {
  if (part.callForPrice) return '';
  const resolved = resolvePartPrices(part, rates);
  if (activeCurrency === 'IRT') {
    return `${formatCurrencyAmount(resolved.usd, 'USD', lang)} · ${formatCurrencyAmount(resolved.tryAmount, 'TRY', lang)}`;
  }
  if (activeCurrency === 'IRR') {
    return `${formatCurrencyAmount(resolved.irt, 'IRT', lang)} · ${formatCurrencyAmount(resolved.usd, 'USD', lang)}`;
  }
  if (activeCurrency === 'TRY') {
    return `${formatCurrencyAmount(resolved.usd, 'USD', lang)} · ${formatCurrencyAmount(resolved.irt, 'IRT', lang)}`;
  }
  return `${formatCurrencyAmount(resolved.irt, 'IRT', lang)} · ${formatCurrencyAmount(resolved.tryAmount, 'TRY', lang)}`;
}

export interface TriCurrencyCartTotals {
  itemCount: number;
  subtotalUsd: number;
  shippingUsd: number;
  totalUsd: number;
  subtotalIrt: number;
  shippingIrt: number;
  totalIrt: number;
  subtotalIrr: number;
  shippingIrr: number;
  totalIrr: number;
  subtotalTry: number;
  shippingTry: number;
  totalTry: number;
  freeShippingThresholdUsd: number;
  remainingForFreeShippingUsd: number;
}

export function calculateTriCurrencyTotals(
  items: { part: Pick<SparePart, 'priceUsd' | 'priceToman' | 'priceTry'>; quantity: number }[],
  deliveryMethod: DeliveryMethod = 'standard',
  rates: CurrencyRates = DEFAULT_CURRENCY_RATES
): TriCurrencyCartTotals {
  const safeRates = sanitizeCurrencyRates(rates);
  let itemCount = 0;
  let subtotalUsd = 0;
  let subtotalIrt = 0;
  let subtotalTry = 0;

  for (const line of items) {
    const qty = Math.max(0, Math.floor(line.quantity));
    if (qty <= 0) continue;
    const p = resolvePartPrices(line.part, safeRates);
    itemCount += qty;
    subtotalUsd += p.usd * qty;
    subtotalIrt += p.irt * qty;
    subtotalTry += p.tryAmount * qty;
  }

  subtotalUsd = Number(subtotalUsd.toFixed(2));
  subtotalIrt = Math.round(subtotalIrt);
  subtotalTry = Number(subtotalTry.toFixed(2));

  const shippingUsd =
    subtotalUsd === 0
      ? 0
      : deliveryMethod === 'express'
      ? EXPRESS_SHIPPING_USD
      : subtotalUsd >= FREE_SHIPPING_THRESHOLD_USD
      ? 0
      : STANDARD_SHIPPING_USD;

  const shippingIrt = Math.round(shippingUsd * safeRates.usdToIrt);
  const shippingTry = Number((shippingUsd * safeRates.usdToTry).toFixed(2));

  const totalUsd = Number((subtotalUsd + shippingUsd).toFixed(2));
  const totalIrt = subtotalIrt + shippingIrt;
  const totalTry = Number((subtotalTry + shippingTry).toFixed(2));

  return {
    itemCount,
    subtotalUsd,
    shippingUsd,
    totalUsd,
    subtotalIrt,
    shippingIrt,
    totalIrt,
    subtotalIrr: subtotalIrt * safeRates.irtToIrr,
    shippingIrr: shippingIrt * safeRates.irtToIrr,
    totalIrr: totalIrt * safeRates.irtToIrr,
    subtotalTry,
    shippingTry,
    totalTry,
    freeShippingThresholdUsd: FREE_SHIPPING_THRESHOLD_USD,
    remainingForFreeShippingUsd: Math.max(0, Number((FREE_SHIPPING_THRESHOLD_USD - subtotalUsd).toFixed(2))),
  };
}

export function pickAmountByCurrency(
  amounts: { usd: number; irt: number; irr: number; tryAmount: number },
  currency: CurrencyCode
): number {
  if (currency === 'IRT') return amounts.irt;
  if (currency === 'IRR') return amounts.irr;
  if (currency === 'TRY') return amounts.tryAmount;
  return amounts.usd;
}
