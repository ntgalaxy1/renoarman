import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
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
} from '../../types/store';
import { formatCurrencyAmount } from '../../utils/currencyLogic';

interface AdminCurrencyAndHistoryPanelProps {
  lang: Language;
  currencyRates: CurrencyRates;
  priceHistory: PartPriceHistoryRecord[];
  priceHistoryPagination: AdminPagination;
  priceHistorySearch: string;
  isLoading: boolean;
  onSaveCurrencyRates: (payload: {
    usdToIrt: number;
    usdToTry: number;
    pricingNote: LocalizedText;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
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
  onSearchPriceHistory,
  onPagePriceHistory,
  onRefreshPriceHistory,
  onToast,
  onError,
}) => {
  const [usdToIrtDraft, setUsdToIrtDraft] = useState(String(currencyRates.usdToIrt));
  const [usdToTryDraft, setUsdToTryDraft] = useState(String(currencyRates.usdToTry));
  const [noteFa, setNoteFa] = useState(currencyRates.pricingNote.fa);
  const [noteTr, setNoteTr] = useState(currencyRates.pricingNote.tr);
  const [noteEn, setNoteEn] = useState(currencyRates.pricingNote.en);
  const [savingRates, setSavingRates] = useState(false);

  useEffect(() => {
    setUsdToIrtDraft(String(currencyRates.usdToIrt));
    setUsdToTryDraft(String(currencyRates.usdToTry));
    setNoteFa(currencyRates.pricingNote.fa);
    setNoteTr(currencyRates.pricingNote.tr);
    setNoteEn(currencyRates.pricingNote.en);
  }, [currencyRates]);

  const parsedIrt = Math.max(0, Math.round(Number(usdToIrtDraft) || 0));
  const computedIrr = parsedIrt * 10;
  const parsedTry = Math.max(0, Number(usdToTryDraft) || 0);

  const handleSubmitRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRates(true);
    try {
      const res = await onSaveCurrencyRates({
        usdToIrt: Number(usdToIrtDraft),
        usdToTry: Number(usdToTryDraft),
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
              ? 'نرخ‌های تبدیل ارز در دیتابیس ذخیره شد.'
              : lang === 'tr'
              ? 'Döviz kurları veritabanına kaydedildi.'
              : 'Exchange rates saved to MySQL.')
        );
      }
    } finally {
      setSavingRates(false);
    }
  };

  return (
    <div className="space-y-4 min-w-0">
      {/* Live Official Tri-Currency Exchange Rates Card */}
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
                  ? 'مدیریت نرخ رسمی ارز سه‌گانه (تومان/ریال، دلار، لیر)'
                  : lang === 'tr'
                  ? 'Resmi Üçlü Döviz Kuru Yönetimi (IRT/IRR, USD, TRY)'
                  : 'Official Tri-Currency Exchange Rates (IRT/IRR, USD, TRY)'}
              </span>
            </h2>
            <p className="text-[11px] text-slate-400">
              {lang === 'fa'
                ? 'تمامی قطعاتی که قیمت ثابت اختصاصی نداشته باشند به‌صورت خودکار و شفاف با این نرخ در فروشگاه محاسبه می‌شوند.'
                : lang === 'tr'
                ? 'Sabit fiyat tanımlanmamış tüm parçalar mağazada bu resmi kur üzerinden şeffaf olarak hesaplanır.'
                : 'All catalog items without fixed currency overrides automatically compute storefront IRT/IRR & TRY prices from these rates.'}
            </p>
          </div>

          <div
            dir="ltr"
            className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5 shrink-0"
          >
            <Clock className="w-3.5 h-3.5 text-[#F7C300]" />
            <span>
              {currencyRates.updatedBy || 'system'} ·{' '}
              {currencyRates.updatedAt
                ? new Date(currencyRates.updatedAt).toLocaleString(
                    lang === 'fa' ? 'fa-IR' : 'en-GB'
                  )
                : '—'}
            </span>
          </div>
        </div>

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
              step={100}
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
              step="0.01"
              dir="ltr"
              required
              value={usdToTryDraft}
              onChange={(e) => setUsdToTryDraft(e.target.value)}
              className="w-full rounded-lg bg-[#111622] border border-slate-700 px-3 py-2 font-mono tabular-nums text-white focus:border-[#F7C300] focus:outline-none"
            />
            <div className="text-[11px] text-slate-400 font-mono tabular-nums" dir="ltr">
              $100 = <span className="text-[#F7C300] font-bold">₺{(parsedTry * 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
            </div>
          </div>

          <div className="rounded-xl bg-[#090C12] border border-slate-800 p-3 flex flex-col justify-between gap-2">
            <div className="space-y-1">
              <div className="text-[11px] font-bold text-slate-400">
                {lang === 'fa' ? 'پیش‌نمایش نوار شفافیت فروشگاه:' : 'Storefront Rate Preview:'}
              </div>
              <div dir="ltr" className="font-mono text-xs text-white font-bold tabular-nums">
                1 USD = {parsedIrt.toLocaleString('en-US')} IRT · {computedIrr.toLocaleString('en-US')} IRR ·{' '}
                {parsedTry.toFixed(2)} TRY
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
                  ? 'ذخیره نرخ ارز در MySQL'
                  : lang === 'tr'
                  ? 'Kurları MySQL’e Kaydet'
                  : 'Save Exchange Rates'}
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
