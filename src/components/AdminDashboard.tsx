import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  FolderKanban,
  LogOut,
  Package,
  Percent,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  Type,
  Upload,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  AdminLogRecord,
  AdminPagination,
  AdminPartValidationResult,
  AdminUserDirectoryRecord,
  BulkPricingRule,
  CategoryRecord,
  CurrencyRates,
  CustomerOrder,
  Language,
  LocalizedText,
  OrderStatus,
  PartCategoryId,
  PartPriceHistoryRecord,
  PaymentRecord,
  PaymentVerificationStatus,
  RateMode,
  RenaultModelId,
  SparePart,
  SupplierInquiryRecord,
  SupplierStatus,
  SvgDiagramType,
  VehicleRecord,
} from '../types/store';
import {
  ANDROID_ARCHIVE_FILENAME,
  RELEASE_VERSION_CODE,
  RELEASE_VERSION_NAME,
} from '../config/releaseMeta';
import {
  getDirectionForLanguage,
  ORDER_STATUS_ALLOWLIST,
  SUPPLIER_STATUS_ALLOWLIST,
  validateAdminPartInput,
} from '../utils/storeLogic';
import {
  DEFAULT_USD_TO_IRT_RATE,
  DEFAULT_USD_TO_TRY_RATE,
  formatCurrencyAmount,
  resolvePartPrices,
} from '../utils/currencyLogic';
import { buildCsvContent, computeAdminKpis } from '../utils/adminLogic';
import { resolvePartVisibility } from '../utils/catalogVisibility';
import { FontCombinationMode, LatinFontMode } from '../utils/fontPairing';
import { API_CONFIG, resolveUploadedPreviewImage } from '../services/apiService';
import { RenoArmanCombinedLogo } from './Header';
import {
  AdminAuthGate,
  AdminPasswordChangeCard,
  AdminProfileCard,
} from './admin/AdminAuthGate';
import { AdminUsersTab } from './admin/AdminUsersTab';
import { AdminCategoriesTab } from './admin/AdminCategoriesTab';
import { AdminVehiclesTab } from './admin/AdminVehiclesTab';
import { AdminBulkPricingModal } from './admin/AdminBulkPricingModal';
import { AdminPaymentsTab } from './admin/AdminPaymentsTab';
import { AdminShippingLabelModal } from './admin/AdminShippingLabelModal';
import { AdminLogsTab } from './admin/AdminLogsTab';
import { AdminCurrencyAndHistoryPanel } from './admin/AdminCurrencyAndHistoryPanel';

export type AdminTabId =
  | 'catalog'
  | 'vehicles'
  | 'categories'
  | 'orders'
  | 'payments'
  | 'users'
  | 'suppliers'
  | 'logs'
  | 'settings';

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
  pending: { fa: 'در انتظار بررسی (Pending)', tr: 'Beklemede (Pending)', en: 'Pending' },
  paid: { fa: 'پرداخت‌شده (Paid)', tr: 'Ödendi (Paid)', en: 'Paid' },
  confirmed: { fa: 'نهایی‌شده و آماده ارسال (Confirmed)', tr: 'Onaylandı / Sevke Hazır', en: 'Confirmed / Ready to Ship' },
  preparing: { fa: 'در حال آماده‌سازی انبار', tr: 'Hazırlanıyor (Preparing)', en: 'Preparing Dispatch' },
  processing: { fa: 'در حال پردازش (Processing)', tr: 'İşleniyor (Processing)', en: 'Processing' },
  shipped: { fa: 'ارسال شده با کد رهگیری (Shipped)', tr: 'Kargolandı (Shipped)', en: 'Shipped' },
  delivered: { fa: 'تحویل‌شده (Delivered)', tr: 'Teslim Edildi (Delivered)', en: 'Delivered' },
  cancelled: { fa: 'لغو شده (Cancelled)', tr: 'İptal Edildi (Cancelled)', en: 'Cancelled' },
};

const SUPPLIER_STATUS_LABELS: Record<SupplierStatus, { fa: string; tr: string; en: string }> = {
  pending: { fa: 'در انتظار بررسی', tr: 'Beklemede', en: 'Pending' },
  reviewed: { fa: 'بررسی شده', tr: 'İncelendi', en: 'Reviewed' },
  approved: { fa: 'تایید همکاری', tr: 'Onaylandı', en: 'Approved' },
  rejected: { fa: 'رد شده', tr: 'Reddedildi', en: 'Rejected' },
};

function triggerCsvDownload(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

interface AdminDashboardProps {
  lang: Language;
  onSelectLang: (lang: Language) => void;
  catalog: SparePart[];
  vehicles: VehicleRecord[];
  categories: CategoryRecord[];
  orders: CustomerOrder[];
  ordersPagination: AdminPagination;
  orderStatusFilter: OrderStatus | 'all';
  ordersSearch: string;
  users: AdminUserDirectoryRecord[];
  usersPagination: AdminPagination;
  usersSearch: string;
  payments: PaymentRecord[];
  paymentsStatusFilter: PaymentVerificationStatus | 'all';
  paymentsSearch: string;
  paymentsSummary: {
    verifiedRevenueToman: number;
    verifiedRevenueIrr: number;
    verifiedRevenueUsd: number;
    verifiedRevenueTry: number;
    pendingCount: number;
    approvedCount: number;
  };
  currencyRates: CurrencyRates;
  priceHistory: PartPriceHistoryRecord[];
  priceHistoryPagination: AdminPagination;
  priceHistorySearch: string;
  logs: AdminLogRecord[];
  logsEntityFilter: string;
  suppliers: SupplierInquiryRecord[];
  suppliersPagination: AdminPagination;
  supplierStatusFilter: SupplierStatus | 'all';
  isLoadingData: boolean;
  isAdminAuthRequired: boolean;
  needsAdminSetup: boolean;
  hasPasscodeEnv?: boolean;
  adminStatusError?: string | null;
  adminUsername: string | null;
  adminFullName: string | null;
  adminEmail: string | null;
  fontComboMode: FontCombinationMode;
  latinFontMode: LatinFontMode;
  loadedVazirName: string | null;
  loadedIranSansName: string | null;
  onNavigateStorefront: () => void;
  onAdminLogin: (creds: {
    username?: string;
    email?: string;
    password?: string;
    passcode?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onAdminSetup: (input: {
    username: string;
    email: string;
    fullName: string;
    password: string;
    confirmPassword: string;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onChangeAdminPassword: (input: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onUpdateAdminProfile: (input: {
    username: string;
    fullName: string;
  }) => Promise<{ ok: boolean; username?: string; fullName?: string; message?: string; error?: string }>;
  onAdminLogout: () => Promise<void> | void;
  onRefreshAdminData: () => Promise<void>;
  onCreatePart: (part: SparePart) => Promise<AdminMutationOutcome>;
  onUpdatePart: (part: SparePart) => Promise<AdminMutationOutcome>;
  onDeletePart: (part: SparePart) => Promise<AdminMutationOutcome>;
  onUpdatePriceStock: (
    part: SparePart,
    updates: {
      priceUsd?: number;
      priceToman?: number;
      priceTry?: number;
      stockCount?: number;
      callForPrice?: boolean;
    }
  ) => Promise<AdminMutationOutcome>;
  onBulkUpdatePricing: (
    rule: BulkPricingRule
  ) => Promise<{ ok: boolean; affectedCount?: number; message?: string; error?: string }>;
  onSaveCurrencyRates: (payload: {
    baseCurrency?: 'IRT' | 'USD';
    rateMode?: RateMode;
    usdToIrt: number;
    usdToTry: number;
    marginPercent?: number;
    cacheTtlSeconds?: number;
    pricingNote: LocalizedText;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onRefreshLiveRates?: () => Promise<{
    ok: boolean;
    rates?: CurrencyRates;
    message?: string;
    error?: string;
  }>;
  onSearchPriceHistory: (q: string) => void;
  onPagePriceHistory: (page: number) => void;
  onRefreshPriceHistory: () => void;
  onSaveCategory: (cat: {
    id?: number;
    slug: string;
    name: { fa: string; tr: string; en: string };
    description?: { fa: string; tr: string; en: string };
    imageWebp?: string | null;
    autoGenerateImage?: boolean;
    accentIcon: SvgDiagramType;
    sortOrder: number;
    isActive: boolean;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onToggleCategoryActive: (
    id: number,
    nextIsActive: boolean
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onDeleteCategory: (
    id: number,
    options?: { deactivateIfInUse?: boolean; reassignToCategoryId?: number }
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onSaveVehicle: (vehicle: {
    id?: number;
    slug: string;
    name: { fa: string; tr: string; en: string };
    shortName?: { fa: string; tr: string; en: string };
    yearRange: string;
    engineSummary?: string;
    imagePath?: string | null;
    autoGenerateImage?: boolean;
    sortOrder: number;
    isActive: boolean;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onToggleVehicleActive: (
    id: number,
    nextIsActive: boolean
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onDeleteVehicle: (id: number) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onUploadWebp: (
    file: File,
    kind: 'vehicle' | 'part' | 'category'
  ) => Promise<{ ok: boolean; url?: string; error?: string }>;
  onGenerateStudioVisual: (input: {
    kind: 'vehicle' | 'category' | 'part';
    slug: string;
    label: string;
    subtitle?: string;
  }) => Promise<{ ok: boolean; url?: string; error?: string }>;
  onUpdateOrderStatus: (
    order: CustomerOrder,
    status: OrderStatus,
    trackingCode?: string
  ) => Promise<AdminMutationOutcome>;
  onFilterOrders: (status: OrderStatus | 'all', page: number) => void;
  onSearchOrders: (q: string) => void;
  onSearchUsers: (q: string) => void;
  onPageUsers: (page: number) => void;
  onResetUserPassword: (
    user: AdminUserDirectoryRecord,
    temporaryPassword: string
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onFilterPaymentsStatus: (status: PaymentVerificationStatus | 'all') => void;
  onSearchPayments: (q: string) => void;
  onVerifyPayment: (
    paymentId: number,
    action: 'approve' | 'reject',
    notes: string
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onFilterLogsEntity: (entity: string) => void;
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
  vehicles,
  categories,
  orders,
  ordersPagination,
  orderStatusFilter,
  ordersSearch,
  users,
  usersPagination,
  usersSearch,
  payments,
  paymentsStatusFilter,
  paymentsSearch,
  paymentsSummary,
  currencyRates,
  priceHistory,
  priceHistoryPagination,
  priceHistorySearch,
  logs,
  logsEntityFilter,
  suppliers,
  suppliersPagination,
  supplierStatusFilter,
  isLoadingData,
  isAdminAuthRequired,
  needsAdminSetup,
  hasPasscodeEnv,
  adminStatusError,
  adminUsername,
  adminFullName,
  adminEmail,
  fontComboMode,
  latinFontMode,
  loadedVazirName,
  loadedIranSansName,
  onNavigateStorefront,
  onAdminLogin,
  onAdminSetup,
  onChangeAdminPassword,
  onUpdateAdminProfile,
  onAdminLogout,
  onRefreshAdminData,
  onCreatePart,
  onUpdatePart,
  onDeletePart,
  onUpdatePriceStock,
  onBulkUpdatePricing,
  onSaveCurrencyRates,
  onRefreshLiveRates,
  onSearchPriceHistory,
  onPagePriceHistory,
  onRefreshPriceHistory,
  onSaveCategory,
  onToggleCategoryActive,
  onDeleteCategory,
  onSaveVehicle,
  onToggleVehicleActive,
  onDeleteVehicle,
  onUploadWebp,
  onGenerateStudioVisual,
  onUpdateOrderStatus,
  onFilterOrders,
  onSearchOrders,
  onSearchUsers,
  onPageUsers,
  onResetUserPassword,
  onFilterPaymentsStatus,
  onSearchPayments,
  onVerifyPayment,
  onFilterLogsEntity,
  onUpdateSupplierStatus,
  onFilterSuppliers,
  onChangeFontComboMode,
  onChangeLatinFontMode,
  onOpenDriveFonts,
}) => {
  const dir = getDirectionForLanguage(lang);
  const [activeTab, setActiveTab] = useState<AdminTabId>('catalog');
  const [adminSearch, setAdminSearch] = useState('');
  const [catalogCategoryFilter, setCatalogCategoryFilter] = useState<string>('all');
  const [catalogModelFilter, setCatalogModelFilter] = useState<RenaultModelId>('all');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Quick inline edits map for tri-currency price/stock/callForPrice
  const [inlineDrafts, setInlineDrafts] = useState<
    Record<
      string,
      { priceUsd: string; priceToman: string; priceTry: string; stockCount: string; callForPrice: boolean }
    >
  >({});

  // Immediately clear untouched inline drafts whenever live exchange rates change so USD & TRY rows recalculate live
  useEffect(() => {
    setInlineDrafts({});
  }, [
    currencyRates.usdToIrt,
    currencyRates.usdToTry,
    currencyRates.baseCurrency,
    currencyRates.rateMode,
    currencyRates.marginPercent,
  ]);

  // Tracking code drafts per order
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});
  const [printOrder, setPrintOrder] = useState<CustomerOrder | null>(null);
  const [isBulkPricingOpen, setIsBulkPricingOpen] = useState(false);

  // Full Create/Edit Modal State
  const [editingPart, setEditingPart] = useState<SparePart | null>(null);
  const [isCreatingNewPart, setIsCreatingNewPart] = useState(true);
  const [isPartModalOpen, setIsPartModalOpen] = useState(false);
  const [modalSaving, setModalSaving] = useState(false);
  const [uploadingPartWebp, setUploadingPartWebp] = useState(false);
  const [generatingPartWebp, setGeneratingPartWebp] = useState(false);
  const [modalFieldErrors, setModalFieldErrors] = useState<AdminPartValidationResult['errors']>({});
  const [modalError, setModalError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setErrorNotice(null);
    setSavedNotice(msg);
    setTimeout(() => {
      setSavedNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const showError = (msg: string) => {
    setSavedNotice(null);
    setErrorNotice(msg);
  };

  const selectableVehicles = useMemo(
    () =>
      [...vehicles].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
    [vehicles]
  );
  const selectableCategories = useMemo(
    () => categories.map((c) => ({ id: c.slug, name: c.name })),
    [categories]
  );

  const filteredCatalog = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    return catalog.filter((p) => {
      if (catalogCategoryFilter !== 'all' && p.category !== catalogCategoryFilter) return false;
      if (
        catalogModelFilter !== 'all' &&
        !p.compatibleModels.includes(catalogModelFilter as Exclude<RenaultModelId, 'all'>)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.oemCode.toLowerCase().includes(q) ||
        p.name.fa.toLowerCase().includes(q) ||
        p.name.tr.toLowerCase().includes(q) ||
        p.name.en.toLowerCase().includes(q)
      );
    });
  }, [catalog, adminSearch, catalogCategoryFilter, catalogModelFilter]);

  const kpis = useMemo(
    () =>
      computeAdminKpis({
        usersCount: usersPagination.totalItems || users.length,
        parts: catalog,
        orders,
        payments,
      }),
    [usersPagination.totalItems, users.length, catalog, orders, payments]
  );

  const verifiedRevenueToman = Math.max(
    kpis.verifiedRevenueToman || 0,
    paymentsSummary.verifiedRevenueToman || 0
  );
  const verifiedRevenueIrr = Math.max(
    kpis.verifiedRevenueIrr || 0,
    paymentsSummary.verifiedRevenueIrr || verifiedRevenueToman * 10
  );
  const verifiedRevenueUsd = Math.max(
    kpis.verifiedRevenueUsd || 0,
    paymentsSummary.verifiedRevenueUsd || 0
  );
  const verifiedRevenueTry = Math.max(
    kpis.verifiedRevenueTry || 0,
    paymentsSummary.verifiedRevenueTry || 0
  );
  const pendingPaymentsCount = Math.max(
    kpis.pendingPayments || 0,
    paymentsSummary.pendingCount || 0
  );

  const openNewPartModal = () => {
    setIsCreatingNewPart(true);
    setModalFieldErrors({});
    setModalError(null);
    const defaultCategory = selectableCategories[0]?.id || 'engine';
    const defaultUsd = 55;
    setEditingPart({
      id: `ren-${Date.now()}`,
      oemCode: '',
      crossRefCodes: [],
      category: defaultCategory,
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
      priceUsd: defaultUsd,
      priceToman: Math.round(defaultUsd * currencyRates.usdToIrt),
      priceTry: Number((defaultUsd * currencyRates.usdToTry).toFixed(2)),
      callForPrice: false,
      stockCount: 10,
      origin: {
        fa: 'اصلی فرانسه (Renault OEM)',
        tr: 'Orijinal Fransa (Mais)',
        en: 'Made in France (Renault OEM)',
      },
      imageUrl: '',
      svgDiagramType: 'timing',
      isFeatured: false,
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

  const handleUploadPartImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingPart) return;
    setUploadingPartWebp(true);
    setModalError(null);
    try {
      const res = await onUploadWebp(file, 'part');
      if (!res.ok || !res.url) {
        setModalError(res.error || 'WebP upload failed.');
      } else {
        setEditingPart({ ...editingPart, imageUrl: res.url });
        showToast(lang === 'fa' ? 'تصویر WebP کالا با موفقیت آپلود شد.' : 'Part WebP photo uploaded.');
      }
    } finally {
      setUploadingPartWebp(false);
      e.target.value = '';
    }
  };

  const handleGeneratePartVisual = async () => {
    if (!editingPart) return;
    setGeneratingPartWebp(true);
    setModalError(null);
    try {
      const slugSeed = editingPart.oemCode || editingPart.name.en || editingPart.id;
      const res = await onGenerateStudioVisual({
        kind: 'part',
        slug: slugSeed,
        label: editingPart.name.en || editingPart.name.fa || 'Renault Genuine Part',
        subtitle: editingPart.oemCode ? `OEM ${editingPart.oemCode.toUpperCase()}` : 'RENAULT OEM',
      });
      if (!res.ok || !res.url) {
        setModalError(res.error || 'Failed to generate studio WebP visual.');
      } else {
        setEditingPart({ ...editingPart, imageUrl: res.url });
        showToast(
          lang === 'fa'
            ? 'تصویر استودیویی WebP قطعه به صورت خودکار تولید شد.'
            : 'Dark-studio WebP visual generated for spare part.'
        );
      }
    } finally {
      setGeneratingPartWebp(false);
    }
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
        priceTry: editingPart.priceTry,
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

  const handleExportPartsCsv = () => {
    const csv = buildCsvContent(
      [
        'OEM Code',
        'Persian Name',
        'Turkish Name',
        'English Name',
        'Category',
        'Models',
        'Price (IRT)',
        'Price (IRR)',
        'Price (USD)',
        'Price (TRY)',
        'Call for Price',
        'Stock',
      ],
      filteredCatalog.map((p) => {
        const resolved = resolvePartPrices(p, currencyRates);
        return [
          p.oemCode,
          p.name.fa,
          p.name.tr,
          p.name.en,
          p.category,
          p.compatibleModels.join('|'),
          resolved.irt,
          resolved.irr,
          resolved.usd.toFixed(2),
          resolved.tryAmount.toFixed(2),
          p.callForPrice ? 'YES' : 'NO',
          p.stockCount,
        ];
      })
    );
    triggerCsvDownload(`renoarman-parts-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  const handleExportOrdersCsv = () => {
    const csv = buildCsvContent(
      [
        'Order #',
        'Customer',
        'Mobile',
        'Email',
        'Address',
        'Status',
        'Tracking Code',
        'Items Count',
        'Currency',
        'Total IRT',
        'Total IRR',
        'Total USD',
        'Total TRY',
        'Created At',
      ],
      orders.map((o) => {
        const rateIrt = o.exchangeRateIrt || currencyRates.usdToIrt;
        const rateTry = o.exchangeRateTry || currencyRates.usdToTry;
        const totIrt = o.totalIrt ?? Math.round(o.totalUsd * rateIrt);
        const totIrr = o.totalIrr ?? totIrt * 10;
        const totTry = o.totalTry ?? Number((o.totalUsd * rateTry).toFixed(2));
        return [
          o.orderId,
          o.customerName,
          o.customerMobile,
          o.customerEmail,
          o.deliveryAddress,
          o.status,
          o.trackingCode || '',
          o.items.reduce((s, i) => s + i.quantity, 0),
          o.currencyCode || 'IRT',
          totIrt,
          totIrr,
          o.totalUsd.toFixed(2),
          totTry.toFixed(2),
          o.createdAt,
        ];
      })
    );
    triggerCsvDownload(`renoarman-orders-${new Date().toISOString().slice(0, 10)}.csv`, csv);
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

            {!isAdminAuthRequired && (
              <div className="flex items-center gap-2">
                {adminUsername && (
                  <span
                    data-testid="admin-active-username"
                    dir="ltr"
                    className="hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-lg bg-[#161A23] border border-[#F7C300]/30 text-[11px] font-bold text-[#F7C300]"
                  >
                    @{adminUsername}
                  </span>
                )}
                <button
                  type="button"
                  data-testid="admin-logout-btn"
                  onClick={onAdminLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-700/60 text-rose-200 text-xs font-bold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{lang === 'fa' ? 'خروج مدیر' : lang === 'tr' ? 'Çıkış' : 'Sign Out'}</span>
                </button>
              </div>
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
        {/* Strict Server-Backed Admin Authorization Gate (always enforced when unauthenticated) */}
        {isAdminAuthRequired ? (
          <AdminAuthGate
            lang={lang}
            needsSetup={needsAdminSetup}
            hasPasscodeEnv={hasPasscodeEnv}
            statusError={adminStatusError}
            onAdminLogin={onAdminLogin}
            onAdminSetup={onAdminSetup}
            onSuccessToast={showToast}
          />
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

            {/* Executive Admin KPI Row: Total Users, Active Parts, Pending Orders, Verified Revenue */}
            <section
              data-testid="admin-kpi-row"
              className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 min-w-0"
            >
              <div className="rounded-2xl bg-[#111622] border border-slate-800 p-4 space-y-1 min-w-0">
                <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#F7C300]" />
                  <span>{lang === 'fa' ? 'کاربران ثبت‌نامی' : lang === 'tr' ? 'Kayıtlı Kullanıcılar' : 'Total Users'}</span>
                </div>
                <div className="text-xl sm:text-2xl font-black font-mono text-white">
                  {kpis.totalUsers}
                </div>
                <div className="text-[10px] text-slate-400">
                  {lang === 'fa' ? 'همگام‌سازی زنده MySQL' : 'Live synced directory'}
                </div>
              </div>

              <div className="rounded-2xl bg-[#111622] border border-slate-800 p-4 space-y-1 min-w-0">
                <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-[#F7C300]" />
                  <span>{lang === 'fa' ? 'قطعات فعال کاتالوگ' : lang === 'tr' ? 'Aktif Parçalar' : 'Active Parts'}</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl sm:text-2xl font-black font-mono text-white">
                    {kpis.activeParts}
                  </span>
                  {kpis.lowStockParts > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-500/40 text-[#F7C300]">
                      {kpis.lowStockParts} {lang === 'fa' ? 'موجودی کم' : 'low'}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-400">
                  {categories.length} {lang === 'fa' ? 'دسته‌بندی فعال' : 'categories'}
                </div>
              </div>

              <div className="rounded-2xl bg-[#111622] border border-slate-800 p-4 space-y-1 min-w-0">
                <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                  <ShoppingBag className="w-4 h-4 text-sky-400" />
                  <span>{lang === 'fa' ? 'سفارش‌های در انتظار' : lang === 'tr' ? 'Bekleyen Siparişler' : 'Pending Orders'}</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl sm:text-2xl font-black font-mono text-[#F7C300]">
                    {kpis.pendingOrders}
                  </span>
                  <span className="text-xs font-mono text-slate-400">
                    / {ordersPagination.totalItems || orders.length}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400">
                  {lang === 'fa' ? 'نیازمند بررسی و ارسال' : 'Awaiting dispatch'}
                </div>
              </div>

              <div className="rounded-2xl bg-[#111622] border border-slate-800 p-4 space-y-1 min-w-0">
                <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-emerald-400" />
                  <span>{lang === 'fa' ? 'درآمد تاییدشده' : lang === 'tr' ? 'Onaylı Gelir' : 'Verified Revenue'}</span>
                </div>
                <div className="text-base sm:text-lg font-black font-mono tabular-nums text-emerald-300 truncate">
                  {lang === 'fa'
                    ? formatCurrencyAmount(verifiedRevenueToman, 'IRT', lang)
                    : lang === 'tr'
                    ? formatCurrencyAmount(verifiedRevenueTry, 'TRY', lang)
                    : formatCurrencyAmount(verifiedRevenueUsd, 'USD', lang)}
                </div>
                <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-1.5 truncate">
                  <span dir="ltr" className="font-mono tabular-nums">
                    ${verifiedRevenueUsd.toFixed(2)} · ₺{verifiedRevenueTry.toFixed(2)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {pendingPaymentsCount}{' '}
                    {lang === 'fa' ? 'در انتظار تایید' : 'pending'}
                  </span>
                </div>
              </div>
            </section>

            {/* Direct Android App Download (only Android app shown in admin panel) */}
            <section
              data-testid="admin-release-downloads"
              className="rounded-2xl bg-[#111622] border border-[#FFCC00]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0"
            >
              <div className="min-w-0">
                <h2 className="text-sm font-black text-[#FFCC00]">
                  {lang === 'fa'
                    ? `دانلود اپلیکیشن اندروید رنوآرمان (نسخه ${RELEASE_VERSION_NAME})`
                    : lang === 'tr'
                    ? `RENOARMAN Android Uygulaması İndir (v${RELEASE_VERSION_NAME})`
                    : `Download RENOARMAN Android App (v${RELEASE_VERSION_NAME})`}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {lang === 'fa'
                    ? `نسخه رسمی اپلیکیشن اندروید رنوآرمان (کد نسخه ${RELEASE_VERSION_CODE}) ویژه گوگل‌پلی و کافه‌بازار`
                    : lang === 'tr'
                    ? `Google Play ve Cafe Bazaar için resmi RENOARMAN Android uygulaması (v${RELEASE_VERSION_NAME})`
                    : `Official RENOARMAN Android application package (v${RELEASE_VERSION_NAME}) for Google Play & Cafe Bazaar`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  data-testid="admin-android-download-link"
                  href={`/downloads/${ANDROID_ARCHIVE_FILENAME}`}
                  download={ANDROID_ARCHIVE_FILENAME}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl btn-3d-amber text-xs font-extrabold whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'fa'
                      ? `دانلود اپلیکیشن اندروید v${RELEASE_VERSION_NAME}`
                      : lang === 'tr'
                      ? `Android Uygulamasını İndir v${RELEASE_VERSION_NAME}`
                      : `Download Android App v${RELEASE_VERSION_NAME}`}
                  </span>
                </a>
              </div>
            </section>

            {/* Admin Workspace Section Navigation Tabs */}
            <nav
              aria-label="Admin Sections"
              role="tablist"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-1.5 p-1.5 rounded-2xl bg-[#111622] border border-slate-800 min-w-0"
            >
              {(
                [
                  {
                    id: 'catalog' as AdminTabId,
                    icon: Package,
                    label: {
                      fa: `کالاها (${catalog.length})`,
                      tr: `Parçalar (${catalog.length})`,
                      en: `Parts (${catalog.length})`,
                    },
                  },
                  {
                    id: 'vehicles' as AdminTabId,
                    icon: Car,
                    label: {
                      fa: `خودروها (${vehicles.length})`,
                      tr: `Araçlar (${vehicles.length})`,
                      en: `Vehicles (${vehicles.length})`,
                    },
                  },
                  {
                    id: 'categories' as AdminTabId,
                    icon: FolderKanban,
                    label: {
                      fa: `دسته‌بندی‌ها (${categories.length})`,
                      tr: `Kategoriler (${categories.length})`,
                      en: `Categories (${categories.length})`,
                    },
                  },
                  {
                    id: 'orders' as AdminTabId,
                    icon: ShoppingBag,
                    label: {
                      fa: `سفارش‌ها (${ordersPagination.totalItems || orders.length})`,
                      tr: `Siparişler (${ordersPagination.totalItems || orders.length})`,
                      en: `Orders (${ordersPagination.totalItems || orders.length})`,
                    },
                  },
                  {
                    id: 'payments' as AdminTabId,
                    icon: CreditCard,
                    label: {
                      fa: `پرداخت‌ها (${payments.length})`,
                      tr: `Ödemeler (${payments.length})`,
                      en: `Payments (${payments.length})`,
                    },
                  },
                  {
                    id: 'users' as AdminTabId,
                    icon: Users,
                    label: {
                      fa: `کاربران (${usersPagination.totalItems || users.length})`,
                      tr: `Kullanıcılar (${usersPagination.totalItems || users.length})`,
                      en: `Users (${usersPagination.totalItems || users.length})`,
                    },
                  },
                  {
                    id: 'suppliers' as AdminTabId,
                    icon: Building2,
                    label: {
                      fa: `تامین‌کنندگان (${suppliersPagination.totalItems || suppliers.length})`,
                      tr: `Tedarikçiler (${suppliersPagination.totalItems || suppliers.length})`,
                      en: `Suppliers (${suppliersPagination.totalItems || suppliers.length})`,
                    },
                  },
                  {
                    id: 'logs' as AdminTabId,
                    icon: Activity,
                    label: {
                      fa: 'گزارش فعالیت',
                      tr: 'İşlem Günlüğü',
                      en: 'Audit Logs',
                    },
                  },
                  {
                    id: 'settings' as AdminTabId,
                    icon: Settings,
                    label: {
                      fa: 'رمز عبور و تنظیمات',
                      tr: 'Şifre & Ayarlar',
                      en: 'Security & Settings',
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
                    data-testid={`admin-tab-${tab.id}`}
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl text-[11px] sm:text-xs font-extrabold cursor-pointer transition-all min-w-0 ${
                      active ? 'btn-3d-amber' : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.label[lang]}</span>
                  </button>
                );
              })}
            </nav>

            {/* ====================================================================
                TAB 1: CATALOG CRUD & QUICK / BULK PRICING + STOCK UPDATES
                ==================================================================== */}
            {activeTab === 'catalog' && (
              <section data-testid="admin-catalog-tab" className="space-y-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111622] border border-slate-800 rounded-2xl p-4 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                    <div className="relative flex-1 min-w-[180px] max-w-sm">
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
                        className="w-full rounded-xl bg-[#090C12] border border-slate-700 ps-9 pe-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#F7C300] focus:outline-none"
                      />
                    </div>

                    <select
                      aria-label="Filter parts by category"
                      value={catalogCategoryFilter}
                      onChange={(e) => setCatalogCategoryFilter(e.target.value)}
                      className="rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 text-xs font-bold text-white focus:border-[#F7C300] focus:outline-none"
                    >
                      <option value="all">{lang === 'fa' ? 'همه دسته‌بندی‌ها' : 'All Categories'}</option>
                      {selectableCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name[lang]}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Filter parts by model"
                      value={catalogModelFilter}
                      onChange={(e) => setCatalogModelFilter(e.target.value as RenaultModelId)}
                      className="rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 text-xs font-bold text-white focus:border-[#F7C300] focus:outline-none"
                    >
                      <option value="all">{lang === 'fa' ? 'همه مدل‌های رنو' : lang === 'tr' ? 'Tüm Modeller' : 'All Models'}</option>
                      {selectableVehicles.map((v) => (
                        <option key={v.slug} value={v.slug}>
                          {v.name[lang]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsBulkPricingOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl btn-3d-dark border border-[#F7C300]/45 text-xs font-extrabold text-[#F7C300] cursor-pointer"
                    >
                      <Percent className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'fa'
                          ? 'قیمت‌گذاری گروهی / درصدی'
                          : lang === 'tr'
                          ? 'Toplu Fiyatlandırma'
                          : 'Bulk Pricing'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportPartsCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#F7C300]" />
                      <span>CSV</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRefreshAdminData()}
                      disabled={isLoadingData}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-[#F7C300] ${isLoadingData ? 'animate-spin' : ''}`} />
                      <span>{lang === 'fa' ? 'بروزرسانی' : 'Refresh'}</span>
                    </button>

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

                {/* Official Tri-Currency Exchange Rates & Price History Audit Log */}
                <AdminCurrencyAndHistoryPanel
                  lang={lang}
                  currencyRates={currencyRates}
                  priceHistory={priceHistory}
                  priceHistoryPagination={priceHistoryPagination}
                  priceHistorySearch={priceHistorySearch}
                  isLoading={isLoadingData}
                  onSaveCurrencyRates={onSaveCurrencyRates}
                  onRefreshLiveRates={onRefreshLiveRates}
                  onSearchPriceHistory={onSearchPriceHistory}
                  onPagePriceHistory={onPagePriceHistory}
                  onRefreshPriceHistory={onRefreshPriceHistory}
                  onToast={showToast}
                  onError={showError}
                />

                <div className="space-y-3 min-w-0">
                  {filteredCatalog.map((part) => {
                    const resolved = resolvePartPrices(part, currencyRates);
                    const draft = inlineDrafts[part.id] || {
                      priceUsd: String(resolved.usd),
                      priceToman: String(resolved.irt),
                      priceTry: String(resolved.tryAmount),
                      stockCount: String(part.stockCount),
                      callForPrice: Boolean(part.callForPrice),
                    };
                    const draftIrr = Math.max(0, Math.round((Number(draft.priceToman) || 0) * 10));
                    const isRowBusy = busyId === part.id;
                    const resolvedPartImg =
                      resolveUploadedPreviewImage(part.imageUrl) ||
                      '/assets/renault/prod_timing_belt.webp';
                    const partVisibility = resolvePartVisibility(part, categories, vehicles);

                    return (
                      <div
                        key={part.id}
                        data-testid={`admin-part-row-${part.id}`}
                        className={`rounded-2xl bg-[#111622] border p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4 min-w-0 ${
                          partVisibility.visibleOnStorefront
                            ? 'border-slate-800'
                            : 'border-amber-700/50'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div className="w-16 h-16 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                            <img
                              src={resolvedPartImg}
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
                                className="px-2 py-0.5 rounded bg-slate-800 text-[#F7C300] font-mono text-[11px] font-bold"
                              >
                                {part.oemCode}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {selectableCategories.find((c) => c.id === part.category)?.name[lang] ||
                                  part.category}
                              </span>
                              {part.callForPrice && (
                                <span className="px-2 py-0.5 rounded bg-amber-950/90 border border-[#F7C300]/50 text-[#F7C300] text-[10px] font-bold">
                                  {lang === 'fa' ? 'استعلام لحظه‌ای' : 'Call for Price'}
                                </span>
                              )}
                              {part.isActive === false && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-950/80 text-rose-300 text-[10px] font-bold">
                                  {lang === 'fa' ? 'غیرفعال' : lang === 'tr' ? 'Pasif' : 'Inactive'}
                                </span>
                              )}
                              {partVisibility.hiddenByCategory && (
                                <span
                                  data-testid={`part-hidden-via-category-${part.id}`}
                                  className="px-2 py-0.5 rounded bg-amber-950/90 border border-amber-500/50 text-amber-200 text-[10px] font-bold"
                                >
                                  {lang === 'fa'
                                    ? 'مخفی از طریق دسته‌بندی'
                                    : lang === 'tr'
                                    ? 'Kategori ile Gizli'
                                    : 'Hidden via Category'}
                                </span>
                              )}
                              {partVisibility.hiddenByVehicle && (
                                <span
                                  data-testid={`part-hidden-via-vehicle-${part.id}`}
                                  className="px-2 py-0.5 rounded bg-amber-950/90 border border-amber-500/50 text-amber-200 text-[10px] font-bold"
                                >
                                  {lang === 'fa'
                                    ? 'مخفی از طریق خودرو'
                                    : lang === 'tr'
                                    ? 'Araç ile Gizli'
                                    : 'Hidden via Vehicle'}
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

                        {/* Inline Tri-Currency Price, Call-for-Price & Stock Updater + Edit/Delete */}
                        <div className="flex flex-wrap items-end gap-2 shrink-0 min-w-0">
                          <div className="w-28">
                            <label className="block text-[10px] text-slate-400 mb-1">
                              {lang === 'fa' ? 'تومان (IRT)' : 'IRT (Toman)'}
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
                              className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-2 py-1.5 text-xs font-mono tabular-nums text-white focus:border-[#F7C300] focus:outline-none"
                            />
                            <div dir="ltr" className="text-[9px] font-mono text-slate-500 mt-0.5 truncate">
                              {draftIrr.toLocaleString('en-US')} IRR
                            </div>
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
                              className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-2 py-1.5 text-xs font-mono tabular-nums text-white focus:border-[#F7C300] focus:outline-none"
                            />
                            <div className="text-[9px] text-transparent select-none mt-0.5">.</div>
                          </div>

                          <div className="w-22">
                            <label className="block text-[10px] text-slate-400 mb-1">
                              TRY (₺)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.5"
                              dir="ltr"
                              value={draft.priceTry}
                              onChange={(e) =>
                                setInlineDrafts((prev) => ({
                                  ...prev,
                                  [part.id]: { ...draft, priceTry: e.target.value },
                                }))
                              }
                              className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-2 py-1.5 text-xs font-mono tabular-nums text-white focus:border-[#F7C300] focus:outline-none"
                            />
                            <div className="text-[9px] text-transparent select-none mt-0.5">.</div>
                          </div>

                          <div className="w-16">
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
                              className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-2 py-1.5 text-xs font-mono tabular-nums text-white focus:border-[#F7C300] focus:outline-none"
                            />
                            <div className="text-[9px] text-transparent select-none mt-0.5">.</div>
                          </div>

                          <label className="flex items-center gap-1.5 rounded-lg bg-[#090C12] border border-slate-700 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer select-none mb-3.5">
                            <input
                              type="checkbox"
                              checked={draft.callForPrice}
                              onChange={(e) =>
                                setInlineDrafts((prev) => ({
                                  ...prev,
                                  [part.id]: { ...draft, callForPrice: e.target.checked },
                                }))
                              }
                              className="accent-[#F7C300]"
                            />
                            <span className="whitespace-nowrap">
                              {lang === 'fa' ? 'استعلام لحظه‌ای' : 'Call'}
                            </span>
                          </label>

                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={async () => {
                              setBusyId(part.id);
                              try {
                                const res = await onUpdatePriceStock(part, {
                                  priceUsd: Number(draft.priceUsd),
                                  priceToman: Number(draft.priceToman),
                                  priceTry: Number(draft.priceTry),
                                  stockCount: Number(draft.stockCount),
                                  callForPrice: draft.callForPrice,
                                });
                                if (res.ok) {
                                  showToast(
                                    lang === 'fa'
                                      ? `قیمت سه‌ارزی و موجودی ${part.oemCode} بروزرسانی شد.`
                                      : `Updated tri-currency price & stock for ${part.oemCode}.`
                                  );
                                } else {
                                  showError(res.error || 'Failed to update price/stock.');
                                }
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            aria-label={`Save price and stock for ${part.oemCode}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg btn-3d-amber text-xs font-extrabold cursor-pointer disabled:opacity-50 mb-3.5"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{lang === 'fa' ? 'ذخیره' : 'Save'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditPartModal(part)}
                            aria-label={`Edit ${part.oemCode}`}
                            className="p-2 rounded-lg btn-3d-dark cursor-pointer mb-3.5"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[#F7C300]" />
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
                            className="p-2 rounded-lg bg-rose-950/60 hover:bg-rose-900 border border-rose-700/50 text-rose-300 cursor-pointer disabled:opacity-50 mb-3.5"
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
                TAB 1B: RENAULT VEHICLES CRUD WITH DARK-STUDIO VISUALS
                ==================================================================== */}
            {activeTab === 'vehicles' && (
              <AdminVehiclesTab
                lang={lang}
                vehicles={vehicles}
                onSaveVehicle={onSaveVehicle}
                onToggleVehicleActive={onToggleVehicleActive}
                onDeleteVehicle={onDeleteVehicle}
                onUploadWebp={(file) => onUploadWebp(file, 'vehicle')}
                onGenerateStudioVisual={(input) => onGenerateStudioVisual(input)}
                onToast={showToast}
                onError={showError}
              />
            )}

            {/* ====================================================================
                TAB 2: DYNAMIC CATEGORIES CRUD WITH DARK-STUDIO VISUALS
                ==================================================================== */}
            {activeTab === 'categories' && (
              <AdminCategoriesTab
                lang={lang}
                categories={categories}
                onSaveCategory={onSaveCategory}
                onToggleCategoryActive={onToggleCategoryActive}
                onDeleteCategory={onDeleteCategory}
                onUploadWebp={(file) => onUploadWebp(file, 'category')}
                onGenerateStudioVisual={(input) => onGenerateStudioVisual(input)}
                onToast={showToast}
                onError={showError}
              />
            )}

            {/* ====================================================================
                TAB 3: ORDERS MANAGEMENT & SHIPPING WORKFLOW (Tracking + Label Print)
                ==================================================================== */}
            {activeTab === 'orders' && (
              <section data-testid="admin-orders-tab" className="space-y-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111622] border border-slate-800 rounded-2xl p-4 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                    <div className="relative flex-1 min-w-[180px] max-w-sm">
                      <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                      <input
                        type="search"
                        value={ordersSearch}
                        onChange={(e) => onSearchOrders(e.target.value)}
                        placeholder={
                          lang === 'fa'
                            ? 'جستجو با شماره سفارش، نام، موبایل یا کد رهگیری...'
                            : 'Search order #, customer, mobile, or tracking code...'
                        }
                        className="w-full rounded-xl bg-[#090C12] border border-slate-700 ps-9 pe-3 py-1.5 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#F7C300] focus:outline-none"
                      />
                    </div>

                    <select
                      id="admin-order-status-filter"
                      aria-label="Filter orders by status"
                      value={orderStatusFilter}
                      onChange={(e) => onFilterOrders(e.target.value as OrderStatus | 'all', 1)}
                      className="rounded-xl bg-[#090C12] border border-slate-700 px-3 py-1.5 text-xs font-bold text-white focus:border-[#F7C300] focus:outline-none"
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

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportOrdersCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#F7C300]" />
                      <span>{lang === 'fa' ? 'خروجی CSV سفارش‌ها' : 'Export CSV'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRefreshAdminData()}
                      disabled={isLoadingData}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-[#F7C300] ${isLoadingData ? 'animate-spin' : ''}`} />
                      <span>{lang === 'fa' ? 'بروزرسانی' : 'Refresh'}</span>
                    </button>
                  </div>
                </div>

                {orders.length === 0 ? (
                  <div className="rounded-2xl bg-[#111622] border border-slate-800 p-8 text-center text-sm text-slate-400">
                    {lang === 'fa' ? 'هیچ سفارشی با این فیلتر یافت نشد.' : 'No orders found for this filter.'}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {orders.map((order) => {
                      const trackingVal = trackingDrafts[order.orderId] ?? order.trackingCode ?? '';
                      return (
                        <div
                          key={order.orderId}
                          className="rounded-2xl bg-[#111622] border border-slate-800 p-4 sm:p-5 space-y-3 min-w-0"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                              <span
                                dir="ltr"
                                className="px-2.5 py-1 rounded-lg bg-[#F7C300] text-[#0D0D0D] font-mono text-xs font-black"
                              >
                                {order.orderId}
                              </span>
                              <span className="text-sm font-black text-white">{order.customerName}</span>
                              <span className="text-xs font-mono text-slate-400" dir="ltr">
                                {order.customerMobile} · {order.customerEmail}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <select
                                id={`order-status-${order.orderId}`}
                                aria-label={`Status for ${order.orderId}`}
                                disabled={busyId === order.orderId}
                                value={order.status}
                                onChange={async (e) => {
                                  const nextStatus = e.target.value as OrderStatus;
                                  setBusyId(order.orderId);
                                  try {
                                    const res = await onUpdateOrderStatus(order, nextStatus, trackingVal);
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
                                className="rounded-lg bg-[#090C12] border border-slate-700 px-2.5 py-1.5 text-xs font-bold text-[#F7C300] focus:border-[#F7C300] focus:outline-none disabled:opacity-50"
                              >
                                {ORDER_STATUS_ALLOWLIST.map((st) => (
                                  <option key={st} value={st}>
                                    {ORDER_STATUS_LABELS[st][lang]}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                onClick={() => setPrintOrder(order)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg btn-3d-dark border border-[#F7C300]/40 text-xs font-extrabold text-[#F7C300] cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>
                                  {lang === 'fa'
                                    ? 'چاپ برچسب ارسال و فاکتور'
                                    : lang === 'tr'
                                    ? 'Kargo Etiketi Yazdır'
                                    : 'Print Label / Invoice'}
                                </span>
                              </button>
                            </div>
                          </div>

                          <p className="text-xs text-slate-300">{order.deliveryAddress}</p>

                          {/* Tracking Code Attachment Row */}
                          <div className="flex flex-wrap items-center gap-2 bg-[#090C12] border border-slate-800 rounded-xl p-2.5 text-xs">
                            <Truck className="w-4 h-4 text-[#F7C300] shrink-0" />
                            <input
                              type="text"
                              dir="ltr"
                              value={trackingVal}
                              onChange={(e) =>
                                setTrackingDrafts((prev) => ({
                                  ...prev,
                                  [order.orderId]: e.target.value,
                                }))
                              }
                              placeholder={
                                lang === 'fa'
                                  ? 'کد رهگیری پستی / تیپاکس (مثال: TIPAX-8849201)'
                                  : 'Postal / Tipax Tracking Code (e.g. TIPAX-8849201)'
                              }
                              className="flex-1 min-w-[180px] rounded-lg bg-[#111622] border border-slate-700 px-2.5 py-1.5 font-mono text-xs text-white focus:border-[#F7C300] focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={busyId === order.orderId}
                              onClick={async () => {
                                setBusyId(order.orderId);
                                try {
                                  const nextStatus: OrderStatus =
                                    trackingVal.trim() && order.status === 'confirmed'
                                      ? 'shipped'
                                      : order.status;
                                  const res = await onUpdateOrderStatus(order, nextStatus, trackingVal);
                                  if (res.ok) {
                                    showToast(
                                      res.message ||
                                        (lang === 'fa'
                                          ? 'کد رهگیری ارسال ذخیره شد.'
                                          : 'Shipping tracking code saved.')
                                    );
                                  } else {
                                    showError(res.error || 'Failed to save tracking code.');
                                  }
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg btn-3d-amber text-xs font-extrabold cursor-pointer disabled:opacity-50"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>{lang === 'fa' ? 'ثبت کد رهگیری' : 'Save Tracking'}</span>
                            </button>
                          </div>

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
                            <div className="text-end space-y-0.5">
                              <div className="font-mono font-black text-sm text-[#F7C300] tabular-nums">
                                {(() => {
                                  const rateIrt = order.exchangeRateIrt || DEFAULT_USD_TO_IRT_RATE;
                                  const rateTry = order.exchangeRateTry || DEFAULT_USD_TO_TRY_RATE;
                                  const totIrt = order.totalIrt ?? Math.round(order.totalUsd * rateIrt);
                                  const totIrr = order.totalIrr ?? totIrt * 10;
                                  const totTry = order.totalTry ?? Number((order.totalUsd * rateTry).toFixed(2));
                                  const cur = order.currencyCode || (lang === 'fa' ? 'IRT' : lang === 'tr' ? 'TRY' : 'USD');
                                  return (
                                    <>
                                      <span>
                                        {cur === 'IRT'
                                          ? formatCurrencyAmount(totIrt, 'IRT', lang)
                                          : cur === 'IRR'
                                          ? formatCurrencyAmount(totIrr, 'IRR', lang)
                                          : cur === 'TRY'
                                          ? formatCurrencyAmount(totTry, 'TRY', lang)
                                          : formatCurrencyAmount(order.totalUsd, 'USD', lang)}
                                      </span>
                                      <span className="ms-1.5 text-[10px] text-slate-400">({cur})</span>
                                    </>
                                  );
                                })()}
                              </div>
                              <div dir="ltr" className="text-[10px] font-mono text-slate-400 tabular-nums">
                                ${(order.totalUsd ?? 0).toFixed(2)} ·{' '}
                                {(order.totalIrt ?? Math.round(order.totalUsd * (order.exchangeRateIrt || DEFAULT_USD_TO_IRT_RATE))).toLocaleString('en-US')} IRT · ₺
                                {(order.totalTry ?? Number((order.totalUsd * (order.exchangeRateTry || DEFAULT_USD_TO_TRY_RATE)).toFixed(2))).toFixed(2)}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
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
                TAB 4: PAYMENTS LEDGER & ONE-CLICK ORDER FINALIZATION
                ==================================================================== */}
            {activeTab === 'payments' && (
              <AdminPaymentsTab
                lang={lang}
                payments={payments}
                summary={{
                  verifiedRevenueToman,
                  verifiedRevenueIrr,
                  verifiedRevenueUsd,
                  verifiedRevenueTry,
                  pendingCount: pendingPaymentsCount,
                  approvedCount: paymentsSummary.approvedCount,
                }}
                statusFilter={paymentsStatusFilter}
                searchQuery={paymentsSearch}
                isLoading={isLoadingData}
                onStatusFilterChange={onFilterPaymentsStatus}
                onSearchChange={onSearchPayments}
                onVerifyPayment={onVerifyPayment}
                onToast={showToast}
                onError={showError}
              />
            )}

            {/* ====================================================================
                TAB 5: REGISTERED USERS DIRECTORY & PASSWORD SYNC POLICY
                ==================================================================== */}
            {activeTab === 'users' && (
              <AdminUsersTab
                lang={lang}
                users={users}
                pagination={usersPagination}
                searchQuery={usersSearch}
                isLoading={isLoadingData}
                onSearchChange={onSearchUsers}
                onPageChange={onPageUsers}
                onResetUserPassword={onResetUserPassword}
                onToast={showToast}
                onError={showError}
              />
            )}

            {/* ====================================================================
                TAB 6: ADMIN AUDIT ACTIVITY LOGS
                ==================================================================== */}
            {activeTab === 'logs' && (
              <AdminLogsTab
                lang={lang}
                logs={logs}
                entityFilter={logsEntityFilter}
                isLoading={isLoadingData}
                onEntityFilterChange={onFilterLogsEntity}
                onRefresh={() => onRefreshAdminData()}
              />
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
                TAB 8: ADMIN PASSWORD CHANGE, FONT SWITCHER & SITE SETTINGS
                ==================================================================== */}
            {activeTab === 'settings' && (
              <section data-testid="admin-settings-tab" className="space-y-5 min-w-0">
                <AdminProfileCard
                  lang={lang}
                  adminUsername={adminUsername}
                  adminFullName={adminFullName}
                  adminEmail={adminEmail}
                  onUpdateAdminProfile={onUpdateAdminProfile}
                  onSuccessToast={showToast}
                />

                <AdminPasswordChangeCard
                  lang={lang}
                  adminUsername={adminUsername}
                  adminEmail={adminEmail}
                  onChangeAdminPassword={onChangeAdminPassword}
                  onSuccessToast={showToast}
                />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Price (IRT Toman)</label>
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
                    className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-3 py-2 font-mono tabular-nums text-white"
                  />
                  <div dir="ltr" className="text-[10px] font-mono text-slate-400 mt-1">
                    {Math.round((editingPart.priceToman ?? 0) * 10).toLocaleString('en-US')} IRR
                  </div>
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
                    className={`w-full rounded-lg bg-[#090C12] border px-3 py-2 font-mono tabular-nums text-white ${
                      modalFieldErrors.priceUsd ? 'border-rose-500' : 'border-slate-700'
                    }`}
                  />
                  {modalFieldErrors.priceUsd && (
                    <p className="mt-1 text-[11px] text-rose-400">{modalFieldErrors.priceUsd}</p>
                  )}
                </div>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">Price (TRY ₺)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    dir="ltr"
                    value={
                      editingPart.priceTry ??
                      Number((editingPart.priceUsd * currencyRates.usdToTry).toFixed(2))
                    }
                    onChange={(e) =>
                      setEditingPart({
                        ...editingPart,
                        priceTry: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-3 py-2 font-mono tabular-nums text-white"
                  />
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
                    className={`w-full rounded-lg bg-[#090C12] border px-3 py-2 font-mono tabular-nums text-white ${
                      modalFieldErrors.stockCount ? 'border-rose-500' : 'border-slate-700'
                    }`}
                  />
                  {modalFieldErrors.stockCount && (
                    <p className="mt-1 text-[11px] text-rose-400">{modalFieldErrors.stockCount}</p>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-2 rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 text-xs font-bold text-[#F7C300] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editingPart.callForPrice)}
                      onChange={(e) =>
                        setEditingPart({ ...editingPart, callForPrice: e.target.checked })
                      }
                      className="accent-[#F7C300]"
                    />
                    <span>
                      {lang === 'fa'
                        ? 'نمایش برچسب «استعلام لحظه‌ای» به‌جای قیمت ثابت'
                        : 'Display "Call for Price" instead of fixed price'}
                    </span>
                  </label>
                  <label className="inline-flex items-center gap-2 rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 text-xs font-bold text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editingPart.isFeatured)}
                      onChange={(e) =>
                        setEditingPart({ ...editingPart, isFeatured: e.target.checked })
                      }
                      className="accent-[#F7C300]"
                    />
                    <span>{lang === 'fa' ? 'قطعه ویژه (Featured)' : 'Featured Part'}</span>
                  </label>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="font-bold text-slate-300">WebP Product Image</label>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={generatingPartWebp}
                        onClick={handleGeneratePartVisual}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7C300]/15 border border-[#F7C300]/50 hover:bg-[#F7C300]/25 text-[#F7C300] font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>
                          {generatingPartWebp
                            ? '...'
                            : lang === 'fa'
                            ? 'تولید خودکار تصویر استودیویی WebP'
                            : 'Auto-Generate Matching WebP Visual'}
                        </span>
                      </button>
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#F7C300]" />
                        <span>
                          {uploadingPartWebp
                            ? '...'
                            : lang === 'fa'
                            ? 'آپلود تصویر (→ WebP)'
                            : 'Upload Image (→ WebP)'}
                        </span>
                        <input
                          type="file"
                          accept="image/webp,image/jpeg,image/png,.webp,.jpg,.jpeg,.png"
                          onChange={handleUploadPartImage}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                  <select
                    dir="ltr"
                    value={
                      PRODUCT_WEBP_ASSETS.some((a) => a.url === editingPart.imageUrl)
                        ? editingPart.imageUrl
                        : ''
                    }
                    onChange={(e) =>
                      setEditingPart({ ...editingPart, imageUrl: e.target.value })
                    }
                    className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-3 py-2 text-white"
                  >
                    <option value="">
                      {lang === 'fa'
                        ? 'تولید خودکار تصویر استودیویی WebP هنگام ذخیره'
                        : 'Auto-generate dark-studio WebP on save'}
                    </option>
                    {PRODUCT_WEBP_ASSETS.map((img) => (
                      <option key={img.url} value={img.url}>
                        {img.label}
                      </option>
                    ))}
                  </select>
                  {editingPart.imageUrl && (
                    <div className="mt-2 flex items-center gap-3 rounded-lg bg-[#090C12] border border-slate-800 p-2">
                      <img
                        src={resolveUploadedPreviewImage(editingPart.imageUrl) || editingPart.imageUrl}
                        alt="Preview"
                        className="w-12 h-12 rounded-lg bg-[#0D0D0D] object-cover p-0.5 shrink-0 border border-[#F7C300]/30"
                      />
                      <span dir="ltr" className="text-[11px] font-mono text-slate-400 truncate">
                        {editingPart.imageUrl}
                      </span>
                    </div>
                  )}
                  {modalFieldErrors.imageUrl && (
                    <p className="mt-1 text-[11px] text-rose-400">{modalFieldErrors.imageUrl}</p>
                  )}
                </div>
              </div>

              <div>
                <span className="block font-bold text-slate-300 mb-1.5">
                  Compatible Renault Models ({selectableVehicles.length}) *
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {selectableVehicles.map((v) => {
                    const modelId = v.slug as Exclude<RenaultModelId, 'all'>;
                    const checked = editingPart.compatibleModels.includes(modelId);
                    return (
                      <label
                        key={v.slug}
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
                        <span className="truncate text-[11px]">
                          {(v.shortName || v.name)[lang]}
                        </span>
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

      {/* Bulk Pricing & Percentage Adjustment Modal */}
      {isBulkPricingOpen && (
        <AdminBulkPricingModal
          lang={lang}
          catalog={catalog}
          categories={categories}
          vehicles={vehicles}
          currencyRates={currencyRates}
          onClose={() => setIsBulkPricingOpen(false)}
          onApplyBulkPricing={onBulkUpdatePricing}
          onToast={showToast}
          onError={showError}
        />
      )}

      {/* Printable Customer Shipping Label & Invoice Modal */}
      {printOrder && (
        <AdminShippingLabelModal
          lang={lang}
          order={printOrder}
          onClose={() => setPrintOrder(null)}
        />
      )}
    </div>
  );
};
