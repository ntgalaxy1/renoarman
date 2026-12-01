import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import {
  CartItem,
  CustomerAccount,
  CustomerOrder,
  Language,
  SparePart,
} from '../types/store';
import { UIStrings } from '../data/translations';
import { calculateCartTotals, formatPriceByLanguage } from '../utils/storeLogic';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  lang: Language;
  t: UIStrings;
  cart: CartItem[];
  catalog: SparePart[];
  currentUser: CustomerAccount | null;
  onClose: () => void;
  onUpdateQuantity: (partId: string, quantity: number) => void;
  onRemoveItem: (partId: string) => void;
  onRequireAuth: () => void;
  onPlaceOrder: (deliveryAddress: string) => Promise<CustomerOrder | null>;
}

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  isOpen,
  lang,
  t,
  cart,
  catalog,
  currentUser,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onRequireAuth,
  onPlaceOrder,
}) => {
  const [deliveryAddress, setDeliveryAddress] = useState(currentUser?.fullAddress || '');
  const [addressError, setAddressError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<CustomerOrder | null>(null);

  useEffect(() => {
    if (currentUser?.fullAddress) {
      setDeliveryAddress(currentUser.fullAddress);
      setAddressError('');
    }
  }, [currentUser]);

  if (!isOpen) return null;

  const totals = calculateCartTotals(cart, catalog);

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (deliveryAddress.trim().length < 12) {
      setAddressError(
        lang === 'fa'
          ? 'لطفاً آدرس کامل تحویل سفارش را (حداقل ۱۲ کاراکتر) وارد کنید.'
          : lang === 'tr'
          ? 'Lütfen teslimat adresini eksiksiz giriniz (en az 12 karakter).'
          : 'Please enter a complete delivery address (minimum 12 characters).'
      );
      return;
    }
    setAddressError('');
    setIsSubmitting(true);
    try {
      const order = await onPlaceOrder(deliveryAddress.trim());
      if (order) {
        setConfirmedOrder(order);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/70"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-full sm:max-w-lg bg-white dvh-drawer-panel flex flex-col justify-between shadow-2xl overflow-y-auto min-w-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-4 bg-[#0F172A] text-white border-b border-slate-800 sticky top-0 z-10 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ShoppingBag className="w-5 h-5 text-[#FFCC00] shrink-0" />
            <h2 id="cart-drawer-title" className="text-sm sm:text-base font-bold truncate">
              {t.cartTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              onClose();
            }}
            aria-label={t.close}
            className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Order Confirmed Receipt State */}
        {confirmedOrder ? (
          <div className="p-4 sm:p-6 flex-1 flex flex-col justify-between min-w-0">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 sm:p-6 min-w-0">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-base sm:text-lg">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                <span>{t.orderSuccessTitle}</span>
              </div>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                {t.orderSuccessSubtitle}
              </p>

              <dl className="mt-5 space-y-3 text-xs border-t border-emerald-200 pt-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-slate-500">{t.orderIdLabel}:</dt>
                  <dd className="font-mono font-bold text-slate-900 bg-white px-2 py-1 rounded border border-slate-200">
                    {confirmedOrder.orderId}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.orderRecipientLabel}:</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {confirmedOrder.customerName} ·{' '}
                    <span className="font-mono">{confirmedOrder.customerMobile}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.orderAddressLabel}:</dt>
                  <dd className="mt-0.5 text-slate-800">{confirmedOrder.deliveryAddress}</dd>
                </div>
              </dl>

              {/* Itemized Receipt Lines */}
              <div className="mt-5 border-t border-emerald-200 pt-4 space-y-2 min-w-0">
                {confirmedOrder.items.map((item) => (
                  <div
                    key={item.partId}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700"
                  >
                    <span>
                      {item.title[lang]} ({item.oemCode}) × {item.quantity}
                    </span>
                    <span className="font-mono tabular-nums font-semibold">
                      {formatPriceByLanguage(item.unitPriceUsd * item.quantity, lang)}
                    </span>
                  </div>
                ))}
                <div className="pt-2 border-t border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-slate-900">
                  <span>{t.totalLabel}</span>
                  <span className="font-mono tabular-nums">
                    {formatPriceByLanguage(confirmedOrder.totalUsd, lang)}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setConfirmedOrder(null);
                onClose();
              }}
              className="mt-6 w-full py-3 px-4 rounded-md btn-3d-dark font-bold text-sm cursor-pointer"
            >
              {t.continueShoppingBtn}
            </button>
          </div>
        ) : totals.detailedItems.length === 0 ? (
          /* Empty Cart State */
          <div className="p-6 sm:p-8 flex-1 flex flex-col items-center justify-center text-center">
            <ShoppingBag className="w-12 h-12 text-slate-300 mb-3" />
            <h3 className="text-base font-bold text-slate-900">{t.cartEmptyTitle}</h3>
            <p className="mt-1 text-xs text-slate-500 max-w-xs">{t.cartEmptyDesc}</p>
          </div>
        ) : (
          /* Active Cart Items + Authenticated Customer Order Submission */
          <div className="p-4 sm:p-6 flex-1 flex flex-col justify-between space-y-6 min-w-0">
            <div className="space-y-4 min-w-0">
              {totals.detailedItems.map(({ part, quantity, lineTotalUsd }) => (
                <div
                  key={part.id}
                  className="p-3.5 sm:p-4 rounded-lg border border-slate-200 bg-slate-50/60 flex flex-col gap-3 min-w-0"
                >
                  <div className="flex items-start justify-between gap-3 min-w-0">
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono text-slate-500">
                        OEM {part.oemCode} · {part.engineCodes[0]}
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 mt-0.5">
                        {part.name[lang]}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(part.id)}
                      aria-label={`Remove ${part.name[lang]}`}
                      className="p-1 text-slate-400 hover:text-red-600 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                    <div className="flex items-center border border-slate-300 rounded bg-white">
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(part.id, quantity - 1)}
                        aria-label={`Decrease quantity of ${part.name[lang]}`}
                        className="p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-xs font-mono tabular-nums font-bold text-slate-900">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQuantity(part.id, Math.min(part.stockCount, quantity + 1))
                        }
                        aria-label={`Increase quantity of ${part.name[lang]}`}
                        className="p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-sm font-mono tabular-nums font-bold text-slate-900">
                      {formatPriceByLanguage(lineTotalUsd, lang)}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Order Totals & Customer Verification Block */}
            <div className="border-t border-slate-200 pt-5 space-y-5 min-w-0">
              <dl className="space-y-2 text-xs min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                  <dt>{t.subtotalLabel}</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900">
                    {formatPriceByLanguage(totals.subtotalUsd, lang)}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                  <dt>{t.shippingLabel}</dt>
                  <dd className="font-mono tabular-nums font-medium text-emerald-700">
                    {totals.shippingUsd === 0
                      ? t.freeShippingText
                      : formatPriceByLanguage(totals.shippingUsd, lang)}
                  </dd>
                </div>
                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-slate-900">
                  <dt>{t.totalLabel}</dt>
                  <dd className="font-mono tabular-nums text-base">
                    {formatPriceByLanguage(totals.totalUsd, lang)}
                  </dd>
                </div>
              </dl>

              {!currentUser ? (
                <div className="rounded-lg bg-[#0F172A] text-white p-4 space-y-3 min-w-0">
                  <div className="flex items-start gap-2.5 text-xs text-slate-300 leading-relaxed">
                    <Lock className="w-4 h-4 text-[#FFCC00] shrink-0 mt-0.5" />
                    <span>{t.authRequiredNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="w-full py-2.5 px-4 rounded-md btn-3d-amber font-bold text-xs sm:text-sm cursor-pointer"
                  >
                    {t.authRequiredBtn}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleConfirmOrder} className="space-y-3 min-w-0">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:p-4 space-y-2.5 min-w-0">
                    <div className="text-xs font-bold text-slate-900">
                      {t.deliveryVerifyTitle}
                    </div>
                    <p className="text-[11px] text-slate-500">{t.deliveryVerifySubtitle}</p>
                    <div className="text-xs text-slate-700 pt-1">
                      <span className="font-semibold">{currentUser.fullName}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono">{currentUser.mobileNumber}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono text-slate-500">{currentUser.email}</span>
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-delivery-address"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        {t.fieldAddress}
                      </label>
                      <textarea
                        id="checkout-delivery-address"
                        rows={2}
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0F172A] focus:outline-none"
                      />
                      {addressError && (
                        <p className="mt-1 text-xs text-red-600 font-medium">{addressError}</p>
                      )}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3 px-4 rounded-md btn-3d-amber font-bold text-sm disabled:opacity-60 cursor-pointer"
                  >
                    {t.placeOrderBtn}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
