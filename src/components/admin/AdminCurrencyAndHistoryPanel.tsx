import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
  History,
  RefreshCw,
  Save,
  Search,
} from 'lucide-react';
import {
  AdminPagination,
  CurrencyRates,
  Language,
  LocalizedText,
  PartPriceHistoryRecord,
  RateMode,
} from '../../types/store';
import { formatCurrencyAmount, resolvePartPrices } from '../../utils/currencyLogic';

interface AdminCurrencyAndHistoryPanelProps {
  lang: Language;
  currencyRates: CurrencyRates;
  priceHistory: PartPriceHistoryRecord[];
  priceHistoryPagination: AdminPagination;
  priceHistorySearch: string;
  isLoading: boolean;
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
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminCurrencyAndHistoryPanel: React.FC<AdminCurrencyAndHistoryPanelProps> = ({
  lang,
  currencyRates,
  priceHistory,
  priceHistoryPagination,
  priceHistorySearch,
  isLoading,
  onSaveCurrencyRates,
  onRefreshLiveRates,
  onSearchPriceHistory,
  onPagePriceHistory,
  onRefreshPriceHistory,
  onToast,
  onError,
}) => {
  const [baseCurrencyDraft, setBaseCurrencyDraft] = useState<'IRT' | 'USD'>(
    currencyRates.baseCurrency === 'USD' ? 'USD' : 'IRT'
  );
  const [rateModeDraft, setRateModeDraft] = useState<RateMode>(
    currencyRates.rateMode === 'manual' ? 'manual' : 'live'
  );
  const [usdToIrtDraft, setUsdToIrtDraft] = useState(String(currencyRates.usdToIrt));
  const [usdToTryDraft, setUsdToTryDraft] = useState(String(currencyRates.usdToTry));
  const [marginDraft, setMarginDraft] = useState(String(currencyRates.marginPercent ?? 0));
  const [cacheTtlDraft, setCacheTtlDraft] = useState(String(currencyRates.cacheTtlSeconds ?? 60));
  const [noteFa, setNoteFa] = useState(currencyRates.pricingNote.fa);
  const [noteTr, setNoteTr] = useState(currencyRates.pricingNote.tr);
  const [noteEn, setNoteEn] = useState(currencyRates.pricingNote.en);
  const [savingRates, setSavingRates] = useState(false);
  const [refreshingLive, setRefreshingLive] = useState(false);

  useEffect(() => {
    setBaseCurrencyDraft(currencyRates.baseCurrency === 'USD' ? 'USD' : 'IRT');
    setRateModeDraft(currencyRates.rateMode === 'manual' ? 'manual' : 'live');
    setUsdToIrtDraft(String(currencyRates.usdToIrt));
    setUsdToTryDraft(String(currencyRates.usdToTry));
    setMarginDraft(String(currencyRates.marginPercent ?? 0));
    setCacheTtlDraft(String(currencyRates.cacheTtlSeconds ?? 60));
    setNoteFa(currencyRates.pricingNote.fa);
    setNoteTr(currencyRates.pricingNote.tr);
    setNoteEn(currencyRates.pricingNote.en);
  }, [currencyRates]);

  const parsedIrt = Math.max(1000, Math.round(Number(usdToIrtDraft) || 298000));
  const computedIrr = parsedIrt * 10;
  const parsedTry = Math.max(0.01, Number(usdToTryDraft) || 38);
  const derivedTryToIrt = Number((parsedIrt / parsedTry).toFixed(2));
  const parsedMargin = Math.max(-50, Math.min(100, Number(marginDraft) || 0));
  const parsedTtl = Math.max(30, Math.min(300, Math.round(Number(cacheTtlDraft) || 60)));

  const previewRates: CurrencyRates = {
    ...currencyRates,
    baseCurrency: baseCurrencyDraft,
    rateMode: rateModeDraft,
    usdToIrt: parsedIrt,
    usdToIrr: computedIrr,
    usdToTry: parsedTry,
    tryToIrt: derivedTryToIrt,
    tryToIrr: Math.round(derivedTryToIrt * 10),
    marginPercent: parsedMargin,
    cacheTtlSeconds: parsedTtl,
  };

  // Sample part preview at 1,170,000 IRT (or $100 in USD base mode)
  const sampleIrt = 1170000;
  const sampleConverted = resolvePartPrices(
    { priceUsd: 100, priceToman: sampleIrt },
    previewRates
  );

  const handleSubmitRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRates(true);
    try {
      const res = await onSaveCurrencyRates({
        baseCurrency: baseCurrencyDraft,
        rateMode: rateModeDraft,
        usdToIrt: Number(usdToIrtDraft),
        usdToTry: Number(usdToTryDraft),
        marginPercent: parsedMargin,
        cacheTtlSeconds: parsedTtl,
        pricingNote: {
          fa: noteFa.trim(),
          tr: noteTr.trim(),
          en: noteEn.trim(),
        },
      });
      if (!res.ok) {
        onError(res.error || 'Failed to save exchange rates.');
      } else {
        onToast(
          res.message ||
            (lang === 'fa'
              ? 'نرخ‌های لحظه‌ای تبدیل ارز در دیتابیس ذخیره شد.'
              : lang === 'tr'
              ? 'Canlı döviz kurları veritabanına kaydedildi.'
              : 'Live exchange rates saved to MySQL.')
        );
      }
    } finally {
      setSavingRates(false);
    }
  };

  const handleForceFetchLive = async () => {
    if (!onRefreshLiveRates) return;
    setRefreshingLive(true);
    try {
      const res = await onRefreshLiveRates();
      if (!res.ok) {
        onError(res.error || 'Failed to fetch live exchange rates.');
      } else {
        onToast(
          res.message ||
            (lang === 'fa'
              ? 'نرخ لحظه‌ای دلار و لیر با موفقیت به‌روزرسانی شد.'
              : lang === 'tr'
              ? 'Canlı USD ve TRY kurları yenilendi.'
              : 'Live USD and TRY exchange rates refreshed.')
        );
      }
    } finally {
      setRefreshingLive(false);
    }
  };

  return (
    <div className="space-y-4 min-w-0">
      {/* Live Tri-Currency Exchange Rates Engine Card */}
      <form
        onSubmit={handleSubmitRates}
        data-testid="admin-currency-rates-card"
        className="rounded-2xl bg-[#111622] border border-[#F7C300]/35 p-4 sm:p-5 space-y-4 min-w-0"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="space-y-1 min-w-0">
            <h2 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-[#F7C300] shrink-0" />
              <span>
                {lang === 'fa'
                  ? 'موتور نرخ لحظه‌ای ارز سه‌گانه (تومان/ریال، دلار، لیر)'
                  : lang === 'tr'
                  ? 'Canlı Üçlü Döviz Kuru Motoru (IRT/IRR, USD, TRY)'
                  : 'Live Tri-Currency Exchange Rate Engine (IRT/IRR, USD, TRY)'}
              </span>
            </h2>
            <p className="text-[11px] text-slate-400">
              {lang === 'fa'
                ? 'قیمت‌های دلار ($) و لیر ترکیه (₺) در کل فروشگاه، سبد خرید و فاکتورها به‌صورت لحظه‌ای بر اساس این نرخ محاسبه می‌شوند.'
                : lang === 'tr'
                ? 'Mağaza, sepet ve faturalardaki USD ($) ve TRY (₺) fiyatları bu canlı kurlara göre anlık yeniden hesaplanır.'
                : 'USD ($) and Turkish Lira (₺) prices across the storefront, cart, checkout, and invoices recalculate in real time from these rates.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              dir="ltr"
              className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-slate-200 font-bold">
                {currencyRates.source || 'mysql_saved'}
              </span>
              <Clock className="w-3.5 h-3.5 text-[#F7C300] ms-1" />
              <span>
                {currencyRates.fetchedAt || currencyRates.updatedAt
                  ? new Date(
                      currencyRates.fetchedAt || currencyRates.updatedAt || ''
                    ).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-GB')
                  : '—'}
              </span>
            </div>

            {onRefreshLiveRates && (
              <button
                type="button"
                data-testid="admin-refresh-live-rates-btn"
                onClick={handleForceFetchLive}
                disabled={refreshingLive}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg btn-3d-dark text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#F7C300] ${refreshingLive ? 'animate-spin' : ''}`}
                />
                <span>
                  {refreshingLive
                    ? lang === 'fa'
                      ? 'در حال استعلام...'
                      : 'Fetching...'
                    : lang === 'fa'
                    ? 'استعلام نرخ لحظه‌ای'
                    : lang === 'tr'
                    ? 'Canlı Kur Çek'
                    : 'Fetch Live Rates'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Mode, Base Currency, Margin & Cache TTL Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-[#090C12] border border-slate-800 p-3 space-y-1.5">
            <label htmlFor="admin-base-currency" className="block font-bold text-slate-200">
              {lang === 'fa' ? 'ارز پایه قیمت‌گذاری' : 'Base Pricing Currency'}
            </label>
            <select
              id="admin-base-currency"
              data-testid="admin-base-currency-select"
              value={baseCurrencyDraft}
              onChange={(e) => setBaseCurrencyDraft(e.target.value === 'USD' ? 'USD' : 'IRT')}
              className="w-full rounded-lg bg-[#111622] border border-slate-700 px-3 py-2 text-white font-bold focus:border-[#F7C300] focus:outline-none"
            >
              <option value="IRT">
                {lang === 'fa'
                  ? 'تومان (IRT) → محاسبه لحظه‌ای USD و TRY'
                  : 'Toman (IRT) → Dynamic USD & TRY'}
              </option>
              <option value="USD">
                {lang === 'fa'
                  ? 'دلار (USD) → محاسبه لحظه‌ای IRT و TRY'
                  : 'US Dollar (USD) → Dynamic IRT & TRY'}
              </option>
            </select>
          </div>

          <div className="rounded-xl bg-[#090C12] border border-slate-800 p-3 space-y-1.5">
            <label htmlFor="admin-rate-mode" className="block font-bold text-slate-200">
              {lang === 'fa' ? 'حالت نرخ‌گذاری' : 'Rate Sync Mode'}
            </label>
            <select
              id="admin-rate-mode"
              data-testid="admin-rate-mode-select"
              value={rateModeDraft}
              onChange={(e) => setRateModeDraft(e.target.value === 'manual' ? 'manual' : 'live')}
              className="w-full rounded-lg bg-[#111622] border border-slate-700 px-3 py-2 text-white font-bold focus:border-[#F7C300] focus:outline-none"
            >
              <option value="live">
                {lang === 'fa' ? 'خودکار / لحظه‌ای (Live FX + Cache)' : 'Live FX Sync + Cache'}
              </option>
              <option value="manual">
                {lang === 'fa' ? 'نرخ ثابت دستی مدیر (Manual Override)' : 'Manual Admin Override'}
              </option>
            </select>
          </div>

          <div className="rounded-xl bg-[#090C12] border border-slate-800 p-3 space-y-1.5">
            <label htmlFor="admin-rate-margin" className="block font-bold text-slate-200">
              {lang === 'fa' ? 'حاشیه/کارمزد تبدیل (%)' : 'FX Spread / Margin (%)'}
            </label>
            <input
              id="admin-rate-margin"
              data-testid="admin-rate-margin-input"
              type="number"
              min={-50}
              max={100}
              step="any"
              dir="ltr"
              value={marginDraft}
              onChange={(e) => setMarginDraft(e.target.value)}
              className="w-full rounded-lg bg-[#111622] border border-slate-700 px-3 py-2 font-mono tabular-nums text-white focus:border-[#F7C300] focus:outline-none"
            />
          </div>

          <div className="rounded-xl bg-[#090C12] border border-slate-800 p-3 space-y-1.5">
            <label htmlFor="admin-rate-ttl" className="block font-bold text-slate-200">
              {lang === 'fa' ? 'کش نرخ لحظه‌ای (۶۰ تا ۱۲۰ ثانیه)' : 'Live Cache TTL (60–120s)'}
            </label>
            <input
              id="admin-rate-ttl"
              data-testid="admin-rate-ttl-input"
              type="number"
              min={60}
              max={120}
              step={1}
              dir="ltr"
              value={cacheTtlDraft}
              onChange={(e) => setCacheTtlDraft(e.target.value)}
              className="w-full rounded-lg bg-[#111622] border border-slate-700 px-3 py-2 font-mono tabular-nums text-white focus:border-[#F7C300] focus:outline-none"
            />
          </div>
        </div>

        {/* Core Exchange Rates & Live Sample Recalculation Preview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-[#090C12] border border-slate-800 p-3 space-y-1.5">
            <label htmlFor="admin-rate-irt" className="block font-bold text-slate-200">
              {lang === 'fa' ? 'نرخ ۱ دلار به تومان (IRT) *' : '1 USD → Iranian Toman (IRT) *'}
            </label>
            <input
              id="admin-rate-irt"
              data-testid="admin-rate-irt-input"
              type="number"
              min={1000}
              step={1}
              dir="ltr"
              required
              value={usdToIrtDraft}
              onChange={(e) => setUsdToIrtDraft(e.target.value)}
              className="w-full rounded-lg bg-[#111622] border border-slate-700 px-3 py-2 font-mono tabular-nums text-white focus:border-[#F7C300] focus:outline-none"
            />
            <div className="text-[11px] text-slate-400 font-mono tabular-nums" dir="ltr">
              Auto IRR (×10):{' '}
              <span className="text-[#F7C300] font-bold">
                {computedIrr.toLocaleString('en-US')} IRR
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-[#090C12] border border-slate-800 p-3 space-y-1.5">
            <label htmlFor="admin-rate-try" className="block font-bold text-slate-200">
              {lang === 'fa' ? 'نرخ ۱ دلار به لیر ترکیه (TRY) *' : '1 USD → Turkish Lira (TRY) *'}
            </label>
            <input
              id="admin-rate-try"
              data-testid="admin-rate-try-input"
              type="number"
              min={1}
              step="any"
              dir="ltr"
              required
              value={usdToTryDraft}
              onChange={(e) => setUsdToTryDraft(e.target.value)}
              className="w-full rounded-lg bg-[#111622] border border-slate-700 px-3 py-2 font-mono tabular-nums text-white focus:border-[#F7C300] focus:outline-none"
            />
            <div className="text-[11px] text-slate-400 font-mono tabular-nums" dir="ltr">
              1 TRY ={' '}
              <span className="text-sky-300 font-bold">
                {Math.round(derivedTryToIrt).toLocaleString('en-US')} IRT
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-[#090C12] border border-slate-800 p-3 flex flex-col justify-between gap-2">
            <div className="space-y-1" data-testid="admin-live-recalc-preview">
              <div className="text-[11px] font-bold text-slate-400">
                {lang === 'fa'
                  ? 'پیش‌نمایش لحظه‌ای (قطعه ۱,۱۷۰,۰۰۰ تومانی):'
                  : 'Real-Time Sample (1,170,000 IRT Part):'}
              </div>
              <div dir="ltr" className="font-mono text-xs text-white font-bold tabular-nums">
                1 USD = {parsedIrt.toLocaleString('en-US')} IRT · 1 TRY ={' '}
                {Math.round(derivedTryToIrt).toLocaleString('en-US')} IRT
              </div>
              <div dir="ltr" className="font-mono text-xs tabular-nums flex flex-wrap gap-2">
                <span className="text-emerald-300 font-bold">
                  ${sampleConverted.usd.toFixed(2)} USD
                </span>
                <span className="text-slate-600">|</span>
                <span className="text-sky-300 font-bold">
                  ₺{sampleConverted.tryAmount.toFixed(2)} TRY
                </span>
              </div>
            </div>
            <button
              type="submit"
              data-testid="admin-save-currency-rates-btn"
              disabled={savingRates}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {savingRates
                  ? lang === 'fa'
                    ? 'در حال ذخیره...'
                    : 'Saving...'
                  : lang === 'fa'
                  ? 'ذخیره و اعمال آنی نرخ‌ها'
                  : lang === 'tr'
                  ? 'Kurları Kaydet ve Uygula'
                  : 'Save & Apply Live Rates'}
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-400 mb-1">
              {lang === 'fa' ? 'یادداشت شفافیت قیمت (فارسی)' : 'Pricing Transparency Note (FA)'}
            </label>
            <input
              type="text"
              value={noteFa}
              onChange={(e) => setNoteFa(e.target.value)}
              className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-3 py-1.5 text-white focus:border-[#F7C300] focus:outline-none"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-400 mb-1">
              Pricing Transparency Note (TR)
            </label>
            <input
              type="text"
              dir="ltr"
              value={noteTr}
              onChange={(e) => setNoteTr(e.target.value)}
              className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-3 py-1.5 text-white focus:border-[#F7C300] focus:outline-none"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-400 mb-1">
              Pricing Transparency Note (EN)
            </label>
            <input
              type="text"
              dir="ltr"
              value={noteEn}
              onChange={(e) => setNoteEn(e.target.value)}
              className="w-full rounded-lg bg-[#090C12] border border-slate-700 px-3 py-1.5 text-white focus:border-[#F7C300] focus:outline-none"
            />
          </div>
        </div>
      </form>

      {/* Part Price History Audit Log (part_price_history) */}
      <div
        data-testid="admin-price-history-panel"
        className="rounded-2xl bg-[#111622] border border-slate-800 p-4 sm:p-5 space-y-3 min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <History className="w-4 h-4 text-[#F7C300] shrink-0" />
            <h3 className="text-sm font-black text-white">
              {lang === 'fa'
                ? `تاریخچه تغییرات قیمت قطعات (${priceHistoryPagination.totalItems})`
                : lang === 'tr'
                ? `Parça Fiyat Değişiklik Geçmişi (${priceHistoryPagination.totalItems})`
                : `Part Price Change History (${priceHistoryPagination.totalItems})`}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none" />
              <input
                type="search"
                value={priceHistorySearch}
                onChange={(e) => onSearchPriceHistory(e.target.value)}
                placeholder={
                  lang === 'fa' ? 'جستجو در تاریخچه قیمت...' : 'Search OEM, reason, admin...'
                }
                className="w-full rounded-lg bg-[#090C12] border border-slate-700 ps-8 pe-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-[#F7C300] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={onRefreshPriceHistory}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg btn-3d-dark text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#F7C300] ${isLoading ? 'animate-spin' : ''}`}
              />
              <span>{lang === 'fa' ? 'بروزرسانی' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {priceHistory.length === 0 ? (
          <div className="rounded-xl bg-[#090C12] border border-slate-800 p-6 text-center text-xs text-slate-400">
            {lang === 'fa'
              ? 'هنوز هیچ تغییر قیمتی ثبت نشده است. با اولین ویرایش قیمت یا قیمت‌گذاری گروهی، سابقه دقیق اینجا ثبت می‌شود.'
              : lang === 'tr'
              ? 'Henüz fiyat değişikliği kaydedilmedi. İlk fiyat düzenlemesi veya toplu güncelleme burada listelenir.'
              : 'No price changes logged yet. Every inline edit, modal update, or bulk pricing rule is automatically recorded here.'}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#090C12] text-slate-400 border-b border-slate-800">
                  <th className="py-2.5 px-3 text-start font-bold">
                    {lang === 'fa' ? 'قطعه / OEM' : 'Part / OEM'}
                  </th>
                  <th className="py-2.5 px-3 text-start font-bold">USD ($)</th>
                  <th className="py-2.5 px-3 text-start font-bold">IRT / IRR</th>
                  <th className="py-2.5 px-3 text-start font-bold">TRY (₺)</th>
                  <th className="py-2.5 px-3 text-start font-bold">
                    {lang === 'fa' ? 'علت تغییر / مدیر' : 'Reason / Admin'}
                  </th>
                  <th className="py-2.5 px-3 text-end font-bold">
                    {lang === 'fa' ? 'زمان' : 'Timestamp'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {priceHistory.map((row) => (
                  <tr key={row.id} className="border-t border-slate-800/80 hover:bg-[#0B0F17]">
                    <td className="py-2.5 px-3">
                      <div dir="ltr" className="font-mono font-bold text-[#F7C300]">
                        {row.oemCode}
                      </div>
                      <div className="text-[11px] text-slate-300 truncate max-w-[200px]">
                        {row.partName?.[lang] || row.partName?.en || `#${row.partId}`}
                      </div>
                    </td>
                    <td dir="ltr" className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                      <span className="text-slate-500">
                        {row.oldPriceUsd !== null ? `$${row.oldPriceUsd.toFixed(2)}` : '—'}
                      </span>{' '}
                      →{' '}
                      <span className="text-emerald-300 font-bold">
                        {row.newPriceUsd !== null ? `$${row.newPriceUsd.toFixed(2)}` : '—'}
                      </span>
                    </td>
                    <td dir="ltr" className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          dir={lang === 'fa' ? 'rtl' : 'ltr'}
                          className="inline-block text-slate-500"
                        >
                          {row.oldPriceToman !== null
                            ? formatCurrencyAmount(row.oldPriceToman, 'IRT', lang)
                            : '—'}
                        </span>
                        <span aria-hidden="true">→</span>
                        <span
                          dir={lang === 'fa' ? 'rtl' : 'ltr'}
                          className="inline-block text-[#F7C300] font-bold"
                        >
                          {row.newPriceToman !== null
                            ? formatCurrencyAmount(row.newPriceToman, 'IRT', lang)
                            : '—'}
                        </span>
                      </div>
                      {row.newPriceToman !== null && (
                        <div
                          dir={lang === 'fa' ? 'rtl' : 'ltr'}
                          className="text-[10px] text-slate-500"
                        >
                          {formatCurrencyAmount(row.newPriceToman * 10, 'IRR', lang)}
                        </div>
                      )}
                    </td>
                    <td dir="ltr" className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                      <span className="text-slate-500">
                        {row.oldPriceTry !== null ? `₺${row.oldPriceTry.toFixed(2)}` : '—'}
                      </span>{' '}
                      →{' '}
                      <span className="text-sky-300 font-bold">
                        {row.newPriceTry !== null ? `₺${row.newPriceTry.toFixed(2)}` : '—'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-slate-200 font-semibold">
                        {row.changeReason || 'price_update'}
                      </div>
                      <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-1.5">
                        <span dir="ltr" className="font-mono">
                          {row.changedBy || 'admin'}
                        </span>
                        {row.oldCallForPrice !== row.newCallForPrice && (
                          <span className="text-[#F7C300] font-bold">
                            · CallForPrice: {row.newCallForPrice ? 'ON' : 'OFF'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td
                      dir="ltr"
                      className="py-2.5 px-3 text-end font-mono text-[11px] text-slate-400 whitespace-nowrap"
                    >
                      {row.createdAt
                        ? new Date(row.createdAt).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-GB')
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {priceHistoryPagination.totalPages > 1 && (
          <div className="flex items-center justify-between gap-2 pt-1 text-xs">
            <span className="text-slate-400">
              {lang === 'fa'
                ? `صفحه ${priceHistoryPagination.currentPage} از ${priceHistoryPagination.totalPages}`
                : `Page ${priceHistoryPagination.currentPage} of ${priceHistoryPagination.totalPages}`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!priceHistoryPagination.hasPrevPage}
                onClick={() =>
                  onPagePriceHistory(Math.max(1, priceHistoryPagination.currentPage - 1))
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg btn-3d-dark disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5 rtl:rotate-0 ltr:rotate-180" />
                <span>{lang === 'fa' ? 'قبلی' : 'Prev'}</span>
              </button>
              <button
                type="button"
                disabled={!priceHistoryPagination.hasNextPage}
                onClick={() => onPagePriceHistory(priceHistoryPagination.currentPage + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg btn-3d-dark disabled:opacity-40 cursor-pointer"
              >
                <span>{lang === 'fa' ? 'بعدی' : 'Next'}</span>
                <ChevronLeft className="w-3.5 h-3.5 rtl:rotate-0 ltr:rotate-180" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
