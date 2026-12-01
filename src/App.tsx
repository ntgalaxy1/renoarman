import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Heart,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  CartItem,
  CustomerAccount,
  CustomerOrder,
  Language,
  PartCategoryId,
  ProfileUpdateInput,
  RegistrationInput,
  RenaultModelId,
  SortOption,
  SparePart,
} from './types/store';
import {
  HERO_IMAGE_URL,
  PART_CATEGORIES,
  RENAULT_MODELS,
  RENAULT_SPARE_PARTS,
} from './data/renaultParts';
import { TRANSLATIONS } from './data/translations';
import {
  calculateCartTotals,
  formatPriceByLanguage,
  getDirectionForLanguage,
} from './utils/storeLogic';
import { Header, RenaultDiamond3D } from './components/Header';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { AuthAccountModal, AuthTab } from './components/AuthAccountModal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useDebouncedValue } from './hooks/useDebouncedValue';
import { API_CONFIG, apiService, setAuthToken } from './services/apiService';

const STORAGE_KEYS = {
  LANG: 'renoparts_lang_v1',
  CART: 'renoparts_cart_v1',
  FAVORITES: 'renoparts_fav_v1',
};

export default function App() {
  const isOnline = useOnlineStatus();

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

  // Catalog Filter States + 300ms Debounced Live Search
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedQuery = useDebouncedValue(searchQuery, API_CONFIG.SEARCH_DEBOUNCE_MS);
  const [selectedModel, setSelectedModel] = useState<RenaultModelId>('all');
  const [selectedCategory, setSelectedCategory] = useState<PartCategoryId>('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [filteredParts, setFilteredParts] = useState<SparePart[]>(RENAULT_SPARE_PARTS);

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

  // Live filtered catalog via centralized API service (/api/parts/list.php or local fallback)
  useEffect(() => {
    let active = true;
    apiService
      .listParts(
        {
          query: debouncedQuery,
          model: selectedModel,
          category: selectedCategory,
          inStockOnly,
          sortBy,
        },
        lang
      )
      .then((parts) => {
        if (active) setFilteredParts(parts);
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery, selectedModel, selectedCategory, inStockOnly, sortBy, lang]);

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
  const [recentlyAddedPartId, setRecentlyAddedPartId] = useState<string | null>(null);

  const cartTotals = useMemo(
    () => calculateCartTotals(cart, RENAULT_SPARE_PARTS),
    [cart]
  );

  // Strict 12 Renault Vehicle Models (excluding 'all')
  const twelveVehicleModels = useMemo(
    () => RENAULT_MODELS.filter((m) => m.id !== 'all'),
    []
  );

  // Handlers
  const handleAddToCart = (partId: string, quantity = 1) => {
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

  const handlePlaceOrder = async (deliveryAddress: string): Promise<CustomerOrder | null> => {
    if (!currentUser || cartTotals.detailedItems.length === 0) return null;

    if (deliveryAddress !== currentUser.fullAddress) {
      await handleUpdateProfile({
        fullName: currentUser.fullName,
        mobileNumber: currentUser.mobileNumber,
        fullAddress: deliveryAddress,
      });
    }

    const res = await apiService.createOrder(currentUser, deliveryAddress, cart, lang);
    if (res.ok && res.order) {
      setOrders((prev) => [res.order!, ...prev]);
      setCart([]);
      return res.order;
    }
    return null;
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

  const activeModelObj = useMemo(
    () => RENAULT_MODELS.find((m) => m.id === selectedModel) || RENAULT_MODELS[0],
    [selectedModel]
  );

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

  return (
    <div
      id="top"
      className="w-full max-w-full min-h-[100dvh] overflow-x-clip flex flex-col bg-[#F4F6F9] text-[#0F172A]"
    >
      {/* Top 2-Tier Dark Metallic Renault Showroom Header */}
      <Header
        lang={lang}
        t={t}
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
      />

      <main className="flex-1 w-full max-w-full min-w-0">
        {/* ====================================================================
            SECTION 1: RENAULT SHOWROOM HERO (edited-image.webp) & 3D CATEGORY DOCK
            ==================================================================== */}
        <section className="relative w-full max-w-full bg-[#090B10] text-white pb-6 sm:pb-8 overflow-hidden">
          {/* Ambient golden showroom light beam */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 end-1/4 w-96 h-96 rounded-full bg-[#FFCC00]/15 blur-3xl"
          />

          <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 pt-4 sm:pt-6">
            {/* Hero Banner Showroom Card — Full-Width Edge-to-Edge Uploaded Image (/assets/aistudio/image_7825ce3b.png) */}
            <div className="relative w-full rounded-2xl overflow-hidden bg-[#080A0E] border border-slate-800/90 shadow-2xl">
              <img
                src={HERO_IMAGE_URL}
                alt={
                  lang === 'fa'
                    ? 'فروشگاه تخصصی قطعات یدکی رنو هدف - لوازم یدکی اصلی رنو'
                    : lang === 'tr'
                    ? 'Orijinal Renault Yedek Parça Showroom'
                    : 'Genuine Renault Spare Parts Showroom'
                }
                className="w-full h-auto block object-cover"
              />
            </div>

            {/* ================================================================
                3D ILLUSTRATED CATEGORY DOCK (8 Tactile 3D Category Tiles)
                همه دسته‌ها | سیستم تهویه | گیربکس | بدنه و کابین | موتوری | برقی | جلوبندی | سیستم ترمز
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
                {PART_CATEGORIES.map((cat) => {
                  const isActive = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.id);
                      }}
                      aria-pressed={isActive}
                      className={`group relative rounded-2xl p-2.5 sm:p-3 flex flex-col items-center justify-between min-h-[132px] sm:min-h-[146px] cursor-pointer select-none min-w-0 ${
                        isActive ? 'cat-tile-3d-gold' : 'cat-tile-3d-dark'
                      }`}
                    >
                      {/* Top 3D Component Illustration or 3D Chrome Renault Diamond */}
                      <div className="w-full flex-1 flex items-center justify-center overflow-hidden rounded-xl py-1">
                        {cat.id === 'all' ? (
                          <RenaultDiamond3D className="w-14 h-16 sm:w-16 sm:h-20 drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)] transition-transform duration-200 group-hover:scale-105" />
                        ) : (
                          <img
                            src={cat.iconUrl}
                            alt={cat.name[lang]}
                            loading="lazy"
                            className="w-20 h-16 sm:w-24 sm:h-20 object-contain rounded-lg drop-shadow-[0_6px_10px_rgba(0,0,0,0.65)] transition-transform duration-200 group-hover:scale-105"
                          />
                        )}
                      </div>

                      {/* Bottom Category Title */}
                      <span
                        className={`mt-1.5 text-xs sm:text-[13px] font-extrabold tracking-tight text-center leading-tight ${
                          isActive ? 'text-slate-950' : 'text-white group-hover:text-[#FFCC00]'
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
                EXACT 12 RENAULT VEHICLE MODELS SHOWCASE & LIVE FILTER GRID
                (L90, Sandero, Megane, Stepway, Talisman, Duster, Koleos, Symbol,
                 Fluence, Safrane, Scala, Captur — 12 distinct WebP studio photos)
                ================================================================ */}
            <div
              id="models-filter-bar"
              className="mt-6 sm:mt-7 w-full rounded-3xl bg-gradient-to-b from-[#131722] to-[#0B0E14] border border-slate-800/90 p-4 sm:p-5 shadow-2xl min-w-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-800/90 min-w-0">
                <div className="space-y-1 min-w-0">
                  <h2 className="text-sm sm:text-lg font-black text-white flex items-center gap-2">
                    <span className="inline-block w-2 h-5 rounded-full bg-[#FFCC00] shrink-0" />
                    <span>
                      {lang === 'fa'
                        ? 'انتخاب خودروی رنو (۱۲ مدل تخصصی با استعلام فوری قیمت روز)'
                        : lang === 'tr'
                        ? 'Renault Modelinizi Seçin (12 Özel Model ve Anlık Fiyat)'
                        : 'Select Your Renault Vehicle (12 Dedicated Models & Live Catalog)'}
                    </span>
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-300">
                    {lang === 'fa'
                      ? 'با کلیک روی هر یک از ۱۲ خودروی زیر، قطعات یدکی اصلی همان مدل بلافاصله فیلتر و نمایش داده می‌شود.'
                      : lang === 'tr'
                      ? 'Aşağıdaki 12 Renault modelinden birine tıklayarak uyumlu orijinal yedek parçaları anında filtreleyin.'
                      : 'Click any of the 12 Renault models below to filter compatible genuine spare parts immediately.'}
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

              {/* 12 Distinct Renault Vehicle Cards Grid */}
              <div
                role="group"
                aria-label={t.filterModelLabel}
                className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3.5 min-w-0"
              >
                {twelveVehicleModels.map((model) => {
                  const isSelected = selectedModel === model.id;
                  return (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => handleSelectVehicleModel(model.id)}
                      aria-pressed={isSelected}
                      className={`group relative rounded-2xl p-2 sm:p-2.5 flex flex-col justify-between text-center cursor-pointer transition-all min-w-0 ${
                        isSelected ? 'cat-tile-3d-gold' : 'cat-tile-3d-dark'
                      }`}
                    >
                      {/* Distinct High-Res WebP Vehicle Photograph */}
                      <div className="relative w-full aspect-[16/10] rounded-xl overflow-hidden bg-[#080A0E] border border-black/40">
                        <img
                          src={model.imageUrl}
                          alt={model.name[lang]}
                          loading="lazy"
                          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                        />
                        <span
                          className={`absolute top-1.5 end-1.5 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                            isSelected
                              ? 'bg-slate-950 text-[#FFCC00]'
                              : 'bg-black/75 text-[#FFCC00]'
                          }`}
                        >
                          {model.years}
                        </span>
                      </div>

                      {/* Exact Trilingual Vehicle Model Title */}
                      <div className="mt-2 space-y-0.5 min-w-0 w-full">
                        <div
                          className={`text-[11px] sm:text-xs font-extrabold leading-snug line-clamp-2 ${
                            isSelected ? 'text-slate-950' : 'text-white group-hover:text-[#FFCC00]'
                          }`}
                        >
                          {model.name[lang]}
                        </div>
                        <div
                          className={`text-[10px] font-mono truncate ${
                            isSelected ? 'text-slate-800 font-bold' : 'text-slate-400'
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
            SECTION 2: BEST-SELLING & COMPLETE RENAULT SPARE PARTS SHOWCASE
            ("محصولات پرفروش" with 3D White Studio Cards & 3D Yellow Add-to-Cart)
            ==================================================================== */}
        <section
          id="catalog-section"
          className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 py-7 sm:py-9 min-w-0"
        >
          {/* Section Header Row: "محصولات پرفروش" on start, "مشاهده همه محصولات" & Filters on end */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/90 min-w-0">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight">
                  {selectedModel === 'all'
                    ? lang === 'fa'
                      ? 'محصولات پرفروش'
                      : lang === 'tr'
                      ? 'Çok Satan Renault Parçaları'
                      : 'Best-Selling Renault Parts'
                    : activeModelObj.name[lang]}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-[#FFCC00] text-xs font-extrabold">
                  {t.resultsCount(filteredParts.length)}
                </span>
              </div>
              {/* Dual Black & Yellow Accent Underline matching reference */}
              <div className="flex items-center gap-1">
                <span className="h-1 w-16 rounded-full bg-slate-900" />
                <span className="h-1 w-8 rounded-full bg-[#FFCC00]" />
              </div>
            </div>

            {/* View All Products / Active Filter Controls */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 min-w-0">
              {selectedModel !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedModel('all')}
                  className="px-3 py-1.5 rounded-lg btn-3d-amber text-xs font-extrabold cursor-pointer"
                >
                  {lang === 'fa'
                    ? 'نمایش همه ۱۲ مدل رنو'
                    : lang === 'tr'
                    ? 'Tüm 12 Modeli Göster'
                    : 'Show All 12 Models'}
                </button>
              )}

              <div className="flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <label htmlFor="catalog-sort-select" className="sr-only">
                  {t.sortLabel}
                </label>
                <select
                  id="catalog-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:border-[#0F172A] focus:outline-none shadow-sm"
                >
                  <option value="featured">{t.sortFeatured}</option>
                  <option value="price-asc">{t.sortPriceAsc}</option>
                  <option value="price-desc">{t.sortPriceDesc}</option>
                  <option value="stock">{t.sortStock}</option>
                </select>
              </div>

              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-700 hover:text-slate-950 cursor-pointer"
              >
                <span>
                  {lang === 'fa'
                    ? 'مشاهده همه محصولات'
                    : lang === 'tr'
                    ? 'Tüm Ürünleri Gör'
                    : 'View All Products'}
                </span>
                {dir === 'rtl' ? (
                  <ArrowLeft className="w-4 h-4 text-[#EAB308]" />
                ) : (
                  <ArrowRight className="w-4 h-4 text-[#EAB308]" />
                )}
              </button>
            </div>
          </div>

          {/* Product Cards Grid — 6 columns on wide desktop matching user reference mockup */}
          {filteredParts.length === 0 ? (
            <div className="mt-6 rounded-2xl card-3d p-8 sm:p-12 text-center space-y-3">
              <h3 className="text-base font-bold text-slate-900">{t.noResultsTitle}</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">{t.noResultsDesc}</p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.resetFilters}</span>
              </button>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5 sm:gap-4 min-w-0">
              {filteredParts.map((part) => {
                const isAdded = recentlyAddedPartId === part.id;
                const isFav = favorites.includes(part.id);

                return (
                  <article
                    key={part.id}
                    className="group relative w-full max-w-full min-w-0 rounded-2xl card-3d p-3 sm:p-3.5 flex flex-col justify-between"
                  >
                    {/* Top Corner Favorite Heart Icon */}
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="text-[10px] font-mono font-bold text-slate-400">
                        {part.oemCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(part.id)}
                        aria-label={part.name[lang]}
                        className="p-1 rounded-full text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            isFav ? 'fill-rose-500 text-rose-500' : 'text-slate-300'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Studio Product Image on Clean White/Silver Pedestal */}
                    <div
                      onClick={() => setSelectedPart(part)}
                      className="cursor-pointer w-full h-32 sm:h-36 rounded-xl bg-gradient-to-b from-white to-[#F1F5F9] flex items-center justify-center p-2 overflow-hidden"
                    >
                      <img
                        src={part.imageUrl}
                        alt={part.name[lang]}
                        loading="lazy"
                        className="max-h-full max-w-full object-contain mix-blend-multiply transition-transform duration-200 group-hover:scale-105"
                      />
                    </div>

                    {/* Centered Product Title & Localized Price */}
                    <div className="mt-3 text-center space-y-1.5 min-w-0">
                      <h3 className="text-xs sm:text-sm font-extrabold text-slate-800 leading-snug line-clamp-2 min-h-[2.4em]">
                        <button
                          type="button"
                          onClick={() => setSelectedPart(part)}
                          className="hover:text-amber-700 transition-colors cursor-pointer"
                        >
                          {part.name[lang]}
                        </button>
                      </h3>

                      <div className="text-xs sm:text-[13px] font-black text-slate-950 tabular-nums">
                        {formatPriceByLanguage(part.priceUsd, lang, part.priceToman)}
                      </div>
                    </div>

                    {/* Bottom Action Row: 3D Golden "افزودن به سبد" Button + Heart Button */}
                    <div className="mt-3 pt-2 flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleAddToCart(part.id, 1)}
                        aria-label={`${t.addToCart} - ${part.name[lang]}`}
                        className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-extrabold text-center cursor-pointer truncate ${
                          isAdded ? 'btn-3d-emerald' : 'btn-3d-amber'
                        }`}
                      >
                        {isAdded ? (
                          <span className="inline-flex items-center justify-center gap-1">
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>{t.addedToCart}</span>
                          </span>
                        ) : lang === 'fa' ? (
                          'افزودن به سبد'
                        ) : (
                          t.addToCart
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedPart(part)}
                        title={t.viewDetails}
                        aria-label={`${t.viewDetails} - ${part.name[lang]}`}
                        className="p-2 rounded-xl btn-3d-light text-slate-600 hover:text-rose-600 shrink-0 cursor-pointer"
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${
                            isFav ? 'fill-rose-500 text-rose-500' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* ====================================================================
            SECTION 3: 3D DARK METALLIC ASSURANCE CARDS
            1. ارسال سریع به سراسر کشور | 2. ضمانت اصالت کالا | 3. پشتیبانی تخصصی
            ==================================================================== */}
        <section
          id="engineering-section"
          className="relative w-full max-w-full bg-gradient-to-b from-[#11141C] via-[#0A0C10] to-[#060709] text-white pt-8 sm:pt-10 pb-6 border-t-2 border-[#FFCC00]/40 overflow-hidden"
        >
          <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 min-w-0">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 min-w-0">
              {/* Card 1: Fast Nationwide Delivery (ارسال سریع به سراسر کشور) */}
              <div className="relative rounded-2xl assurance-card-3d p-4 sm:p-5 flex items-center justify-between gap-3 overflow-hidden min-w-0">
                <div className="space-y-2 z-10 min-w-0 flex-1">
                  <h3 className="text-sm sm:text-base font-black text-white">
                    {lang === 'fa'
                      ? 'ارسال سریع به سراسر کشور'
                      : lang === 'tr'
                      ? 'Tüm Türkiye ve İran’a Hızlı Kargo'
                      : 'Fast Nationwide & Regional Delivery'}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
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
                      className="px-4 py-1.5 rounded-full btn-3d-outline-gold text-xs font-bold cursor-pointer"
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
                  loading="lazy"
                  className="w-28 sm:w-36 h-24 sm:h-28 object-cover rounded-xl shrink-0 border border-slate-800/80"
                />
              </div>

              {/* Card 2: Genuine Parts Authenticity Guarantee (ضمانت اصالت کالا) */}
              <div className="relative rounded-2xl assurance-card-3d p-4 sm:p-5 flex items-center justify-between gap-3 overflow-hidden min-w-0">
                <div className="space-y-2 z-10 min-w-0 flex-1">
                  <h3 className="text-sm sm:text-base font-black text-white">
                    {lang === 'fa'
                      ? 'ضمانت اصالت کالا'
                      : lang === 'tr'
                      ? '%100 Orijinal Parça Garantisi'
                      : '100% Genuine OEM Guarantee'}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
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
                      className="px-4 py-1.5 rounded-full btn-3d-outline-gold text-xs font-bold cursor-pointer"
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
                  loading="lazy"
                  className="w-24 sm:w-28 h-24 sm:h-28 object-cover rounded-xl shrink-0 border border-slate-800/80"
                />
              </div>

              {/* Card 3: Expert Technical Support (پشتیبانی تخصصی) */}
              <div className="relative rounded-2xl assurance-card-3d p-4 sm:p-5 flex items-center justify-between gap-3 overflow-hidden min-w-0">
                <div className="space-y-2 z-10 min-w-0 flex-1">
                  <h3 className="text-sm sm:text-base font-black text-white">
                    {lang === 'fa'
                      ? 'پشتیبانی تخصصی'
                      : lang === 'tr'
                      ? 'Uzman Teknik Destek'
                      : 'Expert Technical Support'}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {lang === 'fa'
                      ? 'پاسخگویی سریع و مشاوره رایگان'
                      : lang === 'tr'
                      ? 'Hızlı yanıt ve ücretsiz danışmanlık'
                      : 'Fast response & free OEM fitment advice'}
                  </p>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthInitialTab('register');
                        setIsAuthModalOpen(true);
                      }}
                      className="px-4 py-1.5 rounded-full btn-3d-outline-gold text-xs font-bold cursor-pointer"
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
                  loading="lazy"
                  className="w-24 sm:w-28 h-24 sm:h-28 object-cover rounded-xl shrink-0 border border-slate-800/80"
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ====================================================================
          FOOTER: RENAULT 3D EMBLEM + "انتخاب حرفه‌ای‌ها ..." + 4-CAR SHOWROOM LINEUP
          ==================================================================== */}
      <footer className="w-full max-w-full bg-[#060709] text-slate-300 border-t border-slate-800/80 py-5">
        <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 flex flex-col lg:flex-row items-center justify-between gap-5 min-w-0">
          {/* 4-Car Renault Showroom Lineup Image */}
          <div className="w-full lg:w-1/2 flex justify-center lg:justify-start order-2 lg:order-1 min-w-0">
            <img
              src="/assets/renault/footer_cars_lineup.webp"
              alt="Renault Vehicle Lineup Showroom"
              loading="lazy"
              className="w-full max-w-[460px] h-auto rounded-xl object-contain"
            />
          </div>

          {/* 3D Chrome Renault Diamond + "RENAULT — انتخاب حرفه‌ای‌ها ..." */}
          <div className="w-full lg:w-1/2 flex flex-wrap items-center justify-between lg:justify-end gap-4 sm:gap-8 order-1 lg:order-2 px-4 py-3 rounded-2xl bg-gradient-to-r from-[#12151E] to-[#0A0C10] border border-slate-800/90 min-w-0">
            <span className="text-sm sm:text-lg font-extrabold text-slate-200">
              {lang === 'fa'
                ? 'انتخاب حرفه‌ای‌ها ...'
                : lang === 'tr'
                ? 'Profesyonellerin Tercihi ...'
                : 'The Choice of Professionals ...'}
            </span>

            <div className="flex items-center gap-3 shrink-0">
              <span className="text-lg sm:text-2xl font-black tracking-wider text-white font-sans">
                RENAULT
              </span>
              <RenaultDiamond3D className="w-9 h-11 sm:w-11 sm:h-13 shrink-0" />
            </div>
          </div>
        </div>
      </footer>

      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:start-4 z-50 rounded-md bg-[#0F172A] border border-[#FFCC00] px-4 py-2.5 text-xs font-medium text-white shadow-lg max-w-full"
        >
          {t.offlineBanner}
        </div>
      )}

      {/* Product Detail Modal */}
      <ProductDetailModal
        part={selectedPart}
        lang={lang}
        t={t}
        onClose={() => setSelectedPart(null)}
        onAddToCart={handleAddToCart}
      />

      {/* Shopping Cart & Authenticated Order Submission Drawer */}
      <CartCheckoutDrawer
        isOpen={isCartOpen}
        lang={lang}
        t={t}
        cart={cart}
        catalog={RENAULT_SPARE_PARTS}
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

      {/* Mandatory Customer Registration, Login, Forgot Password & Profile Modal */}
      <AuthAccountModal
        isOpen={isAuthModalOpen}
        initialTab={authInitialTab}
        lang={lang}
        t={t}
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
    </div>
  );
}
