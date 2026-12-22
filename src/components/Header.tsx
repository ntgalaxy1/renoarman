import React, { useId, useState } from 'react';
import { Download, Search, ShoppingCart, User } from 'lucide-react';
import { CurrencyCode, CurrencyRates, CustomerAccount, Language, PartCategoryId } from '../types/store';
import { UIStrings } from '../data/translations';
import { CURRENCY_OPTIONS, DEFAULT_CURRENCY_RATES, formatLiveRateSummary } from '../utils/currencyLogic';
import { usePWAInstall } from '../hooks/usePWAInstall';

/**
 * Faceted Gold & Chrome Renault Diamond Emblem with Interlocked "R"
 * Uses unique SVG gradient IDs via useId() so multiple instances never collide.
 */
export const RenaultDiamond3D: React.FC<{ className?: string }> = ({ className = 'w-10 h-12' }) => {
  const uid = useId().replace(/:/g, '');
  const goldId = `raDiamondGold-${uid}`;
  const goldDarkId = `raDiamondGoldDark-${uid}`;
  const silverId = `raSilverRibbon-${uid}`;

  return (
    <svg
      viewBox="0 0 110 132"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={goldId} x1="0" y1="0" x2="110" y2="132" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE169" />
          <stop offset="45%" stopColor="#F7C300" />
          <stop offset="100%" stopColor="#C98A00" />
        </linearGradient>
        <linearGradient id={goldDarkId} x1="110" y1="0" x2="0" y2="132" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F7C300" />
          <stop offset="65%" stopColor="#C98A00" />
          <stop offset="100%" stopColor="#8F6000" />
        </linearGradient>
        <linearGradient id={silverId} x1="20" y1="26" x2="86" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="50%" stopColor="#D4D4D8" />
          <stop offset="100%" stopColor="#9CA3AF" />
        </linearGradient>
      </defs>

      {/* Top-Left Outer Faceted Gold Ribbon */}
      <polygon points="44,6 54,6 31,46 21,46" fill={`url(#${goldId})`} />
      {/* Outer Right Diamond V-Ribbon */}
      <polygon
        points="60,6 71,6 104,66 71,126 60,126 92,66"
        fill={`url(#${goldId})`}
      />
      {/* Inner Right Parallel Gold Ribbon */}
      <polygon
        points="56,22 65,22 89,66 65,110 56,110 79,66"
        fill={`url(#${goldDarkId})`}
      />
      {/* Left Outer Gold Angled V-Wing */}
      <polygon
        points="18,48 27,48 16,66 47,126 36,126 5,66"
        fill={`url(#${goldId})`}
      />

      {/* Interlocked Geometric "R" Inside Diamond (Silver + Gold) */}
      <path
        d="M28 50H60C69 50 75 56 75 64C75 71 70 76 62 78L74 102H62L51 79H40L52 104H41L24 68L28 50Z"
        fill={`url(#${silverId})`}
      />
      {/* Inner R Loop Cutout & Gold Core Accent */}
      <path d="M38 59H57C61 59 64 61.5 64 64.5C64 67.5 61 70 57 70H38V59Z" fill="#0D0D0D" />
      <polygon points="40,59 56,59 61,66 45,66" fill={`url(#${goldId})`} />
    </svg>
  );
};

/**
 * Combined RENOARMAN / رنوآرمان Brand Logo Lockup
 * - English lettering "RENOARMAN" kept fixed and intact (Gold RENO + Gear O + White ARMAN with Wrench A)
 * - Persian wordmark "رنوآرمان" with clean gold mechanical gear seated on "و" (zero overlap with "ن" or "آ")
 * - Unique gradient ID per render instance via useId()
 */
export const RenoArmanCombinedLogo: React.FC<{
  className?: string;
  showSubtitle?: boolean;
}> = ({ className = 'h-11 sm:h-12 w-auto', showSubtitle = false }) => {
  const uid = useId().replace(/:/g, '');
  const logoGoldId = `raLogoGold-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={showSubtitle ? '0 0 560 172' : '0 0 560 144'}
      fill="none"
      className={`block select-none shrink-0 ${
        showSubtitle ? 'aspect-[560/172]' : 'aspect-[560/144]'
      } ${className}`}
      role="img"
      aria-label="RENOARMAN | رنوآرمان — تخصصی‌ترین فروشگاه قطعات و لوازم یدکی رنو در ایران"
    >
      <defs>
        <linearGradient id={logoGoldId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFE169" />
          <stop offset="45%" stopColor="#F7C300" />
          <stop offset="100%" stopColor="#C98A00" />
        </linearGradient>
        <linearGradient id={`${logoGoldId}-v`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFF099" />
          <stop offset="48%" stopColor="#F7C300" />
          <stop offset="100%" stopColor="#B87A00" />
        </linearGradient>
        <radialGradient id={`${logoGoldId}-ball`} cx="35%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#FFF9D6" />
          <stop offset="45%" stopColor="#F7C300" />
          <stop offset="100%" stopColor="#8F5D00" />
        </radialGradient>
      </defs>

      {/* LATIN LOCKUP: R E N [Mechanical Gear O] (Gold) + [Wrench Cutout A] R M A N (White) — FIXED & UNCHANGED */}
      <g transform="translate(18, 6)">
        {/* R (Gold) */}
        <path
          d="M8 66V12H31C41.5 12 48 17.5 48 27C48 34.2 43.8 39.4 36.5 41.3L49.5 66H36.8L25.4 43H19.5V66H8ZM19.5 33.5H29.8C34.2 33.5 36.5 31.1 36.5 27.2C36.5 23.3 34.2 21.2 29.8 21.2H19.5V33.5Z"
          fill={`url(#${logoGoldId})`}
        />
        {/* E (Gold) */}
        <path
          d="M58 66V12H94V21.2H69.5V34.2H91V43.2H69.5V56.8H95V66H58Z"
          fill={`url(#${logoGoldId})`}
        />
        {/* N (Gold) */}
        <path
          d="M105 66V12H116L139 46.5V12H150V66H139L116 31.5V66H105Z"
          fill={`url(#${logoGoldId})`}
        />

        {/* GOLD MECHANICAL GEAR IN "O" */}
        <g transform="translate(188, 39)">
          <g transform="translate(0, 2)" fill="#C98A00">
            <circle r="22.5" />
            <rect x="-4" y="-28.5" width="8" height="8.5" rx="1.5" />
            <rect x="-4" y="20" width="8" height="8.5" rx="1.5" />
            <rect x="-28.5" y="-4" width="8.5" height="8" rx="1.5" />
            <rect x="20" y="-4" width="8.5" height="8" rx="1.5" />
            <rect x="-4" y="-28.5" width="8" height="8.5" rx="1.5" transform="rotate(45)" />
            <rect x="-4" y="20" width="8" height="8.5" rx="1.5" transform="rotate(45)" />
            <rect x="-4" y="-28.5" width="8" height="8.5" rx="1.5" transform="rotate(-45)" />
            <rect x="-4" y="20" width="8" height="8.5" rx="1.5" transform="rotate(-45)" />
          </g>
          <g fill={`url(#${logoGoldId})`}>
            <rect x="-4" y="-28.5" width="8" height="8.5" rx="1.5" />
            <rect x="-4" y="20" width="8" height="8.5" rx="1.5" />
            <rect x="-28.5" y="-4" width="8.5" height="8" rx="1.5" />
            <rect x="20" y="-4" width="8.5" height="8" rx="1.5" />
            <rect x="-4" y="-28.5" width="8" height="8.5" rx="1.5" transform="rotate(45)" />
            <rect x="-4" y="20" width="8" height="8.5" rx="1.5" transform="rotate(45)" />
            <rect x="-4" y="-28.5" width="8" height="8.5" rx="1.5" transform="rotate(-45)" />
            <rect x="-4" y="20" width="8" height="8.5" rx="1.5" transform="rotate(-45)" />
            <circle r="22" />
          </g>
          <circle r="15" fill="#0D0D0D" stroke="#C98A00" strokeWidth="2" />
          <circle r="10.5" fill="none" stroke="#F7C300" strokeWidth="2.4" strokeDasharray="5.5 3.5" />
          <circle r="5" fill="#F7C300" />
          <circle r="2" fill="#0D0D0D" />
        </g>

        {/* FIRST "A" IN WHITE WITH WRENCH CUTOUT INSIDE "A" */}
        <g transform="translate(222, 0)">
          <path d="M26 12L3 66H15.8L20.2 55H37.8L42.2 66H55L32 12H26Z" fill="#FFFFFF" />
          <path
            d="M29 22.5C24.8 22.5 21.5 25.7 21.5 29.8C21.5 32.6 23.1 35.1 25.5 36.3V48.5H32.5V36.3C34.9 35.1 36.5 32.6 36.5 29.8C36.5 25.7 33.2 22.5 29 22.5Z"
            fill="#0D0D0D"
          />
          <path d="M26.2 21.5H31.8V28.2L29 30.2L26.2 28.2V21.5Z" fill="#FFFFFF" />
        </g>

        {/* R (White) */}
        <g transform="translate(282, 0)">
          <path
            d="M4 66V12H27C37.5 12 44 17.5 44 27C44 34.2 39.8 39.4 32.5 41.3L45.5 66H32.8L21.4 43H15.5V66H4ZM15.5 33.5H25.8C30.2 33.5 32.5 31.1 32.5 27.2C32.5 23.3 30.2 21.2 25.8 21.2H15.5V33.5Z"
            fill="#FFFFFF"
          />
        </g>

        {/* M (White) */}
        <g transform="translate(334, 0)">
          <path
            d="M4 66V12H16.5L31 42L45.5 12H58V66H47V31L34.5 56H27.5L15 31V66H4Z"
            fill="#FFFFFF"
          />
        </g>

        {/* SECOND "A" (White) */}
        <g transform="translate(398, 0)">
          <path
            d="M25 12L3 66H15L19.5 54H36.5L41 66H53L31 12H25ZM23 44.5L28 29.5L33 44.5H23Z"
            fill="#FFFFFF"
          />
        </g>

        {/* N (White) */}
        <g transform="translate(456, 0)">
          <path d="M4 66V12H15L38 46.5V12H49V66H38L15 31.5V66H4Z" fill="#FFFFFF" />
        </g>
      </g>

      {/* PERSIAN WORDMARK "رنوآرمان" — METALLIC GOLD "رنو" WITH PRECISION BALL-BEARING "و" & WHITE "آرمان" */}
      <g transform="translate(0, 82)">
        {/* Metallic Gold "رنـ" cleanly seated to the right of ball-bearing "و" */}
        <text
          x="345"
          y="44"
          textAnchor="end"
          direction="rtl"
          fontFamily="Vazirmatn, sans-serif"
          fontWeight="900"
          fontSize="46"
          fill={`url(#${logoGoldId}-v)`}
        >
          رنـ
        </text>

        {/* Crisp White "آرمان" cleanly seated to the left with zero overlap */}
        <text
          x="291"
          y="44"
          textAnchor="start"
          direction="rtl"
          fontFamily="Vazirmatn, sans-serif"
          fontWeight="900"
          fontSize="46"
          fill="#FFFFFF"
        >
          آرمان
        </text>

        {/* Custom Vector Gold "و" with Precision Metallic Ball-Bearing Ring & Speed-Line Tail */}
        <g aria-hidden="true">
          {/* Gold connector & sweeping lower tail of "و" */}
          <path
            d="M351 36.2V44.4H333.8C331.4 51.4 324.4 56 312.6 56.8H298.8L302.5 50.2C312.6 49.4 320.2 46.6 322.8 41.2V36.2H351Z"
            fill={`url(#${logoGoldId})`}
          />
          {/* Subtle gold horizontal speed-lines trailing from the lower-left tail of "و" */}
          <path d="M292 48.2H305.5L303.2 50.4H294.2Z" fill="#F7C300" opacity="0.9" />
          <path d="M286.5 52.1H303.5L301.2 54.1H289Z" fill="#E5AE00" opacity="0.78" />
          <path d="M294 55.6H308L306 57.2H296Z" fill="#C98A00" opacity="0.7" />

          {/* Precision Gold Ball-Bearing Ring forming the loop of "و" */}
          <g transform="translate(321.5, 25.5)">
            {/* Dark outer halo for clean silhouette separation */}
            <circle r="15.3" fill="#0D0D0D" />
            {/* Outer metallic gold race ring */}
            <circle r="14.2" fill={`url(#${logoGoldId})`} stroke="#8F5D00" strokeWidth="0.65" />
            <circle r="13.2" fill="none" stroke="#FFF2A6" strokeWidth="0.55" opacity="0.75" />
            {/* Dark recessed ball-bearing cage track */}
            <circle r="12.1" fill="#17120A" stroke="#8F5D00" strokeWidth="0.6" />
            {/* Subtle bronze cage divider ring */}
            <circle
              r="9.85"
              fill="none"
              stroke="#A36E00"
              strokeWidth="1.2"
              strokeDasharray="1.3 3.86"
              opacity="0.85"
            />
            {/* 12 Gleaming Metallic Gold Spherical Ball Bearings */}
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const bx = Number((Math.cos(rad) * 9.85).toFixed(2));
              const by = Number((Math.sin(rad) * 9.85).toFixed(2));
              return (
                <circle
                  key={deg}
                  cx={bx}
                  cy={by}
                  r="1.65"
                  fill={`url(#${logoGoldId}-ball)`}
                  stroke="#5C3B00"
                  strokeWidth="0.35"
                />
              );
            })}
            {/* Inner metallic gold race ring */}
            <circle r="7.55" fill={`url(#${logoGoldId})`} stroke="#8F5D00" strokeWidth="0.55" />
            <circle r="6.75" fill="none" stroke="#FFF2A6" strokeWidth="0.45" opacity="0.7" />
            {/* Hollow dark center bore */}
            <circle r="5.45" fill="#0D0D0D" stroke="#6E4700" strokeWidth="0.5" />
          </g>
        </g>

        {showSubtitle && (
          <text
            x="275"
            y="78"
            textAnchor="middle"
            direction="rtl"
            fontFamily="Vazirmatn, sans-serif"
            fontWeight="700"
            fontSize="16.5"
            fill="#D4D4D8"
          >
            تخصصی‌ترین فروشگاه قطعات و لوازم یدکی{' '}
            <tspan fill="#F7C300" fontWeight="900">
              رنو
            </tspan>
          </text>
        )}
      </g>
    </svg>
  );
};

interface HeaderProps {
  lang: Language;
  currency: CurrencyCode;
  currencyRates?: CurrencyRates;
  t: UIStrings;
  onSelectLang: (lang: Language) => void;
  onSelectCurrency: (currency: CurrencyCode) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  cartCount: number;
  onOpenCart: () => void;
  currentUser: CustomerAccount | null;
  onOpenAuthOrProfile: () => void;
  onNavScroll: (sectionId: string) => void;
  onSelectCategory?: (category: PartCategoryId) => void;
}

export const Header: React.FC<HeaderProps> = ({
  lang,
  currency,
  currencyRates = DEFAULT_CURRENCY_RATES,
  t,
  onSelectLang,
  onSelectCurrency,
  searchQuery,
  onSearchChange,
  cartCount,
  onOpenCart,
  currentUser,
  onOpenAuthOrProfile,
  onNavScroll,
  onSelectCategory,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  return (
    <>
      {/* ======================================================================
          SINGLE CANONICAL STICKY STOREFRONT HEADER (Zero duplicate top bars)
          Cleanly combines Brand Lockup, Trilingual Navigation, Live OEM Search,
          Language Switcher, Customer Account, PWA Install, and Gold Cart CTA
          ====================================================================== */}
      <header
        data-testid="storefront-header"
        className="relative lg:sticky lg:top-0 z-40 w-full max-w-full bg-[#0D0D0D]/95 backdrop-blur-md text-[#FFFFFF] shadow-[0_8px_28px_rgba(0,0,0,0.85)]"
      >
        <div className="w-full max-w-[1340px] mx-auto px-3.5 sm:px-5 py-2.5 sm:py-3 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-2.5 gap-y-2.5 sm:gap-3 lg:gap-4 min-w-0">
          {/* 1. Canonical Brand Lockup (Clean breathing room on mobile & desktop) */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              if (onSelectCategory) onSelectCategory('all');
              onNavScroll('top');
            }}
            aria-label="RENOARMAN | رنوآرمان"
            className="order-1 inline-flex items-center gap-2 sm:gap-2.5 shrink-0 min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F7C300] rounded-lg group"
          >
            <RenaultDiamond3D className="w-7 h-8 sm:w-9 sm:h-11 shrink-0 drop-shadow-[0_4px_10px_rgba(247,195,0,0.28)] transition-transform duration-150 group-hover:scale-105" />
            <RenoArmanCombinedLogo
              showSubtitle={false}
              className="w-[126px] sm:w-[154px] lg:w-[168px] h-auto transition-transform duration-150 group-hover:scale-[1.01]"
            />
          </a>

          {/* 2. Primary Trilingual Navigation Bar (Single crisp strip on mobile, inline on desktop) */}
          <nav
            aria-label={
              lang === 'fa'
                ? 'منوی اصلی فروشگاه رنوآرمان'
                : lang === 'tr'
                ? 'Ana Gezinme Menüsü'
                : 'Primary Navigation'
            }
            className="order-3 lg:order-2 w-full lg:w-auto flex flex-nowrap items-center justify-between sm:justify-center lg:justify-start gap-x-3 sm:gap-x-5 overflow-x-auto no-scrollbar pt-2 lg:pt-0 border-t border-[#B8B8B8]/10 lg:border-t-0 text-[11.5px] sm:text-[13px] font-extrabold text-[#FFFFFF] min-w-0"
          >
            <button
              type="button"
              onClick={() => {
                if (onSelectCategory) onSelectCategory('all');
                onNavScroll('top');
              }}
              className="py-1 text-[#F7C300] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
            >
              {lang === 'fa' ? 'صفحه اصلی' : lang === 'tr' ? 'Ana Sayfa' : 'Home'}
            </button>
            <button
              type="button"
              onClick={() => onNavScroll('categories-dock-section')}
              className="py-1 text-[#FFFFFF] hover:text-[#F7C300] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {lang === 'fa' ? 'دسته‌بندی قطعات' : lang === 'tr' ? 'Kategoriler' : 'Categories'}
            </button>
            <button
              type="button"
              onClick={() => onNavScroll('models-filter-bar')}
              className="py-1 text-[#FFFFFF] hover:text-[#F7C300] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {lang === 'fa' ? '۱۲ مدل رنو' : t.navModels}
            </button>
            <button
              type="button"
              onClick={() => onNavScroll('catalog-section')}
              className="py-1 text-[#FFFFFF] hover:text-[#F7C300] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {lang === 'fa' ? 'محصولات' : t.navCatalog}
            </button>
            <button
              type="button"
              onClick={() => onNavScroll('site-footer')}
              className="py-1 text-[#B8B8B8] hover:text-[#F7C300] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {lang === 'fa' ? 'تماس با ما' : lang === 'tr' ? 'İletişim' : 'Contact'}
            </button>
          </nav>

          {/* 3. Live OEM & Part Search Input (+ compact mobile language switcher on <sm so Row 1 stays spacious) */}
          <div className="order-4 lg:order-3 w-full lg:w-auto lg:flex-1 lg:max-w-[260px] xl:max-w-[320px] flex items-center gap-2 min-w-0">
            <div className="relative flex items-center flex-1 min-w-0 rounded-xl bg-[#161616] overflow-hidden border border-[#B8B8B8]/25 focus-within:border-[#F7C300]">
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
                    ? 'جستجوی قطعه، کد OEM یا مدل...'
                    : t.searchPlaceholder
                }
                className="w-full min-w-0 bg-transparent px-3 py-2 text-xs text-[#FFFFFF] placeholder:text-[#B8B8B8] focus:outline-none font-medium"
              />
              <button
                type="button"
                onClick={() => onNavScroll('catalog-section')}
                aria-label={t.searchPlaceholder}
                className="px-3 py-2 bg-[#F7C300] hover:bg-[#FFE047] text-[#0D0D0D] shrink-0 flex items-center justify-center cursor-pointer transition-colors"
              >
                <Search className="w-4 h-4 text-[#0D0D0D] stroke-[2.5]" />
              </button>
            </div>

            {/* Compact Language Switcher for narrow mobile screens (<sm) */}
            <div
              role="group"
              aria-label="Language Switcher Mobile"
              className="flex sm:hidden items-center gap-0.5 bg-[#161616] border border-[#B8B8B8]/25 rounded-xl p-0.5 text-[10.5px] font-bold shrink-0"
            >
              <button
                type="button"
                onClick={() => onSelectLang('fa')}
                aria-pressed={lang === 'fa'}
                className={`px-2 py-1.5 rounded-lg cursor-pointer whitespace-nowrap ${
                  lang === 'fa'
                    ? 'bg-[#F7C300] text-[#0D0D0D] font-extrabold'
                    : 'text-[#B8B8B8] hover:text-[#FFFFFF]'
                }`}
              >
                فارسی
              </button>
              <button
                type="button"
                onClick={() => onSelectLang('tr')}
                aria-pressed={lang === 'tr'}
                className={`px-1.5 py-1.5 rounded-lg cursor-pointer font-latin whitespace-nowrap ${
                  lang === 'tr'
                    ? 'bg-[#F7C300] text-[#0D0D0D] font-extrabold'
                    : 'text-[#B8B8B8] hover:text-[#FFFFFF]'
                }`}
              >
                TR
              </button>
              <button
                type="button"
                onClick={() => onSelectLang('en')}
                aria-pressed={lang === 'en'}
                className={`px-1.5 py-1.5 rounded-lg cursor-pointer font-latin whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-[#F7C300] text-[#0D0D0D] font-extrabold'
                    : 'text-[#B8B8B8] hover:text-[#FFFFFF]'
                }`}
              >
                EN
              </button>
            </div>
          </div>

          {/* 4. Utility Actions: Currency, Language Switcher (sm+), Account, Optional PWA & Primary Gold Cart CTA */}
          <div className="order-2 lg:order-4 flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
            <label htmlFor="header-currency-select" className="sr-only">
              {lang === 'fa' ? 'انتخاب واحد پول' : lang === 'tr' ? 'Para Birimi Seçimi' : 'Select Currency'}
            </label>
            <select
              id="header-currency-select"
              data-testid="header-currency-select"
              value={currency}
              onChange={(e) => onSelectCurrency(e.target.value as CurrencyCode)}
              title={formatLiveRateSummary(currencyRates, lang)}
              aria-label={
                lang === 'fa' ? 'واحد پول نمایش قیمت' : lang === 'tr' ? 'Para Birimi' : 'Display Currency'
              }
              className="rounded-lg bg-[#161616] border border-[#F7C300]/40 px-2 py-1.5 sm:py-1 text-[11px] font-extrabold text-[#F7C300] font-latin focus:border-[#F7C300] focus:outline-none cursor-pointer shrink-0"
            >
              {CURRENCY_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code} className="bg-[#141414] text-[#FFFFFF]">
                  {opt.shortLabel[lang]}
                </option>
              ))}
            </select>

            <div
              role="group"
              aria-label="Language Switcher"
              className="hidden sm:flex items-center gap-0.5 bg-[#161616] border border-[#B8B8B8]/25 rounded-lg p-0.5 text-[11px] font-bold"
            >
              <button
                type="button"
                onClick={() => onSelectLang('fa')}
                aria-pressed={lang === 'fa'}
                className={`px-2 py-1 rounded-md cursor-pointer whitespace-nowrap ${
                  lang === 'fa'
                    ? 'bg-[#F7C300] text-[#0D0D0D] font-extrabold'
                    : 'text-[#B8B8B8] hover:text-[#FFFFFF]'
                }`}
              >
                فارسی
              </button>
              <button
                type="button"
                onClick={() => onSelectLang('tr')}
                aria-pressed={lang === 'tr'}
                className={`px-1.5 py-1 rounded-md cursor-pointer font-latin whitespace-nowrap ${
                  lang === 'tr'
                    ? 'bg-[#F7C300] text-[#0D0D0D] font-extrabold'
                    : 'text-[#B8B8B8] hover:text-[#FFFFFF]'
                }`}
              >
                TR
              </button>
              <button
                type="button"
                onClick={() => onSelectLang('en')}
                aria-pressed={lang === 'en'}
                className={`px-2 py-1 rounded-md cursor-pointer font-latin whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-[#F7C300] text-[#0D0D0D] font-extrabold'
                    : 'text-[#B8B8B8] hover:text-[#FFFFFF]'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenAuthOrProfile}
              aria-label={currentUser ? `${t.navAccount}: ${currentUser.fullName}` : t.navAccount}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 sm:py-1.5 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer min-w-0 whitespace-nowrap"
            >
              <User className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#F7C300] shrink-0" />
              <span className="hidden sm:inline truncate max-w-[105px]">
                {currentUser ? currentUser.fullName : t.navAccount}
              </span>
            </button>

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
                className="hidden xl:inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold rounded-xl btn-3d-dark whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#F7C300]" />
                <span>PWA</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`${t.cartButton} (${cartCount})`}
              className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 sm:py-1.5 text-xs font-extrabold rounded-xl btn-3d-amber whitespace-nowrap cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4 sm:w-3.5 sm:h-3.5 stroke-[2.5] shrink-0" />
              <span className="hidden sm:inline">{t.cartButton}</span>
              {cartCount > 0 && (
                <span className="font-latin tabular-nums font-extrabold px-1.5 py-0.5 rounded-md bg-[#0D0D0D] text-[#F7C300] text-[11px]">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Single Signature Luminous Metallic Gold Header Bottom Line */}
        <div
          aria-hidden="true"
          className="w-full h-[2px] bg-gradient-to-r from-[#8F6000] via-[#F7C300] to-[#8F6000] shadow-[0_0_10px_rgba(247,195,0,0.45)]"
        />
      </header>

      {/* PWA Install Guide Modal */}
      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 dvh-modal-overlay flex items-center justify-center bg-black/75"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#141414] border border-[#B8B8B8]/25 p-5 sm:p-6 text-[#FFFFFF] shadow-2xl">
            <h3 id="pwa-guide-title" className="text-base font-bold text-[#F7C300]">
              {t.installIosTitle}
            </h3>
            <div className="mt-3 space-y-2 text-sm text-[#B8B8B8]">
              <p>{t.installIosStep1}</p>
              <p>{t.installIosStep2}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-xl btn-3d-amber py-2.5 text-sm font-extrabold cursor-pointer"
            >
              {t.close}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
