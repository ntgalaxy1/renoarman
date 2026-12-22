import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  PackageCheck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  CurrencyRates,
  CustomerAccount,
  CustomerOrder,
  Language,
  ProfileUpdateInput,
  RegistrationInput,
} from '../types/store';
import { UIStrings } from '../data/translations';
import {
  validateForgotPasswordInput,
  validateLoginInput,
  validateProfileUpdateInput,
  validateRegistrationInput,
  validateResetPasswordInput,
} from '../utils/storeLogic';
import { formatCurrencyAmount, pickAmountByCurrency } from '../utils/currencyLogic';
import { ApiAuthResponse, ApiMessageResponse } from '../services/apiService';

export type AuthTab = 'register' | 'login' | 'forgot';

interface AuthAccountModalProps {
  isOpen: boolean;
  initialTab?: AuthTab;
  lang: Language;
  currency: CurrencyCode;
  currencyRates: CurrencyRates;
  t: UIStrings;
  currentUser: CustomerAccount | null;
  orders: CustomerOrder[];
  onClose: () => void;
  onRegister: (input: RegistrationInput) => Promise<ApiAuthResponse>;
  onLogin: (email: string, password: string) => Promise<ApiAuthResponse>;
  onForgotPasswordRequest: (email: string) => Promise<ApiMessageResponse>;
  onResetPassword: (
    email: string,
    resetToken: string,
    newPassword: string
  ) => Promise<ApiMessageResponse>;
  onUpdateProfile: (input: ProfileUpdateInput) => Promise<ApiAuthResponse>;
  onLogout: () => void;
}

export const AuthAccountModal: React.FC<AuthAccountModalProps> = ({
  isOpen,
  initialTab = 'register',
  lang,
  currency,
  currencyRates,
  t,
  currentUser,
  orders,
  onClose,
  onRegister,
  onLogin,
  onForgotPasswordRequest,
  onResetPassword,
  onUpdateProfile,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<AuthTab>(initialTab);
  const [isBusy, setIsBusy] = useState(false);

  // Registration Form State (5 mandatory fields)
  const [regForm, setRegForm] = useState<RegistrationInput>({
    fullName: '',
    mobileNumber: '',
    fullAddress: '',
    email: '',
    password: '',
  });
  const [regErrors, setRegErrors] = useState<Partial<Record<keyof RegistrationInput, string>>>({});
  const [regFormError, setRegFormError] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Login Form State (Email as username + Password)
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Forgot & Reset Password State (/api/auth/forgot-password.php & /api/auth/reset-password.php)
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');

  // Authenticated Customer Profile State
  const [profileForm, setProfileForm] = useState<ProfileUpdateInput>({
    fullName: currentUser?.fullName || '',
    mobileNumber: currentUser?.mobileNumber || '',
    fullAddress: currentUser?.fullAddress || '',
  });
  const [profileErrors, setProfileErrors] = useState<
    Partial<Record<keyof RegistrationInput, string>>
  >({});
  const [profileFormError, setProfileFormError] = useState('');
  const [profileSavedToast, setProfileSavedToast] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (currentUser) {
      setProfileForm({
        fullName: currentUser.fullName,
        mobileNumber: currentUser.mobileNumber,
        fullAddress: currentUser.fullAddress,
      });
      setProfileErrors({});
    }
  }, [currentUser]);

  if (!isOpen) return null;

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegFormError('');
    const validation = validateRegistrationInput(regForm, lang);
    if (!validation.valid) {
      setRegErrors(validation.errors);
      return;
    }
    setRegErrors({});
    setIsBusy(true);
    try {
      const res = await onRegister(regForm);
      if (!res.ok) {
        if (res.fieldErrors) setRegErrors(res.fieldErrors);
        if (res.error) setRegFormError(res.error);
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const normalizedEmail = loginEmail.trim().toLowerCase();
    const validation = validateLoginInput(normalizedEmail, loginPassword, lang);
    if (!validation.valid) {
      setLoginError(validation.error || '');
      return;
    }
    setIsBusy(true);
    try {
      const res = await onLogin(normalizedEmail, loginPassword);
      if (!res.ok && res.error) {
        setLoginError(res.error);
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleSendRecoveryCode = async () => {
    setForgotError('');
    setForgotSuccess('');
    const normalizedEmail = forgotEmail.trim().toLowerCase();
    const validation = validateForgotPasswordInput(normalizedEmail, lang);
    if (!validation.valid) {
      setForgotError(validation.error || '');
      return;
    }
    setIsBusy(true);
    try {
      const res = await onForgotPasswordRequest(normalizedEmail);
      if (!res.ok && res.error) {
        setForgotError(res.error);
        return;
      }
      setForgotSuccess(res.message || t.resetSuccessMsg);
    } finally {
      setIsBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotSuccess('');
    const normalizedEmail = forgotEmail.trim().toLowerCase();
    const cleanToken = resetToken.trim();
    const validation = validateResetPasswordInput(
      normalizedEmail,
      cleanToken,
      forgotNewPassword,
      lang
    );
    if (!validation.valid) {
      setForgotError(validation.error || '');
      return;
    }
    setIsBusy(true);
    try {
      const res = await onResetPassword(normalizedEmail, cleanToken, forgotNewPassword);
      if (!res.ok && res.error) {
        setForgotError(res.error);
        return;
      }
      setForgotSuccess(res.message || t.resetSuccessMsg);
      setLoginEmail(normalizedEmail);
      setResetToken('');
      setForgotNewPassword('');
    } finally {
      setIsBusy(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSavedToast(false);
    setProfileFormError('');
    const validation = validateProfileUpdateInput(profileForm, lang);
    if (!validation.valid) {
      setProfileErrors(validation.errors);
      return;
    }
    setProfileErrors({});
    setIsBusy(true);
    try {
      const res = await onUpdateProfile(profileForm);
      if (res.ok) {
        setProfileSavedToast(true);
        setTimeout(() => setProfileSavedToast(false), 3000);
      } else {
        if (res.fieldErrors) setProfileErrors(res.fieldErrors);
        if (res.error) setProfileFormError(res.error);
      }
    } finally {
      setIsBusy(false);
    }
  };

  const userOrders = currentUser
    ? orders.filter((o) => o.customerEmail.toLowerCase() === currentUser.email.toLowerCase())
    : [];

  const sendCodeLabel =
    lang === 'fa'
      ? 'ارسال کد بازیابی به ایمیل'
      : lang === 'tr'
      ? 'Sıfırlama Kodunu Gönder'
      : 'Send Reset Token';

  const resetTokenLabel =
    lang === 'fa'
      ? 'کد بازیابی ایمیل (Reset Token)'
      : lang === 'tr'
      ? 'E-posta Sıfırlama Kodu (Reset Token)'
      : 'Email Reset Token';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-heading"
      className="fixed inset-0 z-50 dvh-modal-overlay flex items-center justify-center bg-slate-950/75 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl rounded-lg bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92dvh] flex flex-col min-w-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-4 bg-[#0F172A] text-white border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <UserCheck className="w-5 h-5 text-[#FFCC00] shrink-0" />
            <h2 id="auth-modal-heading" className="text-sm sm:text-base font-bold truncate">
              {currentUser ? t.profileTitle : t.brandName}
            </h2>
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

        {/* Authenticated Customer Profile & Order History */}
        {currentUser ? (
          <div className="p-4 sm:p-8 space-y-6 sm:space-y-8 overflow-y-auto min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">{t.profileSubtitle}</p>
                <div className="mt-1 text-xs sm:text-sm font-mono text-slate-800">
                  {currentUser.email}
                </div>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md btn-3d-light text-xs font-semibold cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t.logoutBtn}</span>
              </button>
            </div>

            <form onSubmit={handleProfileSave} className="space-y-4 min-w-0">
              {/* Read-only Email Username */}
              <div>
                <label
                  htmlFor="profile-email-readonly"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {t.profileEmailReadonlyHint}
                </label>
                <input
                  id="profile-email-readonly"
                  type="email"
                  value={currentUser.email}
                  readOnly
                  disabled
                  className="w-full rounded-md border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm font-mono text-slate-600 cursor-not-allowed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                <div>
                  <label
                    htmlFor="profile-fullname"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    {t.fieldFullName}
                  </label>
                  <input
                    id="profile-fullname"
                    type="text"
                    value={profileForm.fullName}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, fullName: e.target.value }))
                    }
                    className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none"
                  />
                  {profileErrors.fullName && (
                    <p className="mt-1 text-xs text-red-600">{profileErrors.fullName}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="profile-mobile"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    {t.fieldMobile}
                  </label>
                  <input
                    id="profile-mobile"
                    type="tel"
                    dir="ltr"
                    value={profileForm.mobileNumber}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, mobileNumber: e.target.value }))
                    }
                    className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#0F172A] focus:outline-none"
                  />
                  {profileErrors.mobileNumber && (
                    <p className="mt-1 text-xs text-red-600">{profileErrors.mobileNumber}</p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-address"
                  className="block text-xs font-semibold text-slate-800 mb-1"
                >
                  {t.fieldAddress}
                </label>
                <textarea
                  id="profile-address"
                  rows={2}
                  value={profileForm.fullAddress}
                  onChange={(e) =>
                    setProfileForm((prev) => ({ ...prev, fullAddress: e.target.value }))
                  }
                  className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none"
                />
                {profileErrors.fullAddress && (
                  <p className="mt-1 text-xs text-red-600">{profileErrors.fullAddress}</p>
                )}
              </div>

              {profileFormError && (
                <div className="rounded-md bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700 break-words">
                  {profileFormError}
                </div>
              )}

              {profileSavedToast && (
                <div className="flex items-center gap-2 rounded-md bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{t.profileSavedMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="px-5 py-2.5 rounded-md btn-3d-amber font-bold text-xs sm:text-sm disabled:opacity-60 cursor-pointer"
              >
                {t.saveProfileBtn}
              </button>
            </form>

            {/* Customer Order History */}
            <div className="pt-6 border-t border-slate-200 min-w-0">
              <div className="flex items-center gap-2 mb-3">
                <PackageCheck className="w-4 h-4 text-slate-700 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900">{t.orderHistoryTitle}</h3>
              </div>

              {userOrders.length === 0 ? (
                <p className="text-xs text-slate-500">{t.noOrdersText}</p>
              ) : (
                <div className="space-y-3">
                  {userOrders.map((order) => {
                    const orderCur: CurrencyCode = order.currencyCode || currency;
                    const irt = order.totalIrt ?? Math.round(order.totalUsd * currencyRates.usdToIrt);
                    const irr = order.totalIrr ?? irt * 10;
                    const tryVal = order.totalTry ?? Number((order.totalUsd * currencyRates.usdToTry).toFixed(2));
                    const primaryAmt = pickAmountByCurrency(
                      { usd: order.totalUsd, irt, irr, tryAmount: tryVal },
                      orderCur
                    );
                    return (
                      <div
                        key={order.orderId}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:p-4 text-xs space-y-2 min-w-0"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-bold text-slate-900">
                            {order.orderId}
                          </span>
                          <span className="text-emerald-700 font-semibold uppercase text-[11px]">
                            {order.status}
                          </span>
                        </div>
                        <div className="text-slate-600">{order.deliveryAddress}</div>
                        <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 font-semibold text-slate-900">
                          <span>
                            {order.items.reduce((sum, i) => sum + i.quantity, 0)} OEM Parts ({orderCur})
                          </span>
                          <span className="font-mono tabular-nums">
                            {formatCurrencyAmount(primaryAmt, orderCur, lang)}
                          </span>
                        </div>
                        <div
                          dir="ltr"
                          className="text-[10.5px] font-mono tabular-nums text-slate-500 flex flex-wrap justify-end gap-x-2"
                        >
                          <span>{formatCurrencyAmount(irt, 'IRT', lang)}</span>
                          <span>·</span>
                          <span>{formatCurrencyAmount(order.totalUsd, 'USD', lang)}</span>
                          <span>·</span>
                          <span>{formatCurrencyAmount(tryVal, 'TRY', lang)}</span>
                        </div>
                        <div
                          dir="ltr"
                          className="text-[10px] font-mono tabular-nums text-slate-500 text-end"
                        >
                          1 USD = {Math.round(order.exchangeRateIrt ?? currencyRates.usdToIrt).toLocaleString('en-US')} IRT · 1 TRY ={' '}
                          {Math.round(
                            order.exchangeRateTryIrt ??
                              (order.exchangeRateIrt ?? currencyRates.usdToIrt) /
                                Math.max(0.01, order.exchangeRateTry ?? currencyRates.usdToTry)
                          ).toLocaleString('en-US')}{' '}
                          IRT
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Unauthenticated View: Register | Login | Forgot Password Tabs */
          <div className="p-4 sm:p-8 overflow-y-auto min-w-0">
            <div
              role="tablist"
              className="flex flex-wrap sm:grid sm:grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg mb-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'register'}
                onClick={() => setActiveTab('register')}
                className={`flex-1 py-2 px-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  activeTab === 'register'
                    ? 'bg-[#0F172A] text-[#FFCC00] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.authModalRegisterTab}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'login'}
                onClick={() => setActiveTab('login')}
                className={`flex-1 py-2 px-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  activeTab === 'login'
                    ? 'bg-[#0F172A] text-[#FFCC00] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.authModalLoginTab}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'forgot'}
                onClick={() => setActiveTab('forgot')}
                className={`flex-1 py-2 px-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  activeTab === 'forgot'
                    ? 'bg-[#0F172A] text-[#FFCC00] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.authModalForgotTab}
              </button>
            </div>

            {/* TAB 1: MANDATORY 5-FIELD CUSTOMER REGISTRATION */}
            {activeTab === 'register' && (
              <form onSubmit={handleRegisterSubmit} noValidate className="space-y-4 min-w-0">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    {t.registerTitle}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">{t.registerSubtitle}</p>
                </div>

                {regFormError && (
                  <div className="rounded-md bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                    {regFormError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                  {/* 1. Full Name */}
                  <div>
                    <label
                      htmlFor="reg-fullname"
                      className="block text-xs font-semibold text-slate-800 mb-1"
                    >
                      1. {t.fieldFullName} *
                    </label>
                    <input
                      id="reg-fullname"
                      type="text"
                      required
                      placeholder={t.fieldFullNamePlaceholder}
                      value={regForm.fullName}
                      onChange={(e) =>
                        setRegForm((prev) => ({ ...prev, fullName: e.target.value }))
                      }
                      className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none"
                    />
                    {regErrors.fullName && (
                      <p className="mt-1 text-xs text-red-600">{regErrors.fullName}</p>
                    )}
                  </div>

                  {/* 2. Mobile Number */}
                  <div>
                    <label
                      htmlFor="reg-mobile"
                      className="block text-xs font-semibold text-slate-800 mb-1"
                    >
                      2. {t.fieldMobile} *
                    </label>
                    <input
                      id="reg-mobile"
                      type="tel"
                      dir="ltr"
                      required
                      placeholder={t.fieldMobilePlaceholder}
                      value={regForm.mobileNumber}
                      onChange={(e) =>
                        setRegForm((prev) => ({ ...prev, mobileNumber: e.target.value }))
                      }
                      className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#0F172A] focus:outline-none"
                    />
                    {regErrors.mobileNumber && (
                      <p className="mt-1 text-xs text-red-600">{regErrors.mobileNumber}</p>
                    )}
                  </div>
                </div>

                {/* 3. Full Address */}
                <div>
                  <label
                    htmlFor="reg-address"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    3. {t.fieldAddress} *
                  </label>
                  <textarea
                    id="reg-address"
                    rows={2}
                    required
                    placeholder={t.fieldAddressPlaceholder}
                    value={regForm.fullAddress}
                    onChange={(e) =>
                      setRegForm((prev) => ({ ...prev, fullAddress: e.target.value }))
                    }
                    className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0F172A] focus:outline-none"
                  />
                  {regErrors.fullAddress && (
                    <p className="mt-1 text-xs text-red-600">{regErrors.fullAddress}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                  {/* 4. Email Address (Login Username & Recovery) */}
                  <div>
                    <label
                      htmlFor="reg-email"
                      className="block text-xs font-semibold text-slate-800 mb-1"
                    >
                      4. {t.fieldEmail} *
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      dir="ltr"
                      required
                      placeholder={t.fieldEmailPlaceholder}
                      value={regForm.email}
                      onChange={(e) =>
                        setRegForm((prev) => ({ ...prev, email: e.target.value }))
                      }
                      className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#0F172A] focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">{t.fieldEmailHint}</p>
                    {regErrors.email && (
                      <p className="mt-1 text-xs text-red-600">{regErrors.email}</p>
                    )}
                  </div>

                  {/* 5. Password with Visibility Toggle */}
                  <div>
                    <label
                      htmlFor="reg-password"
                      className="block text-xs font-semibold text-slate-800 mb-1"
                    >
                      5. {t.fieldPassword} *
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        type={showRegPassword ? 'text' : 'password'}
                        dir="ltr"
                        required
                        placeholder={t.fieldPasswordPlaceholder}
                        value={regForm.password}
                        onChange={(e) =>
                          setRegForm((prev) => ({ ...prev, password: e.target.value }))
                        }
                        className="w-full rounded-md border border-slate-300 px-3.5 py-2 pe-10 text-sm font-mono text-slate-900 focus:border-[#0F172A] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((v) => !v)}
                        aria-label={showRegPassword ? t.hidePassword : t.showPassword}
                        className="absolute inset-y-0 right-2 flex items-center px-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showRegPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">{t.fieldPasswordHint}</p>
                    {regErrors.password && (
                      <p className="mt-1 text-xs text-red-600">{regErrors.password}</p>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full py-3 px-5 rounded-md btn-3d-amber font-bold text-sm disabled:opacity-60 cursor-pointer"
                >
                  {t.registerSubmitBtn}
                </button>
              </form>
            )}

            {/* TAB 2: LOGIN WITH REGISTERED EMAIL & PASSWORD */}
            {activeTab === 'login' && (
              <form onSubmit={handleLoginSubmit} noValidate className="space-y-4 min-w-0">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">{t.loginTitle}</h3>
                  <p className="mt-1 text-xs text-slate-600">{t.loginSubtitle}</p>
                </div>

                {loginError && (
                  <div className="rounded-md bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                    {loginError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    {t.fieldEmail}
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    dir="ltr"
                    required
                    placeholder={t.fieldEmailPlaceholder}
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#0F172A] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    {t.fieldPassword}
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showLoginPassword ? 'text' : 'password'}
                      dir="ltr"
                      required
                      placeholder={t.fieldPasswordPlaceholder}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3.5 py-2 pe-10 text-sm font-mono text-slate-900 focus:border-[#0F172A] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((v) => !v)}
                      aria-label={showLoginPassword ? t.hidePassword : t.showPassword}
                      className="absolute inset-y-0 right-2 flex items-center px-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {showLoginPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('forgot')}
                    className="text-xs font-medium text-slate-600 hover:text-slate-950 underline cursor-pointer"
                  >
                    {t.forgotPasswordLink}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full py-3 px-5 rounded-md btn-3d-amber font-bold text-sm disabled:opacity-60 cursor-pointer"
                >
                  {t.loginSubmitBtn}
                </button>
              </form>
            )}

            {/* TAB 3: FORGOT PASSWORD & RESET TOKEN FLOW TIED TO EMAIL */}
            {activeTab === 'forgot' && (
              <form onSubmit={handleForgotSubmit} noValidate className="space-y-4 min-w-0">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    {t.forgotTitle}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">{t.forgotSubtitle}</p>
                </div>

                {forgotError && (
                  <div className="rounded-md bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                    {forgotError}
                  </div>
                )}

                {forgotSuccess && (
                  <div className="rounded-md bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                    {forgotSuccess}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="forgot-email"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    {t.fieldEmail}
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="forgot-email"
                      type="email"
                      dir="ltr"
                      required
                      placeholder={t.fieldEmailPlaceholder}
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      className="flex-1 min-w-[180px] rounded-md border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#0F172A] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy || !forgotEmail.trim()}
                      onClick={handleSendRecoveryCode}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0F172A] text-[#FFCC00] text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{sendCodeLabel}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                  <div>
                    <label
                      htmlFor="forgot-reset-token"
                      className="block text-xs font-semibold text-slate-800 mb-1"
                    >
                      {resetTokenLabel}
                    </label>
                    <input
                      id="forgot-reset-token"
                      type="text"
                      dir="ltr"
                      required
                      placeholder={
                        lang === 'fa'
                          ? 'توکن بازیابی ایمیل'
                          : lang === 'tr'
                          ? 'E-posta sıfırlama kodu'
                          : 'Paste email reset token'
                      }
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="forgot-new-password"
                      className="block text-xs font-semibold text-slate-800 mb-1"
                    >
                      {t.newPasswordLabel}
                    </label>
                    <div className="relative">
                      <input
                        id="forgot-new-password"
                        type={showForgotPassword ? 'text' : 'password'}
                        dir="ltr"
                        required
                        placeholder={t.fieldPasswordPlaceholder}
                        value={forgotNewPassword}
                        onChange={(e) => setForgotNewPassword(e.target.value)}
                        className="w-full rounded-md border border-slate-300 px-3.5 py-2 pe-10 text-sm font-mono text-slate-900 focus:border-[#0F172A] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowForgotPassword((v) => !v)}
                        aria-label={showForgotPassword ? t.hidePassword : t.showPassword}
                        className="absolute inset-y-0 right-2 flex items-center px-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showForgotPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('login')}
                    className="text-xs font-medium text-slate-600 hover:text-slate-950 underline cursor-pointer"
                  >
                    {t.backToLoginLink}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full py-3 px-5 rounded-md btn-3d-amber font-bold text-sm disabled:opacity-60 cursor-pointer"
                >
                  {t.forgotSubmitBtn}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
