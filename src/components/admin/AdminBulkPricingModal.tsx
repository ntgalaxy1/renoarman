import React, { useMemo, useState } from 'react';
import { Percent, X } from 'lucide-react';
import {
  BulkPricingAdjustmentType,
  BulkPricingRule,
  CategoryRecord,
  CurrencyRates,
  Language,
  RenaultModelId,
  SparePart,
  VehicleRecord,
} from '../../types/store';
import { applyBulkPricingRule } from '../../utils/adminLogic';
import { formatCurrencyAmount, resolvePartPrices } from '../../utils/currencyLogic';

interface AdminBulkPricingModalProps {
  lang: Language;
  catalog: SparePart[];
  categories: CategoryRecord[];
  vehicles: VehicleRecord[];
  currencyRates: CurrencyRates;
  onClose: () => void;
  onApplyBulkPricing: (
    rule: BulkPricingRule
  ) => Promise<{ ok: boolean; affectedCount?: number; message?: string; error?: string }>;
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminBulkPricingModal: React.FC<AdminBulkPricingModalProps> = ({
  lang,
  catalog,
  categories,
  vehicles,
  currencyRates,
  onClose,
  onApplyBulkPricing,
  onToast,
  onError,
}) => {
  const [category, setCategory] = useState<string>('all');
  const [model, setModel] = useState<RenaultModelId>('all');
  const [adjustmentType, setAdjustmentType] = useState<BulkPricingAdjustmentType>('percent');
  const [valueStr, setValueStr] = useState('10');
  const [callForPrice, setCallForPrice] = useState(true);
  const [applying, setApplying] = useState(false);

  const parsedRule: BulkPricingRule = useMemo(
    () => ({
      category,
      model,
      adjustmentType,
      value: Number(valueStr) || 0,
      callForPrice,
      tomanRate: currencyRates.usdToIrt,
      tryRate: currencyRates.usdToTry,
    }),
    [category, model, adjustmentType, valueStr, callForPrice, currencyRates]
  );

  const preview = useMemo(() => {
    const result = applyBulkPricingRule(catalog, parsedRule);
    const firstChanged = result.updated.find((u, idx) => u !== catalog[idx]);
    const originalFirst = firstChanged
      ? catalog.find((c) => c.id === firstChanged.id)
      : undefined;
    return { affectedCount: result.affectedCount, firstChanged, originalFirst };
  }, [catalog, parsedRule]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplying(true);
    try {
      const res = await onApplyBulkPricing(parsedRule);
      if (!res.ok) {
        onError(res.error || 'Bulk pricing update failed.');
        return;
      }
      onToast(
        res.message ||
          (lang === 'fa'
            ? `قیمت ${res.affectedCount ?? preview.affectedCount} قطعه به‌روزرسانی شد.`
            : `Updated pricing for ${res.affectedCount ?? preview.affectedCount} parts.`)
      );
      onClose();
    } finally {
      setApplying(false);
    }
  };

  const originalPrices = preview.originalFirst
    ? resolvePartPrices(preview.originalFirst, currencyRates)
    : null;
  const updatedPrices = preview.firstChanged
    ? resolvePartPrices(preview.firstChanged, currencyRates)
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="admin-bulk-pricing-modal"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#111622] border border-[#F7C300]/45 p-5 space-y-4 shadow-2xl my-auto">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
            <Percent className="w-4 h-4 text-[#F7C300]" />
            <span>
              {lang === 'fa'
                ? 'قیمت‌گذاری گروهی سه‌ارزی (IRT / USD / TRY)'
                : lang === 'tr'
                ? 'Üçlü Kur Toplu Fiyatlandırma (IRT / USD / TRY)'
                : 'Tri-Currency Bulk Pricing (IRT / USD / TRY)'}
            </span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-300 mb-1">
                {lang === 'fa' ? 'دامنه دسته‌بندی' : 'Target Category'}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 text-white focus:border-[#F7C300] focus:outline-none"
              >
                <option value="all">{lang === 'fa' ? 'همه دسته‌بندی‌ها' : 'All Categories'}</option>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name[lang]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-300 mb-1">
                {lang === 'fa' ? 'دامنه مدل رنو' : 'Target Renault Model'}
              </label>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value as RenaultModelId)}
                className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2 text-white focus:border-[#F7C300] focus:outline-none"
              >
                <option value="all">{lang === 'fa' ? 'همه مدل‌های رنو' : lang === 'tr' ? 'Tüm Renault Modelleri' : 'All Renault Models'}</option>
                {vehicles.map((v) => (
                  <option key={v.slug} value={v.slug}>
                    {v.name[lang]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-300 mb-1.5">
              {lang === 'fa' ? 'نوع تغییر قیمت' : 'Adjustment Mode'}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'percent', label: lang === 'fa' ? 'درصدی (+٪ / -٪)' : 'Percentage (%)' },
                  { id: 'fixed_toman', label: lang === 'fa' ? 'مبلغ ثابت (تومان)' : 'Fixed IRT (+/-)' },
                  { id: 'fixed_usd', label: lang === 'fa' ? 'مبلغ ثابت (دلار $)' : 'Fixed USD (+/-)' },
                  { id: 'fixed_try', label: lang === 'fa' ? 'مبلغ ثابت (لیر ₺)' : 'Fixed TRY (+/-)' },
                  { id: 'call_for_price', label: lang === 'fa' ? 'استعلام لحظه‌ای' : 'Call for Price' },
                ] as { id: BulkPricingAdjustmentType; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAdjustmentType(opt.id)}
                  className={`px-3 py-2 rounded-xl border font-bold cursor-pointer ${
                    adjustmentType === opt.id
                      ? 'border-[#F7C300] bg-[#F7C300]/15 text-[#F7C300]'
                      : 'border-slate-800 bg-[#090C12] text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {adjustmentType === 'call_for_price' ? (
            <div className="rounded-xl bg-[#090C12] border border-slate-800 p-3 flex items-center justify-between gap-2">
              <span className="font-bold text-slate-200">
                {lang === 'fa' ? 'وضعیت «استعلام لحظه‌ای» برای اقلام انتخابی:' : 'Set "Call for Price" status:'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCallForPrice(true)}
                  className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    callForPrice ? 'btn-3d-amber' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {lang === 'fa' ? 'فعال' : 'Enable'}
                </button>
                <button
                  type="button"
                  onClick={() => setCallForPrice(false)}
                  className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    !callForPrice ? 'btn-3d-amber' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {lang === 'fa' ? 'غیرفعال (نمایش قیمت)' : 'Disable'}
                </button>
              </div>
            </div>
          ) : (
            <div>
              <label className="block font-bold text-slate-300 mb-1">
                {adjustmentType === 'percent'
                  ? lang === 'fa'
                    ? 'درصد افزایش یا تخفیف (مثال: 10 یا -5)'
                    : 'Percentage delta (e.g. 10 or -5)'
                  : adjustmentType === 'fixed_toman'
                  ? lang === 'fa'
                    ? 'مبلغ تغییر به تومان (مثال: 250000 یا -100000)'
                    : 'Fixed Toman (IRT) delta (e.g. 250000)'
                  : adjustmentType === 'fixed_try'
                  ? lang === 'fa'
                    ? 'مبلغ تغییر به لیر ترکیه (مثال: 150 یا -50)'
                    : 'Fixed TRY delta (e.g. 150 or -50)'
                  : lang === 'fa'
                  ? 'مبلغ تغییر به دلار (مثال: 5 یا -2.5)'
                  : 'Fixed USD delta (e.g. 5 or -2.5)'}
              </label>
              <input
                type="number"
                step={adjustmentType === 'fixed_toman' ? '1000' : '0.5'}
                dir="ltr"
                required
                value={valueStr}
                onChange={(e) => setValueStr(e.target.value)}
                className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 font-mono text-white focus:border-[#F7C300] focus:outline-none"
              />
            </div>
          )}

          {/* Live Impact Preview */}
          <div className="rounded-xl bg-[#090C12] border border-[#F7C300]/30 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-300">
                {lang === 'fa' ? 'تعداد قطعات مشمول تغییر:' : 'Parts affected:'}
              </span>
              <span className="font-mono text-[#F7C300] text-sm">{preview.affectedCount}</span>
            </div>
            {preview.originalFirst && originalPrices && updatedPrices && (
              <div className="text-[11px] text-slate-400 space-y-1">
                <div>
                  {lang === 'fa' ? 'نمونه پیش‌نمایش:' : 'Sample preview:'}{' '}
                  <span className="text-white font-bold">{preview.originalFirst.name[lang]}</span>
                </div>
                {adjustmentType === 'call_for_price' ? (
                  <span className="text-[#F7C300] font-bold">
                    {callForPrice
                      ? lang === 'fa'
                        ? 'استعلام لحظه‌ای'
                        : 'Call for Price'
                      : `${formatCurrencyAmount(updatedPrices.irt, 'IRT', lang)} · ${formatCurrencyAmount(updatedPrices.usd, 'USD', lang)} · ${formatCurrencyAmount(updatedPrices.tryAmount, 'TRY', lang)}`}
                  </span>
                ) : (
                  <div dir="ltr" className="font-mono tabular-nums flex flex-wrap items-center gap-2">
                    <span className="line-through text-slate-500">
                      ${originalPrices.usd.toFixed(2)} / {originalPrices.irt.toLocaleString('en-US')} IRT / ₺{originalPrices.tryAmount.toFixed(2)}
                    </span>
                    <span>→</span>
                    <span className="text-emerald-400 font-bold">
                      ${updatedPrices.usd.toFixed(2)} / {updatedPrices.irt.toLocaleString('en-US')} IRT / ₺{updatedPrices.tryAmount.toFixed(2)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl btn-3d-dark font-bold cursor-pointer"
            >
              {lang === 'fa' ? 'انصراف' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={applying || preview.affectedCount === 0}
              className="px-5 py-2 rounded-xl btn-3d-amber font-extrabold cursor-pointer disabled:opacity-50"
            >
              {applying
                ? lang === 'fa'
                  ? 'در حال اعمال...'
                  : 'Applying...'
                : lang === 'fa'
                ? 'اعمال خودکار و ذخیره در MySQL'
                : 'Apply & Save to MySQL'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
