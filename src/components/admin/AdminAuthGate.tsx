import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
  UserCog,
} from 'lucide-react';
import { Language } from '../../types/store';
import {
  validateAdminPasswordChange,
  validateAdminProfileUpdate,
  validateAdminUsername,
} from '../../utils/adminLogic';

interface AdminAuthGateProps {
  lang: Language;
  needsSetup: boolean;
  hasPasscodeEnv?: boolean;
  statusError?: string | null;
  onAdminLogin: (creds: {
    username?: string;
    email?: string;
    password?: string;
    passcode?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onAdminSetup: (input: {
    username: string;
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
  hasPasscodeEnv = false,
  statusError = null,
  onAdminLogin,
  onAdminSetup,
  onSuccessToast,
}) => {
  const [loginMode, setLoginMode] = useState<'account' | 'passcode'>('account');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('RENOARMAN Admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hasPasscodeEnv && loginMode === 'passcode') {
      setLoginMode('account');
    }
  }, [hasPasscodeEnv, loginMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (needsSetup) {
      const userCheck = validateAdminUsername(username, lang);
      if (!userCheck.valid) {
        setError(userCheck.error || 'Invalid username.');
        return;
      }
    }

    setBusy(true);
    try {
      if (needsSetup) {
        const res = await onAdminSetup({
          username,
          email,
          fullName,
          password,
          confirmPassword,
        });
        if (!res.ok) {
          setError(
            res.error ||
              (lang === 'fa'
                ? 'خطا در ثبت حساب مدیر اصلی.'
                : lang === 'tr'
                ? 'Yönetici hesabı oluşturulamadı.'
                : 'Failed to create admin account.')
          );
        } else {
          setPassword('');
          setConfirmPassword('');
          onSuccessToast(
            res.message ||
              (lang === 'fa'
                ? 'حساب مدیر اصلی با موفقیت راه‌اندازی شد.'
                : lang === 'tr'
                ? 'Ana yönetici hesabı oluşturuldu.'
                : 'Primary administrator account created.')
          );
        }
        return;
      }

      const res =
        loginMode === 'passcode'
          ? await onAdminLogin({ passcode })
          : await onAdminLogin({ username, password });

      if (!res.ok) {
        setError(
          res.error ||
            (lang === 'fa'
              ? 'نام کاربری یا رمز عبور مدیر نادرست است.'
              : lang === 'tr'
              ? 'Yönetici kullanıcı adı veya şifresi hatalı.'
              : 'Invalid administrator username or password.')
        );
      } else {
        setPassword('');
        setPasscode('');
        onSuccessToast(
          lang === 'fa'
            ? 'ورود امن به پنل مدیریت رنوآرمان تایید شد.'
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
      className="w-full max-w-md mx-auto my-6 sm:my-10 rounded-2xl bg-[#111622] border border-[#F7C300]/40 p-5 sm:p-6 space-y-5 shadow-2xl min-w-0"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-11 h-11 rounded-xl bg-[#F7C300]/15 border border-[#F7C300]/40 flex items-center justify-center shrink-0">
          {needsSetup ? (
            <ShieldCheck className="w-5 h-5 text-[#F7C300]" />
          ) : (
            <Lock className="w-5 h-5 text-[#F7C300]" />
          )}
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-black text-white break-words">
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
          <p className="text-xs text-slate-400 break-words">
            {needsSetup
              ? lang === 'fa'
                ? 'نام کاربری و رمز عبور مدیر اصلی را تعیین کنید. پس از ثبت، مسیر راه‌اندازی به‌صورت دائم قفل می‌شود.'
                : lang === 'tr'
                ? 'Ana yönetici kullanıcı adı ve güçlü şifresini belirleyin. Kurulum tamamlanınca kilitlenir.'
                : 'Claim the primary admin username and strong password. Setup locks permanently once created.'
              : lang === 'fa'
              ? 'برای ورود به renoarman.ir/admin، نام کاربری و رمز عبور مدیر را وارد کنید.'
              : lang === 'tr'
              ? 'renoarman.ir/admin erişimi için yönetici kullanıcı adı ve şifrenizi girin.'
              : 'Enter your administrator username and password to access renoarman.ir/admin.'}
          </p>
        </div>
      </div>

      {!needsSetup && hasPasscodeEnv && (
        <div className="grid grid-cols-2 gap-1.5 bg-[#090C12] p-1 rounded-xl border border-slate-800 text-xs font-bold">
          <button
            type="button"
            onClick={() => setLoginMode('account')}
            className={`py-2 rounded-lg cursor-pointer ${
              loginMode === 'account' ? 'btn-3d-amber' : 'text-slate-300'
            }`}
          >
            {lang === 'fa' ? 'نام کاربری و رمز' : lang === 'tr' ? 'Kullanıcı & Şifre' : 'Username & Password'}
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

      {(error || statusError) && (
        <div
          role="alert"
          data-testid="admin-auth-error"
          className="rounded-xl bg-rose-950/70 border border-rose-500/60 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          <span className="break-words">{error || statusError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
        {needsSetup ? (
          <>
            <div>
              <label htmlFor="admin-setup-username" className="block font-bold text-slate-300 mb-1">
                {lang === 'fa' ? 'نام کاربری مدیر (انگلیسی)' : lang === 'tr' ? 'Yönetici Kullanıcı Adı' : 'Admin Username'}
              </label>
              <input
                id="admin-setup-username"
                data-testid="admin-setup-username"
                type="text"
                dir="ltr"
                autoComplete="username"
                required
                minLength={3}
                maxLength={64}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="admin-setup-fullname" className="block font-bold text-slate-300 mb-1">
                {lang === 'fa' ? 'نام نمایشی مدیر' : lang === 'tr' ? 'Yönetici Görünen Adı' : 'Admin Display Name'}
              </label>
              <input
                id="admin-setup-fullname"
                data-testid="admin-setup-fullname"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="admin-setup-email" className="block font-bold text-slate-300 mb-1">
                {lang === 'fa' ? 'ایمیل مدیر' : lang === 'tr' ? 'Yönetici E-posta' : 'Admin Email'}
              </label>
              <input
                id="admin-setup-email"
                data-testid="admin-setup-email"
                type="email"
                dir="ltr"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@renoarman.ir"
                className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="admin-setup-password" className="block font-bold text-slate-300 mb-1">
                {lang === 'fa'
                  ? 'رمز عبور قوی (حداقل ۸ کاراکتر، حرف انگلیسی و عدد)'
                  : lang === 'tr'
                  ? 'Güçlü Şifre (en az 8 karakter, harf ve rakam)'
                  : 'Strong Password (8+ chars, letter & number)'}
              </label>
              <div className="relative">
                <input
                  id="admin-setup-password"
                  data-testid="admin-setup-password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl bg-[#090C12] border border-slate-700 pl-3 pr-10 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-2 flex items-center px-1.5 text-slate-400 hover:text-[#F7C300] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="admin-setup-confirm" className="block font-bold text-slate-300 mb-1">
                {lang === 'fa' ? 'تکرار رمز عبور' : lang === 'tr' ? 'Şifre Tekrarı' : 'Confirm Password'}
              </label>
              <input
                id="admin-setup-confirm"
                data-testid="admin-setup-confirm"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete="new-password"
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
              <label htmlFor="admin-login-username" className="block font-bold text-slate-300 mb-1">
                {lang === 'fa'
                  ? 'نام کاربری (یا ایمیل مدیر)'
                  : lang === 'tr'
                  ? 'Kullanıcı Adı (veya Yönetici E-posta)'
                  : 'Username (or Admin Email)'}
              </label>
              <input
                id="admin-login-username"
                data-testid="admin-login-username"
                type="text"
                dir="ltr"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="admin-login-password" className="block font-bold text-slate-300 mb-1">
                {lang === 'fa' ? 'رمز عبور' : lang === 'tr' ? 'Şifre' : 'Password'}
              </label>
              <div className="relative">
                <input
                  id="admin-login-password"
                  data-testid="admin-login-password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl bg-[#090C12] border border-slate-700 pl-3 pr-10 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-2 flex items-center px-1.5 text-slate-400 hover:text-[#F7C300] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </>
        ) : (
          <div>
            <label htmlFor="admin-login-passcode" className="block font-bold text-slate-300 mb-1">
              {lang === 'fa' ? 'کد عبور سرور مدیریت' : lang === 'tr' ? 'Sunucu Yönetici Kodu' : 'Server Admin Passcode'}
            </label>
            <input
              id="admin-login-passcode"
              data-testid="admin-login-passcode"
              type="password"
              dir="ltr"
              autoComplete="current-password"
              required
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
            />
          </div>
        )}

        <button
          type="submit"
          data-testid="admin-login-submit"
          disabled={busy}
          className="w-full py-2.5 rounded-xl btn-3d-amber font-extrabold text-xs cursor-pointer disabled:opacity-60"
        >
          {busy
            ? lang === 'fa'
              ? 'در حال بررسی...'
              : lang === 'tr'
              ? 'Doğrulanıyor...'
              : 'Verifying...'
            : needsSetup
            ? lang === 'fa'
              ? 'ثبت مدیر اصلی و ورود'
              : lang === 'tr'
              ? 'Yöneticiyi Oluştur ve Giriş Yap'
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

interface AdminProfileCardProps {
  lang: Language;
  adminUsername: string | null;
  adminFullName: string | null;
  adminEmail: string | null;
  onUpdateAdminProfile: (input: {
    username: string;
    fullName: string;
  }) => Promise<{ ok: boolean; username?: string; fullName?: string; message?: string; error?: string }>;
  onSuccessToast: (msg: string) => void;
}

export const AdminProfileCard: React.FC<AdminProfileCardProps> = ({
  lang,
  adminUsername,
  adminFullName,
  adminEmail,
  onUpdateAdminProfile,
  onSuccessToast,
}) => {
  const [username, setUsername] = useState(adminUsername || 'admin');
  const [fullName, setFullName] = useState(adminFullName || 'RENOARMAN Admin');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  useEffect(() => {
    if (adminUsername) setUsername(adminUsername);
  }, [adminUsername]);

  useEffect(() => {
    if (adminFullName) setFullName(adminFullName);
  }, [adminFullName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDoneMsg(null);

    const check = validateAdminProfileUpdate({ username, fullName }, lang);
    if (!check.valid) {
      setError(check.error || 'Invalid profile input.');
      return;
    }

    setSaving(true);
    try {
      const res = await onUpdateAdminProfile({
        username: check.username,
        fullName: check.fullName,
      });
      if (!res.ok) {
        setError(
          res.error ||
            (lang === 'fa'
              ? 'به‌روزرسانی پروفایل مدیر ناموفق بود.'
              : lang === 'tr'
              ? 'Yönetici profili güncellenemedi.'
              : 'Failed to update admin profile.')
        );
        return;
      }
      if (res.username) setUsername(res.username);
      if (res.fullName) setFullName(res.fullName);
      const msg =
        res.message ||
        (lang === 'fa'
          ? 'نام نمایشی و نام کاربری مدیر با موفقیت ذخیره شد.'
          : lang === 'tr'
          ? 'Yönetici görünen adı ve kullanıcı adı güncellendi.'
          : 'Admin display name and username updated successfully.');
      setDoneMsg(msg);
      onSuccessToast(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="admin-profile-card"
      className="rounded-2xl bg-[#111622] border border-slate-700/80 p-5 space-y-4 min-w-0"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-[#F7C300]/15 border border-[#F7C300]/40 flex items-center justify-center shrink-0">
          <UserCog className="w-5 h-5 text-[#F7C300]" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-black text-white">
            {lang === 'fa'
              ? 'پروفایل و نام کاربری مدیر'
              : lang === 'tr'
              ? 'Yönetici Profili ve Kullanıcı Adı'
              : 'Admin Profile & Username'}
          </h3>
          <p className="text-xs text-slate-400 break-words">
            {lang === 'fa'
              ? `ایمیل ثبت‌شده: ${adminEmail || 'admin@renoarman.com'} — تغییر نام کاربری باعث صدور نشست امن جدید و ثبت در گزارش فعالیت می‌شود.`
              : lang === 'tr'
              ? `Kayıtlı e-posta: ${adminEmail || 'admin@renoarman.com'} — Kullanıcı adı güncellemesi oturumu yeniler ve denetim kaydına işlenir.`
              : `Registered email: ${adminEmail || 'admin@renoarman.com'} — Updating username rotates the active session and writes an audit entry.`}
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

      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="min-w-0">
          <label htmlFor="admin-profile-fullname" className="block font-bold text-slate-300 mb-1">
            {lang === 'fa' ? 'نام نمایشی مدیر' : lang === 'tr' ? 'Görünen Ad' : 'Display Name'}
          </label>
          <input
            id="admin-profile-fullname"
            data-testid="admin-profile-fullname"
            type="text"
            required
            minLength={2}
            maxLength={120}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="admin-profile-username" className="block font-bold text-slate-300 mb-1">
            {lang === 'fa' ? 'نام کاربری ورود (انگلیسی)' : lang === 'tr' ? 'Giriş Kullanıcı Adı' : 'Login Username'}
          </label>
          <input
            id="admin-profile-username"
            data-testid="admin-profile-username"
            type="text"
            dir="ltr"
            required
            minLength={3}
            maxLength={64}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
          />
        </div>
        <div className="md:col-span-2 flex justify-end pt-1">
          <button
            type="submit"
            data-testid="admin-profile-save-btn"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl btn-3d-amber font-extrabold text-xs cursor-pointer disabled:opacity-60"
          >
            <UserCheck className="w-4 h-4" />
            <span>
              {saving
                ? lang === 'fa'
                  ? 'در حال ذخیره...'
                  : lang === 'tr'
                  ? 'Kaydediliyor...'
                  : 'Saving...'
                : lang === 'fa'
                ? 'ذخیره نام و نام کاربری'
                : lang === 'tr'
                ? 'Profili Güncelle'
                : 'Save Profile & Username'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};

interface AdminPasswordChangeCardProps {
  lang: Language;
  adminUsername?: string | null;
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
  adminUsername,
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

  const identityLabel = adminUsername
    ? `@${adminUsername} (${adminEmail || 'admin@renoarman.com'})`
    : adminEmail || 'admin@renoarman.com';

  return (
    <div
      data-testid="admin-change-password-card"
      className="rounded-2xl bg-[#111622] border border-[#F7C300]/35 p-5 space-y-4 min-w-0"
    >
      <div className="flex items-center gap-3 min-w-0">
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
          <p className="text-xs text-slate-400 break-words">
            {lang === 'fa'
              ? `حساب فعال: ${identityLabel} — ذخیره‌سازی هش‌شده خودکار در MySQL`
              : lang === 'tr'
              ? `Aktif yönetici: ${identityLabel} — MySQL'de güvenli hash kaydı`
              : `Active admin: ${identityLabel} — Automatic hashed persistence in MySQL`}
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
          <label htmlFor="admin-current-password" className="block font-bold text-slate-300 mb-1">
            {lang === 'fa' ? 'رمز عبور فعلی' : lang === 'tr' ? 'Mevcut Şifre' : 'Current Password'}
          </label>
          <input
            id="admin-current-password"
            data-testid="admin-current-password"
            type="password"
            dir="ltr"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="admin-new-password" className="block font-bold text-slate-300 mb-1">
            {lang === 'fa' ? 'رمز عبور جدید (حرف + عدد)' : lang === 'tr' ? 'Yeni Şifre (8+ karakter)' : 'New Password (8+ chars)'}
          </label>
          <input
            id="admin-new-password"
            data-testid="admin-new-password"
            type="password"
            dir="ltr"
            autoComplete="new-password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-xl bg-[#090C12] border border-slate-700 px-3 py-2.5 text-white focus:border-[#F7C300] focus:outline-none"
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="admin-confirm-password" className="block font-bold text-slate-300 mb-1">
            {lang === 'fa' ? 'تکرار رمز عبور جدید' : lang === 'tr' ? 'Yeni Şifre Tekrarı' : 'Confirm New Password'}
          </label>
          <input
            id="admin-confirm-password"
            data-testid="admin-confirm-password"
            type="password"
            dir="ltr"
            autoComplete="new-password"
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
            data-testid="admin-change-password-btn"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl btn-3d-amber font-extrabold text-xs cursor-pointer disabled:opacity-60"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              {saving
                ? lang === 'fa'
                  ? 'در حال ذخیره...'
                  : lang === 'tr'
                  ? 'Güncelleniyor...'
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
