import {
  CartItem,
  CustomerAccount,
  CustomerOrder,
  FilterCriteria,
  Language,
  ProfileUpdateInput,
  RegistrationInput,
  SparePart,
} from '../types/store';
import { RENAULT_SPARE_PARTS } from '../data/renaultParts';
import {
  calculateCartTotals,
  filterSpareParts,
  validateProfileUpdateInput,
  validateRegistrationInput,
} from '../utils/storeLogic';

/**
 * RenoParts Direct — Centralized REST API Service Layer
 * Set USE_LIVE_API = true (or VITE_USE_LIVE_API=true in .env) when deploying to cPanel
 * to route all requests to the PHP 8+ & MySQL PDO endpoints under /api/*.php.
 */
export const API_CONFIG = {
  USE_LIVE_API:
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    import.meta.env.VITE_USE_LIVE_API === 'true',
  BASE_URL:
    (typeof import.meta !== 'undefined' &&
      import.meta.env &&
      import.meta.env.VITE_API_BASE_URL) ||
    '/api',
  SEARCH_DEBOUNCE_MS: 300,
};

// In-memory Bearer token (never persisted to localStorage/sessionStorage per security guidelines)
let memoryAuthToken: string | null = null;
const pendingResetTokens = new Map<string, { code: string; expiresAt: number }>();

const FALLBACK_STORAGE_KEYS = {
  ACCOUNTS: 'renoparts_accounts_v1',
  ORDERS: 'renoparts_orders_v1',
};

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

async function requestJson<T>(
  endpointPath: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (memoryAuthToken) {
    headers['Authorization'] = `Bearer ${memoryAuthToken}`;
  }

  const response = await fetch(`${API_CONFIG.BASE_URL}${endpointPath}`, {
    ...options,
    headers,
  });

  const data = await response.json();
  return data as T;
}

function readLocalAccounts(): CustomerAccount[] {
  try {
    const raw = localStorage.getItem(FALLBACK_STORAGE_KEYS.ACCOUNTS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalAccounts(accounts: CustomerAccount[]): void {
  try {
    localStorage.setItem(FALLBACK_STORAGE_KEYS.ACCOUNTS, JSON.stringify(accounts));
  } catch {
    // ignore
  }
}

function readLocalOrders(): CustomerOrder[] {
  try {
    const raw = localStorage.getItem(FALLBACK_STORAGE_KEYS.ORDERS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalOrders(orders: CustomerOrder[]): void {
  try {
    localStorage.setItem(FALLBACK_STORAGE_KEYS.ORDERS, JSON.stringify(orders));
  } catch {
    // ignore
  }
}

export interface ApiAuthResponse {
  ok: boolean;
  token?: string;
  user?: CustomerAccount;
  error?: string;
  fieldErrors?: Partial<Record<keyof RegistrationInput, string>>;
}

export interface ApiMessageResponse {
  ok: boolean;
  message?: string;
  previewResetToken?: string;
  error?: string;
}

export const apiService = {
  /**
   * GET /api/parts/list.php?lang=fa|tr|en&model=&category=&q=&in_stock=&sort=
   */
  async listParts(criteria: FilterCriteria, lang: Language): Promise<SparePart[]> {
    if (API_CONFIG.USE_LIVE_API) {
      try {
        const params = new URLSearchParams({
          lang,
          model: criteria.model,
          category: criteria.category,
          q: criteria.query.trim(),
          in_stock: criteria.inStockOnly ? '1' : '0',
          sort: criteria.sortBy || 'featured',
        });
        const res = await requestJson<{ ok: boolean; parts?: SparePart[] }>(
          `/parts/list.php?${params.toString()}`,
          { method: 'GET' }
        );
        if (res.ok && Array.isArray(res.parts)) {
          return res.parts;
        }
      } catch {
        // Seamless fallback if cPanel PHP backend is unreachable
      }
    }
    return filterSpareParts(RENAULT_SPARE_PARTS, criteria);
  },

  /**
   * POST /api/auth/register.php
   */
  async register(input: RegistrationInput, lang: Language): Promise<ApiAuthResponse> {
    const clientValidation = validateRegistrationInput(input, lang);
    if (!clientValidation.valid) {
      return {
        ok: false,
        fieldErrors: clientValidation.errors,
        error: Object.values(clientValidation.errors)[0],
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const res = await requestJson<ApiAuthResponse>('/auth/register.php', {
        method: 'POST',
        body: JSON.stringify({
          full_name: input.fullName.trim(),
          mobile: input.mobileNumber.trim(),
          full_address: input.fullAddress.trim(),
          email: input.email.trim().toLowerCase(),
          password: input.password,
          lang,
        }),
      });
      if (res.ok && res.token) {
        setAuthToken(res.token);
      }
      return res;
    }

    const accounts = readLocalAccounts();
    const normalizedEmail = input.email.trim().toLowerCase();
    if (accounts.some((a) => a.email.toLowerCase() === normalizedEmail)) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'این آدرس ایمیل قبلاً ثبت شده است. لطفاً از بخش ورود استفاده کنید.'
            : lang === 'tr'
            ? 'Bu e-posta adresi zaten kayıtlı. Lütfen giriş sekmesini kullanın.'
            : 'This email address is already registered. Please sign in instead.',
      };
    }

    const newAccount: CustomerAccount = {
      id: `cust-${Date.now()}`,
      fullName: input.fullName.trim(),
      mobileNumber: input.mobileNumber.trim(),
      fullAddress: input.fullAddress.trim(),
      email: normalizedEmail,
      password: input.password,
      createdAt: new Date().toISOString(),
    };

    writeLocalAccounts([...accounts, newAccount]);
    const token = `mem-tok-${Date.now()}`;
    setAuthToken(token);
    return { ok: true, token, user: newAccount };
  },

  /**
   * POST /api/auth/login.php
   */
  async login(email: string, password: string, lang: Language): Promise<ApiAuthResponse> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'لطفاً ایمیل (نام کاربری) و پسوورد خود را وارد کنید.'
            : lang === 'tr'
            ? 'Lütfen e-posta adresinizi ve şifrenizi giriniz.'
            : 'Please enter your registered email username and password.',
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      const res = await requestJson<ApiAuthResponse>('/auth/login.php', {
        method: 'POST',
        body: JSON.stringify({ email: normalizedEmail, password, lang }),
      });
      if (res.ok && res.token) {
        setAuthToken(res.token);
      }
      return res;
    }

    const accounts = readLocalAccounts();
    const user = accounts.find(
      (a) => a.email.toLowerCase() === normalizedEmail && a.password === password
    );
    if (!user) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'ایمیل (نام کاربری) یا پسوورد وارد شده صحیح نیست.'
            : lang === 'tr'
            ? 'E-posta (kullanıcı adı) veya şifre hatalı.'
            : 'Invalid email username or password.',
      };
    }

    const token = `mem-tok-${Date.now()}`;
    setAuthToken(token);
    return { ok: true, token, user };
  },

  /**
   * POST /api/auth/forgot-password.php
   */
  async forgotPassword(email: string, lang: Language): Promise<ApiMessageResponse> {
    const normalizedEmail = email.trim().toLowerCase();
    if (API_CONFIG.USE_LIVE_API) {
      return requestJson<ApiMessageResponse>('/auth/forgot-password.php', {
        method: 'POST',
        body: JSON.stringify({ email: normalizedEmail, lang }),
      });
    }

    const accounts = readLocalAccounts();
    const user = accounts.find((a) => a.email.toLowerCase() === normalizedEmail);
    if (!user) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'حساب کاربری با این آدرس ایمیل یافت نشد.'
            : lang === 'tr'
            ? 'Bu e-posta adresine ait kayıtlı bir müşteri hesabı bulunamadı.'
            : 'No registered customer account found with this email address.',
      };
    }

    const code = 'RNP842';
    pendingResetTokens.set(normalizedEmail, {
      code,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });

    return {
      ok: true,
      previewResetToken: code,
      message:
        lang === 'fa'
          ? `کد بازیابی به ایمیل شما ارسال شد (کد پیش‌نمایش: ${code}).`
          : lang === 'tr'
          ? `Şifre sıfırlama kodu e-postanıza gönderildi (Önizleme Kodu: ${code}).`
          : `Password reset token sent to your email (Preview Code: ${code}).`,
    };
  },

  /**
   * POST /api/auth/reset-password.php
   */
  async resetPassword(
    email: string,
    resetToken: string,
    newPassword: string,
    lang: Language
  ): Promise<ApiMessageResponse> {
    const normalizedEmail = email.trim().toLowerCase();
    const cleanToken = resetToken.trim().toUpperCase();

    if (API_CONFIG.USE_LIVE_API) {
      return requestJson<ApiMessageResponse>('/auth/reset-password.php', {
        method: 'POST',
        body: JSON.stringify({
          email: normalizedEmail,
          reset_token: cleanToken,
          new_password: newPassword,
          lang,
        }),
      });
    }

    const accounts = readLocalAccounts();
    const account = accounts.find((a) => a.email.toLowerCase() === normalizedEmail);
    if (!account) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'حساب کاربری با این آدرس ایمیل یافت نشد.'
            : lang === 'tr'
            ? 'Bu e-posta adresine ait kayıtlı bir müşteri hesabı bulunamadı.'
            : 'No registered customer account found with this email address.',
      };
    }

    const stored = pendingResetTokens.get(normalizedEmail);
    if (stored && (stored.code !== cleanToken || stored.expiresAt < Date.now())) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'کد بازیابی وارد شده نامعتبر یا منقضی است.'
            : lang === 'tr'
            ? 'Sıfırlama kodu geçersiz veya süresi dolmuş.'
            : 'Invalid or expired password reset token.',
      };
    }

    const hasLetter = /[a-zA-Z]/.test(newPassword);
    const hasDigit = /[0-9]/.test(newPassword);
    if (newPassword.length < 8 || !hasLetter || !hasDigit) {
      return {
        ok: false,
        error:
          lang === 'fa'
            ? 'پسوورد جدید باید حداقل ۸ کاراکتر و شامل حرف و عدد باشد.'
            : lang === 'tr'
            ? 'Yeni şifre en az 8 karakter olmalı, harf ve rakam içermelidir.'
            : 'New password must be at least 8 characters with at least one letter and one number.',
      };
    }

    writeLocalAccounts(
      accounts.map((a) =>
        a.email.toLowerCase() === normalizedEmail ? { ...a, password: newPassword } : a
      )
    );
    pendingResetTokens.delete(normalizedEmail);

    return {
      ok: true,
      message:
        lang === 'fa'
          ? 'پسوورد حساب شما با موفقیت تغییر یافت. اکنون می‌توانید وارد شوید.'
          : lang === 'tr'
          ? 'Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz.'
          : 'Your password has been reset. You may now sign in with your Email and new password.',
    };
  },

  /**
   * GET /api/user/profile.php & POST /api/user/update-profile.php
   */
  async updateProfile(
    currentEmail: string,
    input: ProfileUpdateInput,
    lang: Language
  ): Promise<ApiAuthResponse> {
    const validation = validateProfileUpdateInput(input, lang);
    if (!validation.valid) {
      return {
        ok: false,
        fieldErrors: validation.errors,
        error: Object.values(validation.errors)[0],
      };
    }

    if (API_CONFIG.USE_LIVE_API) {
      return requestJson<ApiAuthResponse>('/user/update-profile.php', {
        method: 'POST',
        body: JSON.stringify({
          full_name: input.fullName.trim(),
          mobile: input.mobileNumber.trim(),
          full_address: input.fullAddress.trim(),
          lang,
        }),
      });
    }

    const accounts = readLocalAccounts();
    let updatedUser: CustomerAccount | undefined;
    const next = accounts.map((a) => {
      if (a.email.toLowerCase() === currentEmail.toLowerCase()) {
        updatedUser = {
          ...a,
          fullName: input.fullName.trim(),
          mobileNumber: input.mobileNumber.trim(),
          fullAddress: input.fullAddress.trim(),
        };
        return updatedUser;
      }
      return a;
    });
    writeLocalAccounts(next);
    return { ok: true, user: updatedUser };
  },

  /**
   * POST /api/orders/create.php
   */
  async createOrder(
    user: CustomerAccount,
    deliveryAddress: string,
    cart: CartItem[],
    lang: Language
  ): Promise<{ ok: boolean; order?: CustomerOrder; error?: string }> {
    if (API_CONFIG.USE_LIVE_API) {
      return requestJson<{ ok: boolean; order?: CustomerOrder; error?: string }>(
        '/orders/create.php',
        {
          method: 'POST',
          body: JSON.stringify({
            delivery_address: deliveryAddress.trim(),
            items: cart,
            lang,
          }),
        }
      );
    }

    const totals = calculateCartTotals(cart, RENAULT_SPARE_PARTS);
    if (totals.detailedItems.length === 0) {
      return { ok: false, error: 'Cart is empty' };
    }

    const newOrder: CustomerOrder = {
      orderId: `RNP-${Math.floor(100000 + Math.random() * 900000)}`,
      customerEmail: user.email,
      customerName: user.fullName,
      customerMobile: user.mobileNumber,
      deliveryAddress: deliveryAddress.trim(),
      items: totals.detailedItems.map(({ part, quantity }) => ({
        partId: part.id,
        oemCode: part.oemCode,
        title: part.name,
        unitPriceUsd: part.priceUsd,
        quantity,
      })),
      subtotalUsd: totals.subtotalUsd,
      shippingUsd: totals.shippingUsd,
      totalUsd: totals.totalUsd,
      createdAt: new Date().toISOString(),
      status: 'confirmed',
    };

    const existing = readLocalOrders();
    writeLocalOrders([newOrder, ...existing]);
    return { ok: true, order: newOrder };
  },

  /**
   * GET /api/orders/my-orders.php
   */
  async getMyOrders(userEmail: string, lang: Language): Promise<CustomerOrder[]> {
    if (API_CONFIG.USE_LIVE_API) {
      try {
        const res = await requestJson<{ ok: boolean; orders?: CustomerOrder[] }>(
          `/orders/my-orders.php?lang=${lang}`,
          { method: 'GET' }
        );
        if (res.ok && Array.isArray(res.orders)) {
          return res.orders;
        }
      } catch {
        // fallback
      }
    }
    return readLocalOrders().filter(
      (o) => o.customerEmail.toLowerCase() === userEmail.toLowerCase()
    );
  },
};
