import React, { useState } from 'react';
import { AlertCircle, Check, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { Language } from '../../types/store';
import { validateAdminPasswordChange } from '../../utils/adminLogic';

interface AdminAuthGateProps {
  lang: Language;
  needsSetup: boolean;
  onAdminLogin: (creds: {
    email?: string;
    password?: string;
    passcode?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onAdminSetup: (input: {
    email: string;
    fullName: string;
    password: string;
    confirmPassword: string;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onSuccessToast: (msg: string) => void;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  lang,
  needsSetup,
  onAdminLogin,
  onAdminSetup,
  onSuccessToast,
}) => {
  const [loginMode, setLoginMode] = useState<'account' | 'passcode'>('account');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('RENOARMAN Admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (needsSetup) {
        const res = await onAdminSetup({ email, fullName, password, confirmPassword });
        if (!res.ok) {
          setError(
            res.error ||
              (lang === 'fa' ? 'خطا در ثبت مدیر اصلی.' : 'Failed to create admin account.')
          );
        } else {
          setPassword('');
          setConfirmPassword('');
          onSuccessToast(
            res.message ||
              (lang === 'fa'
                ? 'حساب مدیر اصلی با موفقیت راه‌اندازی شد.'
                : 'Primary administrator account created.')
          );
        }
        return;
      }

      const res =
        loginMode === 'passcode'
          ? await onAdminLogin({ passcode })
          : await onAdminLogin({ email, password });

      if (!res.ok) {
        setError(
          res.error ||
            (lang === 'fa'
              ? 'احراز هویت مدیر ناموفق بود.'
              : lang === 'tr'
              ? 'Yönetici girişi başarısız.'
              : 'Administrator sign-in failed.')
        );
      } else {
        setPassword('');
        setPasscode('');
        onSuccessToast(
          lang === 'fa'
            ? 'ورود به پنل مدیریت رنوآرمان تایید شد.'
            : lang === 'tr'
            ? 'RENOARMAN yönetici oturumu açıldı.'
            : 'RENOARMAN administrator session active.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      data-testid="admin-auth-gate"
      className="max-w-md mx-auto my-8 rounded-2xl bg-[#111622] border border-[#F7C300]/40 p-6 space-y-5 shadow-2xl"
    >
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-[#F7C300]/15 border border-[#F7C300]/40 flex items-center justify-center shrink-0">
          {needsSetup ? (
            <ShieldCheck className="w-5 h-5 text-[#F7C300]" />
          ) : (
            <Lock className="w-5 h-5 text-[#F7C300]" />
          )}
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-black text-white">
            {needsSetup
              ? lang === 'fa'
                ? 'راه‌اندازی اولیه حساب مدیر رنوآرمان'
                : lang === 'tr'
                ? 'İlk Yönetici Hesabı Kurulumu'
                : 'First-Run Admin Account Setup'
              : lang === 'fa'
              ? 'ورود امن به پنل مدیریت رنوآرمان'
              : lang === 'tr'
              ? 'RENOARMAN Güvenli Yönetici Girişi'
              : 'RENOARMAN Secure Admin Sign-In'}
          </h2>
          <p className="text-xs text-slate-400">
            {needsSetup
              ? lang === 'fa'
                ? 'ایمیل و رمز عبور مدیر اصلی را تعیین کنید (ذخیره‌سازی امن هش‌شده در MySQL).'
                : lang === 'tr'
                ? 'Ana yönetici e-posta ve güçlü şifresini belirleyin.'
                : 'Claim the primary administrator email and strong password.'
              : lang === 'fa'
              ? 'دسترسی به renoarman.ir/admin فقط برای مدیران احراز هویت‌شده مجاز است.'
              : lang === 'tr'
              ? 'Yalnızca yetkili yöneticiler erişebilir.'
              : 'Protected server-side session required for /admin.'}
          </p>
        </div>
      </div>

      {!needsSetup && (
        <div className="grid grid-cols-2 gap-1.5 bg-[#090C12] p-1 rounded-xl border border-slate-800 text-xs font-bold">
          <button
            type="button"
            onClick={() => setLoginMode('account')}
            className={`py-2 rounded-lg cursor-pointer ${
              loginMode === 'account' ? 'btn-3d-amber' : 'text-slate-300'
            }`}
          >
            {lang === 'fa' ? 'ایمیل و رمز عبور' : lang === 'tr' ? 'E-posta & Şifre' : 'Email & Password'}
          </button>
          <button
            type="button"
            onClick={() => setLoginMode('passcode')}
            className={`py-2 rounded-lg cursor-pointer ${
              loginMode === 'passcode' ? 'btn-3d-amber' : 'text-slate-300'
            }`}
          >
            {lang === 'fa' ? 'کد عبور سرور' : lang === 'tr' ? 'Sunucu Kodu' : 'Server Passcode'}
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-rose-950/70 border border-rose-500/60 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        {needsSetup ? (
          <>
            <div>
              <label className="block font-bold text-slate-300 mb-1">
                {lang === 'fa' ? 'نام مدیر' : lang === 'tr' ? 'Yönetici Adı' : 'Admin Full Name'}
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-300 mb-1">
                {lang === 'fa' ? 'ایمیل مدیر' : lang === 'tr' ? 'Yönetici E-posta' : 'Admin Email'}
              </label>
              <input
                type="email"
                dir="ltr"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@renoarman.ir"
                className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-300 mb-1">
                {lang === 'fa' ? 'رمز عبور قوی (حداقل ۸ کاراکتر، حرف و عدد)' : 'Strong Password (8+ chars, letter & digit)'}
              </label>
              <input
                type="password"
                dir="ltr"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-300 mb-1">
                {lang === 'fa' ? 'تکرار رمز عبور' : 'Confirm Password'}
              </label>
              <input
                type="password"
                dir="ltr"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
              />
            </div>
          </>
        ) : loginMode === 'account' ? (
          <>
            <div>
              <label className="block font-bold text-slate-300 mb-1">
                {lang === 'fa' ? 'ایمیل مدیر' : lang === 'tr' ? 'Yönetici E-posta' : 'Admin Email'}
              </label>
              <input
                type="email"
                dir="ltr"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-300 mb-1">
                {lang === 'fa' ? 'رمز عبور' : lang === 'tr' ? 'Şifre' : 'Password'}
              </label>
              <input
                type="password"
                dir="ltr"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
              />
            </div>
          </>
        ) : (
          <div>
            <label className="block font-bold text-slate-300 mb-1">
              {lang === 'fa' ? 'کد عبور سرور مدیریت' : lang === 'tr' ? 'Sunucu Yönetici Kodu' : 'Server Admin Passcode'}
            </label>
            <input
              type="password"
              dir="ltr"
              required
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full py-2.5 rounded-xl btn-3d-amber font-extrabold text-xs cursor-pointer disabled:opacity-60"
        >
          {busy
            ? lang === 'fa'
              ? 'در حال بررسی...'
              : 'Verifying...'
            : needsSetup
            ? lang === 'fa'
              ? 'ثبت مدیر اصلی و ورود'
              : 'Create Admin & Sign In'
            : lang === 'fa'
            ? 'ورود به پنل مدیریت'
            : lang === 'tr'
            ? 'Yönetici Paneline Giriş'
            : 'Sign In to Admin Panel'}
        </button>
      </form>
    </section>
  );
};

interface AdminPasswordChangeCardProps {
  lang: Language;
  adminEmail: string | null;
  onChangeAdminPassword: (input: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onSuccessToast: (msg: string) => void;
}

export const AdminPasswordChangeCard: React.FC<AdminPasswordChangeCardProps> = ({
  lang,
  adminEmail,
  onChangeAdminPassword,
  onSuccessToast,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDoneMsg(null);

    const check = validateAdminPasswordChange({ currentPassword, newPassword, confirmPassword }, lang);
    if (!check.valid) {
      setError(check.error || 'Invalid password input.');
      return;
    }

    setSaving(true);
    try {
      const res = await onChangeAdminPassword({ currentPassword, newPassword, confirmPassword });
      if (!res.ok) {
        setError(res.error || (lang === 'fa' ? 'تغییر رمز عبور ناموفق بود.' : 'Password update failed.'));
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      const msg =
        res.message ||
        (lang === 'fa'
          ? 'رمز عبور پنل مدیریت با موفقیت تغییر و در MySQL ذخیره شد.'
          : 'Admin password changed and saved securely.');
      setDoneMsg(msg);
      onSuccessToast(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="admin-change-password-card"
      className="rounded-2xl bg-[#111622] border border-[#F7C300]/35 p-5 space-y-4 min-w-0"
    >
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#F7C300]/15 border border-[#F7C300]/40 flex items-center justify-center shrink-0">
          <KeyRound className="w-5 h-5 text-[#F7C300]" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-black text-white">
            {lang === 'fa'
              ? 'تغییر رمز عبور پنل مدیریت'
              : lang === 'tr'
              ? 'Yönetici Paneli Şifresini Değiştir'
              : 'Change Admin Panel Password'}
          </h3>
          <p className="text-xs text-slate-400">
            {lang === 'fa'
              ? `حساب فعال: ${adminEmail || 'admin@renoarman.com'} — ذخیره‌سازی هش‌شده خودکار در MySQL`
              : lang === 'tr'
              ? `Aktif yönetici: ${adminEmail || 'admin@renoarman.com'} — MySQL'de güvenli hash kaydı`
              : `Active admin: ${adminEmail || 'admin@renoarman.com'} — Automatic hashed persistence in MySQL`}
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-rose-950/70 border border-rose-500/60 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {doneMsg && (
        <div role="status" className="rounded-xl bg-emerald-950/70 border border-emerald-500/60 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{doneMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="min-w-0">
          <label className="block font-bold text-slate-300 mb-1">
            {lang === 'fa' ? 'رمز عبور فعلی' : lang === 'tr' ? 'Mevcut Şifre' : 'Current Password'}
          </label>
          <input
            type="password"
            dir="ltr"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
          />
        </div>
        <div className="min-w-0">
          <label className="block font-bold text-slate-300 mb-1">
            {lang === 'fa' ? 'رمز عبور جدید (حرف + عدد)' : lang === 'tr' ? 'Yeni Şifre (8+ karakter)' : 'New Password (8+ chars)'}
          </label>
          <input
            type="password"
            dir="ltr"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
          />
        </div>
        <div className="min-w-0">
          <label className="block font-bold text-slate-300 mb-1">
            {lang === 'fa' ? 'تکرار رمز عبور جدید' : lang === 'tr' ? 'Yeni Şifre Tekrarı' : 'Confirm New Password'}
          </label>
          <input
            type="password"
            dir="ltr"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
          />
        </div>

        <div className="md:col-span-3 flex justify-end pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl btn-3d-amber font-extrabold text-xs cursor-pointer disabled:opacity-60"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              {saving
                ? lang === 'fa'
                  ? 'در حال ذخیره...'
                  : 'Updating...'
                : lang === 'fa'
                ? 'ذخیره رمز عبور جدید مدیر'
                : lang === 'tr'
                ? 'Yeni Şifreyi Kaydet'
                : 'Save New Admin Password'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
