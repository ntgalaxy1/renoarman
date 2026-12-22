import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Heart,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  CurrencyCode,
  CurrencyRates,
  Language,
  RenaultModelId,
  SortOption,
  SparePart,
} from '../types/store';
import { UIStrings } from '../data/translations';
import {
  CURRENCY_OPTIONS,
  formatPartPrimaryPrice,
  formatPartSecondaryReference,
} from '../utils/currencyLogic';
import { resolveUploadedPreviewImage } from '../services/apiService';

interface CatalogSectionProps {
  lang: Language;
  currency: CurrencyCode;
  currencyRates: CurrencyRates;
  onSelectCurrency: (currency: CurrencyCode) => void;
  onRefreshRates?: () => void;
  isRefreshingRates?: boolean;
  dir: 'rtl' | 'ltr';
  t: UIStrings;
  selectedModel: RenaultModelId;
  activeModelName: string;
  sortBy: SortOption;
  onChangeSort: (sort: SortOption) => void;
  onClearModel: () => void;
  onResetFilters: () => void;
  items: SparePart[];
  total: number;
  page: number;
  loadedPages: number[];
  limit: number;
  totalPages: number;
  hasMore: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  isRefreshing: boolean;
  error: string | null;
  onGoToPage: (nextPage: number) => void;
  onLoadMore: () => void;
  onRefresh: () => void;
  favorites: string[];
  recentlyAddedPartId: string | null;
  onToggleFavorite: (partId: string) => void;
  onAddToCart: (partId: string, quantity?: number) => void;
  onSelectPart: (part: SparePart) => void;
}

function getVisiblePageNumbers(currentPage: number, totalPages: number): number[] {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const start = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
  return Array.from({ length: 5 }, (_, idx) => start + idx);
}

export const CatalogSection: React.FC<CatalogSectionProps> = ({
  lang,
  currency,
  currencyRates,
  onSelectCurrency,
  onRefreshRates,
  isRefreshingRates = false,
  dir,
  t,
  selectedModel,
  activeModelName,
  sortBy,
  onChangeSort,
  onClearModel,
  onResetFilters,
  items,
  total,
  page,
  loadedPages,
  limit,
  totalPages,
  hasMore,
  isLoading,
  isLoadingMore,
  isRefreshing,
  error,
  onGoToPage,
  onLoadMore,
  onRefresh,
  favorites,
  recentlyAddedPartId,
  onToggleFavorite,
  onAddToCart,
  onSelectPart,
}) => {
  const firstPageShown = loadedPages.length > 0 ? loadedPages[0] : page;
  const rangeStart = total === 0 ? 0 : (firstPageShown - 1) * limit + 1;
  const rangeEnd = total === 0 ? 0 : Math.min(total, rangeStart + items.length - 1);
  const remainingCount = Math.max(0, total - rangeEnd);
  const pageNumbers = getVisiblePageNumbers(page, totalPages);

  const handlePageJump = (targetPage: number) => {
    onGoToPage(targetPage);
    const el = document.getElementById('catalog-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const rangeSummaryText =
    lang === 'fa'
      ? `نمایش ${rangeStart.toLocaleString('fa-IR')} تا ${rangeEnd.toLocaleString('fa-IR')} از ${total.toLocaleString('fa-IR')} قطعه`
      : lang === 'tr'
      ? `${total} parçadan ${rangeStart}–${rangeEnd} arası gösteriliyor`
      : `Showing ${rangeStart}–${rangeEnd} of ${total} parts`;

  return (
    <section
      id="catalog-section"
      data-testid="catalog-section"
      className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 py-7 sm:py-9 min-w-0"
    >
      {/* Single Clean Section Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#B8B8B8]/20 min-w-0">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2 className="text-lg sm:text-2xl font-black text-[#FFFFFF] tracking-tight">
              {selectedModel === 'all'
                ? lang === 'fa'
                  ? 'کاتالوگ قطعات پرفروش رنو'
                  : lang === 'tr'
                  ? 'Çok Satan Renault Parçaları'
                  : 'Best-Selling Renault Parts'
                : activeModelName}
            </h2>
            <span className="text-xs sm:text-sm font-bold text-[#F7C300] tabular-nums">
              · {t.resultsCount(total)}
            </span>
          </div>
          <div className="flex items-center gap-1" aria-hidden="true">
            <span className="h-1 w-16 rounded-full bg-[#F7C300]" />
            <span className="h-1 w-8 rounded-full bg-[#C98A00]" />
          </div>
        </div>

        {/* Active Filter, Sort & Manual Refresh Controls */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
          {selectedModel !== 'all' && (
            <button
              type="button"
              onClick={onClearModel}
              className="px-3 py-1.5 rounded-lg btn-3d-amber text-xs font-extrabold cursor-pointer whitespace-nowrap"
            >
              {lang === 'fa'
                ? 'نمایش همه ۱۲ مدل رنو'
                : lang === 'tr'
                ? 'Tüm 12 Modeli Göster'
                : 'Show All 12 Models'}
            </button>
          )}

          <div className="flex items-center gap-1.5 min-w-0">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#F7C300] shrink-0" />
            <label htmlFor="catalog-sort-select" className="sr-only">
              {t.sortLabel}
            </label>
            <select
              id="catalog-sort-select"
              value={sortBy}
              onChange={(e) => onChangeSort(e.target.value as SortOption)}
              className="rounded-lg border border-[#B8B8B8]/25 bg-[#161616] px-2.5 py-1.5 text-xs font-bold text-[#FFFFFF] focus:border-[#F7C300] focus:outline-none max-w-full"
            >
              <option value="featured">{t.sortFeatured}</option>
              <option value="price-asc">{t.sortPriceAsc}</option>
              <option value="price-desc">{t.sortPriceDesc}</option>
              <option value="stock">{t.sortStock}</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing || isLoading}
            aria-label={
              lang === 'fa'
                ? 'بروزرسانی لیست قطعات'
                : lang === 'tr'
                ? 'Parça listesini yenile'
                : 'Refresh spare parts catalog'
            }
            title={
              lang === 'fa'
                ? 'بروزرسانی لیست قطعات'
                : lang === 'tr'
                ? 'Listeyi yenile'
                : 'Refresh catalog'
            }
            className="p-2 rounded-lg btn-3d-dark text-[#B8B8B8] hover:text-[#F7C300] disabled:opacity-50 cursor-pointer shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#F7C300]' : ''}`}
            />
          </button>

          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#B8B8B8] hover:text-[#F7C300] cursor-pointer whitespace-nowrap"
          >
            <span>
              {lang === 'fa'
                ? 'مشاهده همه محصولات'
                : lang === 'tr'
                ? 'Tüm Ürünleri Gör'
                : 'View All Products'}
            </span>
            {dir === 'rtl' ? (
              <ArrowLeft className="w-4 h-4 text-[#F7C300] shrink-0" />
            ) : (
              <ArrowRight className="w-4 h-4 text-[#F7C300] shrink-0" />
            )}
          </button>
        </div>
      </div>

      {/* Transparent Tri-Currency Switcher & Live Official Exchange Rate Bar */}
      <div
        data-testid="pricing-transparency-bar"
        className="mt-4 rounded-xl bg-[#141414] border border-[#B8B8B8]/20 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs min-w-0"
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-extrabold text-[#FFFFFF] whitespace-nowrap">
            {lang === 'fa' ? 'واحد نمایش قیمت:' : lang === 'tr' ? 'Para Birimi:' : 'Currency:'}
          </span>
          <div
            role="group"
            aria-label={
              lang === 'fa' ? 'تغییر واحد پول فروشگاه' : lang === 'tr' ? 'Para Birimi Seçici' : 'Currency Switcher'
            }
            className="inline-flex flex-wrap items-center gap-1 bg-[#0D0D0D] border border-[#B8B8B8]/20 rounded-lg p-0.5"
          >
            {CURRENCY_OPTIONS.map((opt) => {
              const active = currency === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  data-currency={opt.code}
                  aria-pressed={active}
                  onClick={() => onSelectCurrency(opt.code)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold font-latin transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#F7C300] text-[#0D0D0D]'
                      : 'text-[#B8B8B8] hover:text-[#FFFFFF]'
                  }`}
                >
                  {opt.shortLabel[lang]}
                </button>
              );
            })}
          </div>
        </div>

        <div
          dir="ltr"
          data-testid="live-rate-readout"
          className="text-[11px] font-latin tabular-nums text-[#B8B8B8] flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0"
        >
          <span className="text-[#F7C300] font-bold">1 USD</span>
          <span>=</span>
          <span className="text-[#FFFFFF] font-semibold">
            {Math.round(currencyRates.usdToIrt).toLocaleString('en-US')} IRT
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-[#F7C300] font-bold">1 TRY</span>
          <span>=</span>
          <span className="text-[#FFFFFF] font-semibold">
            {Math.round(currencyRates.tryToIrt).toLocaleString('en-US')} IRT
          </span>
          <span aria-hidden="true">·</span>
          <span>
            1 USD ={' '}
            {currencyRates.usdToTry.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}{' '}
            TRY
          </span>
          {onRefreshRates && (
            <button
              type="button"
              data-testid="refresh-live-rates-btn"
              onClick={onRefreshRates}
              disabled={isRefreshingRates}
              title={
                lang === 'fa'
                  ? 'بروزرسانی لحظه‌ای نرخ ارز (بدون بارگذاری مجدد کاتالوگ)'
                  : lang === 'tr'
                  ? 'Canlı döviz kurunu yenile'
                  : 'Refresh live exchange rate'
              }
              aria-label={
                lang === 'fa'
                  ? 'بروزرسانی نرخ ارز'
                  : lang === 'tr'
                  ? 'Kuru yenile'
                  : 'Refresh rate'
              }
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0D0D0D] border border-[#F7C300]/35 text-[10px] font-bold text-[#F7C300] hover:bg-[#F7C300] hover:text-[#0D0D0D] transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3 h-3 ${isRefreshingRates ? 'animate-spin' : ''}`} />
              <span>{lang === 'fa' ? 'بروزرسانی نرخ' : lang === 'tr' ? 'Kuru Yenile' : 'Refresh rate'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Subtle Non-Blocking Error Recovery Banner */}
      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl bg-red-950/50 border border-red-500/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-red-100"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-1 rounded-lg bg-[#F7C300] text-[#0D0D0D] font-extrabold cursor-pointer"
          >
            {lang === 'fa' ? 'تلاش مجدد' : lang === 'tr' ? 'Tekrar Dene' : 'Retry'}
          </button>
        </div>
      )}

      {/* Initial Cold-Load Skeleton Grid */}
      {isLoading && items.length === 0 ? (
        <div
          aria-busy="true"
          className="mt-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5 sm:gap-4 min-w-0"
        >
          {Array.from({ length: limit }, (_, idx) => (
            <div
              key={`skeleton-${idx}`}
              className="w-full max-w-full min-w-0 rounded-2xl card-3d p-3 sm:p-3.5 space-y-3 animate-pulse"
            >
              <div className="flex items-center justify-between">
                <div className="h-3 w-20 rounded bg-white/10" />
                <div className="h-4 w-4 rounded-full bg-white/10" />
              </div>
              <div className="w-full h-32 sm:h-36 rounded-xl bg-white/10" />
              <div className="space-y-2">
                <div className="h-3.5 w-4/5 mx-auto rounded bg-white/10" />
                <div className="h-3.5 w-1/2 mx-auto rounded bg-[#F7C300]/20" />
              </div>
              <div className="h-8 w-full rounded-xl bg-white/10" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-6 rounded-2xl card-3d p-8 sm:p-12 text-center space-y-3">
          <h3 className="text-base font-bold text-[#FFFFFF]">{t.noResultsTitle}</h3>
          <p className="text-xs text-[#B8B8B8] max-w-md mx-auto">{t.noResultsDesc}</p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t.resetFilters}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Deduplicated Product Cards Grid */}
          <div
            data-testid="catalog-grid"
            className={`mt-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5 sm:gap-4 min-w-0 transition-opacity duration-150 ${
              isLoading || isRefreshing ? 'opacity-65' : 'opacity-100'
            }`}
          >
            {items.map((part) => {
              const isAdded = recentlyAddedPartId === part.id;
              const isFav = favorites.includes(part.id);

              return (
                <article
                  key={part.id}
                  data-part-id={part.id}
                  className="group relative w-full max-w-full min-w-0 rounded-2xl card-3d p-3 sm:p-3.5 flex flex-col justify-between"
                >
                  {/* Top Row: OEM Code in Montserrat + Single Wishlist Heart Button */}
                  <div className="flex items-center justify-between gap-1 mb-1.5 min-w-0">
                    <span
                      dir="ltr"
                      className="text-[11px] font-latin font-bold text-[#B8B8B8] truncate"
                    >
                      {part.oemCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(part.id)}
                      aria-pressed={isFav}
                      aria-label={`${
                        lang === 'fa'
                          ? 'افزودن به علاقه‌مندی‌ها'
                          : lang === 'tr'
                          ? 'Favorilere ekle'
                          : 'Toggle favorite'
                      } - ${part.name[lang]}`}
                      className="p-1 rounded-full text-[#B8B8B8] hover:text-[#F7C300] transition-colors cursor-pointer shrink-0"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          isFav ? 'fill-[#F7C300] text-[#F7C300]' : 'text-[#B8B8B8]'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Studio Product Image Pedestal (Aspect-locked WebP lazy loading) */}
                  <button
                    type="button"
                    onClick={() => onSelectPart(part)}
                    aria-label={`${t.viewDetails} - ${part.name[lang]}`}
                    className="cursor-pointer w-full aspect-square max-h-36 rounded-xl bg-gradient-to-b from-[#FFFFFF] to-[#EAEAEA] flex items-center justify-center p-2 overflow-hidden"
                  >
                    <img
                      src={resolveUploadedPreviewImage(part.imageUrl) || part.imageUrl}
                      alt={part.name[lang]}
                      width={420}
                      height={420}
                      loading="lazy"
                      decoding="async"
                      className="max-h-full max-w-full w-auto h-auto object-contain mix-blend-multiply transition-transform duration-200 group-hover:scale-105"
                    />
                  </button>

                  {/* Centered Product Title (#FFFFFF), Tri-Currency Price (#F7C300) & Stock Status */}
                  <div className="mt-3 text-center space-y-1 min-w-0">
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#FFFFFF] leading-snug line-clamp-2 min-h-[2.4em]">
                      <button
                        type="button"
                        onClick={() => onSelectPart(part)}
                        className="hover:text-[#F7C300] transition-colors cursor-pointer"
                      >
                        {part.name[lang]}
                      </button>
                    </h3>

                    <div className="text-xs sm:text-[13px] font-black text-[#F7C300] font-latin tabular-nums">
                      {formatPartPrimaryPrice(part, currency, lang, currencyRates)}
                    </div>

                    {!part.callForPrice && (
                      <div
                        dir="ltr"
                        className="text-[10px] font-latin tabular-nums text-[#B8B8B8] truncate"
                      >
                        {formatPartSecondaryReference(part, currency, lang, currencyRates)}
                      </div>
                    )}

                    <div
                      className={`text-[10.5px] font-semibold ${
                        part.stockCount > 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {part.stockCount > 0
                        ? t.inStockText(part.stockCount)
                        : lang === 'fa'
                        ? 'ناموجود در انبار'
                        : lang === 'tr'
                        ? 'Stokta Yok'
                        : 'Out of Stock'}
                    </div>
                  </div>

                  {/* Bottom Action Row: Gold Add-to-Cart Button + Distinct View Details Button */}
                  <div className="mt-3 pt-2 flex items-center gap-1.5 min-w-0">
                    {part.callForPrice || part.stockCount <= 0 ? (
                      <button
                        type="button"
                        onClick={() => onSelectPart(part)}
                        className="flex-1 py-2 px-2.5 rounded-xl text-xs font-extrabold text-center cursor-pointer truncate min-w-0 btn-3d-dark text-[#F7C300]"
                      >
                        {part.callForPrice
                          ? lang === 'fa'
                            ? 'استعلام قیمت'
                            : lang === 'tr'
                            ? 'Fiyat Sorunuz'
                            : 'Request Quote'
                          : lang === 'fa'
                          ? 'ناموجود'
                          : lang === 'tr'
                          ? 'Tükendi'
                          : 'Out of Stock'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAddToCart(part.id, 1)}
                        aria-label={`${t.addToCart} - ${part.name[lang]}`}
                        className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-extrabold text-center cursor-pointer truncate min-w-0 ${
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
                    )}

                    <button
                      type="button"
                      onClick={() => onSelectPart(part)}
                      title={t.viewDetails}
                      aria-label={`${t.viewDetails} - ${part.name[lang]}`}
                      className="p-2 rounded-xl btn-3d-light shrink-0 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Progressive Load More & Compact Pagination Controls */}
          <div className="mt-6 pt-4 border-t border-[#B8B8B8]/15 flex flex-col sm:flex-row items-center justify-between gap-3.5 min-w-0">
            <p className="text-xs font-bold text-[#B8B8B8] text-center sm:text-start">
              {rangeSummaryText}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2.5 min-w-0 max-w-full">
              {hasMore && (
                <button
                  type="button"
                  onClick={onLoadMore}
                  disabled={isLoadingMore || isLoading}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {isLoadingMore ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {lang === 'fa'
                      ? `بارگذاری بیشتر (${remainingCount.toLocaleString('fa-IR')} قطعه باقی‌مانده)`
                      : lang === 'tr'
                      ? `Daha Fazla Yükle (${remainingCount} kalan)`
                      : `Load More (${remainingCount} more)`}
                  </span>
                </button>
              )}

              {totalPages > 1 && (
                <nav
                  aria-label={
                    lang === 'fa'
                      ? 'صفحه‌بندی کاتالوگ'
                      : lang === 'tr'
                      ? 'Katalog Sayfalama'
                      : 'Catalog Pagination'
                  }
                  className="inline-flex flex-wrap items-center justify-center gap-1.5 min-w-0"
                >
                  <button
                    type="button"
                    onClick={() => handlePageJump(page - 1)}
                    disabled={page <= 1 || isLoading}
                    aria-label={
                      lang === 'fa' ? 'صفحه قبلی' : lang === 'tr' ? 'Önceki Sayfa' : 'Previous Page'
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg btn-3d-dark text-xs font-bold text-[#FFFFFF] disabled:opacity-40 cursor-pointer"
                  >
                    {dir === 'rtl' ? (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="hidden xs:inline sm:inline">
                      {lang === 'fa' ? 'قبلی' : lang === 'tr' ? 'Önceki' : 'Prev'}
                    </span>
                  </button>

                  {pageNumbers.map((pageNum) => {
                    const isCurrent = pageNum === page;
                    const isLoaded = loadedPages.includes(pageNum);
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => handlePageJump(pageNum)}
                        aria-current={isCurrent ? 'page' : undefined}
                        aria-label={
                          lang === 'fa'
                            ? `صفحه ${pageNum}`
                            : lang === 'tr'
                            ? `Sayfa ${pageNum}`
                            : `Page ${pageNum}`
                        }
                        className={`min-w-[34px] px-2.5 py-1.5 rounded-lg text-xs font-latin font-extrabold cursor-pointer transition-colors ${
                          isCurrent
                            ? 'btn-3d-amber'
                            : isLoaded
                            ? 'bg-[#F7C300]/15 border border-[#F7C300]/50 text-[#F7C300]'
                            : 'btn-3d-dark text-[#B8B8B8] hover:text-[#FFFFFF]'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => handlePageJump(page + 1)}
                    disabled={page >= totalPages || isLoading}
                    aria-label={
                      lang === 'fa' ? 'صفحه بعدی' : lang === 'tr' ? 'Sonraki Sayfa' : 'Next Page'
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg btn-3d-dark text-xs font-bold text-[#FFFFFF] disabled:opacity-40 cursor-pointer"
                  >
                    <span className="hidden xs:inline sm:inline">
                      {lang === 'fa' ? 'بعدی' : lang === 'tr' ? 'Sonraki' : 'Next'}
                    </span>
                    {dir === 'rtl' ? (
                      <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                </nav>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
};
