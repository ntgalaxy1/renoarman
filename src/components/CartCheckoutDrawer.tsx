import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Lock,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  CartItem,
  CheckoutSubmissionInput,
  CurrencyCode,
  CurrencyRates,
  CustomerAccount,
  CustomerOrder,
  DeliveryMethod,
  Language,
  PaymentMethod,
  SparePart,
} from '../types/store';
import { UIStrings } from '../data/translations';
import { validateCheckoutInput } from '../utils/storeLogic';
import {
  calculateTriCurrencyTotals,
  convertUsdAmount,
  CURRENCY_OPTIONS,
  EXPRESS_SHIPPING_USD,
  formatCurrencyAmount,
  FREE_SHIPPING_THRESHOLD_USD,
  pickAmountByCurrency,
  resolvePartPrices,
  STANDARD_SHIPPING_USD,
} from '../utils/currencyLogic';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  lang: Language;
  currency: CurrencyCode;
  currencyRates: CurrencyRates;
  onSelectCurrency: (currency: CurrencyCode) => void;
  t: UIStrings;
  cart: CartItem[];
  catalog: SparePart[];
  currentUser: CustomerAccount | null;
  onClose: () => void;
  onUpdateQuantity: (partId: string, quantity: number) => void;
  onRemoveItem: (partId: string) => void;
  onRequireAuth: () => void;
  onPlaceOrder: (
    checkout: CheckoutSubmissionInput
  ) => Promise<{ ok: boolean; order?: CustomerOrder; error?: string }>;
}

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  isOpen,
  lang,
  currency,
  currencyRates,
  onSelectCurrency,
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
  const [contactMobile, setContactMobile] = useState(currentUser?.mobileNumber || '');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('standard');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('online');
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<'deliveryAddress' | 'contactMobile' | 'cart', string>>
  >({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<CustomerOrder | null>(null);

  useEffect(() => {
    if (currentUser) {
      setDeliveryAddress(currentUser.fullAddress || '');
      setContactMobile(currentUser.mobileNumber || '');
      setFieldErrors({});
      setSubmitError('');
    }
  }, [currentUser]);

  if (!isOpen) return null;

  const detailedItems = cart
    .map((item) => {
      const part = catalog.find((p) => p.id === item.partId);
      if (!part || item.quantity <= 0) return null;
      return { part, quantity: item.quantity };
    })
    .filter((x): x is { part: SparePart; quantity: number } => x !== null);

  const triTotals = calculateTriCurrencyTotals(detailedItems, deliveryMethod, currencyRates);
  const freeThresholdDisplay = formatCurrencyAmount(
    convertUsdAmount(FREE_SHIPPING_THRESHOLD_USD, currency, currencyRates),
    currency,
    lang
  );
  const standardFeeDisplay = formatCurrencyAmount(
    convertUsdAmount(STANDARD_SHIPPING_USD, currency, currencyRates),
    currency,
    lang
  );
  const expressFeeDisplay = formatCurrencyAmount(
    convertUsdAmount(EXPRESS_SHIPPING_USD, currency, currencyRates),
    currency,
    lang
  );

  const deliveryOptions: { id: DeliveryMethod; label: string; hint: string }[] = [
    {
      id: 'standard',
      label:
        lang === 'fa'
          ? 'ارسال استاندارد (پست/تیپاکس)'
          : lang === 'tr'
          ? 'Standart Kargo'
          : 'Standard Delivery',
      hint:
        lang === 'fa'
          ? `هزینه: ${standardFeeDisplay} · رایگان بالای ${freeThresholdDisplay}`
          : lang === 'tr'
          ? `Ücret: ${standardFeeDisplay} · ${freeThresholdDisplay} üzeri ücretsiz`
          : `${standardFeeDisplay} · Free over ${freeThresholdDisplay}`,
    },
    {
      id: 'express',
      label:
        lang === 'fa'
          ? 'ارسال اکسپرس فوری'
          : lang === 'tr'
          ? 'Hızlı Ekspres Kargo'
          : 'Express Dispatch',
      hint:
        lang === 'fa'
          ? `ارسال اولویت‌دار · هزینه: ${expressFeeDisplay}`
          : lang === 'tr'
          ? `Öncelikli sevkiyat · ${expressFeeDisplay}`
          : `Priority dispatch · ${expressFeeDisplay}`,
    },
  ];

  const paymentOptions: { id: PaymentMethod; label: string }[] = [
    {
      id: 'online',
      label:
        lang === 'fa'
          ? 'پرداخت آنلاین بانکی'
          : lang === 'tr'
          ? 'Online Kart Ödeme'
          : 'Online Card Payment',
    },
    {
      id: 'bank_transfer',
      label:
        lang === 'fa'
          ? 'کارت به کارت / حواله'
          : lang === 'tr'
          ? 'Havale / EFT'
          : 'Bank Transfer',
    },
    {
      id: 'cod',
      label:
        lang === 'fa'
          ? 'پرداخت در محل (تهران)'
          : lang === 'tr'
          ? 'Kapıda Ödeme'
          : 'Cash on Delivery',
    },
  ];

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!currentUser) {
      onRequireAuth();
      return;
    }

    const checkoutInput: CheckoutSubmissionInput = {
      deliveryAddress: deliveryAddress.trim(),
      contactMobile: contactMobile.trim(),
      deliveryMethod,
      paymentMethod,
      currencyCode: currency,
    };

    const validation = validateCheckoutInput(checkoutInput, detailedItems.length, lang);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      if (validation.errors.cart) {
        setSubmitError(validation.errors.cart);
      }
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      const res = await onPlaceOrder(checkoutInput);
      if (res.ok && res.order) {
        setConfirmedOrder(res.order);
      } else {
        setSubmitError(
          res.error ||
            (lang === 'fa'
              ? 'ثبت سفارش با خطا مواجه شد. لطفاً مجدداً تلاش کنید.'
              : lang === 'tr'
              ? 'Sipariş oluşturulamadı. Lütfen tekrar deneyin.'
              : 'Unable to complete your order. Please try again.')
        );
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
        className="relative w-full max-w-full sm:max-w-lg bg-white dvh-drawer-panel flex flex-col justify-between shadow-2xl overflow-y-auto overflow-x-clip min-w-0"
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
                  <dd className="mt-0.5 font-semibold text-slate-900 break-words">
                    {confirmedOrder.customerName} ·{' '}
                    <span className="font-mono">{confirmedOrder.customerMobile}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{t.orderAddressLabel}:</dt>
                  <dd className="mt-0.5 text-slate-800 break-words">
                    {confirmedOrder.deliveryAddress}
                  </dd>
                </div>
              </dl>

              {/* Itemized Receipt Lines */}
              <div className="mt-5 border-t border-emerald-200 pt-4 space-y-2 min-w-0">
                {(() => {
                  const orderCurrency: CurrencyCode = confirmedOrder.currencyCode || currency;
                  const orderTotalDisplay = formatCurrencyAmount(
                    pickAmountByCurrency(
                      {
                        usd: confirmedOrder.totalUsd,
                        irt: confirmedOrder.totalIrt ?? Math.round(confirmedOrder.totalUsd * currencyRates.usdToIrt),
                        irr: confirmedOrder.totalIrr ?? (confirmedOrder.totalIrt ?? Math.round(confirmedOrder.totalUsd * currencyRates.usdToIrt)) * 10,
                        tryAmount: confirmedOrder.totalTry ?? Number((confirmedOrder.totalUsd * currencyRates.usdToTry).toFixed(2)),
                      },
                      orderCurrency
                    ),
                    orderCurrency,
                    lang
                  );
                  return (
                    <>
                      {confirmedOrder.items.map((item) => {
                        const lineAmount = pickAmountByCurrency(
                          {
                            usd: Number((item.unitPriceUsd * item.quantity).toFixed(2)),
                            irt: item.lineTotalIrt ?? Math.round(item.unitPriceUsd * item.quantity * currencyRates.usdToIrt),
                            irr: (item.lineTotalIrt ?? Math.round(item.unitPriceUsd * item.quantity * currencyRates.usdToIrt)) * 10,
                            tryAmount: item.lineTotalTry ?? Number((item.unitPriceUsd * item.quantity * currencyRates.usdToTry).toFixed(2)),
                          },
                          orderCurrency
                        );
                        return (
                          <div
                            key={item.partId}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700"
                          >
                            <span className="min-w-0 break-words">
                              {item.title[lang]} ({item.oemCode}) × {item.quantity}
                            </span>
                            <span className="font-mono tabular-nums font-semibold shrink-0">
                              {formatCurrencyAmount(lineAmount, orderCurrency, lang)}
                            </span>
                          </div>
                        );
                      })}
                      <div className="pt-2 border-t border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-slate-900">
                        <span>
                          {t.totalLabel} ({orderCurrency})
                        </span>
                        <span className="font-mono tabular-nums">{orderTotalDisplay}</span>
                      </div>
                      <div
                        dir="ltr"
                        className="text-[11px] font-mono tabular-nums text-slate-500 flex flex-wrap justify-end gap-x-2"
                      >
                        <span>{formatCurrencyAmount(confirmedOrder.totalIrt ?? Math.round(confirmedOrder.totalUsd * currencyRates.usdToIrt), 'IRT', lang)}</span>
                        <span>·</span>
                        <span>{formatCurrencyAmount(confirmedOrder.totalUsd, 'USD', lang)}</span>
                        <span>·</span>
                        <span>{formatCurrencyAmount(confirmedOrder.totalTry ?? Number((confirmedOrder.totalUsd * currencyRates.usdToTry).toFixed(2)), 'TRY', lang)}</span>
                      </div>
                    </>
                  );
                })()}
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
        ) : detailedItems.length === 0 ? (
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
              {/* Checkout Currency Selector */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-700">
                  {lang === 'fa' ? 'ارز فاکتور سفارش:' : lang === 'tr' ? 'Sipariş Para Birimi:' : 'Checkout Currency:'}
                </span>
                <div className="inline-flex items-center gap-1">
                  {CURRENCY_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => onSelectCurrency(opt.code)}
                      aria-pressed={currency === opt.code}
                      className={`px-2 py-1 rounded text-[11px] font-mono font-bold cursor-pointer ${
                        currency === opt.code
                          ? 'bg-[#0F172A] text-[#FFCC00]'
                          : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.code}
                    </button>
                  ))}
                </div>
              </div>

              {detailedItems.map(({ part, quantity }) => {
                const resolved = resolvePartPrices(part, currencyRates);
                const unitAmt = pickAmountByCurrency(resolved, currency);
                const lineAmt = currency === 'IRT' || currency === 'IRR' ? Math.round(unitAmt * quantity) : Number((unitAmt * quantity).toFixed(2));
                return (
                  <div
                    key={part.id}
                    className="p-3.5 sm:p-4 rounded-lg border border-slate-200 bg-slate-50/60 flex flex-col gap-3 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-3 min-w-0">
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          OEM {part.oemCode} · {part.engineCodes[0]}
                        </div>
                        <h4 className="text-sm font-bold text-slate-900 mt-0.5 break-words">
                          {part.name[lang]}
                        </h4>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                          {formatCurrencyAmount(unitAmt, currency, lang)} × {quantity}
                        </div>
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
                        {formatCurrencyAmount(lineAmt, currency, lang)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Order Totals & Customer Verification Block */}
            <div className="border-t border-slate-200 pt-5 space-y-5 min-w-0">
              <dl className="space-y-2 text-xs min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                  <dt>{t.subtotalLabel}</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-900">
                    {formatCurrencyAmount(
                      pickAmountByCurrency(
                        {
                          usd: triTotals.subtotalUsd,
                          irt: triTotals.subtotalIrt,
                          irr: triTotals.subtotalIrr,
                          tryAmount: triTotals.subtotalTry,
                        },
                        currency
                      ),
                      currency,
                      lang
                    )}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                  <dt>{t.shippingLabel}</dt>
                  <dd className="font-mono tabular-nums font-medium text-emerald-700">
                    {triTotals.shippingUsd === 0
                      ? t.freeShippingText
                      : formatCurrencyAmount(
                          pickAmountByCurrency(
                            {
                              usd: triTotals.shippingUsd,
                              irt: triTotals.shippingIrt,
                              irr: triTotals.shippingIrr,
                              tryAmount: triTotals.shippingTry,
                            },
                            currency
                          ),
                          currency,
                          lang
                        )}
                  </dd>
                </div>
                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-slate-900">
                  <dt>{t.totalLabel}</dt>
                  <dd className="font-mono tabular-nums text-base">
                    {formatCurrencyAmount(
                      pickAmountByCurrency(
                        {
                          usd: triTotals.totalUsd,
                          irt: triTotals.totalIrt,
                          irr: triTotals.totalIrr,
                          tryAmount: triTotals.totalTry,
                        },
                        currency
                      ),
                      currency,
                      lang
                    )}
                  </dd>
                </div>
                <div
                  dir="ltr"
                  className="pt-1 text-[10.5px] font-mono tabular-nums text-slate-500 flex flex-wrap justify-between gap-1"
                >
                  <span>{formatCurrencyAmount(triTotals.totalIrt, 'IRT', lang)}</span>
                  <span>{formatCurrencyAmount(triTotals.totalIrr, 'IRR', lang)}</span>
                  <span>{formatCurrencyAmount(triTotals.totalUsd, 'USD', lang)}</span>
                  <span>{formatCurrencyAmount(triTotals.totalTry, 'TRY', lang)}</span>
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
                <form onSubmit={handleConfirmOrder} noValidate className="space-y-3.5 min-w-0">
                  {submitError && (
                    <div className="rounded-md bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700 break-words">
                      {submitError}
                    </div>
                  )}

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:p-4 space-y-3 min-w-0">
                    <div className="text-xs font-bold text-slate-900">
                      {t.deliveryVerifyTitle}
                    </div>
                    <p className="text-[11px] text-slate-500">{t.deliveryVerifySubtitle}</p>
                    <div className="text-xs text-slate-700 pt-0.5 break-words">
                      <span className="font-semibold">{currentUser.fullName}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono text-slate-500">{currentUser.email}</span>
                    </div>

                    {/* Contact Mobile */}
                    <div className="min-w-0">
                      <label
                        htmlFor="checkout-contact-mobile"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        {t.fieldMobile} *
                      </label>
                      <input
                        id="checkout-contact-mobile"
                        type="tel"
                        dir="ltr"
                        required
                        value={contactMobile}
                        onChange={(e) => setContactMobile(e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-[#0F172A] focus:outline-none"
                      />
                      {fieldErrors.contactMobile && (
                        <p className="mt-1 text-xs text-red-600 font-medium">
                          {fieldErrors.contactMobile}
                        </p>
                      )}
                    </div>

                    {/* Shipping Address */}
                    <div className="min-w-0">
                      <label
                        htmlFor="checkout-delivery-address"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        {t.fieldAddress} *
                      </label>
                      <textarea
                        id="checkout-delivery-address"
                        rows={2}
                        required
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0F172A] focus:outline-none"
                      />
                      {fieldErrors.deliveryAddress && (
                        <p className="mt-1 text-xs text-red-600 font-medium">
                          {fieldErrors.deliveryAddress}
                        </p>
                      )}
                    </div>

                    {/* Delivery Method Selection */}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1.5">
                        <Truck className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                        <span>
                          {lang === 'fa'
                            ? 'روش ارسال'
                            : lang === 'tr'
                            ? 'Teslimat Yöntemi'
                            : 'Delivery Method'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
                        {deliveryOptions.map((opt) => {
                          const active = deliveryMethod === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setDeliveryMethod(opt.id)}
                              aria-pressed={active}
                              className={`text-start rounded-md border px-2.5 py-2 text-[11px] transition-colors cursor-pointer min-w-0 ${
                                active
                                  ? 'border-[#0F172A] bg-[#0F172A] text-white'
                                  : 'border-slate-300 bg-white text-slate-700 hover:border-slate-500'
                              }`}
                            >
                              <div className="font-bold truncate">{opt.label}</div>
                              <div
                                className={`mt-0.5 text-[10px] ${
                                  active ? 'text-[#FFCC00]' : 'text-slate-500'
                                }`}
                              >
                                {opt.hint}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Payment Option Selection */}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                        <span>
                          {lang === 'fa'
                            ? 'روش پرداخت'
                            : lang === 'tr'
                            ? 'Ödeme Seçeneği'
                            : 'Payment Option'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 min-w-0">
                        {paymentOptions.map((opt) => {
                          const active = paymentMethod === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setPaymentMethod(opt.id)}
                              aria-pressed={active}
                              className={`rounded-md border px-2.5 py-2 text-[11px] font-semibold transition-colors cursor-pointer min-w-0 ${
                                active
                                  ? 'border-[#0F172A] bg-[#0F172A] text-[#FFCC00]'
                                  : 'border-slate-300 bg-white text-slate-700 hover:border-slate-500'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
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
