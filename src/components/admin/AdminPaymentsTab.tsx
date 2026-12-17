import React, { useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Search,
  XCircle,
} from 'lucide-react';
import {
  Language,
  PaymentLedgerMethod,
  PaymentRecord,
  PaymentVerificationStatus,
} from '../../types/store';
import { formatCurrencyAmount } from '../../utils/currencyLogic';

interface AdminPaymentsTabProps {
  lang: Language;
  payments: PaymentRecord[];
  summary?: {
    verifiedRevenueToman: number;
    verifiedRevenueIrr: number;
    verifiedRevenueUsd: number;
    verifiedRevenueTry: number;
    pendingCount: number;
    approvedCount: number;
  };
  statusFilter: PaymentVerificationStatus | 'all';
  searchQuery: string;
  isLoading: boolean;
  onStatusFilterChange: (status: PaymentVerificationStatus | 'all') => void;
  onSearchChange: (q: string) => void;
  onVerifyPayment: (
    paymentId: number,
    action: 'approve' | 'reject',
    notes: string
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

const METHOD_LABELS: Record<PaymentLedgerMethod, { fa: string; tr: string; en: string }> = {
  online_gateway: { fa: 'درگاه پرداخت آنلاین', tr: 'Online Ödeme', en: 'Online Gateway' },
  card_to_card: { fa: 'کارت به کارت (فیش بانکی)', tr: 'Havale / EFT Dekont', en: 'Card-to-Card Receipt' },
  cod: { fa: 'پرداخت در محل', tr: 'Kapıda Ödeme', en: 'Cash on Delivery' },
};

const PAY_STATUS_LABELS: Record<PaymentVerificationStatus, { fa: string; tr: string; en: string }> = {
  pending: { fa: 'در انتظار تایید', tr: 'Onay Bekliyor', en: 'Pending Verification' },
  approved: { fa: 'تایید و نهایی‌شده', tr: 'Onaylandı', en: 'Approved & Finalized' },
  rejected: { fa: 'رد شده', tr: 'Reddedildi', en: 'Rejected' },
};

export const AdminPaymentsTab: React.FC<AdminPaymentsTabProps> = ({
  lang,
  payments,
  summary,
  statusFilter,
  searchQuery,
  isLoading,
  onStatusFilterChange,
  onSearchChange,
  onVerifyPayment,
  onToast,
  onError,
}) => {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notesById, setNotesById] = useState<Record<number, string>>({});

  const handleAction = async (payment: PaymentRecord, action: 'approve' | 'reject') => {
    setBusyId(payment.id);
    try {
      const note = notesById[payment.id] ?? payment.notes ?? '';
      const res = await onVerifyPayment(payment.id, action, note);
      if (!res.ok) {
        onError(res.error || 'Payment verification failed.');
      } else {
        onToast(
          res.message ||
            (action === 'approve'
              ? lang === 'fa'
                ? 'پرداخت تایید و سفارش آماده ارسال شد.'
                : 'Payment approved and order confirmed.'
              : lang === 'fa'
              ? 'پرداخت رد شد.'
              : 'Payment rejected.')
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section data-testid="admin-payments-tab" className="space-y-4 min-w-0">
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-[#111622] border border-slate-800 p-3.5">
            <div className="text-slate-400 font-bold">
              {lang === 'fa' ? 'درآمد تاییدشده (تومان / ریال)' : 'Verified Revenue (IRT / IRR)'}
            </div>
            <div className="text-sm font-black text-[#F7C300] font-mono tabular-nums mt-1">
              {formatCurrencyAmount(summary.verifiedRevenueToman, 'IRT', lang)}
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums">
              {formatCurrencyAmount(summary.verifiedRevenueIrr, 'IRR', lang)}
            </div>
          </div>
          <div className="rounded-xl bg-[#111622] border border-slate-800 p-3.5">
            <div className="text-slate-400 font-bold">
              {lang === 'fa' ? 'درآمد تاییدشده (دلار / لیر)' : 'Verified Revenue (USD / TRY)'}
            </div>
            <div dir="ltr" className="text-sm font-black text-emerald-300 font-mono tabular-nums mt-1">
              {formatCurrencyAmount(summary.verifiedRevenueUsd, 'USD', lang)} ·{' '}
              {formatCurrencyAmount(summary.verifiedRevenueTry, 'TRY', lang)}
            </div>
          </div>
          <div className="rounded-xl bg-[#111622] border border-slate-800 p-3.5">
            <div className="text-slate-400 font-bold">
              {lang === 'fa' ? 'وضعیت تراکنش‌ها' : 'Verification Queue'}
            </div>
            <div className="text-sm font-black text-white font-mono tabular-nums mt-1">
              {summary.approvedCount} {lang === 'fa' ? 'تاییدشده' : 'approved'} · {summary.pendingCount}{' '}
              {lang === 'fa' ? 'در انتظار' : 'pending'}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111622] border border-slate-800 rounded-2xl p-4 min-w-0">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              lang === 'fa'
                ? 'جستجو با کد پیگیری، شماره سفارش، نام یا موبایل...'
                : 'Search reference, tracking code, order #, or payer...'
            }
            className="w-full rounded-xl bg-[#090C12] border border-slate-700 ps-9 pe-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#F7C300] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => onStatusFilterChange(st)}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                statusFilter === st ? 'btn-3d-amber' : 'bg-[#090C12] border border-slate-800 text-slate-300'
              }`}
            >
              {st === 'all'
                ? lang === 'fa'
                  ? 'همه تراکنش‌ها'
                  : 'All'
                : PAY_STATUS_LABELS[st][lang]}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-2xl bg-[#111622] border border-slate-800 p-8 text-center text-xs text-slate-400">
          {lang === 'fa' ? 'در حال بارگذاری تراکنش‌ها...' : 'Loading payments ledger...'}
        </div>
      ) : payments.length === 0 ? (
        <div className="rounded-2xl bg-[#111622] border border-slate-800 p-8 text-center text-xs text-slate-400">
          {lang === 'fa' ? 'تراکنشی با این فیلتر یافت نشد.' : 'No payment records found.'}
        </div>
      ) : (
        <div className="space-y-3 min-w-0">
          {payments.map((pay) => {
            const isPending = pay.status === 'pending';
            const isApproved = pay.status === 'approved';
            const payIrr = pay.amountIrr ?? pay.amountToman * 10;
            const payTry = pay.amountTry ?? Number((pay.amountUsd * 34.5).toFixed(2));
            return (
              <div
                key={pay.id}
                className="rounded-2xl bg-[#111622] border border-slate-800 p-4 space-y-3 min-w-0"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span dir="ltr" className="px-2 py-0.5 rounded bg-slate-800 text-[#F7C300] font-mono text-xs font-bold">
                        {pay.referenceCode}
                      </span>
                      <span dir="ltr" className="px-2 py-0.5 rounded bg-[#090C12] border border-slate-700 text-slate-200 font-mono text-[11px]">
                        {lang === 'fa' ? 'سفارش:' : 'Order:'} {pay.orderNumber}
                      </span>
                      {pay.currencyCode && (
                        <span dir="ltr" className="px-2 py-0.5 rounded bg-slate-900 border border-[#F7C300]/40 text-[#F7C300] font-mono text-[10px] font-bold">
                          {pay.currencyCode}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                          isApproved
                            ? 'bg-emerald-950/80 border border-emerald-600/50 text-emerald-300'
                            : isPending
                            ? 'bg-amber-950/80 border border-amber-500/50 text-[#F7C300]'
                            : 'bg-rose-950/80 border border-rose-600/50 text-rose-300'
                        }`}
                      >
                        {PAY_STATUS_LABELS[pay.status][lang]}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                      <span className="font-bold text-white">{pay.payerName}</span>
                      <span dir="ltr" className="font-mono text-slate-400">
                        {pay.payerMobile}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-300">
                        <CreditCard className="w-3.5 h-3.5 text-[#F7C300]" />
                        {METHOD_LABELS[pay.paymentMethod]?.[lang] || pay.paymentMethod}
                      </span>
                      {pay.trackingCode && (
                        <span dir="ltr" className="font-mono text-[11px] text-sky-300">
                          Ref: {pay.trackingCode}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-end shrink-0 space-y-0.5">
                    <div className="text-sm sm:text-base font-black text-[#F7C300] font-mono tabular-nums">
                      {formatCurrencyAmount(pay.amountToman, 'IRT', lang)}
                    </div>
                    <div dir="ltr" className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {formatCurrencyAmount(payIrr, 'IRR', lang)} · ${pay.amountUsd.toFixed(2)} · ₺
                      {payTry.toFixed(2)}
                    </div>
                    <div dir="ltr" className="text-[10px] font-mono text-slate-500">
                      {pay.createdAt ? new Date(pay.createdAt).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-GB') : ''}
                    </div>
                  </div>
                </div>

                {pay.receiptUrl && (
                  <a
                    href={pay.receiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F7C300] hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{lang === 'fa' ? 'مشاهده تصویر رسید واریزی' : 'View Uploaded Receipt'}</span>
                  </a>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-800/80">
                  <input
                    type="text"
                    value={notesById[pay.id] ?? pay.notes ?? ''}
                    onChange={(e) => setNotesById((prev) => ({ ...prev, [pay.id]: e.target.value }))}
                    placeholder={
                      lang === 'fa'
                        ? 'یادداشت مالی یا شماره پیگیری بانکی...'
                        : 'Verification note or bank reference...'
                    }
                    className="flex-1 min-w-0 rounded-xl bg-[#090C12] border border-slate-700 px-3 py-1.5 text-xs text-white focus:border-[#F7C300] focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!isApproved && (
                      <button
                        type="button"
                        disabled={busyId === pay.id}
                        onClick={() => handleAction(pay, 'approve')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {lang === 'fa'
                            ? 'تایید پرداخت و نهایی‌سازی سفارش'
                            : lang === 'tr'
                            ? 'Ödemeyi Onayla & Siparişi Kesinleştir'
                            : 'Approve & Finalize Order'}
                        </span>
                      </button>
                    )}

                    {pay.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={busyId === pay.id}
                        onClick={() => handleAction(pay, 'reject')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-950/70 hover:bg-rose-900/70 border border-rose-700/60 text-rose-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>{lang === 'fa' ? 'رد پرداخت' : 'Reject'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
