import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  CreditCard,
  ExternalLink,
  MapPin,
  Phone,
  Truck,
  X,
} from 'lucide-react';
import { Language, RenaultModelId, SupplierApplicationInput } from '../types/store';
import { PART_CATEGORIES } from '../data/renaultParts';
import { apiService } from '../services/apiService';
import type { FooterModalId } from './FooterAndInfoModals';

interface BlogArticle {
  id: string;
  modelId: RenaultModelId;
  image: string;
  readTime: { fa: string; tr: string; en: string };
  badge: { fa: string; tr: string; en: string };
  title: { fa: string; tr: string; en: string };
  summary: { fa: string; tr: string; en: string };
  sections: {
    heading: { fa: string; tr: string; en: string };
    body: { fa: string; tr: string; en: string };
  }[];
  oemHighlight: string;
}

const BLOG_ARTICLES: BlogArticle[] = [
  {
    id: 'l90-sandero-timing-guide',
    modelId: 'l90',
    image: '/assets/renault/car_renault_l90.webp',
    readTime: { fa: '۴ دقیقه مطالعه', tr: '4 dk okuma', en: '4 min read' },
    badge: { fa: 'راهنمای فنی موتور K4M', tr: 'K4M Motor Rehberi', en: 'K4M Engine Guide' },
    title: {
      fa: 'زمان دقیق تعویض کیت تسمه تایم اصلی رنو ال ۹۰، ساندرو و استپ‌وی',
      tr: 'Renault L90, Sandero ve Stepway Orijinal Triger Seti Değişim Zamanı',
      en: 'Exact Replacement Schedule for Genuine Renault L90, Sandero & Stepway Timing Belt Kit',
    },
    summary: {
      fa: 'بررسی علائم فرسودگی تسمه تایم موتور ۱۶ سوپاپ K4M، نحوه تشخیص کیت اصلی ۱۳۰C17529R با هولوگرام رنو و پیشگیری از کج شدن سوپاپ‌ها.',
      tr: '16V K4M motorlarda triger kayışı aşınma belirtileri, 130C17529R orijinal Mais setinin hologram kontrolü ve supap hasarını önleme.',
      en: 'Inspecting wear signs on the 16V K4M timing belt, verifying genuine OEM kit 130C17529R, and preventing costly valve damage.',
    },
    oemHighlight: '130C17529R',
    sections: [
      {
        heading: {
          fa: '۱. کیلومتر استاندارد تعویض در شرایط ترافیک شهری',
          tr: '1. Şehir İçi Trafik Koşullarında Standart Değişim Kilometresi',
          en: '1. Standard Replacement Interval in Urban Traffic',
        },
        body: {
          fa: 'در موتورهای K4M رنو (ال ۹۰، ساندرو، استپ‌وی و مگان ۱۶۰۰)، کیت تسمه تایم اصلی باید هر ۶۰,۰۰۰ کیلومتر یا هر ۴ سال یک‌بار (هر کدام زودتر فرا برسد) به‌همراه هرزگردهای ثابت و متحرک تعویض شود.',
          tr: 'Renault K4M motorlarda (L90, Sandero, Stepway ve Megane 1.6), orijinal triger seti gergi ve avare rulmanlarıyla birlikte her 60.000 km veya 4 yılda bir değiştirilmelidir.',
          en: 'On Renault K4M engines (L90, Sandero, Stepway, and Megane 1.6), the genuine timing belt kit and tensioner rollers must be replaced every 60,000 km or 4 years.',
        },
      },
      {
        heading: {
          fa: '۲. تشخیص کیت اصلی رنو از نمونه‌های تقلبی بازار',
          tr: '2. Orijinal Renault Mais Setini Sahte Ürünlerden Ayırt Etme',
          en: '2. Distinguishing Genuine Renault OEM Kits from Counterfeits',
        },
        body: {
          fa: 'کیت اصلی دارای کد فنی 130C17529R، لیبل امنیتی قابل استعلام، چاپ لیزری تاریخ تولید روی پشت تسمه و بلبرینگ‌های ساخت فرانسه یا رومانی است. در رنوآرمان تمامی کیت‌ها با ضمانت کتبی اصالت عرضه می‌شوند.',
          tr: 'Orijinal set 130C17529R OEM koduna, güvenlik etiketine, kayış sırtında lazer üretim tarihine ve Fransa/Romanya üretimi rulmanlara sahiptir.',
          en: 'Genuine kits carry OEM code 130C17529R, laser-etched production dates on the belt spine, and precision French/Romanian tensioner bearings.',
        },
      },
    ],
  },
  {
    id: 'megane-duster-brake-disc',
    modelId: 'megane',
    image: '/assets/renault/car_renault_megane.webp',
    readTime: { fa: '۳ دقیقه مطالعه', tr: '3 dk okuma', en: '3 min read' },
    badge: { fa: 'ایمنی و سیستم ترمز', tr: 'Fren ve Güvenlik', en: 'Braking & Safety' },
    title: {
      fa: 'راهنمای انتخاب دیسک و لنت ترمز اصلی رنو مگان، داستر و فلوئنس',
      tr: 'Renault Megane, Duster ve Fluence Orijinal Fren Diski ve Balata Seçimi',
      en: 'How to Choose Genuine Front Brake Discs & Pads for Renault Megane, Duster & Fluence',
    },
    summary: {
      fa: 'چرا استفاده از دیسک ترمز خنک‌شونده با آلیاژ کربن بالا (402060010R) از لرزش فرمان در ترمزهای شدید و سوت کشیدن لنت جلوگیری می‌کند؟',
      tr: 'Yüksek karbon alaşımlı hava kanallı fren diski (402060010R) yüksek hızda direksiyon titremesini ve balata sesini nasıl önler?',
      en: 'Why high-carbon internally ventilated brake discs (402060010R) eliminate steering vibration and brake squeal under heavy braking.',
    },
    oemHighlight: '402060010R',
    sections: [
      {
        heading: {
          fa: '۱. حداقل ضخامت مجاز دیسک ترمز جلو',
          tr: '1. Ön Fren Diski Minimum Kalınlık Sınırı',
          en: '1. Minimum Safe Front Brake Disc Thickness',
        },
        body: {
          fa: 'دیسک ترمز جلو مگان و داستر با ضخامت استاندارد ۲۴ میلی‌متر تولید می‌شود. در صورتی که ضخامت دیسک به زیر ۲۱.۸ میلی‌متر برسد یا لبه انداخته باشد، تراشکاری مجدد خطرناک بوده و باید جفت دیسک تعویض گردد.',
          tr: 'Megane ve Duster ön fren diskleri 24 mm standart kalınlıkta üretilir. Kalınlık 21.8 mm altına düştüğünde torna yapılması tehlikelidir ve çift olarak değiştirilmelidir.',
          en: 'Megane and Duster front discs start at 24 mm thickness. Once worn below 21.8 mm, resurfacing is unsafe and the pair must be replaced.',
        },
      },
      {
        heading: {
          fa: '۲. هماهنگی لنت سرامیکی اصلی با دیسک خنک‌شونده',
          tr: '2. Orijinal Seramik Balata ve Hava Kanallı Disk Uyumu',
          en: '2. Matching Genuine Low-Metallic Pads with Ventilated Rotors',
        },
        body: {
          fa: 'استفاده از لنت‌های غیراستاندارد و خشک باعث خط افتادن روی دیسک و افزایش مسافت ترمزگیری می‌شود. قطعات اصلی رنوآرمان مستقیماً مطابق استاندارد کارخانه رنو تامین می‌گردند.',
          tr: 'Standart dışı sert balatalar diski çizer ve fren mesafesini uzatır. Orijinal OEM parçalar fabrika fren performansını korur.',
          en: 'Hard aftermarket pads score the rotor face and lengthen stopping distance. Genuine OEM discs and pads maintain factory braking response.',
        },
      },
    ],
  },
  {
    id: 'koleos-talisman-edc-maintenance',
    modelId: 'koleos',
    image: '/assets/renault/car_renault_koleos.webp',
    readTime: { fa: '۵ دقیقه مطالعه', tr: '5 dk okuma', en: '5 min read' },
    badge: { fa: 'نگهداری گیربکس و توربو', tr: 'Şanzıman ve Turbo Bakımı', en: 'Transmission & Turbo Care' },
    title: {
      fa: 'نکات طلایی نگهداری گیربکس، سیستم خنک‌کننده و فیلترهای رنو کولئوس و تالیسمان',
      tr: 'Renault Koleos ve Talisman Şanzıman, Soğutma ve Filtre Bakım İpuçları',
      en: 'Essential Maintenance Tips for Renault Koleos & Talisman Cooling, Filters & Drivetrain',
    },
    summary: {
      fa: 'حفظ راندمان موتورهای H5Ht و M5Mt با استفاده از فیلتر روغن سوپاپ‌دار اصلی (152089599R)، شمع ایریدیوم و رادیاتور آلومینیومی استاندارد.',
      tr: 'Valfli orijinal yağ filtresi (152089599R), iridyum buji ve alüminyum radyatör ile H5Ht ve M5Mt motor performansını koruma.',
      en: 'Protecting H5Ht and M5Mt engines using genuine anti-drainback oil filters (152089599R), Laser Iridium plugs, and OEM aluminum radiators.',
    },
    oemHighlight: '152089599R',
    sections: [
      {
        heading: {
          fa: '۱. اهمیت سوپاپ ضدبرگشت در فیلتر روغن اصلی رنو',
          tr: '1. Orijinal Renault Yağ Filtresinde Geri Dönüş Valfinin Önemi',
          en: '1. Why the Anti-Drainback Valve in Genuine Oil Filters Matters',
        },
        body: {
          fa: 'فیلتر روغن اصلی با کد 152089599R دارای سوپاپ سیلیکونی ضدبرگشت است که در زمان خاموش بودن خودرو، روغن را در مسیر بالای موتور و توربوشارژر نگه می‌دارد تا در استارت سرد صبحگاهی سایش خشک رخ ندهد.',
          tr: '152089599R kodlu orijinal yağ filtresi, motor kapalıyken yağı üst kanallarda ve turboda tutarak sabah soğuk çalıştırmada kuru sürtünmeyi önler.',
          en: 'Genuine oil filter 152089599R features a silicone anti-drainback valve that retains oil in the upper head and turbocharger for instant cold-start lubrication.',
        },
      },
      {
        heading: {
          fa: '۲. شمع موتور لیزر ایریدیوم و کاهش مصرف سوخت',
          tr: '2. Lazer İridyum Buji ve Yakıt Tasarrufu',
          en: '2. Laser Iridium Spark Plugs & Fuel Efficiency',
        },
        body: {
          fa: 'در خودروهای تالیسمان، کولئوس و کپچر توربو، تعویض به‌موقع شمع اصلی (224018760R) از ناک زدن موتور و آسیب به کوئل‌ها جلوگیری می‌کند.',
          tr: 'Talisman, Koleos ve Captur Turbo modellerinde orijinal iridyum buji (224018760R) kullanımı tekleme ve bobin arızasını önler.',
          en: 'On Talisman, Koleos, and Captur Turbo models, timely replacement of OEM Laser Iridium plugs (224018760R) prevents misfires and ignition coil failure.',
        },
      },
    ],
  },
];

const FAQ_ITEMS = [
  {
    id: 'faq-oem-authenticity',
    q: {
      fa: 'چگونه از اصالت قطعات یدکی رنو در رنوآرمان مطمئن شویم؟',
      tr: 'RENOARMAN’daki Renault yedek parçalarının orijinalliğinden nasıl emin olabilirim?',
      en: 'How can I be sure the Renault spare parts on RENOARMAN are 100% genuine OEM?',
    },
    a: {
      fa: 'تمامی قطعات عرضه‌شده در رنوآرمان دارای کد فنی ۱۰ رقمی استاندارد رنو (OEM Reference)، هولوگرام و لیبل اصالت بوده و مستقیم از زنجیره تامین رسمی رنو (فرانسه، ترکیه و رومانی) تامین می‌شوند. همچنین تمامی سفارش‌ها دارای ضمانت اصالت و سلامت فیزیکی در فاکتور رسمی هستند.',
      tr: 'Tüm parçalarımız 10 haneli resmi Renault OEM referans koduna, orijinal ambalaj hologramına ve faturalı orijinallik garantisine sahiptir.',
      en: 'Every part we supply carries its official 10-digit Renault OEM reference code, factory security hologram, and written authenticity guarantee on your invoice.',
    },
  },
  {
    id: 'faq-compatibility',
    q: {
      fa: 'آیا امکان استعلام سازگاری قطعه با شماره شاسی (VIN) یا مدل خودرو وجود دارد؟',
      tr: 'Şasi numarası (VIN) veya araç modeline göre parça uyumluluk kontrolü yapılıyor mu?',
      en: 'Can I verify part compatibility using my vehicle model or VIN chassis number?',
    },
    a: {
      fa: 'بله؛ علاوه بر فیلتر هوشمند ۱۲ مدل خودروی رنو در بالای سایت (ال ۹۰، ساندرو، مگان، استپ‌وی، تالیسمان، داستر، کولئوس، سیمبل، فلوئنس، سفران، اسکالا و کپچر)، می‌توانید از طریق تلفن ۰۲۱۳۳۹۵۸۴۰۶ یا واتساپ/تلگرام ۰۹۳۸۱۱۸۸۱۴۰ شماره شاسی خودروی خود را برای کارشناسان فنی ارسال کنید.',
      tr: 'Evet; sitedeki 12 Renault modeli filtresine ek olarak 02133958406 telefon hattımızdan veya WhatsApp/Telegram (09381188140) üzerinden şasi numaranızla ücretsiz kontrol yaptırabilirsiniz.',
      en: 'Yes! In addition to our 12-model live filter on the site, you can call 02133958406 or message our technical specialists on WhatsApp/Telegram at 09381188140 with your VIN.',
    },
  },
  {
    id: 'faq-shipping-time',
    q: {
      fa: 'زمان تحویل سفارش‌ها در تهران و شهرستان‌ها چقدر است؟',
      tr: 'Tahran içi ve diğer şehirlere sipariş teslimat süresi ne kadardır?',
      en: 'How long does delivery take in Tehran and across other provinces?',
    },
    a: {
      fa: 'سفارش‌های شهر تهران از انبار مرکزی چراغ برق (خیابان ملت، پاساژ امیران) با پیک موتوری فوری در کمتر از ۲ تا ۳ ساعت تحویل می‌شوند. سفارش‌های شهرستان نیز همان روز از طریق تیپاکس، پست پیشتاز یا باربری ارسال شده و بین ۲۴ تا ۴۸ ساعت کاری به دست مشتری می‌رسند.',
      tr: 'Tahran içi siparişler Cheragh Bargh merkez depomuzdan motorlu kurye ile 2-3 saat içinde teslim edilir. Şehir dışı siparişler aynı gün kargoya verilir ve 24-48 saatte ulaşır.',
      en: 'Tehran orders are dispatched directly from our Cheragh Bargh central showroom (Mellat St., Amiran Passage) via express courier within 2–3 hours. Nationwide orders ship same-day via Tipax, Express Post, or freight within 24–48 hours.',
    },
  },
  {
    id: 'faq-account-fields',
    q: {
      fa: 'برای ثبت سفارش در سایت چه اطلاعاتی در حساب کاربری لازم است؟',
      tr: 'Sipariş vermek için müşteri hesabında hangi bilgiler gereklidir?',
      en: 'What account details are required to register and place an order?',
    },
    a: {
      fa: 'برای صدور فاکتور رسمی و ارسال دقیق مرسوله، ثبت نام و نام خانوادگی کامل (Full Name)، شماره موبایل فعال (Mobile Number)، آدرس کامل پستی (Full Address) و ایمیل معتبر به‌عنوان نام کاربری ورود (Email) به همراه رمز عبور امن الزامی است.',
      tr: 'Sipariş ve fatura işlemleri için Ad Soyad (Full Name), Cep Telefonu (Mobile Number), Tam Adres (Full Address) ve giriş kullanıcı adı olarak E-posta (Email) ile şifre gereklidir.',
      en: 'To ensure accurate dispatch and invoicing, customer registration requires your Full Name, Mobile Number, Full Address, and Email address (used as your login username) plus a secure password.',
    },
  },
  {
    id: 'faq-return-policy',
    q: {
      fa: 'در صورت اشتباه در انتخاب قطعه، آیا امکان تعویض یا مرجوعی وجود دارد؟',
      tr: 'Yanlış parça seçimi durumunda değişim veya iade imkanı var mı?',
      en: 'Can I exchange or return a part if I ordered the wrong model specification?',
    },
    a: {
      fa: 'بله؛ تا ۷ روز پس از تحویل، در صورتی که قطعه روی خودرو بسته نشده باشد و جعبه، هولوگرام و پلمپ اصلی رنو سالم و بدون پارگی یا لکه روغن باشد، امکان تعویض فوری یا عودت وجه طبق رویه بازگرداندن کالا وجود دارد.',
      tr: 'Evet; teslimattan itibaren 7 gün içinde, parça araca monte edilmemiş ve orijinal Renault kutusu/hologramı zarar görmemiş olması koşuluyla değişim veya iade yapılabilir.',
      en: 'Yes. Within 7 days of delivery, any uninstalled part in its original sealed Renault packaging with intact security holograms and zero grease marks can be exchanged or refunded.',
    },
  },
];

interface StoreInfoModalsProps {
  lang: Language;
  activeModal: Exclude<FooterModalId, null>;
  onClose: () => void;
  onSelectVehicleModelAndScroll?: (modelId: RenaultModelId) => void;
}

export const StoreInfoModals: React.FC<StoreInfoModalsProps> = ({
  lang,
  activeModal,
  onClose,
  onSelectVehicleModelAndScroll,
}) => {
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [selectedBlogId, setSelectedBlogId] = useState<string>(BLOG_ARTICLES[0].id);
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);

  const [supplierForm, setSupplierForm] = useState<SupplierApplicationInput>({
    companyName: '',
    contactPerson: '',
    mobileNumber: '',
    email: '',
    city: '',
    partCategories: ['engine', 'brakes'],
    notes: '',
  });
  const [supplierErrors, setSupplierErrors] = useState<
    Partial<Record<keyof SupplierApplicationInput, string>>
  >({});
  const [supplierSubmitting, setSupplierSubmitting] = useState(false);
  const [supplierSuccess, setSupplierSuccess] = useState<{
    referenceCode: string;
    message: string;
  } | null>(null);

  const exactPhysicalAddress = 'تهران، چراغ برق، خیابان ملت، پاساژ امیران همکف پلاک 18';
  const googleMapsSearchUrl =
    'https://www.google.com/maps/search/?api=1&query=%D8%AA%D9%87%D8%B1%D8%A7%D9%86%D8%8C+%DA%86%D8%B1%D8%A7%D8%BA+%D8%A8%D8%B1%D9%82%D8%8C+%D8%AE%DB%8C%D8%A7%D8%A8%D8%A7%D9%86+%D9%85%D9%84%D8%AA%D8%8C+%D9%BE%D8%A7%D8%B3%D8%A7%DA%98+%D8%A7%D9%85%DB%8C%D8%B1%D8%A7%D9%86+%D9%87%D9%85%DA%A9%D9%81+%D9%BE%D9%84%D8%A7%DA%A9+18';

  const handleCopyAddress = () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        Promise.resolve(navigator.clipboard.writeText(exactPhysicalAddress)).catch(() => {});
      }
    } catch {
      // ignore clipboard errors
    }
    setCopiedAddress(true);
    setTimeout(() => setCopiedAddress(false), 2200);
  };

  const toggleSupplierCategory = (catId: string) => {
    setSupplierForm((prev) => {
      const exists = prev.partCategories.includes(catId);
      const next = exists
        ? prev.partCategories.filter((c) => c !== catId)
        : [...prev.partCategories, catId];
      return { ...prev, partCategories: next };
    });
  };

  const handleSupplierSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSupplierErrors({});
    setSupplierSubmitting(true);
    const res = await apiService.applySupplier(supplierForm, lang);
    setSupplierSubmitting(false);

    if (!res.ok) {
      setSupplierErrors(res.fieldErrors || {});
      return;
    }

    setSupplierSuccess({
      referenceCode: res.referenceCode || 'SUP-100200',
      message:
        res.message ||
        'درخواست همکاری تامین‌کننده با موفقیت ثبت شد. کارشناسان بازرگانی رنوآرمان با شما تماس خواهند گرفت.',
    });
  };

  const activeArticle =
    BLOG_ARTICLES.find((a) => a.id === selectedBlogId) || BLOG_ARTICLES[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 dvh-modal-overlay bg-black/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-2xl bg-[#0D111A] text-slate-100 border border-slate-700/90 shadow-2xl overflow-hidden my-auto max-h-[90dvh] flex flex-col min-w-0 box-border"
      >
        {/* Modal Header Bar */}
        <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-[#151A26] to-[#0D111A] border-b border-slate-800 flex items-center justify-between gap-3 shrink-0 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2 h-6 rounded-full bg-[#FFCC00] shrink-0" />
            <h2 className="text-sm sm:text-lg font-black text-white truncate">
              {activeModal === 'map' &&
                (lang === 'fa'
                  ? 'موقعیت فروشگاه مرکزی رنوآرمان روی نقشه'
                  : lang === 'tr'
                  ? 'RENOARMAN Merkez Showroom Harita Konumu'
                  : 'RENOARMAN Central Showroom Map Location')}
              {activeModal === 'shipping-payment' &&
                (lang === 'fa'
                  ? 'رویه ارسال و پرداخت سفارش'
                  : lang === 'tr'
                  ? 'Sipariş Gönderim ve Ödeme Prosedürü'
                  : 'Order Shipping & Payment Procedure')}
              {activeModal === 'blog' &&
                (lang === 'fa'
                  ? 'مجله رنوآرمان (وبلاگ تخصصی قطعات اصلی رنو)'
                  : lang === 'tr'
                  ? 'RENOARMAN Dergisi (Renault Teknik Blog)'
                  : 'RENOARMAN Magazine (Renault Technical Blog)')}
              {activeModal === 'supplier' &&
                (lang === 'fa'
                  ? 'جذب تامین کننده قطعات یدکی اصلی رنو'
                  : lang === 'tr'
                  ? 'Tedarikçi Başvuru Formu'
                  : 'Renault OEM Supplier Onboarding')}
              {activeModal === 'terms' &&
                (lang === 'fa'
                  ? 'قوانین و مقررات خرید از رنوآرمان'
                  : lang === 'tr'
                  ? 'Kullanım Koşulları ve Kurallar'
                  : 'Terms & Conditions')}
              {activeModal === 'faq' &&
                (lang === 'fa'
                  ? 'پاسخ به پرسش های متداول'
                  : lang === 'tr'
                  ? 'Sıkça Sorulan Sorular'
                  : 'Frequently Asked Questions')}
              {activeModal === 'returns' &&
                (lang === 'fa'
                  ? 'رویه های بازگرداندن کالا و ضمانت ۷ روزه'
                  : lang === 'tr'
                  ? 'İade ve Değişim Prosedürleri'
                  : 'Return & Exchange Procedures')}
              {activeModal === 'privacy' &&
                (lang === 'fa'
                  ? 'حریم خصوصی و امنیت اطلاعات کاربران'
                  : lang === 'tr'
                  ? 'Gizlilik Politikası'
                  : 'Customer Privacy Policy')}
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

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 min-w-0">
          {activeModal === 'map' && (
            <div className="space-y-4 min-w-0">
              <div className="rounded-xl bg-[#141924] border border-slate-800 p-4 space-y-3 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FFCC00]">
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span>آدرس دفتر و فروشگاه مرکزی رنوآرمان:</span>
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                    بورس تخصصی قطعات رنو تهران
                  </span>
                </div>

                <p className="text-sm sm:text-base font-black text-white leading-relaxed break-words">
                  {exactPhysicalAddress}
                </p>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyAddress}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl btn-3d-dark text-xs font-extrabold cursor-pointer"
                  >
                    {copiedAddress ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-300">آدرس کپی شد</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#FFCC00]" />
                        <span>کپی آدرس دقیق</span>
                      </>
                    )}
                  </button>

                  <a
                    href={googleMapsSearchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl btn-3d-amber text-xs font-extrabold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'fa'
                        ? 'مسیریابی در گوگل مپ (Google Maps)'
                        : lang === 'tr'
                        ? 'Google Haritalar’da Yol Tarifi Al'
                        : 'Open Navigation in Google Maps'}
                    </span>
                  </a>

                  <a
                    href="tel:02133958406"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-mono font-bold text-[#FFCC00]"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span dir="ltr">021-33958406</span>
                  </a>
                </div>
              </div>

              <div className="w-full h-64 sm:h-80 rounded-2xl overflow-hidden border border-slate-700 bg-[#090B10] relative">
                <iframe
                  title="RENOARMAN Tehran Cheragh Bargh Mellat Street Amiran Passage Map"
                  src="https://www.openstreetmap.org/export/embed.html?bbox=51.4185%2C35.6815%2C51.4330%2C35.6895&layer=mapnik&marker=35.6856%2C51.4258"
                  className="w-full h-full border-0"
                  loading="lazy"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-[#141924] border border-slate-800 p-3">
                  <div className="font-extrabold text-[#FFCC00]">دسترسی مترو</div>
                  <p className="mt-1 text-slate-300">
                    ایستگاه مترو ملت (خط ۲) — فاصله پیاده‌روی کمتر از ۳ دقیقه تا پاساژ امیران
                  </p>
                </div>
                <div className="rounded-xl bg-[#141924] border border-slate-800 p-3">
                  <div className="font-extrabold text-[#FFCC00]">ساعات کاری حضوری</div>
                  <p className="mt-1 text-slate-300">
                    شنبه تا چهارشنبه ۹:۰۰ الی ۱۹:۰۰ | پنجشنبه‌ها ۹:۰۰ الی ۱۵:۰۰
                  </p>
                </div>
                <div className="rounded-xl bg-[#141924] border border-slate-800 p-3">
                  <div className="font-extrabold text-[#FFCC00]">ارتباط سریع</div>
                  <p className="mt-1 text-slate-300 font-mono" dir="ltr">
                    02133958406 | 09381188140
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeModal === 'shipping-payment' && (
            <div className="space-y-4 min-w-0">
              <div className="rounded-xl bg-[#141924] border border-slate-800 p-4 space-y-2">
                <h3 className="text-sm sm:text-base font-black text-[#FFCC00]">
                  {lang === 'fa'
                    ? '۱. تایید فنی سفارش بر اساس مدل و شماره شاسی رنو'
                    : lang === 'tr'
                    ? '1. Renault Model ve OEM Koduna Göre Teknik Sipariş Doğrulaması'
                    : '1. Technical Order Verification by Renault Model & OEM Reference'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {lang === 'fa'
                    ? 'بلافاصله پس از ثبت سفارش در رنوآرمان، کارشناسان فنی انبار مرکزی چراغ برق کد فنی ۱۰ رقمی قطعه (OEM) را با مدل خودروی شما (از میان ۱۲ مدل تخصصی رنو) تطبیق می‌دهند تا از ارسال قطعه ۱۰۰٪ منطبق اطمینان حاصل شود.'
                    : lang === 'tr'
                    ? 'Siparişiniz alındıktan hemen sonra merkez depo uzmanlarımız 10 haneli OEM kodunu Renault modelinizle eşleştirerek %100 uyumlu parçanın çıkışını onaylar.'
                    : 'Immediately after checkout, our central warehouse engineers verify the 10-digit OEM reference against your selected Renault vehicle model to guarantee 100% accurate fitment.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 min-w-0">
                <div className="rounded-xl bg-[#141924] border border-slate-800 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-white">
                    <Truck className="w-4 h-4 text-[#FFCC00] shrink-0" />
                    <span>
                      {lang === 'fa'
                        ? 'ارسال فوری در شهر تهران (۲ الی ۳ ساعته)'
                        : lang === 'tr'
                        ? 'Tahran İçi Ekspres Kurye (2–3 Saat)'
                        : 'Tehran Express Courier (2–3 Hours)'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {lang === 'fa'
                      ? 'ارسال مستقیم از پاساژ امیران (خیابان ملت) با پیک موتوری اختصاصی یا اسنپ‌باکس در همان روز کاری.'
                      : lang === 'tr'
                      ? 'Mellat Caddesi Amiran Pasajı merkez depomuzdan aynı gün motorlu kurye ile kapınıza teslimat.'
                      : 'Same-day direct dispatch from our Mellat Street (Amiran Passage) hub via dedicated motorcycle or express courier.'}
                  </p>
                </div>

                <div className="rounded-xl bg-[#141924] border border-slate-800 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-white">
                    <Truck className="w-4 h-4 text-[#FFCC00] shrink-0" />
                    <span>
                      {lang === 'fa'
                        ? 'ارسال سراسری به تمام شهرهای ایران (۲۴ تا ۴۸ ساعت)'
                        : lang === 'tr'
                        ? 'Tüm İllere Hızlı Kargo (24–48 Saat)'
                        : 'Nationwide Shipping Across All Provinces (24–48h)'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {lang === 'fa'
                      ? 'بسته‌بندی ایمن و ضدضربه و ارسال روزانه از طریق تیپاکس، پست پیشتاز، چاپار و پایانه‌های باربری بین‌شهری.'
                      : lang === 'tr'
                      ? 'Darbeye dayanıklı güvenli paketleme ile Tipax, Ekspres Posta ve şehirlerarası kargo terminalleri üzerinden günlük sevkiyat.'
                      : 'Shock-resistant industrial packaging shipped daily via Tipax, Express Post, Chapar, and intercity freight terminals.'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-[#141924] border border-slate-800 p-4 space-y-2">
                <h3 className="text-sm sm:text-base font-black text-[#FFCC00] flex items-center gap-2">
                  <CreditCard className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'fa'
                      ? '۲. روش‌های پرداخت امن و صدور فاکتور رسمی'
                      : lang === 'tr'
                      ? '2. Güvenli Ödeme Seçenekleri ve Resmi Fatura'
                      : '2. Secure Payment Methods & Official OEM Invoicing'}
                  </span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {lang === 'fa'
                    ? 'پرداخت آنلاین پس از ورود به حساب کاربری، هماهنگی تلفنی با واحد فروش (۰۲۱۳۳۹۵۸۴۰۶) یا تحویل حضوری در فروشگاه مرکزی پلاک ۱۸ پاساژ امیران امکان‌پذیر است. برای سفارش‌های بالای ۱۵۰ دلار (معادل ریالی)، ارسال سراسری رایگان محاسبه می‌گردد.'
                    : lang === 'tr'
                    ? 'Müşteri hesabınız üzerinden online sipariş onayı, 02133958406 satış hattımızla koordinasyon veya Amiran Pasajı No:18 mağazamızdan teslimat mümkündür. 150$ üzeri siparişlerde kargo ücretsizdir.'
                    : 'Complete checkout smoothly through your registered customer account, coordinate with our sales desk (02133958406), or pick up directly at Unit 18, Amiran Passage. Orders over $150 qualify for free shipping.'}
                </p>
              </div>
            </div>
          )}

          {activeModal === 'blog' && (
            <div className="space-y-5 min-w-0">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 min-w-0">
                {BLOG_ARTICLES.map((article) => {
                  const isSelected = article.id === activeArticle.id;
                  return (
                    <button
                      key={article.id}
                      type="button"
                      onClick={() => setSelectedBlogId(article.id)}
                      className={`rounded-xl p-3 text-right transition-all cursor-pointer flex flex-col justify-between gap-2 border min-w-0 ${
                        isSelected
                          ? 'bg-[#192030] border-[#FFCC00] shadow-lg'
                          : 'bg-[#121621] border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="w-full h-24 rounded-lg overflow-hidden bg-black/50">
                        <img
                          src={article.image}
                          alt={article.title[lang]}
                          width={480}
                          height={268}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <span className="inline-block px-2 py-0.5 rounded bg-[#FFCC00]/15 text-[#FFCC00] text-[10px] font-extrabold">
                          {article.badge[lang]}
                        </span>
                        <h4 className="text-xs font-extrabold text-white line-clamp-2 leading-snug">
                          {article.title[lang]}
                        </h4>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {article.readTime[lang]} • OEM {article.oemHighlight}
                      </span>
                    </button>
                  );
                })}
              </div>

              <article className="rounded-2xl bg-[#131824] border border-slate-800 p-4 sm:p-5 space-y-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <span className="px-2.5 py-1 rounded-md bg-[#FFCC00] text-slate-950 text-xs font-black">
                    {activeArticle.badge[lang]}
                  </span>
                  <span className="text-xs font-mono text-slate-400">
                    OEM Ref: <strong className="text-[#FFCC00]">{activeArticle.oemHighlight}</strong>
                  </span>
                </div>

                <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                  {activeArticle.title[lang]}
                </h3>

                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {activeArticle.summary[lang]}
                </p>

                <div className="space-y-3 pt-2">
                  {activeArticle.sections.map((sec, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#0D1017] border border-slate-800/90 p-3.5 space-y-1.5"
                    >
                      <h4 className="text-xs sm:text-sm font-extrabold text-[#FFCC00]">
                        {sec.heading[lang]}
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        {sec.body[lang]}
                      </p>
                    </div>
                  ))}
                </div>

                {onSelectVehicleModelAndScroll && (
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800">
                    <span className="text-xs text-slate-400">
                      {lang === 'fa'
                        ? 'مشاهده قطعات اصلی مرتبط با خودروی این مقاله:'
                        : lang === 'tr'
                        ? 'Bu makaledeki araç modeline ait orijinal parçaları görüntüle:'
                        : 'Browse genuine spare parts for the vehicle featured in this guide:'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectVehicleModelAndScroll(activeArticle.modelId);
                      }}
                      className="px-4 py-2 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <span>
                        {lang === 'fa'
                          ? 'مشاهده قطعات این خودرو در کاتالوگ'
                          : lang === 'tr'
                          ? 'Modelin Parçalarını Katalogda Gör'
                          : 'Filter Parts for This Renault Model'}
                      </span>
                      {lang === 'fa' ? (
                        <ArrowLeft className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}
              </article>
            </div>
          )}

          {activeModal === 'supplier' && (
            <div className="space-y-4 min-w-0">
              <div className="rounded-xl bg-[#141924] border border-slate-800 p-4 text-xs sm:text-sm text-slate-300 leading-relaxed">
                {lang === 'fa'
                  ? 'رنوآرمان از واردکنندگان، توزیع‌کنندگان تراز اول و تامین‌کنندگان قطعات یدکی اصلی رنو (OEM / Mais) دعوت به همکاری می‌نماید. مشخصات مجموعه خود را ثبت فرمایید تا واحد بازرگانی با شما تماس بگیرد.'
                  : lang === 'tr'
                  ? 'RENOARMAN, orijinal Renault (OEM / Mais) yedek parça ithalatçıları ve ana dağıtıcılarını iş birliğine davet ediyor. Başvuru formunu doldurarak ticari ekibimizle iletişime geçebilirsiniz.'
                  : 'RENOARMAN partners with direct importers and authorized distributors of genuine Renault OEM spare parts. Submit your company profile below for procurement review.'}
              </div>

              {supplierSuccess ? (
                <div className="rounded-2xl bg-emerald-950/60 border border-emerald-500/60 p-6 text-center space-y-3">
                  <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
                    <Check className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-black text-white">
                    {lang === 'fa'
                      ? 'درخواست همکاری تامین‌کننده ثبت شد'
                      : lang === 'tr'
                      ? 'Tedarikçi Başvurunuz Alındı'
                      : 'Supplier Onboarding Request Submitted'}
                  </h3>
                  <p className="text-xs sm:text-sm text-emerald-200 max-w-lg mx-auto leading-relaxed">
                    {supplierSuccess.message}
                  </p>
                  <div className="inline-block px-4 py-1.5 rounded-lg bg-black/50 border border-emerald-500/40 font-mono text-xs text-[#FFCC00]">
                    Reference: {supplierSuccess.referenceCode}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSupplierSubmit} className="space-y-4 min-w-0" noValidate>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 min-w-0">
                    <div className="space-y-1 min-w-0">
                      <label htmlFor="sup-company" className="block text-xs font-extrabold text-slate-200">
                        {lang === 'fa'
                          ? 'نام شرکت یا فروشگاه بازرگانی *'
                          : lang === 'tr'
                          ? 'Firma veya Mağaza Adı *'
                          : 'Company / Store Name *'}
                      </label>
                      <input
                        id="sup-company"
                        type="text"
                        value={supplierForm.companyName}
                        onChange={(e) =>
                          setSupplierForm({ ...supplierForm, companyName: e.target.value })
                        }
                        placeholder={
                          lang === 'fa'
                            ? 'مثال: بازرگانی قطعات رنو البرز'
                            : 'Renault Parts Distribution Co.'
                        }
                        className="w-full rounded-xl bg-[#090B10] border border-slate-700 px-3.5 py-2.5 text-xs sm:text-sm text-white focus:border-[#FFCC00] focus:outline-none"
                      />
                      {supplierErrors.companyName && (
                        <p className="text-[11px] text-rose-400 font-bold">
                          {supplierErrors.companyName}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1 min-w-0">
                      <label htmlFor="sup-person" className="block text-xs font-extrabold text-slate-200">
                        {lang === 'fa'
                          ? 'نام و نام خانوادگی مسئول *'
                          : lang === 'tr'
                          ? 'Yetkili Adı Soyadı *'
                          : 'Contact Person Full Name *'}
                      </label>
                      <input
                        id="sup-person"
                        type="text"
                        value={supplierForm.contactPerson}
                        onChange={(e) =>
                          setSupplierForm({ ...supplierForm, contactPerson: e.target.value })
                        }
                        placeholder={lang === 'fa' ? 'مثال: علی محمدی' : 'Full Name'}
                        className="w-full rounded-xl bg-[#090B10] border border-slate-700 px-3.5 py-2.5 text-xs sm:text-sm text-white focus:border-[#FFCC00] focus:outline-none"
                      />
                      {supplierErrors.contactPerson && (
                        <p className="text-[11px] text-rose-400 font-bold">
                          {supplierErrors.contactPerson}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1 min-w-0">
                      <label htmlFor="sup-mobile" className="block text-xs font-extrabold text-slate-200">
                        {lang === 'fa'
                          ? 'شماره موبایل تماس *'
                          : lang === 'tr'
                          ? 'Cep Telefonu *'
                          : 'Mobile Number *'}
                      </label>
                      <input
                        id="sup-mobile"
                        type="tel"
                        dir="ltr"
                        value={supplierForm.mobileNumber}
                        onChange={(e) =>
                          setSupplierForm({ ...supplierForm, mobileNumber: e.target.value })
                        }
                        placeholder="09123456789"
                        className="w-full rounded-xl bg-[#090B10] border border-slate-700 px-3.5 py-2.5 text-xs sm:text-sm text-white font-mono focus:border-[#FFCC00] focus:outline-none"
                      />
                      {supplierErrors.mobileNumber && (
                        <p className="text-[11px] text-rose-400 font-bold">
                          {supplierErrors.mobileNumber}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1 min-w-0">
                      <label htmlFor="sup-email" className="block text-xs font-extrabold text-slate-200">
                        {lang === 'fa'
                          ? 'ایمیل رسمی / بازرگانی *'
                          : lang === 'tr'
                          ? 'Kurumsal E-posta *'
                          : 'Business Email *'}
                      </label>
                      <input
                        id="sup-email"
                        type="email"
                        dir="ltr"
                        value={supplierForm.email}
                        onChange={(e) =>
                          setSupplierForm({ ...supplierForm, email: e.target.value })
                        }
                        placeholder="supplier@company.com"
                        className="w-full rounded-xl bg-[#090B10] border border-slate-700 px-3.5 py-2.5 text-xs sm:text-sm text-white font-mono focus:border-[#FFCC00] focus:outline-none"
                      />
                      {supplierErrors.email && (
                        <p className="text-[11px] text-rose-400 font-bold">
                          {supplierErrors.email}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1 sm:col-span-2 min-w-0">
                      <label htmlFor="sup-city" className="block text-xs font-extrabold text-slate-200">
                        {lang === 'fa'
                          ? 'شهر و استان محل فعالیت *'
                          : lang === 'tr'
                          ? 'Faaliyet Gösterilen Şehir *'
                          : 'City / Region of Operation *'}
                      </label>
                      <input
                        id="sup-city"
                        type="text"
                        value={supplierForm.city}
                        onChange={(e) =>
                          setSupplierForm({ ...supplierForm, city: e.target.value })
                        }
                        placeholder={lang === 'fa' ? 'مثال: تهران - چراغ برق' : 'Tehran / Istanbul'}
                        className="w-full rounded-xl bg-[#090B10] border border-slate-700 px-3.5 py-2.5 text-xs sm:text-sm text-white focus:border-[#FFCC00] focus:outline-none"
                      />
                      {supplierErrors.city && (
                        <p className="text-[11px] text-rose-400 font-bold">
                          {supplierErrors.city}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 min-w-0">
                    <span className="block text-xs font-extrabold text-slate-200">
                      {lang === 'fa'
                        ? 'دسته‌بندی قطعات قابل تامین رنو (حداقل یک مورد) *'
                        : lang === 'tr'
                        ? 'Tedarik Edilen Renault Parça Kategorileri *'
                        : 'Supplied Renault Spare Part Categories *'}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {PART_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => {
                        const checked = supplierForm.partCategories.includes(cat.id);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => toggleSupplierCategory(cat.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                              checked
                                ? 'bg-[#FFCC00] text-slate-950 border-[#FFCC00] font-extrabold'
                                : 'bg-[#090B10] text-slate-300 border-slate-700 hover:border-slate-500'
                            }`}
                          >
                            {cat.name[lang]}
                          </button>
                        );
                      })}
                    </div>
                    {supplierErrors.partCategories && (
                      <p className="text-[11px] text-rose-400 font-bold">
                        {supplierErrors.partCategories}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1 min-w-0">
                    <label htmlFor="sup-notes" className="block text-xs font-extrabold text-slate-200">
                      {lang === 'fa'
                        ? 'توضیحات تکمیلی (برندها، کشور مبدا و شرایط تامین)'
                        : lang === 'tr'
                        ? 'Ek Notlar (Markalar ve Tedarik Koşulları)'
                        : 'Additional Notes (Origin, Brands & Stock Capacity)'}
                    </label>
                    <textarea
                      id="sup-notes"
                      rows={2}
                      value={supplierForm.notes}
                      onChange={(e) =>
                        setSupplierForm({ ...supplierForm, notes: e.target.value })
                      }
                      className="w-full rounded-xl bg-[#090B10] border border-slate-700 px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#FFCC00] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={supplierSubmitting}
                    className="w-full py-3 rounded-xl btn-3d-amber text-xs sm:text-sm font-black cursor-pointer"
                  >
                    {supplierSubmitting
                      ? '...'
                      : lang === 'fa'
                      ? 'ثبت نهایی درخواست همکاری تامین‌کننده'
                      : lang === 'tr'
                      ? 'Tedarikçi Başvurusunu Gönder'
                      : 'Submit Supplier Application'}
                  </button>
                </form>
              )}
            </div>
          )}

          {activeModal === 'terms' && (
            <div className="space-y-3.5 text-xs sm:text-sm text-slate-300 leading-relaxed min-w-0">
              <div className="rounded-xl bg-[#141924] border border-slate-800 p-4 space-y-1.5">
                <h3 className="font-black text-[#FFCC00]">
                  {lang === 'fa'
                    ? '۱. اصالت قطعات و کد فنی استاندارد رنو (OEM)'
                    : lang === 'tr'
                    ? '1. Orijinal Parça Garantisi ve Renault OEM Standartları'
                    : '1. OEM Part Authenticity & Official Reference Standards'}
                </h3>
                <p>
                  {lang === 'fa'
                    ? 'تمامی کالاهای عرضه‌شده در وب‌سایت و اپلیکیشن رنوآرمان بر اساس کد فنی ۱۰ رقمی رنو (OEM Reference) دسته‌بندی و فروخته می‌شوند. رنوآرمان اصالت و سلامت فیزیکی کلیه قطعات را برای ۱۲ مدل خودروی رنو تضمین می‌نماید.'
                    : lang === 'tr'
                    ? 'RENOARMAN üzerinde satışa sunulan tüm parçalar 10 haneli resmi Renault OEM referans kodlarıyla listelenir ve %100 orijinallik garantisi altındadır.'
                    : 'All spare parts listed on RENOARMAN are cataloged by their official 10-digit Renault OEM reference code and backed by our 100% authenticity guarantee across all 12 supported Renault models.'}
                </p>
              </div>

              <div className="rounded-xl bg-[#141924] border border-slate-800 p-4 space-y-1.5">
                <h3 className="font-black text-[#FFCC00]">
                  {lang === 'fa'
                    ? '۲. ثبت حساب کاربری و صحت اطلاعات خریدار'
                    : lang === 'tr'
                    ? '2. Müşteri Hesabı ve Bilgi Doğruluğu'
                    : '2. Customer Account Registration & Accuracy of Details'}
                </h3>
                <p>
                  {lang === 'fa'
                    ? 'مشتریان موظف‌اند هنگام ثبت‌نام، نام و نام خانوادگی کامل، شماره موبایل فعال، آدرس دقیق پستی و ایمیل معتبر خود را وارد نمایند. مسئولیت تاخیر ناشی از نقص آدرس پستی یا شماره تماس بر عهده خریدار خواهد بود.'
                    : lang === 'tr'
                    ? 'Müşteriler kayıt sırasında Ad Soyad, Cep Telefonu, Tam Adres ve E-posta bilgilerini doğru girmekle yükümlüdür.'
                    : 'Customers must provide an accurate Full Name, Mobile Number, Full Address, and Email username during registration to ensure timely courier delivery and official invoicing.'}
                </p>
              </div>

              <div className="rounded-xl bg-[#141924] border border-slate-800 p-4 space-y-1.5">
                <h3 className="font-black text-[#FFCC00]">
                  {lang === 'fa'
                    ? '۳. قیمت‌گذاری و استعلام روز'
                    : lang === 'tr'
                    ? '3. Güncel Fiyatlandırma ve Sipariş Onayı'
                    : '3. Live Pricing & Order Confirmation'}
                </h3>
                <p>
                  {lang === 'fa'
                    ? 'قیمت‌های درج‌شده در سایت به صورت روزانه بر اساس موجودی انبار مرکزی چراغ برق بروزرسانی می‌شوند. پس از ثبت نهایی سفارش و صدور کد پیگیری (RNP)، قیمت قطعه برای خریدار تثبیت می‌گردد.'
                    : lang === 'tr'
                    ? 'Sitedeki fiyatlar merkez depo stoklarına göre günlük güncellenir. Sipariş onaylanıp RNP takip kodu oluşturulduğunda fiyat sabitlenir.'
                    : 'Catalog prices are updated daily from our central Tehran showroom inventory. Once an order is confirmed with an RNP tracking ID, your price is locked in.'}
                </p>
              </div>
            </div>
          )}

          {activeModal === 'faq' && (
            <div className="space-y-3 min-w-0">
              {FAQ_ITEMS.map((item) => {
                const isOpen = openFaqId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl bg-[#141924] border border-slate-800 overflow-hidden min-w-0"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                      aria-expanded={isOpen}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-right cursor-pointer hover:bg-[#192030] transition-colors min-w-0"
                    >
                      <span className="text-xs sm:text-sm font-extrabold text-white leading-snug">
                        {item.q[lang]}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#FFCC00] shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 pt-1 text-xs sm:text-sm text-slate-300 leading-relaxed border-t border-slate-800/80">
                        {item.a[lang]}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeModal === 'returns' && (
            <div className="space-y-3.5 text-xs sm:text-sm text-slate-300 leading-relaxed min-w-0">
              <div className="rounded-xl bg-[#141924] border border-slate-800 p-4 space-y-1.5">
                <h3 className="font-black text-[#FFCC00]">
                  {lang === 'fa'
                    ? '۱. مهلت ۷ روزه بازگشت و تعویض کالا'
                    : lang === 'tr'
                    ? '1. 7 Günlük İade ve Değişim Süresi'
                    : '1. 7-Day Return & Exchange Window'}
                </h3>
                <p>
                  {lang === 'fa'
                    ? 'کلیه قطعات خریداری‌شده از رنوآرمان تا ۷ روز پس از تاریخ تحویل، در صورت عدم نصب روی خودرو و حفظ شرایط اولیه قابل تعویض یا مرجوعی هستند.'
                    : lang === 'tr'
                    ? 'RENOARMAN’dan satın alınan tüm parçalar, araca monte edilmemiş olması koşuluyla teslimattan itibaren 7 gün içinde değiştirilebilir veya iade edilebilir.'
                    : 'All parts purchased from RENOARMAN are eligible for return or exchange within 7 days of delivery, provided the component has not been mounted or energized.'}
                </p>
              </div>

              <div className="rounded-xl bg-[#141924] border border-slate-800 p-4 space-y-1.5">
                <h3 className="font-black text-[#FFCC00]">
                  {lang === 'fa'
                    ? '۲. شرایط جعبه، هولوگرام و پلمپ قطعات برقی و مکانیکی'
                    : lang === 'tr'
                    ? '2. Kutu, Hologram ve Elektrikli Parça Mühür Koşulları'
                    : '2. Packaging, Security Hologram & Electrical Seal Conditions'}
                </h3>
                <p>
                  {lang === 'fa'
                    ? 'جعبه اصلی رنو باید بدون پارگی، مخدوش شدن بارکد فنی (OEM) یا آثار گریس و روغن مکانیکی باشد. قطعات برقی و سنسورها تنها در صورت باز نشدن پلمپ بسته‌بندی قابل مرجوعی می‌باشند.'
                    : lang === 'tr'
                    ? 'Orijinal Renault kutusu yırtılmamış, OEM barkodu hasar görmemiş ve yağ/gres lekesi olmamalıdır. Elektrikli parçalar yalnızca güvenlik mührü açılmamışsa iade alınır.'
                    : 'The original Renault box must be free of tears, grease marks, or damaged OEM barcodes. Electrical parts and sensors are returnable only if their factory anti-static seal is unbroken.'}
                </p>
              </div>

              <div className="rounded-xl bg-[#141924] border border-slate-800 p-4 space-y-1.5">
                <h3 className="font-black text-[#FFCC00]">
                  {lang === 'fa'
                    ? '۳. نحوه ارسال مرجوعی و تسویه حساب'
                    : lang === 'tr'
                    ? '3. İade Gönderimi ve Geri Ödeme Süreci'
                    : '3. Return Dispatch & Refund Settlement'}
                </h3>
                <p>
                  {lang === 'fa'
                    ? 'پیش از ارسال کالا با شماره ۰۲۱۳۳۹۵۸۴۰۶ تماس بگیرید تا کد مرجوعی صادر شود. پس از دریافت و تایید سلامت قطعه در انبار مرکزی (تهران، چراغ برق، خیابان ملت، پاساژ امیران همکف پلاک 18)، مبلغ حداکثر ظرف ۲۴ ساعت کاری به حساب خریدار واریز یا قطعه جایگزین ارسال می‌گردد.'
                    : lang === 'tr'
                    ? 'İade gönderimi öncesinde 02133958406 numarasından iade kodu alınız. Parça merkez depomuzda kontrol edildikten sonra 24 saat içinde ücret iadesi veya değişim yapılır.'
                    : 'Contact 02133958406 prior to shipping to obtain a return authorization. Once inspected at our central warehouse (Unit 18, Amiran Passage, Mellat St., Tehran), refunds or replacements are processed within 24 business hours.'}
                </p>
              </div>
            </div>
          )}

          {activeModal === 'privacy' && (
            <div className="space-y-3.5 text-xs sm:text-sm text-slate-300 leading-relaxed min-w-0">
              <div className="rounded-xl bg-[#141924] border border-slate-800 p-4 space-y-1.5">
                <h3 className="font-black text-[#FFCC00]">
                  {lang === 'fa'
                    ? '۱. حفاظت از اطلاعات حساب کاربری مشتریان'
                    : lang === 'tr'
                    ? '1. Müşteri Hesap Bilgilerinin Korunması'
                    : '1. Protection of Customer Account Data'}
                </h3>
                <p>
                  {lang === 'fa'
                    ? 'اطلاعات ثبت‌شده شما شامل نام و نام خانوادگی (Full Name)، شماره موبایل (Mobile Number)، آدرس کامل پستی (Full Address) و ایمیل کاربری (Email) صرفاً جهت پردازش سفارش، صدور فاکتور و ارسال دقیق قطعات یدکی رنو استفاده شده و کاملاً محرمانه نگهداری می‌شود.'
                    : lang === 'tr'
                    ? 'Kayıt sırasında paylaştığınız Ad Soyad (Full Name), Cep Telefonu (Mobile Number), Tam Adres (Full Address) ve E-posta (Email) bilgileriniz yalnızca sipariş teslimatı ve faturalandırma için kullanılır.'
                    : 'Your registered Full Name, Mobile Number, Full Address, and Email login username are strictly used for order fulfillment, courier dispatch, and official OEM invoicing.'}
                </p>
              </div>

              <div className="rounded-xl bg-[#141924] border border-slate-800 p-4 space-y-1.5">
                <h3 className="font-black text-[#FFCC00]">
                  {lang === 'fa'
                    ? '۲. رمزنگاری گذرواژه و امنیت نشست کاربری'
                    : lang === 'tr'
                    ? '2. Şifre Güvenliği ve Oturum Koruması'
                    : '2. Password Hashing & Session Security'}
                </h3>
                <p>
                  {lang === 'fa'
                    ? 'گذرواژه حساب‌های کاربری با الگوریتم‌های استاندارد رمزنگاری (Bcrypt) محافظت شده و توکن‌های احراز هویت در حافظه امن نشست نگهداری می‌شوند تا هیچ‌گونه دسترسی غیرمجازی به اطلاعات شما امکان‌پذیر نباشد.'
                    : lang === 'tr'
                    ? 'Müşteri şifreleri Bcrypt standardıyla korunur ve oturum belirteçleri güvenli bellek katmanında saklanır.'
                    : 'Customer passwords are encrypted using industry-standard Bcrypt hashing and authentication tokens are held strictly in memory to prevent unauthorized access.'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Close Bar */}
        <div className="px-4 sm:px-6 py-3 bg-[#090B10] border-t border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-[#B8B8B8] font-latin" dir="ltr">
            02133958406 • info@renoarman.com
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl btn-3d-amber text-xs font-extrabold cursor-pointer"
          >
            {lang === 'fa' ? 'بستن پنجره' : lang === 'tr' ? 'Kapat' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default StoreInfoModals;
