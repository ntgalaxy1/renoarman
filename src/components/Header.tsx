import React, { useState } from 'react';
import { ChevronDown, Download, PackageCheck, Search, ShoppingCart, User } from 'lucide-react';
import { CustomerAccount, Language } from '../types/store';
import { UIStrings } from '../data/translations';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const RenaultDiamond3D: React.FC<{ className?: string }> = ({ className = 'w-9 h-11' }) => (
  <svg
    viewBox="0 0 100 124"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="renaultChromeLeft" x1="0" y1="0" x2="100" y2="124" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="45%" stopColor="#CBD5E1" />
        <stop offset="100%" stopColor="#475569" />
      </linearGradient>
      <linearGradient id="renaultChromeRight" x1="100" y1="0" x2="0" y2="124" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#E2E8F0" />
        <stop offset="50%" stopColor="#94A3B8" />
        <stop offset="100%" stopColor="#1E293B" />
      </linearGradient>
      <linearGradient id="renaultInnerBevel" x1="50" y1="20" x2="50" y2="104" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#334155" />
        <stop offset="50%" stopColor="#0F172A" />
        <stop offset="100%" stopColor="#64748B" />
      </linearGradient>
    </defs>
    {/* Outer 3D Faceted Diamond */}
    <polygon
      points="50,2 96,62 50,122 4,62"
      fill="url(#renaultChromeLeft)"
      stroke="#F8FAFC"
      strokeWidth="1.5"
    />
    {/* Right Facet Shading */}
    <polygon points="50,2 96,62 50,122 50,94 74,62 50,30" fill="url(#renaultChromeRight)" />
    {/* 3D Midline Ridge Crease */}
    <line x1="4" y1="62" x2="26" y2="62" stroke="#1E293B" strokeWidth="2" />
    <line x1="74" y1="62" x2="96" y2="62" stroke="#F8FAFC" strokeWidth="2" />
    <line x1="50" y1="2" x2="50" y2="30" stroke="#FFFFFF" strokeWidth="1.8" />
    <line x1="50" y1="94" x2="50" y2="122" stroke="#334155" strokeWidth="1.8" />
    {/* Inner Cutout Diamond */}
    <polygon
      points="50,28 75,62 50,96 25,62"
      fill="#0B0E14"
      stroke="url(#renaultInnerBevel)"
      strokeWidth="3"
    />
  </svg>
);

interface HeaderProps {
  lang: Language;
  t: UIStrings;
  onSelectLang: (lang: Language) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  cartCount: number;
  onOpenCart: () => void;
  currentUser: CustomerAccount | null;
  onOpenAuthOrProfile: () => void;
  onNavScroll: (sectionId: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  lang,
  t,
  onSelectLang,
  searchQuery,
  onSearchChange,
  cartCount,
  onOpenCart,
  currentUser,
  onOpenAuthOrProfile,
  onNavScroll,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-40 w-full max-w-full bg-gradient-to-b from-[#12151C] via-[#0B0D12] to-[#080A0E] text-[#F8FAFC] border-b border-slate-800/90 shadow-2xl">
        {/* Decorative golden diagonal accent beam matching Renault showroom reference */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 start-[18%] w-28 h-full bg-gradient-to-b from-[#FFCC00]/25 via-[#FFCC00]/5 to-transparent -skew-x-24 blur-[1px] hidden lg:block"
        />

        {/* ROW 1: Renault 3D Emblem, Live Search Bar with 3D Yellow Button, Order Tracking, Account & Language Switcher */}
        <div className="relative w-full max-w-[1280px] mx-auto px-3 sm:px-6 pt-2.5 pb-2 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 min-w-0">
          {/* Brand Logo: 3D Chrome Renault Diamond + RENAULT Passion for life */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              onNavScroll('top');
            }}
            className="flex items-center gap-2.5 group shrink-0 min-w-0"
          >
            <RenaultDiamond3D className="w-8 h-10 sm:w-10 sm:h-12 shrink-0 drop-shadow-[0_4px_10px_rgba(255,255,255,0.2)] transition-transform group-hover:scale-105" />
            <div className="flex flex-col leading-none min-w-0">
              <span className="text-base sm:text-xl font-extrabold tracking-wider text-white group-hover:text-[#FFCC00] transition-colors font-sans">
                RENAULT
              </span>
              <span className="text-[10px] sm:text-xs text-slate-300 tracking-wide font-sans">
                Passion for life
              </span>
            </div>
          </a>

          {/* Center Search Bar with 3D Yellow Search Button (exact match to mockup) */}
          <div className="order-3 md:order-2 w-full md:w-auto md:flex-1 max-w-md lg:max-w-lg mx-auto min-w-0">
            <div className="relative flex items-center w-full rounded-xl bg-white shadow-[inset_0_2px_4px_rgba(0,0,0,0.15),0_4px_12px_rgba(0,0,0,0.4)] overflow-hidden border border-slate-300 focus-within:border-[#FFCC00] focus-within:ring-2 focus-within:ring-[#FFCC00]/40">
              <label htmlFor="header-parts-search" className="sr-only">
                {t.searchPlaceholder}
              </label>
              <input
                id="header-parts-search"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={
                  lang === 'fa'
                    ? 'جستجو در میان ۲۵۰۰ قطعه، کد فنی یا مدل رنو...'
                    : t.searchPlaceholder
                }
                className="w-full min-w-0 bg-transparent px-3.5 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none font-medium"
              />
              <button
                type="button"
                onClick={() => onNavScroll('catalog-section')}
                aria-label={t.searchPlaceholder}
                className="px-3.5 py-2.5 btn-3d-amber shrink-0 flex items-center justify-center cursor-pointer rounded-none"
              >
                <Search className="w-4 h-4 text-slate-950 stroke-[2.5]" />
              </button>
            </div>
          </div>

          {/* Right/End Utility Links: Order Tracking, Account Login/Profile & Trilingual Switcher */}
          <div className="order-2 md:order-3 flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-semibold min-w-0">
            <button
              type="button"
              onClick={onOpenAuthOrProfile}
              className="hidden sm:inline-flex items-center gap-1.5 text-slate-200 hover:text-[#FFCC00] transition-colors cursor-pointer whitespace-nowrap"
            >
              <PackageCheck className="w-4 h-4 text-[#FFCC00] shrink-0" />
              <span>
                {lang === 'fa'
                  ? 'پیگیری سفارش'
                  : lang === 'tr'
                  ? 'Sipariş Takibi'
                  : 'Track Order'}
              </span>
            </button>

            <span className="hidden sm:inline text-slate-700" aria-hidden="true">
              |
            </span>

            <button
              type="button"
              onClick={onOpenAuthOrProfile}
              className="inline-flex items-center gap-1.5 text-slate-100 hover:text-[#FFCC00] transition-colors cursor-pointer min-w-0"
            >
              <User className="w-4 h-4 text-[#FFCC00] shrink-0" />
              <span className="truncate max-w-[115px] sm:max-w-[140px]">
                {currentUser ? currentUser.fullName : t.navAccount}
              </span>
            </button>

            {/* Instant 3D Language Switcher (fa / tr / en) */}
            <div
              role="group"
              aria-label="Language Switcher"
              className="flex items-center gap-1 bg-[#161A23] border border-slate-700/80 rounded-lg p-0.5 text-[11px] font-bold"
            >
              <button
                type="button"
                onClick={() => onSelectLang('fa')}
                aria-pressed={lang === 'fa'}
                className={`px-2 py-1 rounded-md cursor-pointer ${
                  lang === 'fa' ? 'btn-3d-amber font-extrabold' : 'text-slate-300 hover:text-white'
                }`}
              >
                فارسی
              </button>
              <button
                type="button"
                onClick={() => onSelectLang('tr')}
                aria-pressed={lang === 'tr'}
                className={`px-2 py-1 rounded-md cursor-pointer ${
                  lang === 'tr' ? 'btn-3d-amber font-extrabold' : 'text-slate-300 hover:text-white'
                }`}
              >
                TR
              </button>
              <button
                type="button"
                onClick={() => onSelectLang('en')}
                aria-pressed={lang === 'en'}
                className={`px-2 py-1 rounded-md cursor-pointer ${
                  lang === 'en' ? 'btn-3d-amber font-extrabold' : 'text-slate-300 hover:text-white'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>

        {/* ROW 2: Secondary Showroom Navigation Links & Prominent 3D Golden Cart CTA */}
        <div className="w-full border-t border-slate-800/80 bg-[#0D1017]/90">
          <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-4 min-w-0">
            {/* Navigation Links */}
            <nav
              aria-label="Primary Navigation"
              className="flex flex-wrap items-center gap-3 sm:gap-6 text-xs sm:text-sm font-bold text-slate-200 min-w-0"
            >
              <button
                type="button"
                onClick={() => onNavScroll('top')}
                className="relative py-1 text-[#FFCC00] cursor-pointer whitespace-nowrap after:content-[''] after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:bg-[#FFCC00] after:rounded-full"
              >
                {lang === 'fa' ? 'صفحه اصلی' : lang === 'tr' ? 'Ana Sayfa' : 'Home'}
              </button>
              <button
                type="button"
                onClick={() => onNavScroll('catalog-section')}
                className="py-1 hover:text-[#FFCC00] transition-colors cursor-pointer whitespace-nowrap"
              >
                {lang === 'fa' ? 'محصولات' : t.navCatalog}
              </button>
              <button
                type="button"
                onClick={() => onNavScroll('categories-dock-section')}
                className="inline-flex items-center gap-1 py-1 hover:text-[#FFCC00] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>
                  {lang === 'fa' ? 'دسته‌بندی‌ها' : lang === 'tr' ? 'Kategoriler' : 'Categories'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#FFCC00]" />
              </button>
              <button
                type="button"
                onClick={() => onNavScroll('models-filter-bar')}
                className="hidden sm:inline-block py-1 hover:text-[#FFCC00] transition-colors cursor-pointer whitespace-nowrap"
              >
                {t.navModels}
              </button>
              <button
                type="button"
                onClick={() => onNavScroll('engineering-section')}
                className="hidden md:inline-block py-1 hover:text-[#FFCC00] transition-colors cursor-pointer whitespace-nowrap"
              >
                {lang === 'fa' ? 'ضمانت و پشتیبانی' : t.navQuality}
              </button>
            </nav>

            {/* Right/End Actions: PWA Install + 3D Golden Cart Pill Button ("سبد خرید") */}
            <div className="flex items-center gap-2 shrink-0">
              {!isInstalled && (
                <button
                  type="button"
                  onClick={() => {
                    if (isInstallable) {
                      install();
                    } else {
                      setShowIOSGuide(true);
                    }
                  }}
                  aria-label={t.installApp}
                  className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg btn-3d-dark whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#FFCC00]" />
                  <span>{t.installApp}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenCart}
                aria-label={`${t.cartButton} (${cartCount})`}
                className="inline-flex items-center gap-2 px-4 sm:px-5 py-1.5 sm:py-2 text-xs sm:text-sm font-extrabold rounded-xl btn-3d-amber whitespace-nowrap cursor-pointer"
              >
                <ShoppingCart className="w-4 h-4 stroke-[2.4] shrink-0" />
                <span>{t.cartButton}</span>
                {cartCount > 0 && (
                  <span className="font-mono tabular-nums font-extrabold px-1.5 py-0.5 rounded-md bg-[#0B0E14] text-[#FFCC00] text-xs">
                    {cartCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* PWA Install Guide Modal */}
      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 dvh-modal-overlay flex items-center justify-center bg-black/60"
        >
          <div className="w-full max-w-sm rounded-lg bg-[#0F172A] border border-slate-700 p-5 sm:p-6 text-white shadow-xl">
            <h3 id="pwa-guide-title" className="text-base font-bold text-[#FFCC00]">
              {t.installIosTitle}
            </h3>
            <div className="mt-3 space-y-2 text-sm text-slate-300">
              <p>{t.installIosStep1}</p>
              <p>{t.installIosStep2}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-md btn-3d-amber py-2.5 text-sm font-bold cursor-pointer"
            >
              {t.close}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
