import React from 'react';
import { Printer, X } from 'lucide-react';
import { CustomerOrder, Language } from '../../types/store';
import { getDirectionForLanguage } from '../../utils/storeLogic';
import {
  DEFAULT_USD_TO_IRT_RATE,
  DEFAULT_USD_TO_TRY_RATE,
  formatCurrencyAmount,
} from '../../utils/currencyLogic';

interface AdminShippingLabelModalProps {
  lang: Language;
  order: CustomerOrder;
  onClose: () => void;
}

export const AdminShippingLabelModal: React.FC<AdminShippingLabelModalProps> = ({
  lang,
  order,
  onClose,
}) => {
  const dir = getDirectionForLanguage(lang);
  const activeCur = order.currencyCode || (lang === 'fa' ? 'IRT' : lang === 'tr' ? 'TRY' : 'USD');
  const rateIrt = order.exchangeRateIrt || DEFAULT_USD_TO_IRT_RATE;
  const rateTry = order.exchangeRateTry || DEFAULT_USD_TO_TRY_RATE;
  const totalIrt = order.totalIrt ?? Math.round(order.totalUsd * rateIrt);
  const totalIrr = order.totalIrr ?? totalIrt * 10;
  const totalTry = order.totalTry ?? Number((order.totalUsd * rateTry).toFixed(2));
  const subtotalIrt = order.subtotalIrt ?? Math.round(order.subtotalUsd * rateIrt);
  const shippingIrt = order.shippingIrt ?? Math.round(order.shippingUsd * rateIrt);
  const subtotalTry = Number((order.subtotalUsd * rateTry).toFixed(2));
  const shippingTry = Number((order.shippingUsd * rateTry).toFixed(2));

  const fmtByOrderCurrency = (usd: number, irt?: number, irr?: number, tryAmt?: number) => {
    const resolvedIrt = irt ?? Math.round(usd * rateIrt);
    const resolvedIrr = irr ?? resolvedIrt * 10;
    const resolvedTry = tryAmt ?? Number((usd * rateTry).toFixed(2));
    if (activeCur === 'IRT') return formatCurrencyAmount(resolvedIrt, 'IRT', lang);
    if (activeCur === 'IRR') return formatCurrencyAmount(resolvedIrr, 'IRR', lang);
    if (activeCur === 'TRY') return formatCurrencyAmount(resolvedTry, 'TRY', lang);
    return formatCurrencyAmount(usd, 'USD', lang);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="admin-shipping-label-modal"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0"
    >
      <div
        dir={dir}
        className="print-shipping-sheet w-full max-w-2xl rounded-2xl bg-white text-slate-900 border-2 border-[#0D0D0D] shadow-2xl overflow-hidden my-auto print:shadow-none print:rounded-none print:border print:max-w-none"
      >
        {/* Screen-only toolbar */}
        <div className="print:hidden bg-[#0D0D0D] text-white px-5 py-3 flex items-center justify-between gap-2">
          <span className="text-xs sm:text-sm font-black text-[#F7C300]">
            {lang === 'fa'
              ? 'برچسب ارسال پستی و فاکتور فروش رنوآرمان'
              : lang === 'tr'
              ? 'RENOARMAN Kargo Etiketi ve Fatura'
              : 'RENOARMAN Shipping Label & Invoice'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#F7C300] text-[#0D0D0D] text-xs font-extrabold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'fa' ? 'چاپ برچسب و فاکتور' : 'Print Label'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-200 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Label + Invoice Body */}
        <div className="p-6 space-y-5 text-xs sm:text-sm">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
            <div>
              <div className="text-lg font-black tracking-tight text-slate-950">
                RENOARMAN · رنوآرمان
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                {lang === 'fa'
                  ? 'مرجع تخصصی قطعات اصلی رنو · renoarman.ir · پشتیبانی: info@renoarman.com'
                  : 'Genuine Renault OEM Spare Parts · renoarman.ir · info@renoarman.com'}
              </div>
            </div>
            <div className="text-end font-mono">
              <div className="text-sm font-black text-slate-950">{order.orderId}</div>
              <div className="text-[11px] text-slate-600">
                {new Date(order.createdAt).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-GB')} ·{' '}
                <span className="font-bold text-slate-900">{activeCur}</span>
              </div>
              {order.trackingCode && (
                <div className="mt-1 inline-block px-2 py-0.5 rounded bg-amber-100 border border-amber-400 text-slate-950 font-bold text-xs">
                  {lang === 'fa' ? 'کد رهگیری:' : 'Tracking:'} {order.trackingCode}
                </div>
              )}
            </div>
          </div>

          {/* Sender / Recipient Boxes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-300 p-3.5 space-y-1 bg-slate-50">
              <div className="text-[11px] font-black uppercase text-slate-500">
                {lang === 'fa' ? 'فرستنده (انبار مرکزی)' : 'Sender (Dispatch Warehouse)'}
              </div>
              <div className="font-black text-slate-950">
                {lang === 'fa' ? 'فروشگاه قطعات اصلی رنوآرمان' : 'RENOARMAN Genuine Renault Parts'}
              </div>
              <div className="text-xs text-slate-700">renoarman.ir · info@renoarman.com</div>
            </div>

            <div className="rounded-xl border-2 border-slate-900 p-3.5 space-y-1">
              <div className="text-[11px] font-black uppercase text-slate-500">
                {lang === 'fa' ? 'گیرنده (مشخصات ارسال)' : 'Recipient (Ship To)'}
              </div>
              <div className="font-black text-slate-950 text-sm">{order.customerName}</div>
              <div dir="ltr" className="font-mono text-xs font-bold text-slate-800">
                {order.customerMobile} · {order.customerEmail}
              </div>
              <div className="text-xs text-slate-800 leading-relaxed pt-1">{order.deliveryAddress}</div>
              <div className="text-[11px] font-bold text-slate-600 pt-1">
                {lang === 'fa' ? 'روش ارسال:' : 'Method:'}{' '}
                {order.deliveryMethod === 'express'
                  ? lang === 'fa'
                    ? 'ارسال اکسپرس / تیپاکس فوری'
                    : 'Express Courier'
                  : lang === 'fa'
                  ? 'پست پیشتاز / ارسال استاندارد'
                  : 'Standard Post / Tipax'}
              </div>
            </div>
          </div>

          {/* Ordered Parts Table */}
          <div className="overflow-x-auto border border-slate-300 rounded-xl">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="py-2 px-3 text-start">{lang === 'fa' ? 'کد فنی OEM' : 'OEM Code'}</th>
                  <th className="py-2 px-3 text-start">{lang === 'fa' ? 'شرح قطعه' : 'Part Title'}</th>
                  <th className="py-2 px-3 text-center">{lang === 'fa' ? 'تعداد' : 'Qty'}</th>
                  <th className="py-2 px-3 text-end">{lang === 'fa' ? 'مبلغ کل' : 'Line Total'}</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item, idx) => {
                  const lineUsd = item.unitPriceUsd * item.quantity;
                  const lineIrt =
                    item.unitPriceIrt !== undefined
                      ? item.unitPriceIrt * item.quantity
                      : Math.round(lineUsd * rateIrt);
                  const lineTry =
                    item.unitPriceTry !== undefined
                      ? Number((item.unitPriceTry * item.quantity).toFixed(2))
                      : Number((lineUsd * rateTry).toFixed(2));
                  return (
                    <tr key={`${item.oemCode}-${idx}`} className="border-t border-slate-200">
                      <td dir="ltr" className="py-2 px-3 font-mono font-bold text-slate-900">
                        {item.oemCode}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-800">{item.title[lang]}</td>
                      <td className="py-2 px-3 text-center font-mono font-bold">{item.quantity}</td>
                      <td className="py-2 px-3 text-end font-mono font-bold tabular-nums">
                        {fmtByOrderCurrency(lineUsd, lineIrt, lineIrt * 10, lineTry)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Totals Summary */}
          <div className="flex flex-col items-end gap-1 text-xs border-t border-slate-300 pt-3">
            <div>
              <span className="text-slate-600">{lang === 'fa' ? 'جمع اقلام:' : 'Subtotal:'} </span>
              <span className="font-mono font-bold tabular-nums">
                {fmtByOrderCurrency(order.subtotalUsd, subtotalIrt, subtotalIrt * 10, subtotalTry)}
              </span>
            </div>
            <div>
              <span className="text-slate-600">{lang === 'fa' ? 'هزینه ارسال:' : 'Shipping:'} </span>
              <span className="font-mono font-bold tabular-nums">
                {order.shippingUsd === 0
                  ? lang === 'fa'
                    ? 'رایگان'
                    : 'Free'
                  : fmtByOrderCurrency(order.shippingUsd, shippingIrt, shippingIrt * 10, shippingTry)}
              </span>
            </div>
            <div className="text-sm font-black text-slate-950 pt-1">
              <span>{lang === 'fa' ? 'مبلغ نهایی قابل پرداخت / پرداخت‌شده:' : 'Grand Total:'} </span>
              <span className="font-mono tabular-nums">
                {fmtByOrderCurrency(order.totalUsd, totalIrt, totalIrr, totalTry)}
              </span>
            </div>
            <div dir="ltr" className="text-[11px] font-mono text-slate-600 tabular-nums pt-0.5">
              IRT: {totalIrt.toLocaleString('en-US')} · IRR: {totalIrr.toLocaleString('en-US')} · USD: $
              {order.totalUsd.toFixed(2)} · TRY: ₺{totalTry.toFixed(2)}
            </div>
            <div dir="ltr" className="text-[10.5px] font-mono text-slate-500 tabular-nums">
              {lang === 'fa' ? 'نرخ تثبیت‌شده فاکتور: ' : 'Locked Rate: '}1 USD ={' '}
              {Math.round(rateIrt).toLocaleString('en-US')} IRT · 1 TRY ={' '}
              {Math.round(order.exchangeRateTryIrt ?? rateIrt / Math.max(0.01, rateTry)).toLocaleString('en-US')} IRT · 1 USD ={' '}
              {rateTry.toFixed(2)} TRY
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
