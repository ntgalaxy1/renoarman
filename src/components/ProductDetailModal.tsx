import React, { useState } from 'react';
import { Check, Minus, Plus, ShoppingBag, X } from 'lucide-react';
import { CategoryRecord, Language, SparePart } from '../types/store';
import { UIStrings } from '../data/translations';
import { RENAULT_MODELS, PART_CATEGORIES } from '../data/renaultParts';
import { formatPriceByLanguage } from '../utils/storeLogic';
import { resolveUploadedPreviewImage } from '../services/apiService';
import { PartMediaBox } from './PartTechnicalIllustration';

interface ProductDetailModalProps {
  part: SparePart | null;
  categories?: CategoryRecord[];
  lang: Language;
  t: UIStrings;
  onClose: () => void;
  onAddToCart: (partId: string, quantity: number) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  part,
  categories,
  lang,
  t,
  onClose,
  onAddToCart,
}) => {
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  if (!part) return null;

  const dynamicCategory = categories?.find((c) => c.slug === part.category);
  const fallbackCategory = PART_CATEGORIES.find((c) => c.id === part.category);
  const categoryLabel = dynamicCategory?.name[lang] || fallbackCategory?.name[lang] || part.category;
  const modelNames = part.compatibleModels
    .map((mId) => RENAULT_MODELS.find((m) => m.id === mId)?.name[lang] || mId)
    .join(' · ');

  const handleAdd = () => {
    onAddToCart(part.id, quantity);
    setJustAdded(true);
    setTimeout(() => {
      setJustAdded(false);
    }, 1400);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-modal-title"
      className="fixed inset-0 z-50 dvh-modal-overlay flex items-center justify-center bg-slate-950/75 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl rounded-lg bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3.5 bg-[#0F172A] text-white border-b border-slate-800 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono text-slate-300 min-w-0">
            <span>{t.oemLabel}:</span>
            <span className="text-[#FFCC00] font-semibold">{part.oemCode}</span>
            <span aria-hidden="true">·</span>
            <span>{categoryLabel}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contiguous Purchase Module Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 overflow-y-auto min-w-0">
          {/* Left: Product Image / Technical Diagram */}
          <div className="lg:col-span-6 bg-[#14181F] flex flex-col justify-between min-w-0">
            <PartMediaBox
              imageUrl={resolveUploadedPreviewImage(part.imageUrl) || part.imageUrl}
              svgType={part.svgDiagramType}
              oemCode={part.oemCode}
              title={part.name[lang]}
              className="h-60 sm:h-72 lg:h-96"
            />
            <div className="p-4 sm:p-5 bg-[#0F172A] border-t border-slate-800 text-xs text-slate-300 space-y-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-400">{t.originLabel}:</span>
                <span className="font-medium text-white">{part.origin[lang]}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-400">{t.crossRefLabel}:</span>
                <span className="font-mono text-[#FFCC00]">{part.crossRefCodes.join(' / ')}</span>
              </div>
            </div>
          </div>

          {/* Right: Contiguous Purchase & Specification Module */}
          <div className="lg:col-span-6 p-4 sm:p-7 flex flex-col justify-between bg-white min-w-0">
            <div className="min-w-0">
              {/* Unboxed Metadata line */}
              <div className="text-xs text-slate-500 font-mono flex flex-wrap items-center gap-1.5">
                <span>OEM {part.oemCode}</span>
                <span aria-hidden="true">·</span>
                <span>{part.engineCodes.join(' / ')}</span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 font-sans font-medium">
                  {t.inStockText(part.stockCount)}
                </span>
              </div>

              <h2
                id="pdp-modal-title"
                className="mt-2 text-lg sm:text-2xl font-bold text-slate-900 leading-snug"
              >
                {part.name[lang]}
              </h2>

              <div className="mt-2.5 text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900">
                {part.callForPrice
                  ? lang === 'fa'
                    ? 'استعلام لحظه‌ای قیمت (تماس با ۰۲۱۳۳۹۵۸۴۰۶)'
                    : lang === 'tr'
                    ? 'Güncel Fiyat Sorunuz (02133958406)'
                    : 'Call for Price (+98 21 3395 8406)'
                  : formatPriceByLanguage(part.priceUsd, lang, part.priceToman)}
              </div>

              <p className="mt-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                {part.shortDesc[lang]}
              </p>

              {/* Compatible Renault Models */}
              <div className="mt-4 pt-3.5 border-t border-slate-200 text-xs text-slate-600">
                <span className="font-semibold text-slate-900">{t.compatibleLabel}: </span>
                <span>{modelNames}</span>
              </div>

              {/* Technical Specs Table inside overflow-x-auto wrapper */}
              <div className="mt-4">
                <h3 className="text-xs font-semibold text-slate-900 mb-2">
                  {t.technicalSpecsTitle}
                </h3>
                <div className="w-full max-w-full overflow-x-auto">
                  <dl className="divide-y divide-slate-200 border-t border-b border-slate-200 text-xs min-w-0">
                    {part.specs.map((spec, idx) => (
                      <div
                        key={idx}
                        className="py-2 flex flex-wrap items-center justify-between gap-2"
                      >
                        <dt className="text-slate-500">{spec.label[lang]}</dt>
                        <dd className="font-mono tabular-nums font-medium text-slate-900">
                          {spec.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
            </div>

            {/* Purchase Action Bar with 3D buttons */}
            <div className="mt-6 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 rounded-md">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="p-2.5 rounded-md btn-3d-light cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-3 text-sm font-mono tabular-nums font-bold text-slate-900">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(part.stockCount, q + 1))}
                  aria-label="Increase quantity"
                  className="p-2.5 rounded-md btn-3d-light cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleAdd}
                className={`flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md font-bold text-sm cursor-pointer ${
                  justAdded ? 'btn-3d-emerald' : 'btn-3d-amber'
                }`}
              >
                {justAdded ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{t.addedToCart}</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4 shrink-0" />
                    <span>{t.addToCart}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
