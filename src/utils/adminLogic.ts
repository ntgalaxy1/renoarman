import {
  BulkPricingRule,
  CategoryRecord,
  CustomerOrder,
  Language,
  PaymentRecord,
  SparePart,
  SvgDiagramType,
  VehicleRecord,
} from '../types/store';
import { normalizeLocalizedDigits } from './storeLogic';

export const DEFAULT_TOMAN_RATE = 298000;
export const DEFAULT_TRY_RATE = 38.0;

export const DEFAULT_VEHICLES: VehicleRecord[] = [
  {
    id: 1,
    slug: 'l90',
    name: { fa: 'لوازم یدکی رنو ال 90', tr: 'Renault L90 Yedek Parça', en: 'Renault L90 Spare Parts' },
    shortName: { fa: 'رنو ال 90', tr: 'Renault L90', en: 'Renault L90' },
    yearRange: '2007–2024',
    engineSummary: 'K4M 1.6 16V · JH3 / DP2',
    imagePath: '/assets/renault/car_renault_l90.webp',
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 2,
    slug: 'sandero',
    name: { fa: 'لوازم یدکی رنو ساندرو', tr: 'Renault Sandero Yedek Parça', en: 'Renault Sandero Spare Parts' },
    shortName: { fa: 'رنو ساندرو', tr: 'Renault Sandero', en: 'Renault Sandero' },
    yearRange: '2015–2025',
    engineSummary: 'K4M 1.6 16V · H4M · DP2',
    imagePath: '/assets/renault/car_renault_sandero.webp',
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 3,
    slug: 'megane',
    name: { fa: 'لوازم یدکی رنو مگان', tr: 'Renault Megane Yedek Parça', en: 'Renault Megane Spare Parts' },
    shortName: { fa: 'رنو مگان', tr: 'Renault Megane', en: 'Renault Megane' },
    yearRange: '2006–2025',
    engineSummary: 'K4M 1.6 · F4R 2.0 16V',
    imagePath: '/assets/renault/car_renault_megane.webp',
    sortOrder: 3,
    isActive: true,
  },
  {
    id: 4,
    slug: 'stepway',
    name: { fa: 'لوازم یدکی رنو استپوی', tr: 'Renault Sandero Stepway Yedek Parça', en: 'Renault Stepway Spare Parts' },
    shortName: { fa: 'رنو استپوی', tr: 'Renault Stepway', en: 'Renault Stepway' },
    yearRange: '2016–2025',
    engineSummary: 'K4M 1.6 16V · AL4 / JH3',
    imagePath: '/assets/renault/car_renault_stepway.webp',
    sortOrder: 4,
    isActive: true,
  },
  {
    id: 5,
    slug: 'talisman',
    name: { fa: 'لوازم یدکی رنو تالیسمان', tr: 'Renault Talisman Yedek Parça', en: 'Renault Talisman Spare Parts' },
    shortName: { fa: 'رنو تالیسمان', tr: 'Renault Talisman', en: 'Renault Talisman' },
    yearRange: '2016–2024',
    engineSummary: 'M5Mt 1.6 TCe · 7DCT300',
    imagePath: '/assets/renault/car_renault_talisman.webp',
    sortOrder: 5,
    isActive: true,
  },
  {
    id: 6,
    slug: 'duster',
    name: { fa: 'لوازم یدکی رنو داستر', tr: 'Renault Duster Yedek Parça', en: 'Renault Duster Spare Parts' },
    shortName: { fa: 'رنو داستر', tr: 'Renault Duster', en: 'Renault Duster' },
    yearRange: '2012–2025',
    engineSummary: 'F4R 2.0 4WD · K4M 1.6',
    imagePath: '/assets/renault/car_renault_duster.webp',
    sortOrder: 6,
    isActive: true,
  },
  {
    id: 7,
    slug: 'koleos',
    name: { fa: 'لوازم یدکی رنو کولئوس', tr: 'Renault Koleos Yedek Parça', en: 'Renault Koleos Spare Parts' },
    shortName: { fa: 'رنو کولئوس', tr: 'Renault Koleos', en: 'Renault Koleos' },
    yearRange: '2014–2025',
    engineSummary: '2TR 2.5L 16V · X-Tronic',
    imagePath: '/assets/renault/car_renault_koleos.webp',
    sortOrder: 7,
    isActive: true,
  },
  {
    id: 8,
    slug: 'symbol',
    name: { fa: 'لوازم یدکی رنو سیمبل', tr: 'Renault Symbol Yedek Parça', en: 'Renault Symbol Spare Parts' },
    shortName: { fa: 'رنو سیمبل', tr: 'Renault Symbol', en: 'Renault Symbol' },
    yearRange: '2013–2024',
    engineSummary: 'K4M 1.6 16V · 1.5 dCi',
    imagePath: '/assets/renault/car_renault_symbol.webp',
    sortOrder: 8,
    isActive: true,
  },
  {
    id: 9,
    slug: 'fluence',
    name: { fa: 'لوازم یدکی رنو فلوئنس', tr: 'Renault Fluence Yedek Parça', en: 'Renault Fluence Spare Parts' },
    shortName: { fa: 'رنو فلوئنس', tr: 'Renault Fluence', en: 'Renault Fluence' },
    yearRange: '2010–2022',
    engineSummary: 'M4R 2.0 16V · CVT / MT',
    imagePath: '/assets/renault/car_renault_fluence.webp',
    sortOrder: 9,
    isActive: true,
  },
  {
    id: 10,
    slug: 'safrane',
    name: { fa: 'لوازم یدکی رنو سفران', tr: 'Renault Safrane Yedek Parça', en: 'Renault Safrane Spare Parts' },
    shortName: { fa: 'رنو سفران', tr: 'Renault Safrane', en: 'Renault Safrane' },
    yearRange: '2011–2020',
    engineSummary: '2ZV 2.5L V6 · M4R 2.0',
    imagePath: '/assets/renault/car_renault_safrane.webp',
    sortOrder: 10,
    isActive: true,
  },
  {
    id: 11,
    slug: 'scala',
    name: { fa: 'لوازم یدکی رنو اسکالا', tr: 'Renault Scala Yedek Parça', en: 'Renault Scala Spare Parts' },
    shortName: { fa: 'رنو اسکالا', tr: 'Renault Scala', en: 'Renault Scala' },
    yearRange: '2013–2021',
    engineSummary: 'M4R 2.0 · K4M 1.6 · CVT',
    imagePath: '/assets/renault/car_renault_scala.webp',
    sortOrder: 11,
    isActive: true,
  },
  {
    id: 12,
    slug: 'captur',
    name: { fa: 'لوازم یدکی رنو کپچر', tr: 'Renault Captur Yedek Parça', en: 'Renault Captur Spare Parts' },
    shortName: { fa: 'رنو کپچر', tr: 'Renault Captur', en: 'Renault Captur' },
    yearRange: '2015–2025',
    engineSummary: 'H5Ft 1.2 TCe · EDC 6',
    imagePath: '/assets/renault/car_renault_captur.webp',
    sortOrder: 12,
    isActive: true,
  },
];

export const DEFAULT_CATEGORIES: CategoryRecord[] = [
  {
    id: 1,
    slug: 'filters',
    name: { fa: 'سیستم تهویه', tr: 'Klima ve Filtreler', en: 'HVAC & Filters' },
    description: {
      fa: 'فیلتر هوا، فیلتر کابین، فیلتر روغن و قطعات سیستم خنک‌کاری اصلی رنو',
      tr: 'Orijinal Renault hava, polen, yağ filtreleri ve klima parçaları',
      en: 'Genuine Renault air, cabin, oil filters and cooling/HVAC components',
    },
    imagePath: '/assets/renault/cat_cooling.webp',
    imageWebp: '/assets/renault/cat_cooling.webp',
    accentIcon: 'filters',
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 2,
    slug: 'transmission',
    name: { fa: 'گیربکس', tr: 'Şanzıman', en: 'Gearbox' },
    description: {
      fa: 'کیت کلاچ، قطعات گیربکس دستی، اتوماتیک DP2/AL4 و دوکلاچه EDC',
      tr: 'Debriyaj setleri, manuel, otomatik ve EDC şanzıman bileşenleri',
      en: 'Clutch kits, manual, automatic DP2/AL4 and EDC dual-clutch components',
    },
    imagePath: '/assets/renault/cat_gearbox.webp',
    imageWebp: '/assets/renault/cat_gearbox.webp',
    accentIcon: 'clutch',
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 3,
    slug: 'body',
    name: { fa: 'بدنه و کابین', tr: 'Kaporta ve Kabin', en: 'Body & Cabin' },
    description: {
      fa: 'چراغ، آینه جانبی، سپر، قطعات تزئینی و بدنه اصلی رنو',
      tr: 'Orijinal Renault far, ayna, tampon ve kabin aksamları',
      en: 'Genuine Renault lighting, mirrors, bumpers and exterior/cabin body panels',
    },
    imagePath: '/assets/renault/cat_body.webp',
    imageWebp: '/assets/renault/cat_body.webp',
    accentIcon: 'radiator',
    sortOrder: 3,
    isActive: true,
  },
  {
    id: 4,
    slug: 'engine',
    name: { fa: 'موتوری', tr: 'Motor Parçaları', en: 'Engine Parts' },
    description: {
      fa: 'تسمه تایم، واترپمپ، واشر سرسیلندر و قطعات داخلی موتور رنو',
      tr: 'Triger seti, devirdaim, silindir kapak contası ve motor parçaları',
      en: 'Timing kits, water pumps, head gaskets and internal Renault engine parts',
    },
    imagePath: '/assets/renault/cat_engine.webp',
    imageWebp: '/assets/renault/cat_engine.webp',
    accentIcon: 'timing',
    sortOrder: 4,
    isActive: true,
  },
  {
    id: 5,
    slug: 'ignition',
    name: { fa: 'برقی', tr: 'Elektrik ve Ateşleme', en: 'Electrical' },
    description: {
      fa: 'کویل، شمع، سنسور اکسیژن، دینام و قطعات الکترونیکی اصلی',
      tr: 'Ateşleme bobini, buji, sensörler, alternatör ve elektrik aksamları',
      en: 'Ignition coils, spark plugs, sensors, alternators and OEM electronics',
    },
    imagePath: '/assets/renault/cat_electrical.webp',
    imageWebp: '/assets/renault/cat_electrical.webp',
    accentIcon: 'ignition',
    sortOrder: 5,
    isActive: true,
  },
  {
    id: 6,
    slug: 'suspension',
    name: { fa: 'جلوبندی', tr: 'Ön Takım', en: 'Suspension' },
    description: {
      fa: 'طبق، کمک‌فنر، سیبک، موج‌گیر و قطعات سیستم تعلیق و فرمان',
      tr: 'Salıncak, amortisör, rotil ve ön takım süspansiyon parçaları',
      en: 'Control arms, shock absorbers, ball joints and steering suspension parts',
    },
    imagePath: '/assets/renault/cat_suspension.webp',
    imageWebp: '/assets/renault/cat_suspension.webp',
    accentIcon: 'suspension',
    sortOrder: 6,
    isActive: true,
  },
  {
    id: 7,
    slug: 'brakes',
    name: { fa: 'سیستم ترمز', tr: 'Fren Sistemi', en: 'Brake System' },
    description: {
      fa: 'دیسک ترمز، لنت جلو و عقب، بوستر و قطعات ایمنی ترمز رنو',
      tr: 'Fren diski, ön/arka balata ve hidrolik fren güvenlik parçaları',
      en: 'Ventilated brake discs, OEM brake pads, calipers and safety braking parts',
    },
    imagePath: '/assets/renault/cat_brakes.webp',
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
    .slice(0, 100);
  if (ascii === 'all' || !/^[a-z0-9][a-z0-9_-]{1,98}$/.test(ascii)) {
    return '';
  }
  return ascii;
}

export function sanitizeVehicleSlug(raw: string): string {
  const ascii = normalizeLocalizedDigits(raw)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 96);
  if (ascii === 'all' || !/^[a-z0-9][a-z0-9_-]{1,96}$/.test(ascii)) {
    return '';
  }
  return ascii;
}

export function normalizeAdminUsername(raw: string): string {
  return normalizeLocalizedDigits(raw).trim().toLowerCase();
}

export function validateAdminUsername(
  raw: string,
  lang: Language
): { valid: boolean; normalized: string; error?: string } {
  const normalized = normalizeAdminUsername(raw);
  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error:
        lang === 'fa'
          ? 'نام کاربری مدیر باید ۳ تا ۶۴ کاراکتر انگلیسی (حروف کوچک، عدد، نقطه، خط تیره یا زیرخط) باشد و با حرف یا عدد شروع شود.'
          : lang === 'tr'
          ? 'Yönetici kullanıcı adı 3-64 karakter (küçük harf, rakam, ., _, -) olmalı ve harf veya rakamla başlamalıdır.'
          : 'Admin username must be 3–64 characters (lowercase letters, digits, dots, hyphens, underscores) starting with a letter or digit.',
    };
  }
  return { valid: true, normalized };
}

export function validateAdminProfileUpdate(
  input: { username: string; fullName: string },
  lang: Language
): { valid: boolean; username: string; fullName: string; error?: string } {
  const fullName = input.fullName.trim();
  if (fullName.length < 2 || fullName.length > 120) {
    return {
      valid: false,
      username: normalizeAdminUsername(input.username),
      fullName,
      error:
        lang === 'fa'
          ? 'نام نمایشی مدیر باید بین ۲ تا ۱۲۰ کاراکتر باشد.'
          : lang === 'tr'
          ? 'Yönetici görünen adı 2 ile 120 karakter arasında olmalıdır.'
          : 'Admin display name must be between 2 and 120 characters.',
    };
  }
  const usernameCheck = validateAdminUsername(input.username, lang);
  if (!usernameCheck.valid) {
    return {
      valid: false,
      username: usernameCheck.normalized,
      fullName,
      error: usernameCheck.error,
    };
  }
  return {
    valid: true,
    username: usernameCheck.normalized,
    fullName,
  };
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
  const tryRate = Math.max(1, Number((rule.tryRate ?? DEFAULT_TRY_RATE).toFixed(4)));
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
    const baseTry = part.priceTry ?? Math.round(part.priceUsd * tryRate * 100) / 100;

    if (rule.adjustmentType === 'percent') {
      const clampedPct = Math.max(-90, Math.min(500, rule.value));
      const factor = 1 + clampedPct / 100;
      const nextUsd = Math.max(0, Math.round(part.priceUsd * factor * 100) / 100);
      const nextToman = Math.max(0, Math.round(baseToman * factor));
      const nextTry = Math.max(0, Math.round(baseTry * factor * 100) / 100);
      return {
        ...part,
        priceUsd: nextUsd,
        priceToman: nextToman,
        priceTry: nextTry,
      };
    }

    if (rule.adjustmentType === 'fixed_toman') {
      const deltaToman = Math.round(rule.value);
      const nextToman = Math.max(0, baseToman + deltaToman);
      const nextUsd = Math.max(0, Math.round((nextToman / tomanRate) * 100) / 100);
      const nextTry = Math.max(0, Math.round(nextUsd * tryRate * 100) / 100);
      return {
        ...part,
        priceUsd: nextUsd,
        priceToman: nextToman,
        priceTry: nextTry,
      };
    }

    if (rule.adjustmentType === 'fixed_try') {
      const nextTry = Math.max(0, Math.round((baseTry + rule.value) * 100) / 100);
      const nextUsd = Math.max(0, Math.round((nextTry / tryRate) * 100) / 100);
      const nextToman = Math.max(0, Math.round(nextUsd * tomanRate));
      return {
        ...part,
        priceUsd: nextUsd,
        priceToman: nextToman,
        priceTry: nextTry,
      };
    }

    // fixed_usd
    const nextUsd = Math.max(0, Math.round((part.priceUsd + rule.value) * 100) / 100);
    const nextToman = Math.max(0, Math.round(baseToman + rule.value * tomanRate));
    const nextTry = Math.max(0, Math.round((baseTry + rule.value * tryRate) * 100) / 100);
    return {
      ...part,
      priceUsd: nextUsd,
      priceToman: nextToman,
      priceTry: nextTry,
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
  verifiedRevenueIrr: number;
  verifiedRevenueUsd: number;
  verifiedRevenueTry: number;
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
  let verifiedRevenueIrr = 0;
  let verifiedRevenueUsd = 0;
  let verifiedRevenueTry = 0;
  let pendingPayments = 0;

  for (const pay of input.payments) {
    if (pay.status === 'approved') {
      const toman = Math.max(0, pay.amountToman || 0);
      const irr = Math.max(0, pay.amountIrr ?? toman * 10);
      const usd = Math.max(0, pay.amountUsd || 0);
      const tryVal = Math.max(0, pay.amountTry ?? Math.round(usd * DEFAULT_TRY_RATE * 100) / 100);
      verifiedRevenueToman += toman;
      verifiedRevenueIrr += irr;
      verifiedRevenueUsd += usd;
      verifiedRevenueTry += tryVal;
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
    verifiedRevenueIrr,
    verifiedRevenueUsd: Math.round(verifiedRevenueUsd * 100) / 100,
    verifiedRevenueTry: Math.round(verifiedRevenueTry * 100) / 100,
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
