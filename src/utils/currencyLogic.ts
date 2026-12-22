import {
  CurrencyCode,
  CurrencyRates,
  DeliveryMethod,
  Language,
  RateMode,
  SparePart,
} from '../types/store';

export const DEFAULT_USD_TO_IRT_RATE = 298000;
export const DEFAULT_USD_TO_TRY_RATE = 38.0;
export const DEFAULT_TRY_TO_IRT_RATE = Number((DEFAULT_USD_TO_IRT_RATE / DEFAULT_USD_TO_TRY_RATE).toFixed(2));
export const DEFAULT_IRT_TO_IRR_MULTIPLIER = 10;
export const DEFAULT_BASE_CURRENCY: 'IRT' | 'USD' = 'IRT';
export const DEFAULT_CACHE_TTL_SECONDS = 90;

export const STANDARD_SHIPPING_USD = 12;
export const EXPRESS_SHIPPING_USD = 18;
export const FREE_SHIPPING_THRESHOLD_USD = 150;

export const DEFAULT_CURRENCY_RATES: CurrencyRates = {
  baseCurrency: DEFAULT_BASE_CURRENCY,
  rateMode: 'live',
  usdToIrt: DEFAULT_USD_TO_IRT_RATE,
  usdToIrr: DEFAULT_USD_TO_IRT_RATE * DEFAULT_IRT_TO_IRR_MULTIPLIER,
  usdToTry: DEFAULT_USD_TO_TRY_RATE,
  tryToIrt: DEFAULT_TRY_TO_IRT_RATE,
  tryToIrr: Number((DEFAULT_TRY_TO_IRT_RATE * DEFAULT_IRT_TO_IRR_MULTIPLIER).toFixed(2)),
  irtToIrr: DEFAULT_IRT_TO_IRR_MULTIPLIER,
  marginPercent: 0,
  cacheTtlSeconds: DEFAULT_CACHE_TTL_SECONDS,
  source: 'live_feed',
  cached: false,
  fetchedAt: '2026-12-17T00:00:00Z',
  pricingNote: {
    fa: 'قیمت‌های دلاری ($) و لیر ترکیه (₺) به‌صورت لحظه‌ای از نرخ روز ارز محاسبه شده و هنگام ثبت سفارش در فاکتور تثبیت می‌شوند.',
    tr: 'USD ($) ve Türk Lirası (₺) fiyatları güncel canlı döviz kurlarına göre anlık hesaplanır ve sipariş anında sabitlenir.',
    en: 'USD ($) and Turkish Lira (₺) prices recalculate dynamically from live exchange rates and lock at checkout.',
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
  const tryToIrt = Number((usdToIrt / usdToTry).toFixed(2));
  const tryToIrr = Number((tryToIrt * irtToIrr).toFixed(2));

  const baseCurrency: 'IRT' | 'USD' =
    raw?.baseCurrency === 'USD' ? 'USD' : 'IRT';

  const rateMode: RateMode = raw?.rateMode === 'manual' ? 'manual' : 'live';

  const marginPercent =
    raw && typeof raw.marginPercent === 'number' && Number.isFinite(raw.marginPercent)
      ? Math.max(-25, Math.min(50, Number(raw.marginPercent.toFixed(2))))
      : 0;

  const cacheTtlSeconds =
    raw && typeof raw.cacheTtlSeconds === 'number' && Number.isFinite(raw.cacheTtlSeconds)
      ? Math.max(30, Math.min(120, Math.round(raw.cacheTtlSeconds)))
      : DEFAULT_CACHE_TTL_SECONDS;

  const updatedAt = raw?.updatedAt || DEFAULT_CURRENCY_RATES.updatedAt;
  const fetchedAt = raw?.fetchedAt || updatedAt;

  return {
    baseCurrency,
    rateMode,
    usdToIrt,
    usdToIrr: usdToIrt * irtToIrr,
    usdToTry,
    tryToIrt,
    tryToIrr,
    irtToIrr,
    marginPercent,
    cacheTtlSeconds,
    source: raw?.source || (rateMode === 'manual' ? 'manual_admin' : 'live_feed'),
    cached: Boolean(raw?.cached),
    fetchedAt,
    pricingNote: raw?.pricingNote
      ? {
          fa: raw.pricingNote.fa || DEFAULT_CURRENCY_RATES.pricingNote.fa,
          tr: raw.pricingNote.tr || DEFAULT_CURRENCY_RATES.pricingNote.tr,
          en: raw.pricingNote.en || DEFAULT_CURRENCY_RATES.pricingNote.en,
        }
      : DEFAULT_CURRENCY_RATES.pricingNote,
    updatedBy: raw?.updatedBy || DEFAULT_CURRENCY_RATES.updatedBy,
    updatedAt,
    ...(raw?.version ? { version: String(raw.version) } : {}),
    ...(raw?.hash ? { hash: String(raw.hash) } : raw?.version ? { hash: String(raw.version) } : {}),
  };
}

export interface ResolvedPartPrices {
  usd: number;
  irt: number;
  irr: number;
  tryAmount: number;
  isTomanOverride: boolean;
  isTryOverride: boolean;
  isLiveConverted: boolean;
  baseCurrency: 'IRT' | 'USD';
}

/**
 * Resolves exact unit pricing in all 4 supported display units (USD, IRT, IRR, TRY)
 * dynamically in real time from active live exchange rates:
 *
 * - In `'IRT'` base mode (default): Toman (`priceToman`) is the authoritative local reference price.
 *   Both `USD = round2((irt / usdToIrt) * marginFactor)` and
 *   `TRY = round2((irt / tryToIrt) * marginFactor)` recalculate immediately whenever
 *   live `usdToIrt` (e.g., 1 USD = 298,000 IRT), `usdToTry`, or `tryToIrt` updates.
 * - In `'USD'` base mode: USD (`priceUsd`) is the reference price.
 *   `IRT = round(usd * usdToIrt * marginFactor)` and `TRY = round2(usd * usdToTry * marginFactor)`
 *   recalculate immediately whenever live exchange rates update.
 */
export function resolvePartPrices(
  part: Pick<SparePart, 'priceUsd' | 'priceToman' | 'priceTry'>,
  rates: CurrencyRates = DEFAULT_CURRENCY_RATES
): ResolvedPartPrices {
  const safeRates = sanitizeCurrencyRates(rates);
  const storedUsd =
    Number.isFinite(part.priceUsd) && part.priceUsd >= 0 ? Number(part.priceUsd.toFixed(2)) : 0;
  const hasStoredToman =
    typeof part.priceToman === 'number' && Number.isFinite(part.priceToman) && part.priceToman > 0;
  const marginFactor = Math.max(0.5, 1 + safeRates.marginPercent / 100);

  if (safeRates.baseCurrency === 'USD') {
    const usd = storedUsd;
    const irt = Math.round(usd * safeRates.usdToIrt * marginFactor);
    const irr = irt * safeRates.irtToIrr;
    const tryAmount = Number((usd * safeRates.usdToTry * marginFactor).toFixed(2));

    return {
      usd,
      irt,
      irr,
      tryAmount,
      isTomanOverride: false,
      isTryOverride: false,
      isLiveConverted: true,
      baseCurrency: 'USD',
    };
  }

  // Default 'IRT' base mode: Toman is the reference, USD and TRY recalculate dynamically from live rates
  const irt = hasStoredToman
    ? Math.round(part.priceToman as number)
    : Math.round(storedUsd * safeRates.usdToIrt);
  const irr = irt * safeRates.irtToIrr;
  const usd = Number(((irt / safeRates.usdToIrt) * marginFactor).toFixed(2));
  const tryAmount = Number(((irt / safeRates.tryToIrt) * marginFactor).toFixed(2));

  return {
    usd,
    irt,
    irr,
    tryAmount,
    isTomanOverride: false,
    isTryOverride: false,
    isLiveConverted: true,
    baseCurrency: 'IRT',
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

export function convertIrtAmount(
  amountIrt: number,
  currency: CurrencyCode,
  rates: CurrencyRates = DEFAULT_CURRENCY_RATES
): number {
  const safeRates = sanitizeCurrencyRates(rates);
  const irt = Number.isFinite(amountIrt) && amountIrt >= 0 ? Math.round(amountIrt) : 0;
  if (currency === 'IRT') return irt;
  if (currency === 'IRR') return irt * safeRates.irtToIrr;
  if (currency === 'USD') return Number((irt / safeRates.usdToIrt).toFixed(2));
  return Number((irt / safeRates.tryToIrt).toFixed(2));
}

export function formatCurrencyAmount(
  amount: number,
  currency: CurrencyCode,
  lang: Language
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === 'USD') {
    const formatted = safe.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `$${formatted}`;
  }
  if (currency === 'TRY') {
    const locale = lang === 'tr' ? 'tr-TR' : 'en-US';
    const formatted = safe.toLocaleString(locale, {
      minimumFractionDigits: 2,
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

export function formatLiveRateSummary(rates: CurrencyRates, lang: Language): string {
  const safe = sanitizeCurrencyRates(rates);
  const usdIrtStr =
    lang === 'fa'
      ? Math.round(safe.usdToIrt).toLocaleString('fa-IR')
      : Math.round(safe.usdToIrt).toLocaleString('en-US');
  const tryIrtStr =
    lang === 'fa'
      ? Math.round(safe.tryToIrt).toLocaleString('fa-IR')
      : Math.round(safe.tryToIrt).toLocaleString('en-US');
  const usdTryStr = safe.usdToTry.toFixed(2);

  if (lang === 'fa') {
    return `۱ دلار = ${usdIrtStr} تومان · ۱ لیر = ${tryIrtStr} تومان · ۱ دلار = ${usdTryStr} لیر`;
  }
  if (lang === 'tr') {
    return `1 USD = ${usdIrtStr} IRT · 1 TRY = ${tryIrtStr} IRT · 1 USD = ${usdTryStr} TRY`;
  }
  return `1 USD = ${usdIrtStr} IRT · 1 TRY = ${tryIrtStr} IRT · 1 USD = ${usdTryStr} TRY`;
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
