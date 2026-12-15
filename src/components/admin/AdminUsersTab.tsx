import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { AdminPagination, AdminUserDirectoryRecord, Language } from '../../types/store';
import { buildCsvContent } from '../../utils/adminLogic';
import { formatPriceByLanguage } from '../../utils/storeLogic';

interface AdminUsersTabProps {
  lang: Language;
  users: AdminUserDirectoryRecord[];
  pagination: AdminPagination;
  searchQuery: string;
  isLoading: boolean;
  onSearchChange: (q: string) => void;
  onPageChange: (page: number) => void;
  onResetUserPassword: (
    user: AdminUserDirectoryRecord,
    temporaryPassword: string
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminUsersTab: React.FC<AdminUsersTabProps> = ({
  lang,
  users,
  pagination,
  searchQuery,
  isLoading,
  onSearchChange,
  onPageChange,
  onResetUserPassword,
  onToast,
  onError,
}) => {
  const [resetTarget, setResetTarget] = useState<AdminUserDirectoryRecord | null>(null);
  const [tempPassword, setTempPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  const handleExportCsv = () => {
    const csv = buildCsvContent(
      ['ID', 'Full Name', 'Mobile', 'Email', 'Address', 'Orders Count', 'Total Spent (USD)', 'Registered At', 'Password Updated At'],
      users.map((u) => [
        u.id,
        u.fullName,
        u.mobile,
        u.email,
        u.fullAddress,
        u.ordersCount,
        u.totalSpentUsd.toFixed(2),
        u.createdAt,
        u.passwordUpdatedAt,
      ])
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `renoarman-users-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetBusy(true);
    try {
      const res = await onResetUserPassword(resetTarget, tempPassword);
      if (!res.ok) {
        onError(res.error || 'Failed to reset user password.');
      } else {
        onToast(
          res.message ||
            (lang === 'fa'
              ? 'رمز عبور موقت کاربر با موفقیت ثبت و همگام‌سازی شد.'
              : 'Temporary password updated and synced.')
        );
        setResetTarget(null);
        setTempPassword('');
      }
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <section data-testid="admin-users-tab" className="space-y-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111622] border border-slate-800 rounded-2xl p-4 min-w-0">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              lang === 'fa'
                ? 'جستجو با نام، موبایل، ایمیل یا آدرس کاربر...'
                : lang === 'tr'
                ? 'Ad, telefon, e-posta veya adres ara...'
                : 'Search by user name, mobile, email, or address...'
            }
            className="w-full rounded-xl bg-[#090C12] border border-slate-700 ps-9 pe-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#F7C300] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#090C12] border border-slate-800">
            <Users className="w-3.5 h-3.5 text-[#F7C300]" />
            <span>
              {lang === 'fa'
                ? `${pagination.totalItems || users.length} کاربر ثبت‌نامی`
                : `${pagination.totalItems || users.length} Registered Users`}
            </span>
          </span>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#F7C300]" />
            <span>{lang === 'fa' ? 'خروجی CSV کاربران' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {/* Security Policy Notice */}
      <div className="rounded-xl bg-[#0D1320] border border-[#F7C300]/25 px-4 py-2.5 text-[11px] sm:text-xs text-slate-300 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-[#F7C300] shrink-0" />
        <span>
          {lang === 'fa'
            ? 'سیاست امنیتی رمز عبور: رمزهای کاربران به‌صورت یک‌طرفه هش‌شده در MySQL نگهداری می‌شوند و هر تغییر رمز کاربر به‌صورت زنده در ستون همگام‌سازی نمایش داده می‌شود. جهت پشتیبانی می‌توانید رمز موقت امن تنظیم کنید.'
            : lang === 'tr'
            ? 'Şifre Güvenliği: Kullanıcı şifreleri MySQL veritabanında tek yönlü hash olarak saklanır. Müşteri şifresini değiştirdiğinde senkronizasyon zamanı anında güncellenir.'
            : 'Password Security Policy: Customer passwords are stored as one-way hashes in MySQL. Profile or password updates sync live; use Reset Temporary Password for instant support.'}
        </span>
      </div>

      {isLoading ? (
        <div className="rounded-2xl bg-[#111622] border border-slate-800 p-8 text-center text-xs text-slate-400">
          {lang === 'fa' ? 'در حال بارگذاری فهرست کاربران...' : 'Loading registered users...'}
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-2xl bg-[#111622] border border-slate-800 p-8 text-center text-xs text-slate-400">
          {lang === 'fa' ? 'کاربری با این مشخصات یافت نشد.' : 'No registered users match your search.'}
        </div>
      ) : (
        <div className="space-y-3 min-w-0">
          {users.map((user) => (
            <div
              key={user.id}
              className="rounded-2xl bg-[#111622] border border-slate-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0"
            >
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span dir="ltr" className="px-2 py-0.5 rounded bg-slate-800 text-[#F7C300] font-mono text-[11px] font-bold">
                    #{user.id}
                  </span>
                  <h3 className="text-sm font-black text-white">{user.fullName}</h3>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-950/70 border border-emerald-700/50 text-emerald-300 text-[10px] font-bold">
                    {lang === 'fa' ? 'رمز هش‌شده فعال' : lang === 'tr' ? 'Hash Aktif' : 'Hashed Active'}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800/90 text-slate-200 text-[10px] font-bold">
                    <ShoppingBag className="w-3 h-3 text-[#F7C300]" />
                    <span>
                      {user.ordersCount} {lang === 'fa' ? 'سفارش' : lang === 'tr' ? 'sipariş' : 'orders'} ·{' '}
                      {formatPriceByLanguage(user.totalSpentUsd, lang)}
                    </span>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs text-slate-300">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Mail className="w-3.5 h-3.5 text-[#F7C300] shrink-0" />
                    <span dir="ltr" className="font-mono truncate">
                      {user.email}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Phone className="w-3.5 h-3.5 text-[#F7C300] shrink-0" />
                    <span dir="ltr" className="font-mono">
                      {user.mobile}
                    </span>
                  </div>
                  <div className="flex items-start gap-1.5 min-w-0 sm:col-span-2 lg:col-span-1">
                    <MapPin className="w-3.5 h-3.5 text-[#F7C300] shrink-0 mt-0.5" />
                    <span className="text-slate-300 break-words">{user.fullAddress}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                  <span>
                    {lang === 'fa' ? 'تاریخ عضویت:' : 'Registered:'}{' '}
                    <span dir="ltr" className="font-mono text-slate-300">
                      {user.createdAt ? new Date(user.createdAt).toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-GB') : '—'}
                    </span>
                  </span>
                  <span>
                    {lang === 'fa' ? 'آخرین همگام‌سازی رمز عبور:' : 'Password Synced:'}{' '}
                    <span dir="ltr" className="font-mono text-emerald-300">
                      {user.passwordUpdatedAt
                        ? new Date(user.passwordUpdatedAt).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-GB')
                        : '—'}
                    </span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setResetTarget(user);
                    setTempPassword('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl btn-3d-dark border border-[#F7C300]/35 text-xs font-extrabold text-[#F7C300] cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'fa'
                      ? 'تنظیم رمز موقت'
                      : lang === 'tr'
                      ? 'Geçici Şifre Ata'
                      : 'Reset Password'}
                  </span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={!pagination.hasPrevPage}
            onClick={() => onPageChange(pagination.currentPage - 1)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#111622] border border-slate-700 text-xs font-bold disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
            <span>{lang === 'fa' ? 'قبلی' : 'Prev'}</span>
          </button>
          <span className="text-xs font-mono text-slate-300">
            {pagination.currentPage} / {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={!pagination.hasNextPage}
            onClick={() => onPageChange(pagination.currentPage + 1)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#111622] border border-slate-700 text-xs font-bold disabled:opacity-40 cursor-pointer"
          >
            <span>{lang === 'fa' ? 'بعدی' : 'Next'}</span>
            <ChevronLeft className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
          </button>
        </div>
      )}

      {/* Admin Temporary Password Modal */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#111622] border border-[#F7C300]/45 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#F7C300]" />
                <span>
                  {lang === 'fa'
                    ? `تنظیم رمز عبور موقت برای ${resetTarget.fullName}`
                    : `Set Temporary Password for ${resetTarget.fullName}`}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-400">
              <span dir="ltr" className="font-mono text-[#F7C300]">
                {resetTarget.email}
              </span>
            </p>
            <form onSubmit={handleResetSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  {lang === 'fa'
                    ? 'رمز عبور موقت جدید (حداقل ۸ کاراکتر، حرف و عدد)'
                    : 'New Temporary Password (8+ chars, letter & digit)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  minLength={8}
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  placeholder="RenoTemp2026"
                  className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 font-mono text-white focus:border-[#F7C300] focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer"
                >
                  {lang === 'fa' ? 'انصراف' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={resetBusy}
                  className="px-4 py-2 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {resetBusy
                    ? lang === 'fa'
                      ? 'در حال ثبت...'
                      : 'Saving...'
                    : lang === 'fa'
                    ? 'ذخیره و همگام‌سازی رمز'
                    : 'Save & Sync Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
