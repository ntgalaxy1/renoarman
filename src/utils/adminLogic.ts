import {
  BulkPricingRule,
  CategoryRecord,
  CustomerOrder,
  Language,
  PaymentRecord,
  SparePart,
  SvgDiagramType,
} from '../types/store';
import { normalizeLocalizedDigits } from './storeLogic';

export const DEFAULT_TOMAN_RATE = 65000;

export const DEFAULT_CATEGORIES: CategoryRecord[] = [
  {
    id: 1,
    slug: 'filters',
    name: { fa: 'سیستم تهویه', tr: 'Klima ve Filtreler', en: 'HVAC & Filters' },
    imageWebp: '/assets/renault/cat_cooling.webp',
    accentIcon: 'filters',
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 2,
    slug: 'transmission',
    name: { fa: 'گیربکس', tr: 'Şanzıman', en: 'Gearbox' },
    imageWebp: '/assets/renault/cat_gearbox.webp',
    accentIcon: 'clutch',
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 3,
    slug: 'body',
    name: { fa: 'بدنه و کابین', tr: 'Kaporta ve Kabin', en: 'Body & Cabin' },
    imageWebp: '/assets/renault/cat_body.webp',
    accentIcon: 'radiator',
    sortOrder: 3,
    isActive: true,
  },
  {
    id: 4,
    slug: 'engine',
    name: { fa: 'موتوری', tr: 'Motor Parçaları', en: 'Engine Parts' },
    imageWebp: '/assets/renault/cat_engine.webp',
    accentIcon: 'timing',
    sortOrder: 4,
    isActive: true,
  },
  {
    id: 5,
    slug: 'ignition',
    name: { fa: 'برقی', tr: 'Elektrik ve Ateşleme', en: 'Electrical' },
    imageWebp: '/assets/renault/cat_electrical.webp',
    accentIcon: 'ignition',
    sortOrder: 5,
    isActive: true,
  },
  {
    id: 6,
    slug: 'suspension',
    name: { fa: 'جلوبندی', tr: 'Ön Takım', en: 'Suspension' },
    imageWebp: '/assets/renault/cat_suspension.webp',
    accentIcon: 'suspension',
    sortOrder: 6,
    isActive: true,
  },
  {
    id: 7,
    slug: 'brakes',
    name: { fa: 'سیستم ترمز', tr: 'Fren Sistemi', en: 'Brake System' },
    imageWebp: '/assets/renault/cat_brakes.webp',
    accentIcon: 'brakes',
    sortOrder: 7,
    isActive: true,
  },
];

export interface StudioVisualPreset {
  id: string;
  label: { fa: string; tr: string; en: string };
  imageWebp: string | null;
  accentIcon: SvgDiagramType;
}

export const STUDIO_VISUAL_PRESETS: readonly StudioVisualPreset[] = [
  {
    id: 'engine',
    label: { fa: 'استودیو موتوری', tr: 'Motor Stüdyo', en: 'Engine Studio' },
    imageWebp: '/assets/renault/cat_engine.webp',
    accentIcon: 'timing',
  },
  {
    id: 'brakes',
    label: { fa: 'استودیو ترمز', tr: 'Fren Stüdyo', en: 'Brakes Studio' },
    imageWebp: '/assets/renault/cat_brakes.webp',
    accentIcon: 'brakes',
  },
  {
    id: 'suspension',
    label: { fa: 'استودیو جلوبندی', tr: 'Süspansiyon Stüdyo', en: 'Suspension Studio' },
    imageWebp: '/assets/renault/cat_suspension.webp',
    accentIcon: 'suspension',
  },
  {
    id: 'electrical',
    label: { fa: 'استودیو برق و سنسور', tr: 'Elektrik Stüdyo', en: 'Electrical Studio' },
    imageWebp: '/assets/renault/cat_electrical.webp',
    accentIcon: 'ignition',
  },
  {
    id: 'gearbox',
    label: { fa: 'استودیو گیربکس', tr: 'Şanzıman Stüdyo', en: 'Gearbox Studio' },
    imageWebp: '/assets/renault/cat_gearbox.webp',
    accentIcon: 'clutch',
  },
  {
    id: 'cooling',
    label: { fa: 'استودیو تهویه و فیلتر', tr: 'Klima & Filtre Stüdyo', en: 'HVAC & Filters Studio' },
    imageWebp: '/assets/renault/cat_cooling.webp',
    accentIcon: 'filters',
  },
  {
    id: 'body',
    label: { fa: 'استودیو بدنه و کابین', tr: 'Kaporta Stüdyo', en: 'Body & Cabin Studio' },
    imageWebp: '/assets/renault/cat_body.webp',
    accentIcon: 'radiator',
  },
  {
    id: 'auto_studio_turbo',
    label: { fa: 'آیکون استودیو مشکی-طلایی (توربو)', tr: 'Siyah-Altın Stüdyo (Turbo)', en: 'Auto Dark-Gold Studio (Turbo)' },
    imageWebp: null,
    accentIcon: 'turbo',
  },
  {
    id: 'auto_studio_alternator',
    label: { fa: 'آیکون استودیو مشکی-طلایی (دینام/سنسور)', tr: 'Siyah-Altın Stüdyo (Sensör)', en: 'Auto Dark-Gold Studio (Sensor)' },
    imageWebp: null,
    accentIcon: 'alternator',
  },
];

export function sanitizeCategorySlug(raw: string): string {
  const ascii = normalizeLocalizedDigits(raw)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 62);
  if (ascii === 'all' || !/^[a-z0-9][a-z0-9_-]{1,62}$/.test(ascii)) {
    return '';
  }
  return ascii;
}

export function validateAdminPasswordChange(
  input: { currentPassword: string; newPassword: string; confirmPassword: string },
  lang: Language
): { valid: boolean; error?: string } {
  if (!input.currentPassword || input.currentPassword.length === 0) {
    return {
      valid: false,
      error:
        lang === 'fa'
          ? 'وارد کردن رمز عبور فعلی الزامی است.'
          : lang === 'tr'
          ? 'Mevcut şifreyi girmeniz zorunludur.'
          : 'Current password is required.',
    };
  }
  if (
    input.newPassword.length < 8 ||
    input.newPassword.length > 128 ||
    !/[A-Za-z]/.test(input.newPassword) ||
    !/[0-9]/.test(input.newPassword)
  ) {
    return {
      valid: false,
      error:
        lang === 'fa'
          ? 'رمز عبور جدید باید حداقل ۸ کاراکتر و شامل حرف انگلیسی و عدد باشد.'
          : lang === 'tr'
          ? 'Yeni şifre en az 8 karakter, en az bir harf ve bir rakam içermelidir.'
          : 'New password must be at least 8 characters and include a letter and a number.',
    };
  }
  if (input.newPassword !== input.confirmPassword) {
    return {
      valid: false,
      error:
        lang === 'fa'
          ? 'تکرار رمز عبور جدید با رمز واردشده مطابقت ندارد.'
          : lang === 'tr'
          ? 'Yeni şifre tekrarı eşleşmiyor.'
          : 'New password confirmation does not match.',
    };
  }
  if (input.newPassword === input.currentPassword) {
    return {
      valid: false,
      error:
        lang === 'fa'
          ? 'رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد.'
          : lang === 'tr'
          ? 'Yeni şifre mevcut şifreden farklı olmalıdır.'
          : 'New password must be different from the current password.',
    };
  }
  return { valid: true };
}

export function applyBulkPricingRule(
  parts: SparePart[],
  rule: BulkPricingRule
): { updated: SparePart[]; affectedCount: number } {
  const tomanRate = Math.max(1, Math.round(rule.tomanRate ?? DEFAULT_TOMAN_RATE));
  let affectedCount = 0;

  const updated = parts.map((part) => {
    const matchesCategory = rule.category === 'all' || part.category === rule.category;
    const matchesModel =
      rule.model === 'all' || part.compatibleModels.includes(rule.model);
    if (!matchesCategory || !matchesModel) {
      return part;
    }

    affectedCount += 1;

    if (rule.adjustmentType === 'call_for_price') {
      return {
        ...part,
        callForPrice: Boolean(rule.callForPrice),
      };
    }

    const baseToman = part.priceToman ?? Math.round(part.priceUsd * tomanRate);

    if (rule.adjustmentType === 'percent') {
      const clampedPct = Math.max(-90, Math.min(500, rule.value));
      const factor = 1 + clampedPct / 100;
      const nextUsd = Math.max(0, Math.round(part.priceUsd * factor * 100) / 100);
      const nextToman = Math.max(0, Math.round(baseToman * factor));
      return {
        ...part,
        priceUsd: nextUsd,
        priceToman: nextToman,
      };
    }

    if (rule.adjustmentType === 'fixed_toman') {
      const deltaToman = Math.round(rule.value);
      const nextToman = Math.max(0, baseToman + deltaToman);
      const nextUsd = Math.max(0, Math.round((nextToman / tomanRate) * 100) / 100);
      return {
        ...part,
        priceUsd: nextUsd,
        priceToman: nextToman,
      };
    }

    // fixed_usd
    const nextUsd = Math.max(0, Math.round((part.priceUsd + rule.value) * 100) / 100);
    const nextToman = Math.max(0, Math.round(baseToman + rule.value * tomanRate));
    return {
      ...part,
      priceUsd: nextUsd,
      priceToman: nextToman,
    };
  });

  return { updated, affectedCount };
}

export interface AdminKpiSummary {
  totalUsers: number;
  activeParts: number;
  lowStockParts: number;
  outOfStockParts: number;
  pendingOrders: number;
  totalOrders: number;
  verifiedRevenueToman: number;
  verifiedRevenueUsd: number;
  pendingPayments: number;
}

export function computeAdminKpis(input: {
  usersCount: number;
  parts: SparePart[];
  orders: CustomerOrder[];
  payments: PaymentRecord[];
}): AdminKpiSummary {
  const activeParts = input.parts.filter((p) => p.isActive !== false).length;
  const lowStockParts = input.parts.filter((p) => p.stockCount > 0 && p.stockCount <= 5).length;
  const outOfStockParts = input.parts.filter((p) => p.stockCount === 0).length;
  const pendingOrders = input.orders.filter((o) =>
    o.status === 'pending' || o.status === 'paid' || o.status === 'preparing'
  ).length;

  let verifiedRevenueToman = 0;
  let verifiedRevenueUsd = 0;
  let pendingPayments = 0;

  for (const pay of input.payments) {
    if (pay.status === 'approved') {
      verifiedRevenueToman += Math.max(0, pay.amountToman || 0);
      verifiedRevenueUsd += Math.max(0, pay.amountUsd || 0);
    } else if (pay.status === 'pending') {
      pendingPayments += 1;
    }
  }

  return {
    totalUsers: Math.max(0, input.usersCount),
    activeParts,
    lowStockParts,
    outOfStockParts,
    pendingOrders,
    totalOrders: input.orders.length,
    verifiedRevenueToman,
    verifiedRevenueUsd: Math.round(verifiedRevenueUsd * 100) / 100,
    pendingPayments,
  };
}

export function validateTrackingCode(raw: string): string {
  const cleaned = normalizeLocalizedDigits(raw)
    .trim()
    .replace(/[\x00-\x1F\x7F<>"]/g, '')
    .slice(0, 80);
  return cleaned;
}

export function escapeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection (CSV injection)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvContent(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  // UTF-8 BOM ensures Persian/Turkish characters open cleanly in Excel
  return `\uFEFF${lines.join('\r\n')}`;
}
