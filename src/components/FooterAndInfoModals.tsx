import React, { Suspense, lazy, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Copy,
  FileText,
  HelpCircle,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Send,
  Truck,
  UserCheck,
} from 'lucide-react';
import { CategoryRecord, Language, PartCategoryId, RenaultModelId } from '../types/store';
import { RenoArmanCombinedLogo } from './Header';

const StoreInfoModals = lazy(() => import('./StoreInfoModals'));

export type FooterModalId =
  | null
  | 'map'
  | 'shipping-payment'
  | 'blog'
  | 'supplier'
  | 'terms'
  | 'faq'
  | 'returns'
  | 'privacy';

interface FooterAndInfoModalsProps {
  lang: Language;
  activeCategories?: CategoryRecord[];
  activeModal: FooterModalId;
  onOpenModal: (modalId: FooterModalId) => void;
  onOpenAccountModal: () => void;
  onSelectVehicleModelAndScroll?: (modelId: RenaultModelId) => void;
  onSelectCategoryAndScroll?: (category: PartCategoryId) => void;
}

export const FooterAndInfoModals: React.FC<FooterAndInfoModalsProps> = ({
  lang,
  activeCategories,
  activeModal,
  onOpenModal,
  onOpenAccountModal,
  onSelectVehicleModelAndScroll,
  onSelectCategoryAndScroll,
}) => {
  const [copiedMessenger, setCopiedMessenger] = useState<'bale' | 'rubika' | null>(null);
  const dir = lang === 'fa' ? 'rtl' : 'ltr';
  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;

  const exactPhysicalAddress =
    lang === 'fa'
      ? 'تهران، چراغ برق، خیابان ملت، پاساژ امیران همکف پلاک 18'
      : lang === 'tr'
      ? 'Tahran, Cheragh Bargh, Mellat Caddesi, Amiran Pasajı, Zemin Kat No: 18'
      : 'Tehran, Cheragh Bargh, Mellat St., Amiran Passage, Ground Floor No. 18';

  const handleCopyText = (text: string, type: 'bale' | 'rubika') => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        Promise.resolve(navigator.clipboard.writeText(text)).catch(() => {
          // ignore async clipboard errors in restricted iframes
        });
      }
    } catch {
      // ignore clipboard errors in restricted environments
    }
    setCopiedMessenger(type);
    setTimeout(() => {
      setCopiedMessenger((prev) => (prev === type ? null : prev));
    }, 2200);
  };

  const handleCategoryQuickFilter = (category: PartCategoryId) => {
    if (onSelectCategoryAndScroll) {
      onSelectCategoryAndScroll(category);
    } else {
      const el = document.getElementById('catalog-section');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const defaultPartQuickLinks: { category: PartCategoryId; label: Record<Language, string> }[] = [
    {
      category: 'engine',
      label: { fa: 'قطعات موتوری', tr: 'Motor Parçaları', en: 'Engine Parts' },
    },
    {
      category: 'brakes',
      label: { fa: 'سیستم ترمز', tr: 'Fren Sistemi', en: 'Brake System' },
    },
    {
      category: 'suspension',
      label: { fa: 'جلوبندی و تعلیق', tr: 'Ön Takım & Süspansiyon', en: 'Suspension & Steering' },
    },
    {
      category: 'body',
      label: { fa: 'بدنه و کابین', tr: 'Kaporta & Kabin', en: 'Body & Cabin' },
    },
    {
      category: 'filters',
      label: { fa: 'سیستم تهویه و فیلترها', tr: 'Klima & Filtreler', en: 'A/C & Filters' },
    },
    {
      category: 'transmission',
      label: { fa: 'گیربکس و کلاچ EDC', tr: 'Şanzıman & EDC Kavrama', en: 'Gearbox & EDC Clutch' },
    },
  ];

  const partQuickLinks =
    activeCategories !== undefined
      ? activeCategories.slice(0, 8).map((cat) => ({
          category: cat.slug as PartCategoryId,
          label: cat.name,
        }))
      : defaultPartQuickLinks;

  return (
    <>
      {/* ====================================================================
          SINGLE UNIFIED RENOARMAN / رنوآرمان SHOWROOM FOOTER
          Zero duplicated stacked footers, zero repeated links, full fa/tr/en
          RTL/LTR support, interactive contact/map/modals & immutable credit
          ==================================================================== */}
      <footer
        id="site-footer"
        data-testid="site-footer"
        dir={dir}
        className="relative w-full max-w-full overflow-x-clip bg-[#0D0D0D] text-[#FFFFFF] pb-6 box-border"
      >
        {/* Top Luminous Gold Border Line */}
        <div
          aria-hidden="true"
          className="w-full h-[3px] bg-gradient-to-r from-[#8F6000] via-[#F7C300] to-[#8F6000] shadow-[0_0_14px_rgba(247,195,0,0.5)]"
        />

        <div className="w-full max-w-[1280px] mx-auto px-3 sm:px-6 pt-9 sm:pt-12 min-w-0 box-border">
          {/* Single 4-Column Flagship Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-7 lg:gap-8 pb-8 border-b border-white/10 min-w-0 box-border">
            {/* Column 1 (5 cols on lg): Brand Identity & Direct Showroom Contact (ارتباط با ما) */}
            <div className="sm:col-span-2 lg:col-span-5 flex flex-col justify-between space-y-4 min-w-0">
              <div className="space-y-3 min-w-0">
                <RenoArmanCombinedLogo
                  showSubtitle={false}
                  className="w-[195px] sm:w-[220px] max-w-full h-auto"
                />
                <p className="text-xs sm:text-sm font-bold text-[#D4D4D8] leading-relaxed max-w-md">
                  {lang === 'fa' ? (
                    <>
                      تخصصی‌ترین فروشگاه قطعات و لوازم{' '}
                      <span className="text-[#F7C300] font-black">یدکی رنو</span> در ایران —
                      ارسال مستقیم از بورس قطعات رنو تهران با ضمانت ۷ روزه اصالت.
                    </>
                  ) : lang === 'tr' ? (
                    <>
                      12 Renault modeli için <span className="text-[#F7C300] font-black">orijinal OEM</span>{' '}
                      yedek parça merkezi — 7 gün orijinallik garantisi ve doğrudan stoktan hızlı gönderim.
                    </>
                  ) : (
                    <>
                      Specialized <span className="text-[#F7C300] font-black">Genuine Renault OEM</span>{' '}
                      spare parts hub across 12 vehicle models with 7-day authenticity warranty.
                    </>
                  )}
                </p>
              </div>

              {/* Showroom Address (Interactive Map Trigger) */}
              <div className="space-y-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenModal('map')}
                  className="group w-full text-start rounded-xl bg-[#141414] hover:bg-[#1B1B1B] border border-[#B8B8B8]/20 hover:border-[#F7C300]/70 p-3 transition-colors cursor-pointer min-w-0"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <MapPin className="w-4 h-4 text-[#F7C300] shrink-0 mt-0.5" />
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs sm:text-[13px] font-bold text-[#FFFFFF] group-hover:text-[#F7C300] leading-relaxed break-words">
                        {exactPhysicalAddress}
                      </p>
                      <span className="inline-block text-[11px] font-extrabold text-[#F7C300]">
                        {lang === 'fa'
                          ? 'مشاهده موقعیت دقیق روی نقشه'
                          : lang === 'tr'
                          ? 'Haritada Tam Konumu Gör'
                          : 'View Exact Location on Map'}
                      </span>
                    </div>
                  </div>
                </button>

                {/* Phone & Email Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
                  <a
                    href="tel:02133958406"
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#141414] border border-[#B8B8B8]/20 hover:border-[#F7C300]/60 px-3 py-2 transition-colors min-w-0"
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B8B8B8] shrink-0">
                      <Phone className="w-3.5 h-3.5 text-[#F7C300]" />
                      <span>{lang === 'fa' ? 'تلفن:' : lang === 'tr' ? 'Tel:' : 'Phone:'}</span>
                    </span>
                    <span dir="ltr" className="text-xs font-latin font-black text-[#F7C300] tabular-nums">
                      02133958406
                    </span>
                  </a>

                  <a
                    href="mailto:info@renoarman.com"
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#141414] border border-[#B8B8B8]/20 hover:border-[#F7C300]/60 px-3 py-2 transition-colors min-w-0"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#F7C300] shrink-0" />
                    <span dir="ltr" className="text-xs font-latin font-bold text-[#FFFFFF] hover:text-[#F7C300] truncate">
                      info@renoarman.com
                    </span>
                  </a>
                </div>

                {/* Single Clean Messengers Strip (Telegram, WhatsApp, Bale, Rubika — zero duplicates) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 min-w-0">
                  <a
                    href="https://t.me/+989381188140"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl bg-[#141414] hover:bg-[#1B1B1B] border border-[#B8B8B8]/20 hover:border-[#F7C300]/60 px-2.5 py-2 flex items-center justify-between gap-1.5 transition-colors min-w-0"
                  >
                    <span className="text-[11px] font-extrabold text-[#38BDF8] truncate">
                      {lang === 'fa' ? 'تلگرام' : 'Telegram'}
                    </span>
                    <Send className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                  </a>

                  <a
                    href="https://wa.me/989381188140"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl bg-[#141414] hover:bg-[#1B1B1B] border border-[#B8B8B8]/20 hover:border-[#F7C300]/60 px-2.5 py-2 flex items-center justify-between gap-1.5 transition-colors min-w-0"
                  >
                    <span className="text-[11px] font-extrabold text-[#4ADE80] truncate">
                      {lang === 'fa' ? 'واتساپ' : 'WhatsApp'}
                    </span>
                    <MessageCircle className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
                  </a>

                  <button
                    type="button"
                    onClick={() => handleCopyText('09381188140', 'bale')}
                    aria-label={lang === 'fa' ? 'کپی شماره پیام‌رسان بله 09381188140' : 'Copy Bale number 09381188140'}
                    className="rounded-xl bg-[#141414] hover:bg-[#1B1B1B] border border-[#B8B8B8]/20 hover:border-[#F7C300]/60 px-2.5 py-2 flex items-center justify-between gap-1.5 transition-colors cursor-pointer min-w-0"
                  >
                    <span className="text-[11px] font-extrabold text-[#34D399] truncate">
                      {copiedMessenger === 'bale'
                        ? lang === 'fa'
                          ? 'کپی شد ✓'
                          : 'Copied ✓'
                        : lang === 'fa'
                        ? 'بله'
                        : 'Bale'}
                    </span>
                    <Copy className="w-3 h-3 text-[#B8B8B8] shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyText('09381188140', 'rubika')}
                    aria-label={lang === 'fa' ? 'کپی شماره روبیکا 09381188140' : 'Copy Rubika number 09381188140'}
                    className="rounded-xl bg-[#141414] hover:bg-[#1B1B1B] border border-[#B8B8B8]/20 hover:border-[#F7C300]/60 px-2.5 py-2 flex items-center justify-between gap-1.5 transition-colors cursor-pointer min-w-0"
                  >
                    <span className="text-[11px] font-extrabold text-[#C084FC] truncate">
                      {copiedMessenger === 'rubika'
                        ? lang === 'fa'
                          ? 'کپی شد ✓'
                          : 'Copied ✓'
                        : lang === 'fa'
                        ? 'روبیکا'
                        : 'Rubika'}
                    </span>
                    <Copy className="w-3 h-3 text-[#B8B8B8] shrink-0" />
                  </button>
                </div>
              </div>
            </div>

            {/* Column 2 (2 cols on lg): قطعات رنو (Renault Parts Categories) */}
            <div className="lg:col-span-2 flex flex-col items-start space-y-3.5 min-w-0">
              <h3 className="text-sm sm:text-base font-black text-[#F7C300] tracking-tight">
                {lang === 'fa' ? 'قطعات رنو' : lang === 'tr' ? 'Renault Parçaları' : 'Renault Parts'}
              </h3>
              <ul className="w-full space-y-2.5 text-xs sm:text-[13px] font-bold text-[#D4D4D8] min-w-0">
                {partQuickLinks.map((item) => (
                  <li key={item.category}>
                    <button
                      type="button"
                      onClick={() => handleCategoryQuickFilter(item.category)}
                      className="hover:text-[#F7C300] transition-colors cursor-pointer text-start"
                    >
                      {item.label[lang]}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 3 (2.5 -> 2 cols on lg): راهنمای خرید از رنوآرمان */}
            <div className="lg:col-span-2 flex flex-col items-start space-y-3.5 min-w-0">
              <h3 className="text-sm sm:text-base font-black text-[#F7C300] tracking-tight">
                {lang === 'fa'
                  ? 'راهنمای خرید از رنوآرمان'
                  : lang === 'tr'
                  ? 'Renoarman Satın Alma Rehberi'
                  : 'Renoarman Buying Guide'}
              </h3>
              <ul className="w-full space-y-2.5 text-xs sm:text-[13px] font-bold text-[#D4D4D8] min-w-0">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenModal('shipping-payment')}
                    className="group w-full flex items-center justify-between gap-2 hover:text-[#F7C300] transition-colors cursor-pointer text-start"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Truck className="w-3.5 h-3.5 text-[#F7C300] shrink-0" />
                      <span className="truncate">
                        {lang === 'fa'
                          ? 'رویه ارسال و پرداخت'
                          : lang === 'tr'
                          ? 'Kargo ve Ödeme'
                          : 'Shipping & Payment'}
                      </span>
                    </span>
                    <ArrowIcon className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 shrink-0" />
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onOpenAccountModal}
                    className="group w-full flex items-center justify-between gap-2 hover:text-[#F7C300] transition-colors cursor-pointer text-start"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <UserCheck className="w-3.5 h-3.5 text-[#F7C300] shrink-0" />
                      <span className="truncate">
                        {lang === 'fa'
                          ? 'حساب کاربری شما'
                          : lang === 'tr'
                          ? 'Müşteri Hesabınız'
                          : 'Your Account'}
                      </span>
                    </span>
                    <ArrowIcon className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 shrink-0" />
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenModal('blog')}
                    className="group w-full flex items-center justify-between gap-2 hover:text-[#F7C300] transition-colors cursor-pointer text-start"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <BookOpen className="w-3.5 h-3.5 text-[#F7C300] shrink-0" />
                      <span className="truncate">
                        {lang === 'fa'
                          ? 'مجله رنوآرمان (وبلاگ)'
                          : lang === 'tr'
                          ? 'RENOARMAN Blog'
                          : 'RENOARMAN Journal'}
                      </span>
                    </span>
                    <ArrowIcon className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 shrink-0" />
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenModal('supplier')}
                    className="group w-full flex items-center justify-between gap-2 hover:text-[#F7C300] transition-colors cursor-pointer text-start"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Building2 className="w-3.5 h-3.5 text-[#F7C300] shrink-0" />
                      <span className="truncate">
                        {lang === 'fa'
                          ? 'جذب تامین‌کننده'
                          : lang === 'tr'
                          ? 'Tedarikçi Başvurusu'
                          : 'Become a Supplier'}
                      </span>
                    </span>
                    <ArrowIcon className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 shrink-0" />
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 4 (3 cols on lg): خدمات مشتریان (Customer Services & Policies) */}
            <div className="lg:col-span-3 flex flex-col items-start space-y-3.5 min-w-0">
              <h3 className="text-sm sm:text-base font-black text-[#F7C300] tracking-tight">
                {lang === 'fa'
                  ? 'خدمات مشتریان'
                  : lang === 'tr'
                  ? 'Müşteri Hizmetleri'
                  : 'Customer Services'}
              </h3>
              <ul className="w-full space-y-2.5 text-xs sm:text-[13px] font-bold text-[#D4D4D8] min-w-0">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenModal('terms')}
                    className="group w-full flex items-center justify-between gap-2 hover:text-[#F7C300] transition-colors cursor-pointer text-start"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <FileText className="w-3.5 h-3.5 text-[#F7C300] shrink-0" />
                      <span className="truncate">
                        {lang === 'fa'
                          ? 'قوانین و مقررات'
                          : lang === 'tr'
                          ? 'Şartlar ve Koşullar'
                          : 'Terms & Conditions'}
                      </span>
                    </span>
                    <ArrowIcon className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 shrink-0" />
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenModal('faq')}
                    className="group w-full flex items-center justify-between gap-2 hover:text-[#F7C300] transition-colors cursor-pointer text-start"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <HelpCircle className="w-3.5 h-3.5 text-[#F7C300] shrink-0" />
                      <span className="truncate">
                        {lang === 'fa'
                          ? 'پاسخ به پرسش‌های متداول'
                          : lang === 'tr'
                          ? 'Sıkça Sorulan Sorular'
                          : 'Frequently Asked Questions'}
                      </span>
                    </span>
                    <ArrowIcon className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 shrink-0" />
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenModal('returns')}
                    className="group w-full flex items-center justify-between gap-2 hover:text-[#F7C300] transition-colors cursor-pointer text-start"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <RefreshCw className="w-3.5 h-3.5 text-[#F7C300] shrink-0" />
                      <span className="truncate">
                        {lang === 'fa'
                          ? 'رویه بازگرداندن کالا'
                          : lang === 'tr'
                          ? 'İade ve Değişim Politikası'
                          : 'Returns & Exchanges'}
                      </span>
                    </span>
                    <ArrowIcon className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 shrink-0" />
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenModal('privacy')}
                    className="group w-full flex items-center justify-between gap-2 hover:text-[#F7C300] transition-colors cursor-pointer text-start"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Lock className="w-3.5 h-3.5 text-[#F7C300] shrink-0" />
                      <span className="truncate">
                        {lang === 'fa'
                          ? 'حریم خصوصی'
                          : lang === 'tr'
                          ? 'Gizlilik Politikası'
                          : 'Privacy Policy'}
                      </span>
                    </span>
                    <ArrowIcon className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 shrink-0" />
                  </button>
                </li>
              </ul>
            </div>
          </div>

          {/* Single Clean Bottom Bar: Rights Notice + Immutable Credit Line */}
          <div className="pt-5 pb-1 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-start min-w-0">
            <p className="text-xs font-bold text-[#B8B8B8]">
              {lang === 'fa'
                ? 'کلیه حقوق برای رنوآرمان محفوظ است'
                : lang === 'tr'
                ? 'Tüm hakları RENOARMAN’a aittir'
                : 'All rights reserved by RENOARMAN'}
            </p>

            <p
              dir="ltr"
              className="text-xs sm:text-sm font-mono font-semibold tracking-wide text-[#94A3B8] select-all break-words"
            >
              Powered by Naser Tavakkoli . @ntgalaxy
            </p>
          </div>
        </div>
      </footer>

      {/* Lazy-loaded interactive footer info modals (only downloaded when clicked) */}
      {activeModal && (
        <Suspense fallback={null}>
          <StoreInfoModals
            lang={lang}
            activeModal={activeModal}
            onClose={() => onOpenModal(null)}
            onSelectVehicleModelAndScroll={onSelectVehicleModelAndScroll}
          />
        </Suspense>
      )}
    </>
  );
};
