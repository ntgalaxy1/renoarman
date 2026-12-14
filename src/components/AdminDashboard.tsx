import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  ExternalLink,
  Layers,
  Lock,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {
  AdminPagination,
  AdminPartValidationResult,
  CustomerOrder,
  Language,
  OrderStatus,
  PartCategoryId,
  RenaultModelId,
  SparePart,
  SupplierInquiryRecord,
  SupplierStatus,
} from '../types/store';
import { PART_CATEGORIES, RENAULT_MODELS } from '../data/renaultParts';
import {
  formatPriceByLanguage,
  getDirectionForLanguage,
  ORDER_STATUS_ALLOWLIST,
  SUPPLIER_STATUS_ALLOWLIST,
  validateAdminPartInput,
} from '../utils/storeLogic';
import { FontCombinationMode, LatinFontMode } from '../utils/fontPairing';
import { API_CONFIG } from '../services/apiService';
import { RenoArmanCombinedLogo } from './Header';

export type AdminTabId = 'catalog' | 'orders' | 'suppliers' | 'settings';

export interface AdminMutationOutcome {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: AdminPartValidationResult['errors'];
  unauthorized?: boolean;
}

const PRODUCT_WEBP_ASSETS = [
  { label: 'Timing Belt Kit (prod_timing_belt.webp)', url: '/assets/renault/prod_timing_belt.webp' },
  { label: 'Front Brake Disc (prod_l90_disc.webp)', url: '/assets/renault/prod_l90_disc.webp' },
  { label: 'Oil Filter (prod_sandero_filter.webp)', url: '/assets/renault/prod_sandero_filter.webp' },
  { label: 'Shock Absorber (prod_l90_shock.webp)', url: '/assets/renault/prod_l90_shock.webp' },
  { label: 'Spark Plug (prod_megane_sparkplug.webp)', url: '/assets/renault/prod_megane_sparkplug.webp' },
  { label: 'Headlight (prod_megane_headlight.webp)', url: '/assets/renault/prod_megane_headlight.webp' },
  { label: 'Wing Mirror (prod_megane_mirror.webp)', url: '/assets/renault/prod_megane_mirror.webp' },
  { label: 'EDC Clutch Kit (prod_edc_clutch.webp)', url: '/assets/renault/prod_edc_clutch.webp' },
  { label: 'A/C Radiator (prod_ac_radiator.webp)', url: '/assets/renault/prod_ac_radiator.webp' },
];

const ORDER_STATUS_LABELS: Record<OrderStatus, { fa: string; tr: string; en: string }> = {
  pending: { fa: 'در انتظار تایید (Pending)', tr: 'Beklemede (Pending)', en: 'Pending' },
  confirmed: { fa: 'تایید شده (Confirmed)', tr: 'Onaylandı (Confirmed)', en: 'Confirmed' },
  preparing: { fa: 'در حال آماده‌سازی انبار', tr: 'Hazırlanıyor (Preparing)', en: 'Preparing Dispatch' },
  processing: { fa: 'در حال پردازش (Processing)', tr: 'İşleniyor (Processing)', en: 'Processing' },
  shipped: { fa: 'ارسال شده (Shipped)', tr: 'Kargolandı (Shipped)', en: 'Shipped' },
  delivered: { fa: 'تحویل داده شده (Delivered)', tr: 'Teslim Edildi (Delivered)', en: 'Delivered' },
  cancelled: { fa: 'لغو شده (Cancelled)', tr: 'İptal Edildi (Cancelled)', en: 'Cancelled' },
};

const SUPPLIER_STATUS_LABELS: Record<SupplierStatus, { fa: string; tr: string; en: string }> = {
  pending: { fa: 'در انتظار بررسی', tr: 'Beklemede', en: 'Pending' },
  reviewed: { fa: 'بررسی شده', tr: 'İncelendi', en: 'Reviewed' },
  approved: { fa: 'تایید همکاری', tr: 'Onaylandı', en: 'Approved' },
  rejected: { fa: 'رد شده', tr: 'Reddedildi', en: 'Rejected' },
};

interface AdminDashboardProps {
  lang: Language;
  onSelectLang: (lang: Language) => void;
  catalog: SparePart[];
  orders: CustomerOrder[];
  ordersPagination: AdminPagination;
  orderStatusFilter: OrderStatus | 'all';
  suppliers: SupplierInquiryRecord[];
  suppliersPagination: AdminPagination;
  supplierStatusFilter: SupplierStatus | 'all';
  isLoadingData: boolean;
  isAdminAuthRequired: boolean;
  adminEmail: string | null;
  fontComboMode: FontCombinationMode;
  latinFontMode: LatinFontMode;
  loadedVazirName: string | null;
  loadedIranSansName: string | null;
  onNavigateStorefront: () => void;
  onAdminLogin: (creds: {
    email?: string;
    password?: string;
    passcode?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onAdminLogout: () => void;
  onRefreshAdminData: () => Promise<void>;
  onCreatePart: (part: SparePart) => Promise<AdminMutationOutcome>;
  onUpdatePart: (part: SparePart) => Promise<AdminMutationOutcome>;
  onDeletePart: (part: SparePart) => Promise<AdminMutationOutcome>;
  onUpdatePriceStock: (
    part: SparePart,
    updates: { priceUsd?: number; priceToman?: number; stockCount?: number }
  ) => Promise<AdminMutationOutcome>;
  onResetCatalog: () => void;
  onUpdateOrderStatus: (order: CustomerOrder, status: OrderStatus) => Promise<AdminMutationOutcome>;
  onFilterOrders: (status: OrderStatus | 'all', page: number) => void;
  onUpdateSupplierStatus: (
    supplier: SupplierInquiryRecord,
    status: SupplierStatus
  ) => Promise<AdminMutationOutcome>;
  onFilterSuppliers: (status: SupplierStatus | 'all', page: number) => void;
  onChangeFontComboMode: (mode: FontCombinationMode) => void;
  onChangeLatinFontMode: (mode: LatinFontMode) => void;
  onOpenDriveFonts: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  lang,
  onSelectLang,
  catalog,
  orders,
  ordersPagination,
  orderStatusFilter,
  suppliers,
  suppliersPagination,
  supplierStatusFilter,
  isLoadingData,
  isAdminAuthRequired,
  adminEmail,
  fontComboMode,
  latinFontMode,
  loadedVazirName,
  loadedIranSansName,
  onNavigateStorefront,
  onAdminLogin,
  onAdminLogout,
  onRefreshAdminData,
  onCreatePart,
  onUpdatePart,
  onDeletePart,
  onUpdatePriceStock,
  onResetCatalog,
  onUpdateOrderStatus,
  onFilterOrders,
  onUpdateSupplierStatus,
  onFilterSuppliers,
  onChangeFontComboMode,
  onChangeLatinFontMode,
  onOpenDriveFonts,
}) => {
  const dir = getDirectionForLanguage(lang);
  const [activeTab, setActiveTab] = useState<AdminTabId>('catalog');
  const [adminSearch, setAdminSearch] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Admin Login Form (shown only when live PHP API requires Bearer authentication)
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginPasscode, setLoginPasscode] = useState('');
  const [loginMode, setLoginMode] = useState<'account' | 'passcode'>('account');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Quick inline edits map for price/stock
  const [inlineDrafts, setInlineDrafts] = useState<
    Record<string, { priceUsd: string; priceToman: string; stockCount: string }>
  >({});

  // Full Create/Edit Modal State
  const [editingPart, setEditingPart] = useState<SparePart | null>(null);
  const [isCreatingNewPart, setIsCreatingNewPart] = useState(true);
  const [isPartModalOpen, setIsPartModalOpen] = useState(false);
  const [modalSaving, setModalSaving] = useState(false);
  const [modalFieldErrors, setModalFieldErrors] = useState<AdminPartValidationResult['errors']>({});
  const [modalError, setModalError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setErrorNotice(null);
    setSavedNotice(msg);
    setTimeout(() => {
      setSavedNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const showError = (msg: string) => {
    setSavedNotice(null);
    setErrorNotice(msg);
  };

  const twelveModels = useMemo(() => RENAULT_MODELS.filter((m) => m.id !== 'all'), []);
  const selectableCategories = useMemo(
    () => PART_CATEGORIES.filter((c) => c.id !== 'all'),
    []
  );

  const filteredCatalog = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (p) =>
        p.oemCode.toLowerCase().includes(q) ||
        p.name.fa.toLowerCase().includes(q) ||
        p.name.tr.toLowerCase().includes(q) ||
        p.name.en.toLowerCase().includes(q)
    );
  }, [catalog, adminSearch]);

  const lowStockCount = useMemo(
    () => catalog.filter((p) => p.stockCount <= 15).length,
    [catalog]
  );
  const pendingSuppliersCount = useMemo(
    () => suppliers.filter((s) => s.status === 'pending').length,
    [suppliers]
  );

  const openNewPartModal = () => {
    setIsCreatingNewPart(true);
    setModalFieldErrors({});
    setModalError(null);
    setEditingPart({
      id: `ren-${Date.now()}`,
      oemCode: '',
      crossRefCodes: [],
      category: 'engine',
      compatibleModels: ['l90', 'sandero', 'megane'],
      engineCodes: ['K4M 1.6 16V'],
      name: { fa: '', tr: '', en: '' },
      shortDesc: { fa: '', tr: '', en: '' },
      specs: [
        {
          label: { fa: 'استاندارد قطعه', tr: 'OEM Standart', en: 'OEM Spec' },
          value: 'Renault Genuine',
        },
      ],
      priceUsd: 55,
      priceToman: 2400000,
      stockCount: 10,
      origin: {
        fa: 'اصلی فرانسه (Renault OEM)',
        tr: 'Orijinal Fransa (Mais)',
        en: 'Made in France (Renault OEM)',
      },
      imageUrl: PRODUCT_WEBP_ASSETS[0].url,
      svgDiagramType: 'timing',
      isActive: true,
    });
    setIsPartModalOpen(true);
  };

  const openEditPartModal = (part: SparePart) => {
    setIsCreatingNewPart(false);
    setModalFieldErrors({});
    setModalError(null);
    setEditingPart(JSON.parse(JSON.stringify(part)) as SparePart);
    setIsPartModalOpen(true);
  };

  const handleSavePartModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPart) return;

    const validation = validateAdminPartInput(
      {
        nameFa: editingPart.name.fa,
        nameTr: editingPart.name.tr,
        nameEn: editingPart.name.en,
        oemCode: editingPart.oemCode,
        category: editingPart.category,
        compatibleModels: editingPart.compatibleModels,
        priceUsd: editingPart.priceUsd,
        priceToman: editingPart.priceToman,
        stockCount: editingPart.stockCount,
        imageUrl: editingPart.imageUrl,
      },
      lang
    );

    if (!validation.valid) {
      setModalFieldErrors(validation.errors);
      setModalError(Object.values(validation.errors)[0] || null);
      return;
    }

    setModalFieldErrors({});
    setModalError(null);
    setModalSaving(true);

    const cleanPart: SparePart = {
      ...editingPart,
      oemCode: editingPart.oemCode.trim().toUpperCase(),
      name: {
        fa: editingPart.name.fa.trim(),
        tr: editingPart.name.tr.trim(),
        en: editingPart.name.en.trim(),
      },
      shortDesc: {
        fa: editingPart.shortDesc.fa.trim() || editingPart.name.fa.trim(),
        tr: editingPart.shortDesc.tr.trim() || editingPart.name.tr.trim(),
        en: editingPart.shortDesc.en.trim() || editingPart.name.en.trim(),
      },
    };

    try {
      const outcome = isCreatingNewPart
        ? await onCreatePart(cleanPart)
        : await onUpdatePart(cleanPart);

      if (!outcome.ok) {
        if (outcome.fieldErrors) setModalFieldErrors(outcome.fieldErrors);
        setModalError(
          outcome.error ||
            (lang === 'fa'
              ? 'خطا در ذخیره‌سازی قطعه.'
              : lang === 'tr'
              ? 'Parça kaydedilirken hata oluştu.'
              : 'Failed to save spare part.')
        );
        return;
      }

      setIsPartModalOpen(false);
      setEditingPart(null);
      showToast(
        outcome.message ||
          (lang === 'fa'
            ? 'قطعه در کاتالوگ فروشگاه ذخیره شد.'
            : lang === 'tr'
            ? 'Parça katalogda güncellendi.'
            : 'Spare part saved to catalog.')
      );
    } finally {
      setModalSaving(false);
    }
  };

  const handleAdminSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res =
        loginMode === 'passcode'
          ? await onAdminLogin({ passcode: loginPasscode })
          : await onAdminLogin({ email: loginEmail, password: loginPassword });
      if (!res.ok) {
        setLoginError(
          res.error ||
            (lang === 'fa'
              ? 'احراز هویت مدیر ناموفق بود.'
              : lang === 'tr'
              ? 'Yönetici girişi başarısız.'
              : 'Administrator sign-in failed.')
        );
      } else {
        setLoginPassword('');
        setLoginPasscode('');
        showToast(
          lang === 'fa'
            ? 'ورود مدیر تایید شد.'
            : lang === 'tr'
            ? 'Yönetici oturumu açıldı.'
            : 'Administrator session active.'
        );
      }
    } finally {
      setLoginBusy(false);
    }
  };

  const fontModes: {
    id: FontCombinationMode;
    title: { fa: string; tr: string; en: string };
    desc: { fa: string; tr: string; en: string };
  }[] = [
    {
      id: 'vazirmatn-montserrat',
      title: {
        fa: 'Vazirmatn + Montserrat (استاندارد رسمی برند RENOARMAN / رنوآرمان)',
        tr: 'Vazirmatn + Montserrat (RENOARMAN Resmi Standart)',
        en: 'Vazirmatn + Montserrat (Official RENOARMAN Brand Standard)',
      },
      desc: {
        fa: 'متون فارسی با Vazirmatn و متون انگلیسی، کدهای فنی مدل‌ها و اعداد با فونت Montserrat نمایش داده می‌شوند.',
        tr: 'Farsça metinler Vazirmatn; Latin marka metinleri, model kodları ve sayılar Montserrat ile görüntülenir.',
        en: 'Persian text renders in Vazirmatn; Latin brand text, model codes, and numbers render in Montserrat.',
      },
    },
    {
      id: 'yekanbakh-vazirmatn',
      title: {
        fa: 'Yekan Bakh + Vazirmatn',
        tr: 'Yekan Bakh + Vazirmatn',
        en: 'Yekan Bakh + Vazirmatn',
      },
      desc: {
        fa: 'تیترها و دکمه‌ها با Yekan Bakh، متون و مشخصات با Vazirmatn رندر می‌شوند.',
        tr: 'Başlıklar Yekan Bakh, açıklamalar Vazirmatn kullanır.',
        en: 'Headings use Yekan Bakh and body copy uses Vazirmatn.',
      },
    },
    {
      id: 'vazirmatn-yekanbakh',
      title: {
        fa: 'Vazirmatn + Yekan Bakh (حالت معکوس فارسی)',
        tr: 'Vazirmatn + Yekan Bakh',
        en: 'Vazirmatn + Yekan Bakh',
      },
      desc: {
        fa: 'عناوین با Vazirmatn، بدنه متون با Yekan Bakh و زبان‌های ترکی/انگلیسی با فونت Inter.',
        tr: 'Başlıklar Vazirmatn, gövde Yekan Bakh; TR/EN için Inter.',
        en: 'Headings use Vazirmatn, body copy uses Yekan Bakh, and TR/EN uses Inter.',
      },
    },
    {
      id: 'iransans-headings-vazir-body',
      title: {
        fa: 'IRANSans.ttf + Vazir (فونت‌های بارگذاری‌شده از گوگل درایو)',
        tr: 'IRANSans.ttf + Vazir (Google Drive Fontları)',
        en: 'IRANSans.ttf + Vazir (Google Drive Fonts)',
      },
      desc: {
        fa: 'اعمال مستقیم فونت‌های IRANSans و Vazir از درایو متصل‌شده در پنل مدیریت.',
        tr: 'Google Drive üzerinden yüklenen IRANSans.ttf ve Vazir kombinasyonunu uygular.',
        en: 'Applies the IRANSans.ttf headings and Vazir body fonts loaded from Google Drive.',
      },
    },
    {
      id: 'vazir-headings-iransans-body',
      title: {
        fa: 'Vazir + IRANSans.ttf (ترکیب معکوس درایو)',
        tr: 'Vazir + IRANSans.ttf (Ters Drive Kombinasyonu)',
        en: 'Vazir + IRANSans.ttf (Inverted Drive)',
      },
      desc: {
        fa: 'تیترها با Vazir و بدنه متون با IRANSans.ttf نمایش داده می‌شود.',
        tr: 'Başlıklar Vazir, gövde metinleri IRANSans.ttf.',
        en: 'Headings in Vazir and body text in IRANSans.ttf.',
      },
    },
    {
      id: 'unified-blend',
      title: {
        fa: 'ترکیب یکپارچه IRANSans + Vazir',
        tr: 'Birleşik IRANSans + Vazir Karışımı',
        en: 'Unified IRANSans + Vazir Blend',
      },
      desc: {
        fa: 'فونت یکپارچه در کل تیترها و متن‌های فارسی با پشتیبان خودکار Vazirmatn و Inter.',
        tr: 'Tüm Farsça alanlarda birleşik stil, TR/EN için Inter.',
        en: 'Unified Persian styling with automatic Vazirmatn and Inter fallbacks.',
      },
    },
  ];

  return (
    <div
      dir={dir}
      className="min-h-[100dvh] w-full max-w-full overflow-x-clip bg-[#07090E] text-slate-100 flex flex-col"
    >
      {/* Dedicated Isolated Admin Top Bar */}
      <header className="sticky top-0 z-40 w-full bg-[#0D111A]/95 backdrop-blur border-b border-[#FFCC00]/30 shadow-xl">
        <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 min-w-0">
            <RenoArmanCombinedLogo
              showSubtitle={false}
              className="w-[128px] sm:w-[165px] h-auto shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h1 className="text-xs sm:text-lg font-black text-white leading-snug">
                  {lang === 'fa'
                    ? 'پنل مدیریت رنوآرمان (RENOARMAN)'
                    : lang === 'tr'
                    ? 'RENOARMAN Yönetim Paneli'
                    : 'RENOARMAN Admin Console'}
                </h1>
                <span
                  dir="ltr"
                  className="px-2 py-0.5 rounded-md bg-[#F7C300] text-[#0D0D0D] font-latin text-[10px] sm:text-xs font-black"
                >
                  /admin
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate hidden sm:block">
                {lang === 'fa'
                  ? 'بخش ایزوله مدیریت کاتالوگ، قیمت، موجودی، سفارش‌ها، تامین‌کنندگان و فونت سایت'
                  : lang === 'tr'
                  ? 'Katalog CRUD, fiyat/stok, siparişler, tedarikçi talepleri ve yazı tipi ayarları'
                  : 'Isolated management console for catalog CRUD, pricing/stock, orders, suppliers & typography'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Language Switcher */}
            <div
              role="group"
              aria-label="Admin Language Switcher"
              className="flex items-center gap-1 bg-[#161A23] border border-slate-700/80 rounded-lg p-0.5 text-[11px] font-bold"
            >
              {(['fa', 'tr', 'en'] as Language[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onSelectLang(code)}
                  aria-pressed={lang === code}
                  className={`px-2 py-1 rounded-md cursor-pointer ${
                    lang === code ? 'btn-3d-amber font-extrabold' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {code === 'fa' ? 'فارسی' : code.toUpperCase()}
                </button>
              ))}
            </div>

            {API_CONFIG.USE_LIVE_API && adminEmail && !isAdminAuthRequired && (
              <button
                type="button"
                onClick={onAdminLogout}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-700/60 text-rose-200 text-xs font-bold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{lang === 'fa' ? 'خروج مدیر' : 'Sign Out'}</span>
              </button>
            )}

            {/* Exit back to Storefront (/) */}
            <button
              type="button"
              onClick={onNavigateStorefront}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl btn-3d-dark text-xs font-extrabold cursor-pointer whitespace-nowrap"
            >
              {dir === 'rtl' ? (
                <ArrowRight className="w-3.5 h-3.5 text-[#FFCC00]" />
              ) : (
                <ArrowLeft className="w-3.5 h-3.5 text-[#FFCC00]" />
              )}
              <span>
                {lang === 'fa'
                  ? 'بازگشت به فروشگاه'
                  : lang === 'tr'
                  ? 'Mağazaya Dön'
                  : 'Back to Storefront'}
              </span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-3 sm:px-6 py-6 space-y-6 min-w-0">
        {/* Live-API Admin Authorization Gate (only shown when live PHP backend requires Bearer token) */}
        {API_CONFIG.USE_LIVE_API && isAdminAuthRequired ? (
          <section className="max-w-md mx-auto my-8 rounded-2xl bg-[#111622] border border-[#FFCC00]/40 p-6 space-y-5 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFCC00]/15 border border-[#FFCC00]/40 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5 text-[#FFCC00]" />
              </div>
              <div>
                <h2 className="text-base font-black text-white">
                  {lang === 'fa'
                    ? 'احراز هویت مدیر سیستم'
                    : lang === 'tr'
                    ? 'Yönetici Girişi'
                    : 'Administrator Sign-In'}
                </h2>
                <p className="text-xs text-slate-400">
                  {lang === 'fa'
                    ? 'برای دسترسی به API مدیریت MySQL وارد شوید.'
                    : lang === 'tr'
                    ? 'MySQL yönetim API erişimi için giriş yapın.'
                    : 'Authenticate to manage catalog, orders, and suppliers.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-[#090C12] p-1 rounded-xl border border-slate-800 text-xs font-bold">
              <button
                type="button"
                onClick={() => setLoginMode('account')}
                className={`py-1.5 rounded-lg cursor-pointer ${
                  loginMode === 'account' ? 'btn-3d-amber' : 'text-slate-300'
                }`}
              >
                {lang === 'fa' ? 'ایمیل و رمز عبور' : 'Email & Password'}
              </button>
              <button
                type="button"
                onClick={() => setLoginMode('passcode')}
                className={`py-1.5 rounded-lg cursor-pointer ${
                  loginMode === 'passcode' ? 'btn-3d-amber' : 'text-slate-300'
                }`}
              >
                {lang === 'fa' ? 'کد عبور مدیر' : 'Admin Passcode'}
              </button>
            </div>

            {loginError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-950/70 border border-rose-500/60 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleAdminSignInSubmit} className="space-y-3 text-xs">
              {loginMode === 'account' ? (
                <>
                  <div>
                    <label className="block font-bold text-slate-300 mb-1">
                      {lang === 'fa' ? 'ایمیل مدیر' : 'Admin Email'}
                    </label>
                    <input
                      type="email"
                      dir="ltr"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#FFCC00] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-300 mb-1">
                      {lang === 'fa' ? 'رمز عبور' : 'Password'}
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#FFCC00] focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    {lang === 'fa' ? 'کد عبور سرور مدیریت' : 'Server Admin Passcode'}
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    required
                    value={loginPasscode}
                    onChange={(e) => setLoginPasscode(e.target.value)}
                    className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#FFCC00] focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loginBusy}
                className="w-full py-2.5 rounded-xl btn-3d-amber font-extrabold text-xs cursor-pointer disabled:opacity-60"
              >
                {loginBusy
                  ? lang === 'fa'
                    ? 'در حال بررسی...'
                    : 'Verifying...'
                  : lang === 'fa'
                  ? 'ورود به پنل مدیریت'
                  : 'Sign In to Admin'}
              </button>
            </form>
          </section>
        ) : (
          <>
            {/* Toast & Error Feedback */}
            {savedNotice && (
              <div
                role="status"
                className="rounded-xl bg-emerald-950/80 border border-emerald-500/60 px-4 py-2.5 text-xs sm:text-sm font-bold text-emerald-200 flex items-center gap-2"
              >
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{savedNotice}</span>
              </div>
            )}

            {errorNotice && (
              <div
                role="alert"
                className="rounded-xl bg-rose-950/80 border border-rose-500/60 px-4 py-2.5 text-xs sm:text-sm font-bold text-rose-200 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{errorNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorNotice(null)}
                  aria-label="Dismiss error"
                  className="p-1 rounded hover:bg-rose-900/60 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Executive Admin KPI Row */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 min-w-0">
              <div className="rounded-2xl bg-[#111622] border border-slate-800 p-4 space-y-1 min-w-0">
                <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-[#FFCC00]" />
                  <span>{lang === 'fa' ? 'تعداد قطعات کاتالوگ' : 'Catalog Parts'}</span>
                </div>
                <div className="text-xl sm:text-2xl font-black font-mono text-white">
                  {catalog.length}
                </div>
              </div>

              <div className="rounded-2xl bg-[#111622] border border-slate-800 p-4 space-y-1 min-w-0">
                <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-amber-400" />
                  <span>{lang === 'fa' ? 'هشدار موجودی پایین' : 'Low Stock Items'}</span>
                </div>
                <div className="text-xl sm:text-2xl font-black font-mono text-[#FFCC00]">
                  {lowStockCount}
                </div>
              </div>

              <div className="rounded-2xl bg-[#111622] border border-slate-800 p-4 space-y-1 min-w-0">
                <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                  <ShoppingBag className="w-4 h-4 text-emerald-400" />
                  <span>{lang === 'fa' ? 'سفارش‌های ثبت‌شده' : 'Customer Orders'}</span>
                </div>
                <div className="text-xl sm:text-2xl font-black font-mono text-white">
                  {ordersPagination.totalItems || orders.length}
                </div>
              </div>

              <div className="rounded-2xl bg-[#111622] border border-slate-800 p-4 space-y-1 min-w-0">
                <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-sky-400" />
                  <span>{lang === 'fa' ? 'تامین‌کنندگان در انتظار' : 'Pending Suppliers'}</span>
                </div>
                <div className="text-xl sm:text-2xl font-black font-mono text-white">
                  {pendingSuppliersCount} / {suppliersPagination.totalItems || suppliers.length}
                </div>
              </div>
            </section>

            {/* Direct Release Package Downloads (Web cPanel ZIP + Android v10.0.1 ZIP) */}
            <section
              data-testid="admin-release-downloads"
              className="rounded-2xl bg-[#111622] border border-[#FFCC00]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0"
            >
              <div className="min-w-0">
                <h2 className="text-sm font-black text-[#FFCC00]">
                  {lang === 'fa'
                    ? 'بسته‌های آماده دانلود و انتشار (وب + اندروید v10.0.1)'
                    : lang === 'tr'
                    ? 'İndirilebilir Yayın Paketleri (Web + Android v10.0.1)'
                    : 'Ready-to-Download Release Packages (Web + Android v10.0.1)'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {lang === 'fa'
                    ? 'فایل زیپ سی‌پنل و بسته اندروید نسخه 10.0.1 (کد نسخه 100001) برای گوگل‌پلی و کافه‌بازار'
                    : lang === 'tr'
                    ? 'cPanel web arşivi ve Google Play / Cafe Bazaar için Android v10.0.1 (code 100001) paketi'
                    : 'cPanel public_html archive & Android v10.0.1 (versionCode 100001) wrapper for Google Play & Cafe Bazaar'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href="/downloads/renoarman-github.zip"
                  download="renoarman-github.zip"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl btn-3d-amber text-xs font-extrabold whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'fa'
                      ? 'دانلود زیپ گیت‌هاب (renoarman)'
                      : lang === 'tr'
                      ? 'GitHub ZIP İndir (renoarman)'
                      : 'Download GitHub ZIP (renoarman)'}
                  </span>
                </a>
                <a
                  href="/downloads/renohadaf-web-release.zip"
                  download="renohadaf-web-release.zip"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl btn-3d-dark border border-[#FFCC00]/40 text-xs font-extrabold text-[#FFCC00] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'fa'
                      ? 'دانلود زیپ وب‌سایت (cPanel)'
                      : lang === 'tr'
                      ? 'Web ZIP İndir (cPanel)'
                      : 'Download Web ZIP (cPanel)'}
                  </span>
                </a>
                <a
                  href="/downloads/renohadaf-android-v10.0.1.zip"
                  download="renohadaf-android-v10.0.1.zip"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl btn-3d-dark border border-[#FFCC00]/40 text-xs font-extrabold text-[#FFCC00] whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'fa'
                      ? 'دانلود اندروید v10.0.1 (گوگل‌پلی و بازار)'
                      : lang === 'tr'
                      ? 'Android v10.0.1 ZIP İndir'
                      : 'Download Android v10.0.1 ZIP'}
                  </span>
                </a>
              </div>
            </section>

            {/* Admin Workspace Section Navigation Tabs */}
            <nav
              aria-label="Admin Sections"
              role="tablist"
              className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-[#111622] border border-slate-800 min-w-0"
            >
              {(
                [
                  {
                    id: 'catalog' as AdminTabId,
                    icon: Package,
                    label: {
                      fa: 'کاتالوگ قطعات، قیمت و موجودی',
                      tr: 'Parça Kataloğu & Fiyat/Stok',
                      en: 'Catalog CRUD & Pricing',
                    },
                  },
                  {
                    id: 'orders' as AdminTabId,
                    icon: ShoppingBag,
                    label: {
                      fa: `مدیریت سفارش‌ها (${ordersPagination.totalItems || orders.length})`,
                      tr: `Sipariş Yönetimi (${ordersPagination.totalItems || orders.length})`,
                      en: `Orders (${ordersPagination.totalItems || orders.length})`,
                    },
                  },
                  {
                    id: 'suppliers' as AdminTabId,
                    icon: Building2,
                    label: {
                      fa: `درخواست‌های تامین‌کننده (${suppliersPagination.totalItems || suppliers.length})`,
                      tr: `Tedarikçi Talepleri (${suppliersPagination.totalItems || suppliers.length})`,
                      en: `Suppliers (${suppliersPagination.totalItems || suppliers.length})`,
                    },
                  },
                  {
                    id: 'settings' as AdminTabId,
                    icon: Settings,
                    label: {
                      fa: 'تنظیمات فونت و سیستم',
                      tr: 'Yazı Tipi & Sistem Ayarları',
                      en: 'Fonts & Admin Settings',
                    },
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${
                      active ? 'btn-3d-amber' : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{tab.label[lang]}</span>
                  </button>
                );
              })}
            </nav>

            {/* ====================================================================
                TAB 1: CATALOG CRUD & QUICK PRICING / STOCK UPDATES
                ==================================================================== */}
            {activeTab === 'catalog' && (
              <section className="space-y-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111622] border border-slate-800 rounded-2xl p-4 min-w-0">
                  <div className="relative flex-1 min-w-[200px] max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      type="search"
                      value={adminSearch}
                      onChange={(e) => setAdminSearch(e.target.value)}
                      placeholder={
                        lang === 'fa'
                          ? 'جستجو با کد فنی OEM یا نام قطعه...'
                          : 'Search by OEM code or part title...'
                      }
                      className="w-full rounded-xl bg-[#090C12] border border-slate-700 ps-9 pe-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#FFCC00] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRefreshAdminData()}
                      disabled={isLoadingData}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-[#FFCC00] ${isLoadingData ? 'animate-spin' : ''}`} />
                      <span>{lang === 'fa' ? 'بروزرسانی' : 'Refresh'}</span>
                    </button>

                    {!API_CONFIG.USE_LIVE_API && (
                      <button
                        type="button"
                        onClick={() => {
                          onResetCatalog();
                          showToast(
                            lang === 'fa'
                              ? 'کاتالوگ به حالت پیش‌فرض کارخانه بازیابی شد.'
                              : 'Catalog restored to factory defaults.'
                          );
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-[#FFCC00]" />
                        <span>{lang === 'fa' ? 'بازیابی پیش‌فرض' : 'Reset Catalog'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={openNewPartModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      <span>{lang === 'fa' ? 'افزودن قطعه جدید' : 'Add New Part'}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3 min-w-0">
                  {filteredCatalog.map((part) => {
                    const draft = inlineDrafts[part.id] || {
                      priceUsd: String(part.priceUsd),
                      priceToman: String(part.priceToman ?? Math.round(part.priceUsd * 65000)),
                      stockCount: String(part.stockCount),
                    };
                    const isRowBusy = busyId === part.id;

                    return (
                      <div
                        key={part.id}
                        className="rounded-2xl bg-[#111622] border border-slate-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0"
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div className="w-16 h-16 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                            <img
                              src={part.imageUrl || '/assets/renault/prod_timing_belt.webp'}
                              alt={part.name[lang]}
                              width={420}
                              height={420}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                dir="ltr"
                                className="px-2 py-0.5 rounded bg-slate-800 text-[#FFCC00] font-mono text-[11px] font-bold"
                              >
                                {part.oemCode}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {selectableCategories.find((c) => c.id === part.category)?.name[lang]}
                              </span>
                              {part.isActive === false && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-950/80 text-rose-300 text-[10px] font-bold">
                                  {lang === 'fa' ? 'غیرفعال' : 'Inactive'}
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-black text-white truncate">
                              {part.name[lang]}
                            </h3>
                            <div className="text-[11px] text-slate-400 truncate">
                              {part.compatibleModels.join(' · ')}
                            </div>
                          </div>
                        </div>

                        {/* Inline Price & Stock Updater + Edit/Delete */}
                        <div className="flex flex-wrap items-end gap-2.5 shrink-0 min-w-0">
                          <div className="w-28">
                            <label className="block text-[10px] text-slate-400 mb-1">
                              {lang === 'fa' ? 'قیمت (تومان)' : 'Price (Toman)'}
                            </label>
                            <input
                              type="number"
                              min={0}
                              dir="ltr"
                              value={draft.priceToman}
                              onChange={(e) =>
                                setInlineDrafts((prev) => ({
                                  ...prev,
                                  [part.id]: { ...draft, priceToman: e.target.value },
                                }))
                              }
                              className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-white focus:border-[#FFCC00] focus:outline-none"
                            />
                          </div>

                          <div className="w-20">
                            <label className="block text-[10px] text-slate-400 mb-1">
                              USD ($)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              dir="ltr"
                              value={draft.priceUsd}
                              onChange={(e) =>
                                setInlineDrafts((prev) => ({
                                  ...prev,
                                  [part.id]: { ...draft, priceUsd: e.target.value },
                                }))
                              }
                              className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-white focus:border-[#FFCC00] focus:outline-none"
                            />
                          </div>

                          <div className="w-20">
                            <label className="block text-[10px] text-slate-400 mb-1">
                              {lang === 'fa' ? 'موجودی' : 'Stock'}
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={1}
                              dir="ltr"
                              value={draft.stockCount}
                              onChange={(e) =>
                                setInlineDrafts((prev) => ({
                                  ...prev,
                                  [part.id]: { ...draft, stockCount: e.target.value },
                                }))
                              }
                              className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-white focus:border-[#FFCC00] focus:outline-none"
                            />
                          </div>

                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={async () => {
                              setBusyId(part.id);
                              try {
                                const res = await onUpdatePriceStock(part, {
                                  priceUsd: Number(draft.priceUsd),
                                  priceToman: Number(draft.priceToman),
                                  stockCount: Number(draft.stockCount),
                                });
                                if (res.ok) {
                                  showToast(
                                    lang === 'fa'
                                      ? `قیمت و موجودی ${part.oemCode} بروزرسانی شد.`
                                      : `Updated price & stock for ${part.oemCode}.`
                                  );
                                } else {
                                  showError(res.error || 'Failed to update price/stock.');
                                }
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            aria-label={`Save price and stock for ${part.oemCode}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg btn-3d-amber text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{lang === 'fa' ? 'ذخیره' : 'Save'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditPartModal(part)}
                            aria-label={`Edit ${part.oemCode}`}
                            className="p-2 rounded-lg btn-3d-dark cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[#FFCC00]" />
                          </button>

                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={async () => {
                              setBusyId(part.id);
                              try {
                                const res = await onDeletePart(part);
                                if (res.ok) {
                                  showToast(
                                    res.message ||
                                      (lang === 'fa'
                                        ? `قطعه ${part.oemCode} حذف شد.`
                                        : `Deleted part ${part.oemCode}.`)
                                  );
                                } else {
                                  showError(res.error || 'Failed to delete part.');
                                }
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            aria-label={`Delete ${part.oemCode}`}
                            className="p-2 rounded-lg bg-rose-950/60 hover:bg-rose-900 border border-rose-700/50 text-rose-300 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* ====================================================================
                TAB 2: ORDERS MANAGEMENT (Filter + Pagination + 7-State Workflow)
                ==================================================================== */}
            {activeTab === 'orders' && (
              <section className="space-y-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111622] border border-slate-800 rounded-2xl p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="admin-order-status-filter" className="text-xs font-bold text-slate-300">
                      {lang === 'fa' ? 'فیلتر وضعیت سفارش:' : lang === 'tr' ? 'Durum Filtresi:' : 'Filter Status:'}
                    </label>
                    <select
                      id="admin-order-status-filter"
                      value={orderStatusFilter}
                      onChange={(e) => onFilterOrders(e.target.value as OrderStatus | 'all', 1)}
                      className="rounded-xl bg-[#090C12] border border-slate-700 px-3 py-1.5 text-xs font-bold text-white focus:border-[#FFCC00] focus:outline-none"
                    >
                      <option value="all">
                        {lang === 'fa' ? 'همه وضعیت‌ها' : lang === 'tr' ? 'Tümü' : 'All Statuses'}
                      </option>
                      {ORDER_STATUS_ALLOWLIST.map((st) => (
                        <option key={st} value={st}>
                          {ORDER_STATUS_LABELS[st][lang]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRefreshAdminData()}
                    disabled={isLoadingData}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-[#FFCC00] ${isLoadingData ? 'animate-spin' : ''}`} />
                    <span>{lang === 'fa' ? 'بروزرسانی سفارش‌ها' : 'Refresh Orders'}</span>
                  </button>
                </div>

                {orders.length === 0 ? (
                  <div className="rounded-2xl bg-[#111622] border border-slate-800 p-8 text-center text-sm text-slate-400">
                    {lang === 'fa' ? 'هیچ سفارشی با این فیلتر یافت نشد.' : 'No orders found for this filter.'}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {orders.map((order) => (
                      <div
                        key={order.orderId}
                        className="rounded-2xl bg-[#111622] border border-slate-800 p-4 sm:p-5 space-y-3 min-w-0"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                            <span
                              dir="ltr"
                              className="px-2.5 py-1 rounded-lg bg-[#FFCC00] text-slate-950 font-mono text-xs font-black"
                            >
                              {order.orderId}
                            </span>
                            <span className="text-sm font-black text-white">{order.customerName}</span>
                            <span className="text-xs font-mono text-slate-400" dir="ltr">
                              {order.customerMobile} · {order.customerEmail}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <label htmlFor={`order-status-${order.orderId}`} className="text-xs text-slate-400">
                              {lang === 'fa' ? 'وضعیت:' : 'Status:'}
                            </label>
                            <select
                              id={`order-status-${order.orderId}`}
                              disabled={busyId === order.orderId}
                              value={order.status}
                              onChange={async (e) => {
                                const nextStatus = e.target.value as OrderStatus;
                                setBusyId(order.orderId);
                                try {
                                  const res = await onUpdateOrderStatus(order, nextStatus);
                                  if (res.ok) {
                                    showToast(
                                      res.message ||
                                        (lang === 'fa'
                                          ? `وضعیت سفارش ${order.orderId} بروزرسانی شد.`
                                          : `Order ${order.orderId} status updated.`)
                                    );
                                  } else {
                                    showError(res.error || 'Failed to update order status.');
                                  }
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="rounded-lg bg-[#090C12] border border-slate-700 px-2.5 py-1.5 text-xs font-bold text-[#FFCC00] focus:border-[#FFCC00] focus:outline-none disabled:opacity-50"
                            >
                              {ORDER_STATUS_ALLOWLIST.map((st) => (
                                <option key={st} value={st}>
                                  {ORDER_STATUS_LABELS[st][lang]}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <p className="text-xs text-slate-300">{order.deliveryAddress}</p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs">
                          <div className="flex flex-wrap gap-2">
                            {order.items.map((item) => (
                              <span
                                key={`${order.orderId}-${item.partId}-${item.oemCode}`}
                                className="px-2.5 py-1 rounded-lg bg-[#090C12] border border-slate-800 text-slate-200"
                              >
                                {item.title[lang]} ({item.oemCode}) × {item.quantity}
                              </span>
                            ))}
                          </div>
                          <span className="font-mono font-black text-sm text-[#FFCC00]">
                            {formatPriceByLanguage(order.totalUsd, lang)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {ordersPagination.totalPages > 1 && (
                  <div className="flex items-center justify-between gap-2 bg-[#111622] border border-slate-800 rounded-xl px-4 py-2.5 text-xs">
                    <span className="text-slate-400">
                      {lang === 'fa'
                        ? `صفحه ${ordersPagination.currentPage} از ${ordersPagination.totalPages}`
                        : `Page ${ordersPagination.currentPage} of ${ordersPagination.totalPages}`}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!ordersPagination.hasPrevPage}
                        onClick={() =>
                          onFilterOrders(orderStatusFilter, Math.max(1, ordersPagination.currentPage - 1))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg btn-3d-dark disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5 rtl:rotate-0 ltr:rotate-180" />
                        <span>{lang === 'fa' ? 'قبلی' : 'Prev'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={!ordersPagination.hasNextPage}
                        onClick={() =>
                          onFilterOrders(orderStatusFilter, ordersPagination.currentPage + 1)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg btn-3d-dark disabled:opacity-40 cursor-pointer"
                      >
                        <span>{lang === 'fa' ? 'بعدی' : 'Next'}</span>
                        <ChevronLeft className="w-3.5 h-3.5 rtl:rotate-0 ltr:rotate-180" />
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* ====================================================================
                TAB 3: SUPPLIER INQUIRIES MANAGEMENT (Newest-First + Pagination)
                ==================================================================== */}
            {activeTab === 'suppliers' && (
              <section className="space-y-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111622] border border-slate-800 rounded-2xl p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="admin-supplier-status-filter" className="text-xs font-bold text-slate-300">
                      {lang === 'fa' ? 'فیلتر وضعیت درخواست:' : lang === 'tr' ? 'Durum Filtresi:' : 'Filter Status:'}
                    </label>
                    <select
                      id="admin-supplier-status-filter"
                      value={supplierStatusFilter}
                      onChange={(e) => onFilterSuppliers(e.target.value as SupplierStatus | 'all', 1)}
                      className="rounded-xl bg-[#090C12] border border-slate-700 px-3 py-1.5 text-xs font-bold text-white focus:border-[#FFCC00] focus:outline-none"
                    >
                      <option value="all">
                        {lang === 'fa' ? 'همه درخواست‌ها' : lang === 'tr' ? 'Tümü' : 'All Applications'}
                      </option>
                      {SUPPLIER_STATUS_ALLOWLIST.map((st) => (
                        <option key={st} value={st}>
                          {SUPPLIER_STATUS_LABELS[st][lang]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRefreshAdminData()}
                    disabled={isLoadingData}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-[#FFCC00] ${isLoadingData ? 'animate-spin' : ''}`} />
                    <span>{lang === 'fa' ? 'بروزرسانی فهرست' : 'Refresh List'}</span>
                  </button>
                </div>

                {suppliers.length === 0 ? (
                  <div className="rounded-2xl bg-[#111622] border border-slate-800 p-8 text-center text-sm text-slate-400">
                    {lang === 'fa'
                      ? 'هیچ درخواست تامین‌کننده‌ای ثبت نشده است.'
                      : 'No supplier inquiries found.'}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {suppliers.map((sup) => (
                      <div
                        key={sup.id}
                        className="rounded-2xl bg-[#111622] border border-slate-800 p-4 sm:p-5 space-y-2.5 min-w-0"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span
                              dir="ltr"
                              className="px-2 py-0.5 rounded bg-slate-800 text-[#FFCC00] font-mono text-xs font-bold"
                            >
                              {sup.referenceCode}
                            </span>
                            <h3 className="text-sm font-black text-white">{sup.companyName}</h3>
                            <span className="text-xs text-slate-400">({sup.city})</span>
                          </div>

                          <select
                            aria-label={`Supplier status for ${sup.companyName}`}
                            disabled={busyId === sup.id}
                            value={sup.status}
                            onChange={async (e) => {
                              const nextStatus = e.target.value as SupplierStatus;
                              setBusyId(sup.id);
                              try {
                                const res = await onUpdateSupplierStatus(sup, nextStatus);
                                if (res.ok) {
                                  showToast(
                                    lang === 'fa'
                                      ? `وضعیت درخواست ${sup.referenceCode} تغییر یافت.`
                                      : `Supplier inquiry ${sup.referenceCode} updated.`
                                  );
                                } else {
                                  showError(res.error || 'Failed to update supplier status.');
                                }
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="rounded-lg bg-[#090C12] border border-slate-700 px-2.5 py-1.5 text-xs font-bold text-white focus:border-[#FFCC00] focus:outline-none disabled:opacity-50"
                          >
                            {SUPPLIER_STATUS_ALLOWLIST.map((st) => (
                              <option key={st} value={st}>
                                {SUPPLIER_STATUS_LABELS[st][lang]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="text-xs text-slate-300 flex flex-wrap gap-4">
                          <span>{sup.contactPerson}</span>
                          <span dir="ltr" className="font-mono text-[#FFCC00]">
                            {sup.mobileNumber}
                          </span>
                          <span dir="ltr" className="font-mono text-slate-400">
                            {sup.email}
                          </span>
                          <span dir="ltr" className="font-mono text-[11px] text-slate-500">
                            {new Date(sup.submittedAt).toLocaleDateString(lang === 'fa' ? 'fa-IR' : lang === 'tr' ? 'tr-TR' : 'en-US')}
                          </span>
                        </div>

                        {sup.partCategories.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {sup.partCategories.map((cat) => (
                              <span
                                key={`${sup.id}-${cat}`}
                                className="px-2 py-0.5 rounded bg-[#090C12] border border-slate-700 text-[11px] text-slate-300"
                              >
                                {selectableCategories.find((c) => c.id === cat)?.name[lang] || cat}
                              </span>
                            ))}
                          </div>
                        )}

                        {sup.notes && (
                          <p className="text-xs text-slate-400 bg-[#090C12] rounded-xl p-2.5 border border-slate-800">
                            {sup.notes}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {suppliersPagination.totalPages > 1 && (
                  <div className="flex items-center justify-between gap-2 bg-[#111622] border border-slate-800 rounded-xl px-4 py-2.5 text-xs">
                    <span className="text-slate-400">
                      {lang === 'fa'
                        ? `صفحه ${suppliersPagination.currentPage} از ${suppliersPagination.totalPages}`
                        : `Page ${suppliersPagination.currentPage} of ${suppliersPagination.totalPages}`}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!suppliersPagination.hasPrevPage}
                        onClick={() =>
                          onFilterSuppliers(
                            supplierStatusFilter,
                            Math.max(1, suppliersPagination.currentPage - 1)
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg btn-3d-dark disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5 rtl:rotate-0 ltr:rotate-180" />
                        <span>{lang === 'fa' ? 'قبلی' : 'Prev'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={!suppliersPagination.hasNextPage}
                        onClick={() =>
                          onFilterSuppliers(
                            supplierStatusFilter,
                            suppliersPagination.currentPage + 1
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg btn-3d-dark disabled:opacity-40 cursor-pointer"
                      >
                        <span>{lang === 'fa' ? 'بعدی' : 'Next'}</span>
                        <ChevronLeft className="w-3.5 h-3.5 rtl:rotate-0 ltr:rotate-180" />
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* ====================================================================
                TAB 4: ADMIN FONT SWITCHER / TYPOGRAPHY & SITE SETTINGS
                ==================================================================== */}
            {activeTab === 'settings' && (
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
                {/* Persian & Google Drive Font Switcher */}
                <div className="lg:col-span-7 rounded-2xl bg-[#111622] border border-slate-800 p-4 sm:p-6 space-y-4 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Type className="w-5 h-5 text-[#FFCC00] shrink-0" />
                      <div>
                        <h2 className="text-sm sm:text-base font-black text-white">
                          {lang === 'fa'
                            ? 'تنظیمات فونت سایت (انحصاری پنل مدیریت)'
                            : lang === 'tr'
                            ? 'Site Yazı Tipi Kontrolü (Yalnızca Yönetici)'
                            : 'Site Typography Configuration (Admin Only)'}
                        </h2>
                        <p className="text-[11px] text-slate-400">
                          {lang === 'fa'
                            ? 'ترکیب Yekan Bakh + Vazirmatn برای فارسی و Inter برای انگلیسی/ترکی، به‌همراه فونت‌های گوگل درایو.'
                            : 'Configure Yekan Bakh + Vazirmatn for Persian, Inter for TR/EN, and optional Google Drive fonts.'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onOpenDriveFonts}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer shrink-0"
                    >
                      <Type className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'fa'
                          ? 'بارگذاری فونت از گوگل درایو'
                          : lang === 'tr'
                          ? 'Google Drive Font Yükle'
                          : 'Google Drive Fonts'}
                      </span>
                    </button>
                  </div>

                  {(loadedVazirName || loadedIranSansName) && (
                    <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/40 px-3.5 py-2.5 text-xs text-emerald-200 flex flex-wrap gap-3">
                      <span>Drive Vazir: {loadedVazirName || '—'}</span>
                      <span>Drive IRANSans: {loadedIranSansName || '—'}</span>
                    </div>
                  )}

                  <div className="space-y-2.5 min-w-0">
                    <div className="text-xs font-extrabold text-[#FFCC00]">
                      {lang === 'fa' ? 'انتخاب ترکیب فونت فارسی:' : 'Persian Typography Preset:'}
                    </div>
                    {fontModes.map((mode) => {
                      const selected = fontComboMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => {
                            onChangeFontComboMode(mode.id);
                            showToast(
                              lang === 'fa'
                                ? 'تنظیمات فونت فارسی با موفقیت ذخیره و روی کل سایت اعمال شد.'
                                : 'Persian font configuration saved and applied site-wide.'
                            );
                          }}
                          className={`w-full rounded-xl p-3 text-start border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                            selected
                              ? 'bg-[#192030] border-[#FFCC00]'
                              : 'bg-[#0B0E14] border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div
                              className={`text-xs sm:text-sm font-black ${
                                selected ? 'text-[#FFCC00]' : 'text-white'
                              }`}
                            >
                              {mode.title[lang]}
                            </div>
                            <p className="text-[11px] text-slate-400 leading-relaxed">
                              {mode.desc[lang]}
                            </p>
                          </div>
                          <span
                            className={`mt-1 w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                              selected ? 'border-[#FFCC00] bg-[#FFCC00]' : 'border-slate-600'
                            }`}
                          >
                            {selected && <Check className="w-2.5 h-2.5 text-slate-950 stroke-[3]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Latin Font Selector + Site Brand & Contact Config Summary */}
                <div className="lg:col-span-5 space-y-4 min-w-0">
                  <div className="rounded-2xl bg-[#111622] border border-slate-800 p-4 sm:p-6 space-y-3 min-w-0">
                    <h3 className="text-sm font-black text-white">
                      {lang === 'fa'
                        ? 'فونت زبان‌های ترکی و انگلیسی (TR / EN)'
                        : 'Turkish & English Typography'}
                    </h3>
                    <div className="space-y-2">
                      {(
                        [
                          {
                            id: 'montserrat' as LatinFontMode,
                            label: 'Montserrat (Official RENOARMAN Standard for Latin & Numbers)',
                          },
                          {
                            id: 'inter' as LatinFontMode,
                            label: 'Inter',
                          },
                          {
                            id: 'plus-jakarta' as LatinFontMode,
                            label: 'Plus Jakarta Sans',
                          },
                        ] as const
                      ).map((opt) => {
                        const active = latinFontMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              onChangeLatinFontMode(opt.id);
                              showToast(
                                lang === 'fa'
                                  ? 'فونت بخش انگلیسی و ترکی بروزرسانی شد.'
                                  : 'Latin typography updated and persisted.'
                              );
                            }}
                            className={`w-full rounded-xl p-3 border flex items-center justify-between text-xs font-bold cursor-pointer ${
                              active
                                ? 'bg-[#192030] border-[#F7C300] text-[#F7C300]'
                                : 'bg-[#0B0E14] border-slate-800 text-slate-200 hover:border-slate-600'
                            }`}
                          >
                            <span>{opt.label}</span>
                            {active && <Check className="w-4 h-4" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#111622] border border-slate-800 p-4 sm:p-6 space-y-3 min-w-0">
                    <div className="flex items-center gap-2 text-sm font-black text-white">
                      <ShieldCheck className="w-5 h-5 text-[#F7C300]" />
                      <span>
                        {lang === 'fa'
                          ? 'مشخصات رسمی ثبت‌شده برند'
                          : 'Official RENOARMAN Brand Profile'}
                      </span>
                    </div>
                    <dl className="space-y-2 text-xs text-slate-300">
                      <div className="flex justify-between gap-2 border-b border-slate-800 pb-1.5">
                        <dt className="text-slate-400">Brand (FA / EN):</dt>
                        <dd className="font-bold text-white">رنوآرمان / RENOARMAN</dd>
                      </div>
                      <div className="flex justify-between gap-2 border-b border-slate-800 pb-1.5">
                        <dt className="text-slate-400">Official Email:</dt>
                        <dd dir="ltr" className="font-latin text-[#F7C300]">
                          info@renoarman.com
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2 border-b border-slate-800 pb-1.5">
                        <dt className="text-slate-400">Showroom Tel:</dt>
                        <dd dir="ltr" className="font-mono text-white">
                          02133958406
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-400">Address:</dt>
                        <dd className="text-end">تهران، چراغ برق، خیابان ملت، پاساژ امیران پلاک ۱۸</dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* Add / Edit Part Modal */}
      {isPartModalOpen && editingPart && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setIsPartModalOpen(false)}
          className="fixed inset-0 z-50 dvh-modal-overlay bg-black/75 flex items-center justify-center p-3 overflow-y-auto"
        >
          <form
            noValidate
            onSubmit={handleSavePartModal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl bg-[#111622] border border-slate-700 text-slate-100 shadow-2xl overflow-hidden my-auto max-h-[90dvh] flex flex-col min-w-0"
          >
            <div className="px-5 py-3.5 bg-[#090C12] border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-black text-white">
                {isCreatingNewPart
                  ? lang === 'fa'
                    ? 'ثبت قطعه جدید در کاتالوگ'
                    : 'Create New Spare Part'
                  : lang === 'fa'
                  ? 'ویرایش قطعه کاتالوگ'
                  : 'Edit Spare Part'}
              </h2>
              <button
                type="button"
                onClick={() => setIsPartModalOpen(false)}
                aria-label="Close part modal"
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs min-w-0">
              {modalError && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-950/80 border border-rose-500/60 px-3.5 py-2.5 text-rose-200 font-bold flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">OEM Code *</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editingPart.oemCode}
                    onChange={(e) =>
                      setEditingPart({ ...editingPart, oemCode: e.target.value })
                    }
                    className={`w-full rounded-lg bg-[#090C12] border px-3 py-2 font-mono text-white ${
                      modalFieldErrors.oemCode ? 'border-rose-500' : 'border-slate-700'
                    }`}
                  />
                  {modalFieldErrors.oemCode && (
                    <p className="mt-1 text-[11px] text-rose-400">{modalFieldErrors.oemCode}</p>
                  )}
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Category *</label>
                  <select
                    value={editingPart.category}
                    onChange={(e) =>
                      setEditingPart({
                        ...editingPart,
                        category: e.target.value as Exclude<PartCategoryId, 'all'>,
                      })
                    }
                    className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-3 py-2 text-white"
                  >
                    {selectableCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name[lang]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">نام فارسی *</label>
                  <input
                    type="text"
                    value={editingPart.name.fa}
                    onChange={(e) =>
                      setEditingPart({
                        ...editingPart,
                        name: { ...editingPart.name, fa: e.target.value },
                      })
                    }
                    className={`w-full rounded-lg bg-[#090C12] border px-3 py-2 text-white ${
                      modalFieldErrors.nameFa ? 'border-rose-500' : 'border-slate-700'
                    }`}
                  />
                  {modalFieldErrors.nameFa && (
                    <p className="mt-1 text-[11px] text-rose-400">{modalFieldErrors.nameFa}</p>
                  )}
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Türkçe Ad *</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editingPart.name.tr}
                    onChange={(e) =>
                      setEditingPart({
                        ...editingPart,
                        name: { ...editingPart.name, tr: e.target.value },
                      })
                    }
                    className={`w-full rounded-lg bg-[#090C12] border px-3 py-2 text-white ${
                      modalFieldErrors.nameTr ? 'border-rose-500' : 'border-slate-700'
                    }`}
                  />
                  {modalFieldErrors.nameTr && (
                    <p className="mt-1 text-[11px] text-rose-400">{modalFieldErrors.nameTr}</p>
                  )}
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">English Name *</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editingPart.name.en}
                    onChange={(e) =>
                      setEditingPart({
                        ...editingPart,
                        name: { ...editingPart.name, en: e.target.value },
                      })
                    }
                    className={`w-full rounded-lg bg-[#090C12] border px-3 py-2 text-white ${
                      modalFieldErrors.nameEn ? 'border-rose-500' : 'border-slate-700'
                    }`}
                  />
                  {modalFieldErrors.nameEn && (
                    <p className="mt-1 text-[11px] text-rose-400">{modalFieldErrors.nameEn}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">توضیح فارسی</label>
                  <textarea
                    rows={2}
                    value={editingPart.shortDesc.fa}
                    onChange={(e) =>
                      setEditingPart({
                        ...editingPart,
                        shortDesc: { ...editingPart.shortDesc, fa: e.target.value },
                      })
                    }
                    className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Türkçe Açıklama</label>
                  <textarea
                    rows={2}
                    dir="ltr"
                    value={editingPart.shortDesc.tr}
                    onChange={(e) =>
                      setEditingPart({
                        ...editingPart,
                        shortDesc: { ...editingPart.shortDesc, tr: e.target.value },
                      })
                    }
                    className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">English Description</label>
                  <textarea
                    rows={2}
                    dir="ltr"
                    value={editingPart.shortDesc.en}
                    onChange={(e) =>
                      setEditingPart({
                        ...editingPart,
                        shortDesc: { ...editingPart.shortDesc, en: e.target.value },
                      })
                    }
                    className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Price (Toman)</label>
                  <input
                    type="number"
                    min={0}
                    dir="ltr"
                    value={editingPart.priceToman ?? 0}
                    onChange={(e) =>
                      setEditingPart({
                        ...editingPart,
                        priceToman: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-3 py-2 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Price (USD $) *</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    dir="ltr"
                    value={editingPart.priceUsd}
                    onChange={(e) =>
                      setEditingPart({
                        ...editingPart,
                        priceUsd: Number(e.target.value),
                      })
                    }
                    className={`w-full rounded-lg bg-[#090C12] border px-3 py-2 font-mono text-white ${
                      modalFieldErrors.priceUsd ? 'border-rose-500' : 'border-slate-700'
                    }`}
                  />
                  {modalFieldErrors.priceUsd && (
                    <p className="mt-1 text-[11px] text-rose-400">{modalFieldErrors.priceUsd}</p>
                  )}
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Stock Qty *</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    dir="ltr"
                    value={editingPart.stockCount}
                    onChange={(e) =>
                      setEditingPart({
                        ...editingPart,
                        stockCount: Number(e.target.value),
                      })
                    }
                    className={`w-full rounded-lg bg-[#090C12] border px-3 py-2 font-mono text-white ${
                      modalFieldErrors.stockCount ? 'border-rose-500' : 'border-slate-700'
                    }`}
                  />
                  {modalFieldErrors.stockCount && (
                    <p className="mt-1 text-[11px] text-rose-400">{modalFieldErrors.stockCount}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">WebP Product Image</label>
                <select
                  dir="ltr"
                  value={editingPart.imageUrl || PRODUCT_WEBP_ASSETS[0].url}
                  onChange={(e) =>
                    setEditingPart({ ...editingPart, imageUrl: e.target.value })
                  }
                  className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-3 py-2 text-white"
                >
                  {PRODUCT_WEBP_ASSETS.map((img) => (
                    <option key={img.url} value={img.url}>
                      {img.label}
                    </option>
                  ))}
                </select>
                {modalFieldErrors.imageUrl && (
                  <p className="mt-1 text-[11px] text-rose-400">{modalFieldErrors.imageUrl}</p>
                )}
              </div>

              <div>
                <span className="block font-bold text-slate-300 mb-1.5">
                  Compatible Renault Models (12 Models) *
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {twelveModels.map((m) => {
                    const modelId = m.id as Exclude<RenaultModelId, 'all'>;
                    const checked = editingPart.compatibleModels.includes(modelId);
                    return (
                      <label
                        key={m.id}
                        className="flex items-center gap-2 rounded-lg bg-[#090C12] border border-slate-800 px-2.5 py-1.5 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? editingPart.compatibleModels.filter((x) => x !== modelId)
                              : [...editingPart.compatibleModels, modelId];
                            setEditingPart({ ...editingPart, compatibleModels: next });
                          }}
                          className="accent-[#FFCC00]"
                        />
                        <span className="truncate text-[11px]">{m.shortName[lang]}</span>
                      </label>
                    );
                  })}
                </div>
                {modalFieldErrors.compatibleModels && (
                  <p className="mt-1 text-[11px] text-rose-400">
                    {modalFieldErrors.compatibleModels}
                  </p>
                )}
              </div>
            </div>

            <div className="px-5 py-3 bg-[#090C12] border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsPartModalOpen(false)}
                className="px-4 py-2 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer"
              >
                {lang === 'fa' ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={modalSaving}
                className="px-5 py-2 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {modalSaving
                  ? lang === 'fa'
                    ? 'در حال ذخیره...'
                    : 'Saving...'
                  : lang === 'fa'
                  ? 'ذخیره قطعه'
                  : 'Save Part'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
