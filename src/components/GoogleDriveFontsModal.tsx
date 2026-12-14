import React from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Cloud,
  FolderSearch,
  LogOut,
  RefreshCw,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import { Language } from '../types/store';
import { DriveFontFile, FontCombinationMode } from '../utils/fontPairing';

interface GoogleDriveFontsModalProps {
  isOpen: boolean;
  lang: Language;
  googleUser: User | null;
  needsAuth: boolean;
  isSigningIn: boolean;
  isLoadingFonts: boolean;
  driveError: string | null;
  fontCandidates: DriveFontFile[];
  selectedVazirFile: DriveFontFile | null;
  selectedIranSansFile: DriveFontFile | null;
  loadedVazirName: string | null;
  loadedIranSansName: string | null;
  comboMode: FontCombinationMode;
  onClose: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onRefreshDriveFonts: () => void;
  onSelectFontFile: (family: 'DriveVazir' | 'DriveIRANSans', fileId: string) => void;
  onChangeComboMode: (mode: FontCombinationMode) => void;
}

export const GoogleDriveFontsModal: React.FC<GoogleDriveFontsModalProps> = ({
  isOpen,
  lang,
  googleUser,
  needsAuth,
  isSigningIn,
  isLoadingFonts,
  driveError,
  fontCandidates,
  selectedVazirFile,
  selectedIranSansFile,
  loadedVazirName,
  loadedIranSansName,
  comboMode,
  onClose,
  onSignIn,
  onSignOut,
  onRefreshDriveFonts,
  onSelectFontFile,
  onChangeComboMode,
}) => {
  if (!isOpen) return null;

  const comboOptions: {
    id: FontCombinationMode;
    title: { fa: string; tr: string; en: string };
    desc: { fa: string; tr: string; en: string };
  }[] = [
    {
      id: 'yekanbakh-vazirmatn',
      title: {
        fa: 'ترکیب استاندارد: تیترها Yekan Bakh + متن Vazirmatn',
        tr: 'Standart: Başlıklar Yekan Bakh + Metin Vazirmatn',
        en: 'Standard Persian: Yekan Bakh Headings + Vazirmatn Body',
      },
      desc: {
        fa: 'تیترهای فارسی با Yekan Bakh، متون و فرم‌ها با Vazirmatn و نسخه انگلیسی/ترکی با فونت Inter رندر می‌شوند.',
        tr: 'Farsça başlıklar Yekan Bakh, gövde metni Vazirmatn ve TR/EN arayüzü Inter ile gösterilir.',
        en: 'Persian headings use Yekan Bakh, body uses Vazirmatn, and Turkish/English uses Inter.',
      },
    },
    {
      id: 'vazirmatn-yekanbakh',
      title: {
        fa: 'ترکیب معکوس استاندارد: تیترها Vazirmatn + متن Yekan Bakh',
        tr: 'Ters Standart: Başlıklar Vazirmatn + Metin Yekan Bakh',
        en: 'Inverted Standard: Vazirmatn Headings + Yekan Bakh Body',
      },
      desc: {
        fa: 'عناوین با Vazirmatn، بدنه با Yekan Bakh و زبان‌های ترکی/انگلیسی با فونت Inter نمایش داده می‌شوند.',
        tr: 'Başlıklar Vazirmatn, metin Yekan Bakh ve TR/EN arayüzü Inter ile gösterilir.',
        en: 'Persian headings use Vazirmatn, body uses Yekan Bakh, and TR/EN uses Inter.',
      },
    },
    {
      id: 'iransans-headings-vazir-body',
      title: {
        fa: 'ترکیب درایو: تیترها IRANSans.ttf + متن Vazir',
        tr: 'Drive Kombinasyonu: Başlıklar IRANSans + Metin Vazir',
        en: 'Drive Pairing: IRANSans.ttf Headings + Vazir Body',
      },
      desc: {
        fa: 'عناوین و دکمه‌ها با فایل IRANSans.ttf از گوگل درایو و توضیحات و فرم‌ها با فایل Vazir نمایش داده می‌شوند.',
        tr: 'Başlıklar ve butonlar Google Drive IRANSans.ttf ile; açıklamalar Vazir ile gösterilir.',
        en: 'Headings and buttons use Drive IRANSans.ttf while descriptions and forms use Drive Vazir.',
      },
    },
    {
      id: 'vazir-headings-iransans-body',
      title: {
        fa: 'ترکیب معکوس درایو: تیترها Vazir + متن IRANSans.ttf',
        tr: 'Ters Drive Kombinasyonu: Başlıklar Vazir + Metin IRANSans',
        en: 'Inverted Drive Pairing: Vazir Headings + IRANSans Body',
      },
      desc: {
        fa: 'عناوین اصلی و بنرها با فونت Vazir و متن کارت‌ها با فونت IRANSans.ttf رندر می‌شوند.',
        tr: 'Ana başlıklar Vazir ile, parça kartları IRANSans.ttf ile render edilir.',
        en: 'Main headings use Vazir while product cards and specs use IRANSans.ttf.',
      },
    },
    {
      id: 'unified-blend',
      title: {
        fa: 'ترکیب یکپارچه IRANSans و Vazir در کل سایت',
        tr: 'Tüm Sitede Birleşik IRANSans + Vazir Karışımı',
        en: 'Unified IRANSans + Vazir Blend Site-Wide',
      },
      desc: {
        fa: 'فونت IRANSans.ttf به‌عنوان فونت اصلی و Vazir به‌عنوان فونت مکمل در سراسر وب‌سایت اعمال می‌شود.',
        tr: 'IRANSans.ttf ana yazı tipi olarak, Vazir ise tamamlayıcı yazı tipi olarak uygulanır.',
        en: 'Applies IRANSans.ttf as primary with Vazir seamlessly blended across sections.',
      },
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-fonts-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 dvh-modal-overlay bg-black/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-[#0D111A] text-slate-100 border border-slate-700/90 shadow-2xl overflow-hidden my-auto max-h-[90dvh] flex flex-col min-w-0 box-border"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-[#151A26] to-[#0D111A] border-b border-slate-800 flex items-center justify-between gap-3 shrink-0 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2 h-6 rounded-full bg-[#FFCC00] shrink-0" />
            <Type className="w-5 h-5 text-[#FFCC00] shrink-0" />
            <h2
              id="drive-fonts-modal-title"
              className="text-sm sm:text-lg font-black text-white truncate"
            >
              {lang === 'fa'
                ? 'بارگذاری فونت‌های Vazir و IRANSans از گوگل درایو'
                : lang === 'tr'
                ? 'Google Drive’dan Vazir ve IRANSans Yazı Tipleri'
                : 'Load Vazir & IRANSans.ttf Fonts from Google Drive'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-xl bg-slate-800/90 hover:bg-[#FFCC00] text-slate-300 hover:text-slate-950 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 min-w-0">
          {/* Google Drive Connection Card */}
          <div className="rounded-2xl bg-[#141924] border border-slate-800 p-4 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Cloud className="w-5 h-5 text-[#FFCC00] shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-black text-white">
                    {lang === 'fa'
                      ? 'اتصال به Google Drive برای دریافت فایل‌های فونت'
                      : lang === 'tr'
                      ? 'Yazı Tipi Dosyaları İçin Google Drive Bağlantısı'
                      : 'Connect Google Drive to Load Font Files'}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5">
                    {googleUser && !needsAuth
                      ? `${googleUser.displayName || googleUser.email}`
                      : lang === 'fa'
                      ? 'با اجازه شما، فونت‌های vazir و IRANSans.ttf مستقیماً از گوگل درایو شما خوانده و روی کل سایت اعمال می‌شوند.'
                      : lang === 'tr'
                      ? 'İzninizle vazir ve IRANSans.ttf yazı tipleri Google Drive’ınızdan okunup siteye uygulanır.'
                      : 'With your permission, vazir and IRANSans.ttf are read directly from your Google Drive and applied site-wide.'}
                  </p>
                </div>
              </div>

              {googleUser && !needsAuth && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onRefreshDriveFonts}
                    disabled={isLoadingFonts}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl btn-3d-dark text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 text-[#FFCC00] ${
                        isLoadingFonts ? 'animate-spin' : ''
                      }`}
                    />
                    <span>
                      {lang === 'fa'
                        ? 'اسکن مجدد درایو'
                        : lang === 'tr'
                        ? 'Yeniden Tara'
                        : 'Rescan Drive'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-950/80 border border-slate-700 hover:border-rose-500/60 text-xs font-bold text-slate-300 hover:text-rose-200 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{lang === 'fa' ? 'خروج' : lang === 'tr' ? 'Çıkış' : 'Sign out'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Official Sign in with Google button when authentication is needed */}
            {needsAuth && (
              <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={isSigningIn}
                  className="gsi-material-button"
                >
                  <div className="gsi-material-button-state" />
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {isSigningIn ? 'Connecting...' : 'Sign in with Google'}
                    </span>
                    <span style={{ display: 'none' }}>Sign in with Google</span>
                  </div>
                </button>

                <span className="text-[11px] text-slate-400">
                  {lang === 'fa'
                    ? 'جستجوی خودکار فایل‌های vazir و IRANSans.ttf در درایو'
                    : lang === 'tr'
                    ? 'Drive içindeki vazir ve IRANSans.ttf dosyalarını otomatik bulur'
                    : 'Automatically locates vazir & IRANSans.ttf in your Drive'}
                </span>
              </div>
            )}

            {driveError && (
              <div className="rounded-xl bg-rose-950/60 border border-rose-500/50 p-3 text-xs text-rose-200">
                {driveError}
              </div>
            )}
          </div>

          {/* Detected & Active Drive Font Files */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 min-w-0">
            {/* IRANSans.ttf Card */}
            <div className="rounded-xl bg-[#141924] border border-slate-800 p-3.5 space-y-2.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[#FFCC00]">فونت IRANSans.ttf</span>
                {loadedIranSansName ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                    <Check className="w-3 h-3" />
                    <span>{lang === 'fa' ? 'فعال از درایو' : 'Loaded'}</span>
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-400">
                    {lang === 'fa' ? 'در انتظار اتصال' : 'Pending'}
                  </span>
                )}
              </div>

              <div className="text-xs font-mono text-slate-200 truncate" dir="ltr">
                {loadedIranSansName ||
                  selectedIranSansFile?.name ||
                  'IRANSans.ttf (Fallback ready)'}
              </div>

              {fontCandidates.length > 0 && (
                <div className="space-y-1">
                  <label
                    htmlFor="drive-iransans-select"
                    className="block text-[10px] text-slate-400"
                  >
                    <FolderSearch className="w-3 h-3 inline me-1 text-[#FFCC00]" />
                    {lang === 'fa'
                      ? 'انتخاب فایل از گوگل درایو:'
                      : lang === 'tr'
                      ? 'Drive dosyasını seç:'
                      : 'Select Drive font file:'}
                  </label>
                  <select
                    id="drive-iransans-select"
                    dir="ltr"
                    value={selectedIranSansFile?.id || ''}
                    onChange={(e) => onSelectFontFile('DriveIRANSans', e.target.value)}
                    className="w-full rounded-lg bg-[#090B10] border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:border-[#FFCC00] focus:outline-none"
                  >
                    <option value="">-- Choose IRANSans file --</option>
                    {fontCandidates.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Vazir Card */}
            <div className="rounded-xl bg-[#141924] border border-slate-800 p-3.5 space-y-2.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[#FFCC00]">فونت Vazir</span>
                {loadedVazirName ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                    <Check className="w-3 h-3" />
                    <span>{lang === 'fa' ? 'فعال از درایو' : 'Loaded'}</span>
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-400">
                    {lang === 'fa' ? 'جایگزین فعال' : 'Fallback Active'}
                  </span>
                )}
              </div>

              <div className="text-xs font-mono text-slate-200 truncate" dir="ltr">
                {loadedVazirName || selectedVazirFile?.name || 'vazir (Vazirmatn fallback)'}
              </div>

              {fontCandidates.length > 0 && (
                <div className="space-y-1">
                  <label
                    htmlFor="drive-vazir-select"
                    className="block text-[10px] text-slate-400"
                  >
                    <FolderSearch className="w-3 h-3 inline me-1 text-[#FFCC00]" />
                    {lang === 'fa'
                      ? 'انتخاب فایل از گوگل درایو:'
                      : lang === 'tr'
                      ? 'Drive dosyasını seç:'
                      : 'Select Drive font file:'}
                  </label>
                  <select
                    id="drive-vazir-select"
                    dir="ltr"
                    value={selectedVazirFile?.id || ''}
                    onChange={(e) => onSelectFontFile('DriveVazir', e.target.value)}
                    className="w-full rounded-lg bg-[#090B10] border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:border-[#FFCC00] focus:outline-none"
                  >
                    <option value="">-- Choose Vazir file --</option>
                    {fontCandidates.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Font Combination Selector (Vazir + IRANSans.ttf) */}
          <div className="space-y-2.5 min-w-0">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-white">
              <Sparkles className="w-4 h-4 text-[#FFCC00] shrink-0" />
              <span>
                {lang === 'fa'
                  ? 'نحوه ترکیب فونت‌های Vazir و IRANSans.ttf در سایت'
                  : lang === 'tr'
                  ? 'Sitede Vazir ve IRANSans.ttf Kombinasyon Modu'
                  : 'Vazir + IRANSans.ttf Typography Combination Mode'}
              </span>
            </div>

            <div className="space-y-2 min-w-0">
              {comboOptions.map((opt) => {
                const isSelected = comboMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeComboMode(opt.id)}
                    className={`w-full rounded-xl p-3 text-right border transition-all cursor-pointer flex items-start justify-between gap-3 min-w-0 ${
                      isSelected
                        ? 'bg-[#192030] border-[#FFCC00] shadow-md'
                        : 'bg-[#121621] border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div
                        className={`text-xs sm:text-sm font-black ${
                          isSelected ? 'text-[#FFCC00]' : 'text-white'
                        }`}
                      >
                        {opt.title[lang]}
                      </div>
                      <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
                        {opt.desc[lang]}
                      </p>
                    </div>
                    <span
                      className={`mt-1 w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                        isSelected
                          ? 'border-[#FFCC00] bg-[#FFCC00]'
                          : 'border-slate-600 bg-transparent'
                      }`}
                    >
                      {isSelected && <Check className="w-2.5 h-2.5 text-slate-950 stroke-[3]" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Typography Preview */}
          <div className="rounded-2xl bg-gradient-to-br from-[#141824] to-[#0B0E14] border border-slate-800 p-4 space-y-2">
            <div className="text-[11px] font-bold text-[#FFCC00]">
              {lang === 'fa'
                ? 'پیش‌نمایش زنده ترکیب فونت در سایت:'
                : lang === 'tr'
                ? 'Canlı Yazı Tipi Kombinasyon Önizlemesi:'
                : 'Live Site Typography Combination Preview:'}
            </div>
            <h4 className="text-base sm:text-lg font-black text-white">
              لوازم یدکی اصلی رنو — کیت تسمه تایم و واترپمپ مگان و ال ۹۰
            </h4>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              فروشگاه تخصصی قطعات اصلی ۱۲ مدل رنو در تهران (چراغ برق، خیابان ملت، پاساژ امیران) با ضمانت اصالت کالا و ارسال سریع به سراسر کشور.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 bg-[#090B10] border-t border-slate-800 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer"
          >
            {lang === 'fa' ? 'تایید و بستن' : lang === 'tr' ? 'Tamam' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
