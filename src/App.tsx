import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdminLogRecord,
  AdminPagination,
  AdminUserDirectoryRecord,
  AppRoute,
  BulkPricingRule,
  CartItem,
  CategoryRecord,
  CheckoutSubmissionInput,
  CurrencyCode,
  CurrencyRates,
  CustomerAccount,
  CustomerOrder,
  Language,
  LocalizedText,
  OrderStatus,
  PartCategoryId,
  PartPriceHistoryRecord,
  PaymentRecord,
  PaymentVerificationStatus,
  ProfileUpdateInput,
  RateMode,
  RegistrationInput,
  RenaultModelId,
  SortOption,
  SparePart,
  SupplierInquiryRecord,
  SupplierStatus,
  SvgDiagramType,
  VehicleRecord,
} from './types/store';
import {
  HERO_IMAGE_URL,
  RENAULT_MODELS,
} from './data/renaultParts';
import { TRANSLATIONS } from './data/translations';
import {
  calculateCartTotals,
  deleteSparePartById,
  getDirectionForLanguage,
  resolveAppRoute,
  upsertSparePart,
} from './utils/storeLogic';
import {
  getDefaultCurrencyForLanguage,
  isValidCurrencyCode,
} from './utils/currencyLogic';
import {
  computeNextPollDelayMs,
  isDataSaverActive,
  NetworkConnectionLike,
  shouldAutoFetchRates,
} from './utils/rateSyncPolicy';
import {
  evaluateCartAvailability,
  getActiveStorefrontCategories,
  getActiveStorefrontVehicles,
  resolvePartVisibility,
} from './utils/catalogVisibility';
import { invalidateCatalogCache } from './utils/catalogCache';
import { Header, RenaultDiamond3D } from './components/Header';
import { CatalogSection } from './components/CatalogSection';
import { StudioCategoryVisual } from './components/admin/AdminCategoriesTab';
import type { AuthTab } from './components/AuthAccountModal';
import { FooterAndInfoModals, FooterModalId } from './components/FooterAndInfoModals';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useDebouncedValue } from './hooks/useDebouncedValue';
import { usePaginatedCatalog } from './hooks/usePaginatedCatalog';
import {
  API_CONFIG,
  apiService,
  getAdminAuthToken,
  readCachedCurrencyRatesEnvelope,
  readLocalCategories,
  readLocalVehicles,
  readStoredCatalog,
  resolveUploadedPreviewImage,
  setAuthToken,
} from './services/apiService';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  applyCombinedTypography,
  DriveFontFile,
  FontCombinationMode,
  LatinFontMode,
  loadSavedFontCombinationMode,
  loadSavedLatinFontMode,
  restoreCachedDriveFonts,
} from './utils/fontPairing';

// Lazy-loaded heavy routes & interactive drawers/modals (zero initial storefront bandwidth overhead)
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const GoogleDriveFontsModal = lazy(() =>
  import('./components/GoogleDriveFontsModal').then((m) => ({ default: m.GoogleDriveFontsModal }))
);
const ProductDetailModal = lazy(() =>
  import('./components/ProductDetailModal').then((m) => ({ default: m.ProductDetailModal }))
);
const CartCheckoutDrawer = lazy(() =>
  import('./components/CartCheckoutDrawer').then((m) => ({ default: m.CartCheckoutDrawer }))
);
const AuthAccountModal = lazy(() =>
  import('./components/AuthAccountModal').then((m) => ({ default: m.AuthAccountModal }))
);

const STORAGE_KEYS = {
  LANG: 'renoparts_lang_v1',
  CURRENCY: 'renoparts_currency_v1',
  CART: 'renoparts_cart_v1',
  FAVORITES: 'renoparts_fav_v1',
};

export default function App() {
  const isOnline = useOnlineStatus();

  // Route State: strictly separates customer storefront (/) from Admin Console (/admin)
  const [appRoute, setAppRoute] = useState<AppRoute>(() =>
    resolveAppRoute(window.location.pathname, window.location.hash)
  );

  useEffect(() => {
    const syncRoute = () => {
      setAppRoute(resolveAppRoute(window.location.pathname, window.location.hash));
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const navigateTo = useCallback((path: '/' | '/admin') => {
    try {
      window.history.pushState({}, '', path);
    } catch {
      window.location.hash = path === '/admin' ? '#/admin' : '';
    }
    setAppRoute(path === '/admin' ? 'admin' : 'storefront');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Language State (Persian 'fa', Istanbul Turkish 'tr', English 'en')
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LANG) as Language | null;
      if (saved === 'fa' || saved === 'tr' || saved === 'en') return saved;
    } catch {
      // ignore storage errors
    }
    return 'fa';
  });

  const t = TRANSLATIONS[lang];
  const dir = getDirectionForLanguage(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    try {
      localStorage.setItem(STORAGE_KEYS.LANG, lang);
    } catch {
      // ignore
    }
  }, [lang, dir]);

  // Active Storefront Display & Checkout Currency (IRT / IRR / USD / TRY)
  const [currency, setCurrency] = useState<CurrencyCode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CURRENCY);
      if (isValidCurrencyCode(saved)) return saved;
    } catch {
      // ignore
    }
    return getDefaultCurrencyForLanguage(lang);
  });

  const handleSelectCurrency = useCallback((nextCurrency: CurrencyCode) => {
    setCurrency(nextCurrency);
    try {
      localStorage.setItem(STORAGE_KEYS.CURRENCY, nextCurrency);
    } catch {
      // ignore
    }
  }, []);

  // Cold-start immediately from persisted localStorage rate snapshot (0 extra network calls until TTL expires)
  const [currencyRates, setCurrencyRates] = useState<CurrencyRates>(
    () => readCachedCurrencyRatesEnvelope().rates,
  );
  const consecutiveRateErrorsRef = useRef<number>(0);
  const [isDataSaver, setIsDataSaver] = useState<boolean>(() => {
    if (typeof navigator === 'undefined') return false;
    const nav = navigator as Navigator & { connection?: NetworkConnectionLike };
    return isDataSaverActive(nav.connection);
  });

  // Persistent Live Catalog, Dynamic Vehicles, Categories & Admin State
  const [catalog, setCatalog] = useState<SparePart[]>(() => readStoredCatalog());
  const [vehicles, setVehicles] = useState<VehicleRecord[]>(() => readLocalVehicles());
  const [categories, setCategories] = useState<CategoryRecord[]>(() => readLocalCategories());

  const [allOrders, setAllOrders] = useState<CustomerOrder[]>(() => apiService.listAllOrders());
  const [ordersPagination, setOrdersPagination] = useState<AdminPagination>({
    totalItems: 0,
    totalPages: 1,
    currentPage: 1,
    perPage: 20,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [ordersSearch, setOrdersSearch] = useState('');
  const [adminOrdersPage, setAdminOrdersPage] = useState(1);

  const [adminUsers, setAdminUsers] = useState<AdminUserDirectoryRecord[]>([]);
  const [usersPagination, setUsersPagination] = useState<AdminPagination>({
    totalItems: 0,
    totalPages: 1,
    currentPage: 1,
    perPage: 20,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [usersSearch, setUsersSearch] = useState('');
  const [adminUsersPage, setAdminUsersPage] = useState(1);

  const [adminPayments, setAdminPayments] = useState<PaymentRecord[]>([]);
  const [paymentsStatusFilter, setPaymentsStatusFilter] = useState<PaymentVerificationStatus | 'all'>('all');
  const [paymentsSearch, setPaymentsSearch] = useState('');
  const [paymentsSummary, setPaymentsSummary] = useState({
    verifiedRevenueToman: 0,
    verifiedRevenueIrr: 0,
    verifiedRevenueUsd: 0,
    verifiedRevenueTry: 0,
    pendingCount: 0,
    approvedCount: 0,
  });

  const [priceHistory, setPriceHistory] = useState<PartPriceHistoryRecord[]>([]);
  const [priceHistoryPagination, setPriceHistoryPagination] = useState<AdminPagination>({
    totalItems: 0,
    totalPages: 0,
    currentPage: 1,
    perPage: 20,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [priceHistorySearch, setPriceHistorySearch] = useState('');
  const [priceHistoryPage, setPriceHistoryPage] = useState(1);

  const [adminLogs, setAdminLogs] = useState<AdminLogRecord[]>([]);
  const [logsEntityFilter, setLogsEntityFilter] = useState<string>('all');

  const [allSuppliers, setAllSuppliers] = useState<SupplierInquiryRecord[]>(() =>
    apiService.listSupplierInquiries()
  );
  const [suppliersPagination, setSuppliersPagination] = useState<AdminPagination>({
    totalItems: 0,
    totalPages: 1,
    currentPage: 1,
    perPage: 20,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [supplierStatusFilter, setSupplierStatusFilter] = useState<SupplierStatus | 'all'>('all');
  const [adminSuppliersPage, setAdminSuppliersPage] = useState(1);

  const [adminLoading, setAdminLoading] = useState(false);
  const [adminAuthRequired, setAdminAuthRequired] = useState<boolean>(
    () => !getAdminAuthToken()
  );
  const [needsAdminSetup, setNeedsAdminSetup] = useState<boolean>(false);
  const [hasPasscodeEnv, setHasPasscodeEnv] = useState<boolean>(false);
  const [adminStatusError, setAdminStatusError] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);
  const [adminFullName, setAdminFullName] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);

  const [isRefreshingRates, setIsRefreshingRates] = useState<boolean>(false);

  // Sync live public categories & vehicles for storefront (strictly decoupled from FX rate ticks)
  useEffect(() => {
    let active = true;
    if (!API_CONFIG.USE_LIVE_API) {
      // In preview/offline mode, keep full local records (including isActive: false)
      // so storefront hides inactive ones while cart/admin can show exact disable reasons.
      setCategories(readLocalCategories());
      setVehicles(readLocalVehicles());
      setCatalog(readStoredCatalog());
      return () => {
        active = false;
      };
    }

    Promise.all([
      apiService.listPublicCategories(lang),
      apiService.listPublicVehicles(lang),
    ]).then(([catList, vehList]) => {
      if (!active) return;
      if (appRoute === 'storefront') {
        const activeCatIds = new Set(catList.map((c) => c.id));
        setCategories((prev) => {
          const inactivePrev = prev
            .filter((c) => !activeCatIds.has(c.id))
            .map((c) => ({ ...c, isActive: false }));
          return [...catList, ...inactivePrev];
        });
        const activeVehIds = new Set(vehList.map((v) => v.id));
        setVehicles((prev) => {
          const inactivePrev = prev
            .filter((v) => !activeVehIds.has(v.id))
            .map((v) => ({ ...v, isActive: false }));
          return [...vehList, ...inactivePrev];
        });
      }
    });
    return () => {
      active = false;
    };
  }, [lang, appRoute]);

  // Track browser Data-Saver / constrained connection changes dynamically
  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as Navigator & {
      connection?: NetworkConnectionLike & {
        addEventListener?: (type: string, listener: () => void) => void;
        removeEventListener?: (type: string, listener: () => void) => void;
      };
    };
    const conn = nav.connection;
    if (!conn || typeof conn.addEventListener !== 'function') return;
    const onConnChange = () => {
      setIsDataSaver(isDataSaverActive(conn));
    };
    conn.addEventListener('change', onConnChange);
    return () => {
      conn.removeEventListener?.('change', onConnChange);
    };
  }, []);

  // Data-Saver Smart Live Rate Sync:
  // - Never refetches parts/vehicles/categories/WebP images
  // - Cold start renders instantly from localStorage; only calls /api/rates.php if TTL expired
  // - Pauses automatically when document.hidden or navigator.connection.saveData is enabled
  // - Uses adaptive 120–180s polling with exponential backoff on errors
  // - Resumes on visibilitychange / online ONLY if local cache TTL expired
  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    let timerId: number | null = null;

    const clearTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const runSmartRateCheck = async () => {
      if (!active) return;
      const env = readCachedCurrencyRatesEnvelope();
      const hidden = typeof document !== 'undefined' && document.hidden;
      if (
        !shouldAutoFetchRates({
          isOnline,
          isDocumentHidden: hidden,
          saveData: isDataSaver,
          manualPaused: false,
          cachedAtMs: env.cachedAtMs,
          ttlSeconds: env.rates.cacheTtlSeconds,
        })
      ) {
        scheduleNext();
        return;
      }

      const result = await apiService.syncCurrencyRates({
        forceRefresh: false,
        respectTtl: true,
      });
      if (!active) return;

      if (result.failed) {
        consecutiveRateErrorsRef.current = Math.min(6, consecutiveRateErrorsRef.current + 1);
      } else {
        consecutiveRateErrorsRef.current = 0;
        if (!result.notModified) {
          setCurrencyRates(result.rates);
        }
      }
      scheduleNext(result.rates.cacheTtlSeconds);
    };

    const scheduleNext = (ttlOverride?: number) => {
      clearTimer();
      if (!active) return;
      const hidden = typeof document !== 'undefined' && document.hidden;
      if (hidden) return;
      const delayMs = computeNextPollDelayMs({
        ttlSeconds: ttlOverride ?? currencyRates.cacheTtlSeconds,
        consecutiveErrors: consecutiveRateErrorsRef.current,
        saveData: isDataSaver,
        manualPaused: false,
      });
      if (delayMs === null) return;
      timerId = window.setTimeout(() => {
        void runSmartRateCheck();
      }, delayMs);
    };

    // Cold-start check: skips network entirely if localStorage cache is still fresh
    void runSmartRateCheck();

    const handleVisibilityOrOnline = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        clearTimer();
        return;
      }
      void runSmartRateCheck();
    };

    document.addEventListener('visibilitychange', handleVisibilityOrOnline);
    window.addEventListener('online', handleVisibilityOrOnline);
    return () => {
      active = false;
      clearTimer();
      document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
      window.removeEventListener('online', handleVisibilityOrOnline);
    };
  }, [isOnline, isDataSaver, currencyRates.cacheTtlSeconds]);

  const handleRefreshStorefrontRates = useCallback(async () => {
    setIsRefreshingRates(true);
    try {
      const result = await apiService.syncCurrencyRates({
        forceRefresh: true,
        respectTtl: false,
      });
      if (!result.failed) {
        consecutiveRateErrorsRef.current = 0;
      }
      setCurrencyRates(result.rates);
    } finally {
      setIsRefreshingRates(false);
    }
  }, []);

  // Check server-side admin session cookie & first-run setup status on /admin
  useEffect(() => {
    if (appRoute !== 'admin') return;
    let active = true;
    apiService.adminCheckSetupStatus(lang).then((status) => {
      if (!active) return;
      setNeedsAdminSetup(status.needsSetup);
      setHasPasscodeEnv(status.hasPasscodeEnv);
      setAdminStatusError(status.statusError || null);
      if (status.authenticated && status.admin) {
        setAdminUsername(status.admin.username);
        setAdminFullName(status.admin.fullName);
        setAdminEmail(status.admin.email);
        setAdminAuthRequired(false);
      } else {
        setAdminAuthRequired(true);
      }
    });
    return () => {
      active = false;
    };
  }, [appRoute, lang]);

  const refreshAdminData = useCallback(
    async (
      orderStatus: OrderStatus | 'all' = orderStatusFilter,
      orderPage: number = adminOrdersPage,
      supplierStatus: SupplierStatus | 'all' = supplierStatusFilter,
      supplierPage: number = adminSuppliersPage
    ) => {
      setAdminLoading(true);
      try {
        const [
          partsRes,
          vehsRes,
          catsRes,
          ordersRes,
          usersRes,
          paymentsRes,
          logsRes,
          suppliersRes,
          ratesRes,
          historyRes,
        ] = await Promise.all([
          apiService.adminListParts({ page: 1, limit: 100, includeInactive: false }, lang),
          apiService.adminListVehicles(lang),
          apiService.adminListCategories(lang),
          apiService.adminListOrders(
            { page: orderPage, limit: 20, status: orderStatus, q: ordersSearch },
            lang
          ),
          apiService.adminListUsers({ page: adminUsersPage, limit: 20, q: usersSearch }, lang),
          apiService.adminListPayments(
            { page: 1, limit: 50, status: paymentsStatusFilter, q: paymentsSearch },
            lang
          ),
          apiService.adminListLogs({ page: 1, limit: 50, entityType: logsEntityFilter }, lang),
          apiService.adminListSuppliers(
            { page: supplierPage, limit: 20, status: supplierStatus },
            lang
          ),
          apiService.getCurrencyRates(lang),
          apiService.adminListPartPriceHistory(
            { page: priceHistoryPage, limit: 20, q: priceHistorySearch },
            lang
          ),
        ]);

        if (
          partsRes.unauthorized ||
          vehsRes.unauthorized ||
          catsRes.unauthorized ||
          ordersRes.unauthorized ||
          usersRes.unauthorized ||
          paymentsRes.unauthorized ||
          logsRes.unauthorized ||
          suppliersRes.unauthorized ||
          historyRes.unauthorized
        ) {
          setAdminAuthRequired(true);
          return;
        }

        setAdminAuthRequired(false);
        setCurrencyRates(ratesRes);
        if (partsRes.ok) setCatalog(partsRes.items);
        if (vehsRes.ok) setVehicles(vehsRes.vehicles);
        if (catsRes.ok) setCategories(catsRes.categories);
        if (ordersRes.ok) {
          setAllOrders(ordersRes.orders);
          setOrdersPagination(ordersRes.pagination);
        }
        if (usersRes.ok) {
          setAdminUsers(usersRes.users);
          setUsersPagination(usersRes.pagination);
        }
        if (paymentsRes.ok) {
          setAdminPayments(paymentsRes.payments);
          setPaymentsSummary(paymentsRes.summary);
        }
        if (logsRes.ok) {
          setAdminLogs(logsRes.logs);
        }
        if (suppliersRes.ok) {
          setAllSuppliers(suppliersRes.suppliers);
          setSuppliersPagination(suppliersRes.pagination);
        }
        if (historyRes.ok) {
          setPriceHistory(historyRes.history);
          setPriceHistoryPagination(historyRes.pagination);
        }
      } finally {
        setAdminLoading(false);
      }
    },
    [
      orderStatusFilter,
      adminOrdersPage,
      ordersSearch,
      adminUsersPage,
      usersSearch,
      paymentsStatusFilter,
      paymentsSearch,
      logsEntityFilter,
      supplierStatusFilter,
      adminSuppliersPage,
      priceHistoryPage,
      priceHistorySearch,
      lang,
    ]
  );

  // Sync admin datasets whenever authenticated admin visits /admin or filters/pages change
  useEffect(() => {
    if (appRoute === 'admin' && !adminAuthRequired) {
      refreshAdminData();
    }
  }, [appRoute, adminAuthRequired, refreshAdminData]);

  // Catalog Filter States + 300ms Debounced Live Search + Paginated Cache-Backed Loading
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedQuery = useDebouncedValue(searchQuery, API_CONFIG.SEARCH_DEBOUNCE_MS);
  const [selectedModel, setSelectedModel] = useState<RenaultModelId>('all');
  const [selectedCategory, setSelectedCategory] = useState<PartCategoryId>('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('featured');

  const pagedCatalog = usePaginatedCatalog({
    lang,
    query: debouncedQuery,
    model: selectedModel,
    category: selectedCategory,
    inStockOnly,
    sortBy,
    catalog,
    categories,
    vehicles,
    pageSize: API_CONFIG.CATALOG_PAGE_SIZE,
  });

  // Favorites / Wishlist State for Product Cards
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.FAVORITES);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const toggleFavorite = (partId: string) => {
    setFavorites((prev) => {
      const next = prev.includes(partId) ? prev.filter((id) => id !== partId) : [...prev, partId];
      try {
        localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Shopping Cart State
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CART);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  // Active Authenticated Customer Session
  const [currentUser, setCurrentUser] = useState<CustomerAccount | null>(null);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);

  useEffect(() => {
    if (!currentUser) {
      setOrders([]);
      return;
    }
    let active = true;
    apiService.getMyOrders(currentUser.email, lang).then((list) => {
      if (active) setOrders(list);
    });
    return () => {
      active = false;
    };
  }, [currentUser, lang]);

  // Modals & Drawers State
  const [selectedPart, setSelectedPart] = useState<SparePart | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<AuthTab>('register');
  const [activeFooterModal, setActiveFooterModal] = useState<FooterModalId>(null);
  const [recentlyAddedPartId, setRecentlyAddedPartId] = useState<string | null>(null);

  // Admin-Only Font Configuration & Google Drive Fonts State
  const [isDriveFontsOpen, setIsDriveFontsOpen] = useState(false);
  const [googleUser, setGoogleUser] = useState<FirebaseUser | null>(null);
  const [driveNeedsAuth, setDriveNeedsAuth] = useState(true);
  const [driveSigningIn, setDriveSigningIn] = useState(false);
  const [driveLoadingFonts, setDriveLoadingFonts] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [fontCandidates, setFontCandidates] = useState<DriveFontFile[]>([]);
  const [selectedVazirFile, setSelectedVazirFile] = useState<DriveFontFile | null>(null);
  const [selectedIranSansFile, setSelectedIranSansFile] = useState<DriveFontFile | null>(null);
  const [loadedVazirName, setLoadedVazirName] = useState<string | null>(null);
  const [loadedIranSansName, setLoadedIranSansName] = useState<string | null>(null);
  const [fontComboMode, setFontComboMode] = useState<FontCombinationMode>(() =>
    loadSavedFontCombinationMode()
  );
  const [latinFontMode, setLatinFontMode] = useState<LatinFontMode>(() =>
    loadSavedLatinFontMode()
  );

  // Apply font configuration variables across languages (Yekan Bakh + Vazirmatn for FA, Inter for TR/EN)
  useEffect(() => {
    applyCombinedTypography(fontComboMode, latinFontMode, lang);
  }, [fontComboMode, latinFontMode, lang]);

  // Restore locally cached custom fonts without touching Firebase SDK
  useEffect(() => {
    let active = true;
    restoreCachedDriveFonts().then((restored) => {
      if (!active) return;
      if (restored.vazirName) setLoadedVazirName(restored.vazirName);
      if (restored.iranSansName) setLoadedIranSansName(restored.iranSansName);
    });
    return () => {
      active = false;
    };
  }, []);

  // Load Firebase Drive Auth lazily ONLY when the admin opens Google Drive Fonts inside /admin
  useEffect(() => {
    if (appRoute !== 'admin' || !isDriveFontsOpen) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;

    import('./services/driveFontService')
      .then((svc) => {
        if (!active) return;
        unsubscribe = svc.initDriveAuth(
          (user) => {
            setGoogleUser(user);
            setDriveNeedsAuth(false);
          },
          () => {
            setGoogleUser(null);
            setDriveNeedsAuth(true);
          }
        );
      })
      .catch(() => {
        if (active) setDriveNeedsAuth(true);
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [appRoute, isDriveFontsOpen]);

  const loadFontsFromDriveWithToken = async (token: string) => {
    setDriveLoadingFonts(true);
    setDriveError(null);
    try {
      const svc = await import('./services/driveFontService');
      const matched = await svc.searchDriveFonts(token);
      setFontCandidates(matched.fontCandidates);
      setSelectedVazirFile(matched.vazirFile);
      setSelectedIranSansFile(matched.iranSansFile);

      if (matched.vazirFile) {
        await svc.downloadAndApplyDriveFont(token, matched.vazirFile, 'DriveVazir');
        setLoadedVazirName(matched.vazirFile.name);
      }
      if (matched.iranSansFile) {
        await svc.downloadAndApplyDriveFont(token, matched.iranSansFile, 'DriveIRANSans');
        setLoadedIranSansName(matched.iranSansFile.name);
      }

      applyCombinedTypography(fontComboMode, latinFontMode, lang);

      if (!matched.vazirFile && !matched.iranSansFile && matched.fontCandidates.length === 0) {
        setDriveError(
          lang === 'fa'
            ? 'فایل فونتی با نام vazir یا IRANSans در گوگل درایو شما یافت نشد.'
            : lang === 'tr'
            ? 'Google Drive’ınızda vazir veya IRANSans yazı tipi dosyası bulunamadı.'
            : 'No vazir or IRANSans font files were found in your Google Drive.'
        );
      }
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Failed to load fonts from Google Drive.');
    } finally {
      setDriveLoadingFonts(false);
    }
  };

  const handleGoogleDriveSignIn = async () => {
    setDriveSigningIn(true);
    setDriveError(null);
    try {
      const svc = await import('./services/driveFontService');
      const res = await svc.signInWithGoogleDrive();
      if (res) {
        setGoogleUser(res.user);
        setDriveNeedsAuth(false);
        await loadFontsFromDriveWithToken(res.accessToken);
      }
    } catch (err) {
      setDriveError(
        err instanceof Error ? err.message : 'Google sign-in could not be completed.'
      );
    } finally {
      setDriveSigningIn(false);
    }
  };

  const handleGoogleDriveSignOut = async () => {
    const svc = await import('./services/driveFontService');
    await svc.signOutGoogleDrive();
    setGoogleUser(null);
    setDriveNeedsAuth(true);
    setFontCandidates([]);
  };

  const handleRefreshDriveFonts = async () => {
    const svc = await import('./services/driveFontService');
    const token = await svc.getDriveAccessToken();
    if (!token) {
      setDriveNeedsAuth(true);
      return;
    }
    await loadFontsFromDriveWithToken(token);
  };

  const handleSelectDriveFontFile = async (
    family: 'DriveVazir' | 'DriveIRANSans',
    fileId: string
  ) => {
    const file = fontCandidates.find((f) => f.id === fileId);
    if (!file) return;
    const svc = await import('./services/driveFontService');
    const token = await svc.getDriveAccessToken();
    if (!token) {
      setDriveNeedsAuth(true);
      return;
    }

    setDriveLoadingFonts(true);
    setDriveError(null);
    try {
      await svc.downloadAndApplyDriveFont(token, file, family);
      if (family === 'DriveVazir') {
        setSelectedVazirFile(file);
        setLoadedVazirName(file.name);
      } else {
        setSelectedIranSansFile(file);
        setLoadedIranSansName(file.name);
      }
      applyCombinedTypography(fontComboMode, latinFontMode, lang);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Failed to apply selected font.');
    } finally {
      setDriveLoadingFonts(false);
    }
  };

  // Admin Authentication & Async REST CRUD Handlers
  const handleAdminLogin = async (creds: {
    username?: string;
    email?: string;
    password?: string;
    passcode?: string;
  }) => {
    const res = await apiService.adminLogin(creds, lang);
    if (res.ok) {
      setAdminUsername(res.username || 'admin');
      setAdminFullName(res.fullName || 'RENOARMAN Admin');
      setAdminEmail(res.email || 'admin@renoarman.com');
      setAdminAuthRequired(false);
      setNeedsAdminSetup(false);
      await refreshAdminData();
    }
    return { ok: res.ok, error: res.error };
  };

  const handleAdminSetup = async (input: {
    username: string;
    email: string;
    fullName: string;
    password: string;
    confirmPassword: string;
  }) => {
    const res = await apiService.adminSetupAccount(input, lang);
    if (res.ok) {
      setAdminUsername(res.username || input.username);
      setAdminFullName(res.fullName || input.fullName);
      setAdminEmail(res.email || input.email);
      setAdminAuthRequired(false);
      setNeedsAdminSetup(false);
      await refreshAdminData();
    }
    return res;
  };

  const handleChangeAdminPassword = async (input: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => {
    const res = await apiService.adminChangePassword(input, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
    }
    if (res.ok) {
      await refreshAdminData();
    }
    return res;
  };

  const handleUpdateAdminProfile = async (input: {
    username: string;
    fullName: string;
  }) => {
    const res = await apiService.adminUpdateProfile(input, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
    }
    if (res.ok) {
      if (res.username) setAdminUsername(res.username);
      if (res.fullName) setAdminFullName(res.fullName);
      if (res.email) setAdminEmail(res.email);
      await refreshAdminData();
    }
    return res;
  };

  const handleAdminLogout = async () => {
    await apiService.adminLogout(lang);
    setAdminUsername(null);
    setAdminFullName(null);
    setAdminEmail(null);
    setAdminAuthRequired(true);
    setNeedsAdminSetup(false);
  };

  const handleAdminCreatePart = async (part: SparePart) => {
    const res = await apiService.adminCreatePart(part, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      if (res.catalog) {
        setCatalog(res.catalog);
      } else if (res.part) {
        setCatalog((prev) => upsertSparePart(prev, res.part!));
      }
      await refreshAdminData();
    }
    return res;
  };

  const handleAdminUpdatePart = async (part: SparePart) => {
    const res = await apiService.adminUpdatePart(part, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      if (res.catalog) {
        setCatalog(res.catalog);
      } else if (res.part) {
        setCatalog((prev) => upsertSparePart(prev, res.part!));
      }
      await refreshAdminData();
    }
    return res;
  };

  const handleAdminDeletePart = async (part: SparePart) => {
    const res = await apiService.adminDeletePart(part, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      if (res.catalog) {
        setCatalog(res.catalog);
      } else {
        setCatalog((prev) => deleteSparePartById(prev, part.id));
      }
      await refreshAdminData();
    }
    return res;
  };

  const handleUpdateCatalogPriceStock = async (
    part: SparePart,
    updates: {
      priceUsd?: number;
      priceToman?: number;
      priceTry?: number;
      stockCount?: number;
      callForPrice?: boolean;
    }
  ) => {
    const res = await apiService.adminPatchPartPricingAndStock(part, updates, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      if (res.catalog) {
        setCatalog(res.catalog);
      } else if (res.part) {
        setCatalog((prev) => upsertSparePart(prev, res.part!));
      }
      await refreshAdminData();
    }
    return res;
  };

  const handleBulkUpdatePricing = async (rule: BulkPricingRule) => {
    const res = await apiService.adminBulkUpdatePricing(rule, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      if (res.catalog) {
        setCatalog(res.catalog);
      }
      await refreshAdminData();
    }
    return res;
  };

  const handleSaveCurrencyRates = async (payload: {
    baseCurrency?: 'IRT' | 'USD';
    rateMode?: RateMode;
    usdToIrt: number;
    usdToTry: number;
    marginPercent?: number;
    cacheTtlSeconds?: number;
    pricingNote: LocalizedText;
  }) => {
    const res = await apiService.adminSaveCurrencyRates(payload, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok && res.rates) {
      setCurrencyRates(res.rates);
      await refreshAdminData();
    }
    return res;
  };

  const handleAdminRefreshLiveRates = async () => {
    const res = await apiService.adminRefreshLiveRates(lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok && res.rates) {
      setCurrencyRates(res.rates);
    }
    return res;
  };

  const handleSaveCategory = async (cat: {
    id?: number;
    slug: string;
    name: { fa: string; tr: string; en: string };
    description?: { fa: string; tr: string; en: string };
    imageWebp?: string | null;
    autoGenerateImage?: boolean;
    accentIcon: SvgDiagramType;
    sortOrder: number;
    isActive: boolean;
  }) => {
    const res = await apiService.adminSaveCategory(cat, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      if (res.categories) {
        setCategories(res.categories);
      }
      await refreshAdminData();
    }
    return res;
  };

  const handleToggleCategoryActive = async (id: number, nextIsActive: boolean) => {
    const res = await apiService.adminToggleCategoryActive(id, nextIsActive, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      invalidateCatalogCache();
      if (res.categories) {
        setCategories(res.categories);
      } else if (res.category) {
        setCategories((prev) =>
          prev.map((c) => (c.id === id ? { ...c, ...res.category, isActive: nextIsActive } : c))
        );
      }
      await refreshAdminData();
    }
    return res;
  };

  const handleDeleteCategory = async (
    id: number,
    options?: { deactivateIfInUse?: boolean; reassignToCategoryId?: number }
  ) => {
    const res = await apiService.adminDeleteCategory(id, lang, options);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      invalidateCatalogCache();
      if (res.categories) {
        setCategories(res.categories);
      }
      await refreshAdminData();
    }
    return res;
  };

  const handleSaveVehicle = async (vehicle: {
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
  }) => {
    const res = await apiService.adminSaveVehicle(vehicle, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      invalidateCatalogCache();
      if (res.vehicles) {
        setVehicles(res.vehicles);
      }
      await refreshAdminData();
    }
    return res;
  };

  const handleToggleVehicleActive = async (id: number, nextIsActive: boolean) => {
    const res = await apiService.adminToggleVehicleActive(id, nextIsActive, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      invalidateCatalogCache();
      if (res.vehicles) {
        setVehicles(res.vehicles);
      } else if (res.vehicle) {
        setVehicles((prev) =>
          prev.map((v) => (v.id === id ? { ...v, ...res.vehicle, isActive: nextIsActive } : v))
        );
      }
      await refreshAdminData();
    }
    return res;
  };

  const handleDeleteVehicle = async (id: number) => {
    const res = await apiService.adminDeleteVehicle(id, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      invalidateCatalogCache();
      if (res.vehicles) {
        setVehicles(res.vehicles);
      }
      await refreshAdminData();
    }
    return res;
  };

  const handleUploadWebp = async (file: File, kind: 'vehicle' | 'part' | 'category') => {
    const res = await apiService.adminUploadWebp(file, kind, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
    }
    return res;
  };

  const handleGenerateStudioVisual = async (input: {
    kind: 'vehicle' | 'category' | 'part';
    slug: string;
    label: string;
    subtitle?: string;
  }) => {
    const res = await apiService.adminGenerateStudioVisual(input, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
    }
    return res;
  };

  const handleUpdateOrderStatus = async (
    order: CustomerOrder,
    status: OrderStatus,
    trackingCode?: string
  ) => {
    const res = await apiService.adminUpdateOrderStatus(order, status, lang, trackingCode);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      setAllOrders((prev) =>
        prev.map((o) =>
          o.orderId === order.orderId
            ? {
                ...o,
                status: res.status || status,
                trackingCode: res.trackingCode !== undefined ? res.trackingCode : o.trackingCode,
                updatedAt: res.updatedAt || o.updatedAt,
              }
            : o
        )
      );
      await refreshAdminData();
    }
    return res;
  };

  const handleFilterAdminOrders = (status: OrderStatus | 'all', page: number) => {
    setOrderStatusFilter(status);
    setAdminOrdersPage(page);
  };

  const handleResetUserPassword = async (
    user: AdminUserDirectoryRecord,
    temporaryPassword: string
  ) => {
    const res = await apiService.adminResetUserPassword(
      user.id,
      user.email,
      temporaryPassword,
      lang
    );
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      await refreshAdminData();
    }
    return res;
  };

  const handleVerifyPayment = async (
    paymentId: number,
    action: 'approve' | 'reject',
    notes: string
  ) => {
    const res = await apiService.adminVerifyPayment(paymentId, action, notes, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      await refreshAdminData();
    }
    return res;
  };

  const handleUpdateSupplierStatus = async (
    supplier: SupplierInquiryRecord,
    status: SupplierStatus
  ) => {
    const res = await apiService.adminUpdateSupplierStatus(supplier, status, lang);
    if (res.unauthorized) {
      setAdminAuthRequired(true);
      return res;
    }
    if (res.ok) {
      setAllSuppliers((prev) =>
        prev.map((s) => (s.id === supplier.id ? { ...s, status: res.status || status } : s))
      );
    }
    return res;
  };

  const handleFilterAdminSuppliers = (status: SupplierStatus | 'all', page: number) => {
    setSupplierStatusFilter(status);
    setAdminSuppliersPage(page);
  };

  const cartTotals = useMemo(() => calculateCartTotals(cart, catalog), [cart, catalog]);

  // Active dynamic Renault vehicle models & categories synced with /admin toggles
  const activeVehicleModels = useMemo(() => getActiveStorefrontVehicles(vehicles), [vehicles]);
  const activeCategories = useMemo(() => getActiveStorefrontCategories(categories), [categories]);

  // Auto-reset active storefront filters & close detail modal if a selected category/vehicle is disabled
  useEffect(() => {
    if (
      selectedCategory !== 'all' &&
      categories.length > 0 &&
      !activeCategories.some((c) => c.slug === selectedCategory)
    ) {
      setSelectedCategory('all');
    }
  }, [selectedCategory, categories.length, activeCategories]);

  useEffect(() => {
    if (
      selectedModel !== 'all' &&
      vehicles.length > 0 &&
      !activeVehicleModels.some((v) => v.slug === selectedModel)
    ) {
      setSelectedModel('all');
    }
  }, [selectedModel, vehicles.length, activeVehicleModels]);

  useEffect(() => {
    if (
      selectedPart &&
      !resolvePartVisibility(selectedPart, categories, vehicles).visibleOnStorefront
    ) {
      setSelectedPart(null);
    }
  }, [selectedPart, categories, vehicles]);

  // Storefront Handlers
  const handleAddToCart = (partId: string, quantity = 1) => {
    const part = catalog.find((p) => p.id === partId);
    if (part && !resolvePartVisibility(part, categories, vehicles).visibleOnStorefront) {
      return;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.partId === partId);
      if (existing) {
        return prev.map((i) =>
          i.partId === partId ? { ...i, quantity: i.quantity + quantity } : i
        );
      }
      return [...prev, { partId, quantity }];
    });
    setRecentlyAddedPartId(partId);
    setTimeout(() => {
      setRecentlyAddedPartId((prev) => (prev === partId ? null : prev));
    }, 1200);
  };

  const handleUpdateCartQty = (partId: string, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((i) => i.partId !== partId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.partId === partId ? { ...i, quantity } : i))
    );
  };

  const handleRemoveCartItem = (partId: string) => {
    setCart((prev) => prev.filter((i) => i.partId !== partId));
  };

  const handleRegisterCustomer = async (input: RegistrationInput) => {
    const res = await apiService.register(input, lang);
    if (res.ok && res.user) {
      setCurrentUser(res.user);
      setIsAuthModalOpen(false);
    }
    return res;
  };

  const handleLoginCustomer = async (email: string, password: string) => {
    const res = await apiService.login(email, password, lang);
    if (res.ok && res.user) {
      setCurrentUser(res.user);
      setIsAuthModalOpen(false);
    }
    return res;
  };

  const handleForgotPasswordRequest = async (email: string) => {
    return apiService.forgotPassword(email, lang);
  };

  const handleResetPassword = async (
    email: string,
    resetToken: string,
    newPassword: string
  ) => {
    return apiService.resetPassword(email, resetToken, newPassword, lang);
  };

  const handleUpdateProfile = async (input: ProfileUpdateInput) => {
    if (!currentUser) return { ok: false };
    const res = await apiService.updateProfile(currentUser.email, input, lang);
    if (res.ok && res.user) {
      setCurrentUser(res.user);
    }
    return res;
  };

  const handlePlaceOrder = async (
    checkout: CheckoutSubmissionInput
  ): Promise<{ ok: boolean; order?: CustomerOrder; error?: string }> => {
    const cartAvailability = evaluateCartAvailability(cart, catalog, categories, vehicles);
    if (cartAvailability.hasUnavailableItems) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'برخی قطعات سبد خرید به دلیل غیرفعال شدن موقت خودرو یا دسته‌بندی در دسترس نیستند. لطفاً آن‌ها را حذف کنید.'
            : lang === 'tr'
            ? 'Sepetinizdeki bazı parçalar ilgili araç veya kategori devre dışı bırakıldığı için mevcut değil. Lütfen kaldırın.'
            : 'Some items in your cart are unavailable because their vehicle or category is temporarily disabled. Please remove them first.',
      };
    }

    if (!currentUser || cartAvailability.availableLines.length === 0) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'لطفاً ابتدا وارد حساب کاربری شوید و قطعه به سبد خرید اضافه کنید.'
            : lang === 'tr'
            ? 'Lütfen önce giriş yapın ve sepete parça ekleyin.'
            : 'Please sign in and add at least one part to your cart.',
      };
    }

    const res = await apiService.createOrder(currentUser, checkout, cart, lang);
    if (res.ok && res.order) {
      if (
        checkout.deliveryAddress !== currentUser.fullAddress ||
        checkout.contactMobile !== currentUser.mobileNumber
      ) {
        setCurrentUser((prev) =>
          prev
            ? {
                ...prev,
                fullAddress: checkout.deliveryAddress,
                mobileNumber: checkout.contactMobile,
              }
            : prev
        );
      }
      setOrders((prev) => [res.order!, ...prev]);
      setAllOrders(apiService.listAllOrders());
      setCart([]);
    }
    return res;
  };

  const handleScrollToSection = (sectionId: string) => {
    if (sectionId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const activeModelObj = useMemo(() => {
    if (selectedModel === 'all') return RENAULT_MODELS[0];
    const dynamicMatch = vehicles.find((v) => v.slug === selectedModel);
    if (dynamicMatch) {
      return {
        id: dynamicMatch.slug as RenaultModelId,
        name: dynamicMatch.name,
        shortName: dynamicMatch.shortName || dynamicMatch.name,
        years: dynamicMatch.yearRange,
        imageUrl:
          resolveUploadedPreviewImage(dynamicMatch.imagePath) ||
          dynamicMatch.imagePath ||
          '/assets/renault/car_renault_megane.webp',
        engineSummary: dynamicMatch.engineSummary || '',
      };
    }
    return RENAULT_MODELS.find((m) => m.id === selectedModel) || RENAULT_MODELS[0];
  }, [selectedModel, vehicles]);

  const handleSelectVehicleModel = (modelId: RenaultModelId) => {
    setSelectedModel((prev) => (prev === modelId ? 'all' : modelId));
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedModel('all');
    setSelectedCategory('all');
    setInStockOnly(false);
    setSortBy('featured');
  };

  // ==========================================================================
  // DEDICATED /admin ROUTE VIEW — Strictly isolated from customer storefront
  // ==========================================================================
  if (appRoute === 'admin') {
    return (
      <Suspense
        fallback={
          <div className="min-h-[100dvh] w-full bg-[#07090E] text-[#F7C300] flex items-center justify-center text-sm font-bold">
            RENOARMAN Admin...
          </div>
        }
      >
        <AdminDashboard
          lang={lang}
          onSelectLang={setLang}
          catalog={catalog}
          vehicles={vehicles}
          categories={categories}
          orders={allOrders}
          ordersPagination={ordersPagination}
          orderStatusFilter={orderStatusFilter}
          ordersSearch={ordersSearch}
          users={adminUsers}
          usersPagination={usersPagination}
          usersSearch={usersSearch}
          payments={adminPayments}
          paymentsStatusFilter={paymentsStatusFilter}
          paymentsSearch={paymentsSearch}
          paymentsSummary={paymentsSummary}
          currencyRates={currencyRates}
          priceHistory={priceHistory}
          priceHistoryPagination={priceHistoryPagination}
          priceHistorySearch={priceHistorySearch}
          logs={adminLogs}
          logsEntityFilter={logsEntityFilter}
          suppliers={allSuppliers}
          suppliersPagination={suppliersPagination}
          supplierStatusFilter={supplierStatusFilter}
          isLoadingData={adminLoading}
          isAdminAuthRequired={adminAuthRequired}
          needsAdminSetup={needsAdminSetup}
          hasPasscodeEnv={hasPasscodeEnv}
          adminStatusError={adminStatusError}
          adminUsername={adminUsername}
          adminFullName={adminFullName}
          adminEmail={adminEmail}
          fontComboMode={fontComboMode}
          latinFontMode={latinFontMode}
          loadedVazirName={loadedVazirName}
          loadedIranSansName={loadedIranSansName}
          onNavigateStorefront={() => navigateTo('/')}
          onAdminLogin={handleAdminLogin}
          onAdminSetup={handleAdminSetup}
          onChangeAdminPassword={handleChangeAdminPassword}
          onUpdateAdminProfile={handleUpdateAdminProfile}
          onAdminLogout={handleAdminLogout}
          onRefreshAdminData={() => refreshAdminData()}
          onCreatePart={handleAdminCreatePart}
          onUpdatePart={handleAdminUpdatePart}
          onDeletePart={handleAdminDeletePart}
          onUpdatePriceStock={handleUpdateCatalogPriceStock}
          onBulkUpdatePricing={handleBulkUpdatePricing}
          onSaveCurrencyRates={handleSaveCurrencyRates}
          onRefreshLiveRates={handleAdminRefreshLiveRates}
          onSearchPriceHistory={(q) => {
            setPriceHistorySearch(q);
            setPriceHistoryPage(1);
          }}
          onPagePriceHistory={(page) => setPriceHistoryPage(page)}
          onRefreshPriceHistory={() => refreshAdminData()}
          onSaveCategory={handleSaveCategory}
          onToggleCategoryActive={handleToggleCategoryActive}
          onDeleteCategory={handleDeleteCategory}
          onSaveVehicle={handleSaveVehicle}
          onToggleVehicleActive={handleToggleVehicleActive}
          onDeleteVehicle={handleDeleteVehicle}
          onUploadWebp={handleUploadWebp}
          onGenerateStudioVisual={handleGenerateStudioVisual}
          onUpdateOrderStatus={handleUpdateOrderStatus}
          onFilterOrders={handleFilterAdminOrders}
          onSearchOrders={(q) => {
            setOrdersSearch(q);
            setAdminOrdersPage(1);
          }}
          onSearchUsers={(q) => {
            setUsersSearch(q);
            setAdminUsersPage(1);
          }}
          onPageUsers={(page) => setAdminUsersPage(page)}
          onResetUserPassword={handleResetUserPassword}
          onFilterPaymentsStatus={setPaymentsStatusFilter}
          onSearchPayments={setPaymentsSearch}
          onVerifyPayment={handleVerifyPayment}
          onFilterLogsEntity={setLogsEntityFilter}
          onUpdateSupplierStatus={handleUpdateSupplierStatus}
          onFilterSuppliers={handleFilterAdminSuppliers}
          onChangeFontComboMode={setFontComboMode}
          onChangeLatinFontMode={setLatinFontMode}
          onOpenDriveFonts={() => setIsDriveFontsOpen(true)}
        />

        {isDriveFontsOpen && (
          <Suspense fallback={null}>
            <GoogleDriveFontsModal
              isOpen={isDriveFontsOpen}
              lang={lang}
              googleUser={googleUser}
              needsAuth={driveNeedsAuth}
              isSigningIn={driveSigningIn}
              isLoadingFonts={driveLoadingFonts}
              driveError={driveError}
              fontCandidates={fontCandidates}
              selectedVazirFile={selectedVazirFile}
              selectedIranSansFile={selectedIranSansFile}
              loadedVazirName={loadedVazirName}
              loadedIranSansName={loadedIranSansName}
              comboMode={fontComboMode}
              onClose={() => setIsDriveFontsOpen(false)}
              onSignIn={handleGoogleDriveSignIn}
              onSignOut={handleGoogleDriveSignOut}
              onRefreshDriveFonts={handleRefreshDriveFonts}
              onSelectFontFile={handleSelectDriveFontFile}
              onChangeComboMode={(mode) => setFontComboMode(mode)}
            />
          </Suspense>
        )}
      </Suspense>
    );
  }

  // ==========================================================================
  // PUBLIC CUSTOMER STOREFRONT (/) — Zero /admin links, zero font switcher
  // ==========================================================================
  return (
    <div
      id="top"
      className="w-full max-w-full min-h-[100dvh] overflow-x-clip flex flex-col bg-[#0D0D0D] text-[#FFFFFF]"
    >
      {/* Single Canonical RENOARMAN / رنوآرمان Sticky Header */}
      <Header
        lang={lang}
        t={t}
        currency={currency}
        currencyRates={currencyRates}
        onSelectCurrency={handleSelectCurrency}
        onSelectLang={setLang}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        cartCount={cartTotals.itemCount}
        onOpenCart={() => setIsCartOpen(true)}
        currentUser={currentUser}
        onOpenAuthOrProfile={() => {
          setAuthInitialTab('register');
          setIsAuthModalOpen(true);
        }}
        onNavScroll={handleScrollToSection}
        onSelectCategory={setSelectedCategory}
      />

      <main className="flex-1 w-full max-w-full min-w-0 bg-[#0D0D0D]">
        {/* ====================================================================
            SECTION 1: SINGLE HERO SHOWROOM BANNER, CATEGORY DOCK & 12 MODELS
            ==================================================================== */}
        <section
          id="hero-section"
          data-testid="hero-section"
          className="relative w-full max-w-full bg-[#0D0D0D] text-[#FFFFFF] pb-6 sm:pb-8 overflow-x-clip"
        >
          <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 pt-4 sm:pt-6">
            {/* Single Clean Hero Showroom Banner (No duplicate wall badge or repeated headline) */}
            <div className="relative w-full rounded-2xl overflow-hidden bg-[#0D0D0D] border border-[#B8B8B8]/25 shadow-2xl">
              <img
                src={HERO_IMAGE_URL}
                width={1280}
                height={698}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                alt={
                  lang === 'fa'
                    ? 'رنوآرمان (RENOARMAN) — تخصصی‌ترین فروشگاه قطعات و لوازم یدکی رنو در ایران'
                    : 'RENOARMAN Genuine Renault Spare Parts Showroom'
                }
                className="w-full aspect-[1280/698] sm:aspect-auto sm:min-h-[340px] lg:min-h-[420px] object-cover object-center block"
              />

              {/* Measured Contrast Scrim for Crisp Text Legibility */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0D0D] via-[#0D0D0D]/55 to-transparent"
              />

              {/* Single Integrated Hero Copy & Action Bar */}
              <div className="relative sm:absolute sm:inset-x-0 sm:bottom-0 z-10 p-4 sm:p-6 lg:p-8 bg-[#0D0D0D]/95 sm:bg-gradient-to-t sm:from-[#0D0D0D] sm:via-[#0D0D0D]/90 sm:to-transparent border-t border-[#B8B8B8]/15 sm:border-t-0">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 min-w-0">
                  <div className="space-y-2 max-w-2xl min-w-0">
                    <p className="text-[11px] sm:text-xs font-extrabold text-[#F7C300] tracking-wide">
                      {lang === 'fa'
                        ? 'RENOARMAN · مرجع تخصصی قطعات اصلی ۱۲ مدل رنو'
                        : lang === 'tr'
                        ? 'RENOARMAN · 12 Renault Modeli Orijinal OEM Yedek Parça'
                        : 'RENOARMAN · Genuine OEM Parts for 12 Renault Models'}
                    </p>

                    <h1 className="text-lg sm:text-2xl lg:text-3xl font-black text-[#FFFFFF] leading-snug text-balance drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                      {lang === 'fa'
                        ? 'تخصصی‌ترین فروشگاه قطعات و لوازم یدکی رنو در ایران'
                        : lang === 'tr'
                        ? 'İran ve Bölgenin En Kapsamlı Orijinal Renault Yedek Parça Mağazası'
                        : 'Specialized Genuine Renault Spare Parts Storefront'}
                    </h1>

                    <p className="text-xs sm:text-sm text-[#D4D4D8] leading-relaxed">
                      {lang === 'fa'
                        ? 'تامین مستقیم قطعات اصلی OEM با کد فنی ۱۰ رقمی، ضمانت اصالت و استعلام فوری قیمت روز بر اساس خودروی شما.'
                        : lang === 'tr'
                        ? '12 Renault modeli için 10 haneli OEM referans doğrulaması, orijinallik garantisi ve anlık stok/fiyat sorgulama.'
                        : 'Direct OEM spare parts supply across 12 Renault vehicle models with verified 10-digit OEM codes and live inventory.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleScrollToSection('catalog-section')}
                      className="px-4 sm:px-5 py-2.5 rounded-xl btn-3d-amber text-xs sm:text-sm font-extrabold cursor-pointer whitespace-nowrap"
                    >
                      {lang === 'fa'
                        ? 'مشاهده کاتالوگ قطعات'
                        : lang === 'tr'
                        ? 'Parça Kataloğunu İncele'
                        : 'Browse Parts Catalog'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleScrollToSection('models-filter-bar')}
                      className="px-3.5 sm:px-4 py-2.5 rounded-xl btn-3d-dark text-xs sm:text-sm font-bold text-[#FFFFFF] cursor-pointer whitespace-nowrap"
                    >
                      {lang === 'fa'
                        ? 'انتخاب مدل خودرو (۱۲ مدل)'
                        : lang === 'tr'
                        ? '12 Renault Modeli'
                        : 'Select Vehicle (12 Models)'}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* ================================================================
                LIVE DYNAMIC CATEGORY FILTERING DOCK (Synced with /admin Categories)
                ================================================================ */}
            <div
              id="categories-dock-section"
              className="mt-5 sm:mt-6 w-full rounded-3xl category-dock-3d p-3 sm:p-4 min-w-0"
            >
              <div
                role="group"
                aria-label={t.filterCategoryLabel}
                className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 sm:gap-3.5 min-w-0"
              >
                {/* All Categories Reset Tile */}
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  aria-pressed={selectedCategory === 'all'}
                  className={`group relative rounded-2xl p-2.5 sm:p-3 flex flex-col items-center justify-between min-h-[128px] sm:min-h-[142px] cursor-pointer select-none min-w-0 ${
                    selectedCategory === 'all' ? 'cat-tile-3d-gold' : 'cat-tile-3d-dark'
                  }`}
                >
                  <div className="w-full flex-1 flex items-center justify-center overflow-hidden rounded-xl py-1">
                    <RenaultDiamond3D className="w-13 h-15 sm:w-15 sm:h-18 drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)] transition-transform duration-200 group-hover:scale-105" />
                  </div>
                  <span
                    className={`mt-1.5 text-xs sm:text-[13px] font-extrabold tracking-tight text-center leading-tight ${
                      selectedCategory === 'all'
                        ? 'text-[#0D0D0D]'
                        : 'text-[#FFFFFF] group-hover:text-[#F7C300]'
                    }`}
                  >
                    {lang === 'fa'
                      ? 'همه دسته‌ها'
                      : lang === 'tr'
                      ? 'Tüm Kategoriler'
                      : 'All Categories'}
                  </span>
                </button>

                {activeCategories.map((cat) => {
                    const isActive = selectedCategory === cat.slug;
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        onClick={() => setSelectedCategory(cat.slug)}
                        aria-pressed={isActive}
                        className={`group relative rounded-2xl p-2.5 sm:p-3 flex flex-col items-center justify-between min-h-[128px] sm:min-h-[142px] cursor-pointer select-none min-w-0 ${
                          isActive ? 'cat-tile-3d-gold' : 'cat-tile-3d-dark'
                        }`}
                      >
                        <div className="w-full flex-1 flex items-center justify-center overflow-hidden rounded-xl py-1">
                          <div className="w-20 h-16 sm:w-24 sm:h-20 rounded-lg overflow-hidden drop-shadow-[0_6px_10px_rgba(0,0,0,0.65)] transition-transform duration-200 group-hover:scale-105">
                            <StudioCategoryVisual
                              imageWebp={cat.imageWebp}
                              accentIcon={cat.accentIcon}
                              alt={cat.name[lang]}
                              className="w-full h-full"
                            />
                          </div>
                        </div>

                        <span
                          className={`mt-1.5 text-xs sm:text-[13px] font-extrabold tracking-tight text-center leading-tight ${
                            isActive ? 'text-[#0D0D0D]' : 'text-[#FFFFFF] group-hover:text-[#F7C300]'
                          }`}
                        >
                          {cat.name[lang]}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* ================================================================
                12 RENAULT VEHICLE MODELS FILTER GRID
                ================================================================ */}
            <div
              id="models-filter-bar"
              className="mt-6 sm:mt-7 w-full rounded-3xl bg-[#141414] border border-[#B8B8B8]/20 p-4 sm:p-5 shadow-2xl min-w-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#B8B8B8]/15 min-w-0">
                <div className="space-y-1 min-w-0">
                  <h2 className="text-sm sm:text-lg font-black text-[#FFFFFF] flex items-center gap-2">
                    <span className="inline-block w-2 h-5 rounded-full bg-[#F7C300] shrink-0" />
                    <span>
                      {lang === 'fa'
                        ? `انتخاب مدل خودرو (${activeVehicleModels.length} مدل رنو)`
                        : lang === 'tr'
                        ? `Renault Modelinizi Seçin (${activeVehicleModels.length} Model)`
                        : `Select Your Renault Vehicle (${activeVehicleModels.length} Models)`}
                    </span>
                  </h2>
                  <p className="text-[11px] sm:text-xs text-[#B8B8B8]">
                    {lang === 'fa'
                      ? 'با انتخاب هر یک از مدل‌های خودروی زیر، قطعات یدکی اصلی همان خودرو فیلتر می‌شود.'
                      : lang === 'tr'
                      ? 'Aşağıdaki Renault modellerinden birini seçerek uyumlu orijinal parçaları filtreleyin.'
                      : 'Click any Renault vehicle model below to filter compatible genuine spare parts.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedModel('all')}
                  aria-pressed={selectedModel === 'all'}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer shrink-0 ${
                    selectedModel === 'all' ? 'btn-3d-amber' : 'btn-3d-dark'
                  }`}
                >
                  {RENAULT_MODELS[0].name[lang]}
                </button>
              </div>

              <div
                role="group"
                aria-label={t.filterModelLabel}
                className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3.5 min-w-0"
              >
                {activeVehicleModels.map((model) => {
                  const isSelected = selectedModel === model.slug;
                  const resolvedVehicleImg =
                    resolveUploadedPreviewImage(model.imagePath) ||
                    '/assets/renault/car_renault_megane.webp';
                  return (
                    <button
                      key={model.slug}
                      type="button"
                      onClick={() => handleSelectVehicleModel(model.slug)}
                      aria-pressed={isSelected}
                      className={`group relative rounded-2xl p-2 sm:p-2.5 flex flex-col justify-between text-center cursor-pointer transition-all min-w-0 ${
                        isSelected ? 'cat-tile-3d-gold' : 'cat-tile-3d-dark'
                      }`}
                    >
                      <div className="relative w-full aspect-[16/10] rounded-xl overflow-hidden bg-[#0D0D0D] border border-black/50">
                        <img
                          src={resolvedVehicleImg}
                          alt={model.name[lang]}
                          width={480}
                          height={268}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                        />
                        <span
                          dir="ltr"
                          className={`absolute top-1.5 end-1.5 px-1.5 py-0.5 rounded text-[9px] font-latin font-bold ${
                            isSelected
                              ? 'bg-[#0D0D0D] text-[#F7C300]'
                              : 'bg-black/80 text-[#F7C300]'
                          }`}
                        >
                          {model.yearRange}
                        </span>
                      </div>

                      <div className="mt-2 space-y-0.5 min-w-0 w-full">
                        <div
                          className={`text-[11px] sm:text-xs font-extrabold leading-snug line-clamp-2 ${
                            isSelected ? 'text-[#0D0D0D]' : 'text-[#FFFFFF] group-hover:text-[#F7C300]'
                          }`}
                        >
                          {model.name[lang]}
                        </div>
                        <div
                          dir="ltr"
                          className={`text-[10px] font-latin truncate ${
                            isSelected ? 'text-[#0D0D0D] font-bold' : 'text-[#B8B8B8]'
                          }`}
                        >
                          {model.engineSummary}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* ====================================================================
            SECTION 2: PAGINATED & CACHE-BACKED RENAULT SPARE PARTS CATALOG
            ==================================================================== */}
        <CatalogSection
          lang={lang}
          dir={dir}
          t={t}
          currency={currency}
          currencyRates={currencyRates}
          onSelectCurrency={handleSelectCurrency}
          onRefreshRates={handleRefreshStorefrontRates}
          isRefreshingRates={isRefreshingRates}
          selectedModel={selectedModel}
          activeModelName={activeModelObj.name[lang]}
          sortBy={sortBy}
          onChangeSort={setSortBy}
          onClearModel={() => setSelectedModel('all')}
          onResetFilters={handleResetFilters}
          items={pagedCatalog.items}
          total={pagedCatalog.total}
          page={pagedCatalog.page}
          loadedPages={pagedCatalog.loadedPages}
          limit={pagedCatalog.limit}
          totalPages={pagedCatalog.totalPages}
          hasMore={pagedCatalog.hasMore}
          isLoading={pagedCatalog.isLoading}
          isLoadingMore={pagedCatalog.isLoadingMore}
          isRefreshing={pagedCatalog.isRefreshing}
          error={pagedCatalog.error}
          onGoToPage={pagedCatalog.goToPage}
          onLoadMore={pagedCatalog.loadMore}
          onRefresh={pagedCatalog.refresh}
          favorites={favorites}
          recentlyAddedPartId={recentlyAddedPartId}
          onToggleFavorite={toggleFavorite}
          onAddToCart={handleAddToCart}
          onSelectPart={setSelectedPart}
        />

        {/* ====================================================================
            SECTION 3: RENOARMAN ASSURANCE CARDS
            1. ارسال سریع به سراسر کشور | 2. ضمانت اصالت کالا | 3. پشتیبانی تخصصی
            ==================================================================== */}
        <section
          id="engineering-section"
          data-testid="assurance-section"
          className="relative w-full max-w-full bg-[#0D0D0D] text-[#FFFFFF] pt-6 sm:pt-8 pb-6 border-t border-[#F7C300]/30 overflow-x-clip"
        >
          <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 min-w-0">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 min-w-0">
              {/* Card 1: Fast Nationwide Delivery */}
              <div className="relative rounded-2xl assurance-card-3d p-4 sm:p-5 flex items-center justify-between gap-3 overflow-hidden min-w-0">
                <div className="space-y-2 z-10 min-w-0 flex-1">
                  <h3 className="text-sm sm:text-base font-black text-[#FFFFFF]">
                    {lang === 'fa'
                      ? 'ارسال سریع به سراسر کشور'
                      : lang === 'tr'
                      ? 'Tüm Türkiye ve İran’a Hızlı Kargo'
                      : 'Fast Nationwide & Regional Delivery'}
                  </h3>
                  <p className="text-xs text-[#B8B8B8] leading-relaxed">
                    {lang === 'fa'
                      ? 'در کوتاه‌ترین زمان ممکن'
                      : lang === 'tr'
                      ? 'En kısa sürede güvenli teslimat'
                      : 'Express dispatch in the shortest possible time'}
                  </p>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthInitialTab(currentUser ? 'register' : 'login');
                        setIsAuthModalOpen(true);
                      }}
                      className="px-4 py-1.5 rounded-xl btn-3d-outline-gold text-xs font-bold cursor-pointer"
                    >
                      {lang === 'fa'
                        ? 'پیگیری سفارش'
                        : lang === 'tr'
                        ? 'Sipariş Takibi'
                        : 'Track Order'}
                    </button>
                  </div>
                </div>
                <img
                  src="/assets/renault/badge_fast_delivery.webp"
                  alt="Fast Renault Parts Delivery Van"
                  width={260}
                  height={194}
                  loading="lazy"
                  decoding="async"
                  className="w-28 sm:w-36 h-24 sm:h-28 object-cover rounded-xl shrink-0 border border-[#B8B8B8]/20"
                />
              </div>

              {/* Card 2: Genuine Parts Authenticity Guarantee */}
              <div className="relative rounded-2xl assurance-card-3d p-4 sm:p-5 flex items-center justify-between gap-3 overflow-hidden min-w-0">
                <div className="space-y-2 z-10 min-w-0 flex-1">
                  <h3 className="text-sm sm:text-base font-black text-[#FFFFFF]">
                    {lang === 'fa'
                      ? 'ضمانت اصالت کالا'
                      : lang === 'tr'
                      ? '%100 Orijinal Parça Garantisi'
                      : '100% Genuine OEM Guarantee'}
                  </h3>
                  <p className="text-xs text-[#B8B8B8] leading-relaxed">
                    {lang === 'fa'
                      ? 'اطمینان از خرید با خیال راحت'
                      : lang === 'tr'
                      ? 'Güvenli ve garantili alışveriş'
                      : 'Shop with complete peace of mind'}
                  </p>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => handleScrollToSection('catalog-section')}
                      className="px-4 py-1.5 rounded-xl btn-3d-outline-gold text-xs font-bold cursor-pointer"
                    >
                      {lang === 'fa'
                        ? 'اطلاعات بیشتر'
                        : lang === 'tr'
                        ? 'Detaylı Bilgi'
                        : 'Learn More'}
                    </button>
                  </div>
                </div>
                <img
                  src="/assets/renault/badge_authenticity.webp"
                  alt="Renault OEM Authenticity Shield"
                  width={260}
                  height={260}
                  loading="lazy"
                  decoding="async"
                  className="w-24 sm:w-28 h-24 sm:h-28 object-cover rounded-xl shrink-0 border border-[#B8B8B8]/20"
                />
              </div>

              {/* Card 3: Expert Technical Support */}
              <div className="relative rounded-2xl assurance-card-3d p-4 sm:p-5 flex items-center justify-between gap-3 overflow-hidden min-w-0">
                <div className="space-y-2 z-10 min-w-0 flex-1">
                  <h3 className="text-sm sm:text-base font-black text-[#FFFFFF]">
                    {lang === 'fa'
                      ? 'پشتیبانی تخصصی'
                      : lang === 'tr'
                      ? 'Uzman Teknik Destek'
                      : 'Expert Technical Support'}
                  </h3>
                  <p className="text-xs text-[#B8B8B8] leading-relaxed">
                    {lang === 'fa'
                      ? 'پاسخگویی سریع و مشاوره رایگان'
                      : lang === 'tr'
                      ? 'Hızlı yanıt ve ücretsiz danışmanlık'
                      : 'Fast response & free OEM fitment advice'}
                  </p>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => handleScrollToSection('site-footer')}
                      className="px-4 py-1.5 rounded-xl btn-3d-outline-gold text-xs font-bold cursor-pointer"
                    >
                      {lang === 'fa'
                        ? 'تماس با ما'
                        : lang === 'tr'
                        ? 'Bize Ulaşın'
                        : 'Contact Us'}
                    </button>
                  </div>
                </div>
                <img
                  src="/assets/renault/badge_support.webp"
                  alt="Renault Specialist Technical Support"
                  width={260}
                  height={260}
                  loading="lazy"
                  decoding="async"
                  className="w-24 sm:w-28 h-24 sm:h-28 object-cover rounded-xl shrink-0 border border-[#B8B8B8]/20"
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ====================================================================
          COMPLETE RENOARMAN (رنوآرمان) SHOWROOM FOOTER & INTERACTIVE INFO MODALS
          (ارتباط با ما | راهنمای خرید از رنوآرمان | خدمات مشتریان + Immutable Credit)
          ==================================================================== */}
      <FooterAndInfoModals
        lang={lang}
        activeCategories={activeCategories}
        activeModal={activeFooterModal}
        onOpenModal={setActiveFooterModal}
        onOpenAccountModal={() => {
          setAuthInitialTab('register');
          setIsAuthModalOpen(true);
        }}
        onSelectVehicleModelAndScroll={(modelId) => {
          setSelectedModel(modelId);
          handleScrollToSection('catalog-section');
        }}
        onSelectCategoryAndScroll={(category) => {
          setSelectedCategory(category);
          handleScrollToSection('catalog-section');
        }}
      />

      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:start-4 z-50 rounded-md bg-[#0F172A] border border-[#FFCC00] px-4 py-2.5 text-xs font-medium text-white shadow-lg max-w-full"
        >
          {t.offlineBanner}
        </div>
      )}

      {/* Lazy-Loaded Product Detail Modal */}
      {selectedPart && (
        <Suspense fallback={null}>
          <ProductDetailModal
            part={selectedPart}
            categories={categories}
            lang={lang}
            t={t}
            currency={currency}
            currencyRates={currencyRates}
            onClose={() => setSelectedPart(null)}
            onAddToCart={handleAddToCart}
          />
        </Suspense>
      )}

      {/* Lazy-Loaded Shopping Cart & Authenticated Order Submission Drawer */}
      {isCartOpen && (
        <Suspense fallback={null}>
          <CartCheckoutDrawer
            isOpen={isCartOpen}
            lang={lang}
            t={t}
            currency={currency}
            currencyRates={currencyRates}
            onSelectCurrency={handleSelectCurrency}
            cart={cart}
            catalog={catalog}
            categories={categories}
            vehicles={vehicles}
            currentUser={currentUser}
            onClose={() => setIsCartOpen(false)}
            onUpdateQuantity={handleUpdateCartQty}
            onRemoveItem={handleRemoveCartItem}
            onRequireAuth={() => {
              setIsCartOpen(false);
              setAuthInitialTab('register');
              setIsAuthModalOpen(true);
            }}
            onPlaceOrder={handlePlaceOrder}
          />
        </Suspense>
      )}

      {/* Lazy-Loaded Customer Registration, Login, Forgot Password & Profile Modal */}
      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthAccountModal
            isOpen={isAuthModalOpen}
            initialTab={authInitialTab}
            lang={lang}
            t={t}
            currency={currency}
            currencyRates={currencyRates}
            currentUser={currentUser}
            orders={orders}
            onClose={() => setIsAuthModalOpen(false)}
            onRegister={handleRegisterCustomer}
            onLogin={handleLoginCustomer}
            onForgotPasswordRequest={handleForgotPasswordRequest}
            onResetPassword={handleResetPassword}
            onUpdateProfile={handleUpdateProfile}
            onLogout={() => {
              setAuthToken(null);
              setCurrentUser(null);
              setIsAuthModalOpen(false);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
