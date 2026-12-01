import { Language } from '../types/store';

export interface UIStrings {
  brandName: string;
  navCatalog: string;
  navModels: string;
  navQuality: string;
  navAccount: string;
  navOrders: string;
  cartButton: string;
  installApp: string;
  installIosTitle: string;
  installIosStep1: string;
  installIosStep2: string;
  close: string;
  offlineBanner: string;
  heroKicker: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroStatParts: string;
  heroStatModels: string;
  heroStatDelivery: string;
  searchPlaceholder: string;
  filterModelLabel: string;
  filterCategoryLabel: string;
  filterInStockOnly: string;
  sortLabel: string;
  sortFeatured: string;
  sortPriceAsc: string;
  sortPriceDesc: string;
  sortStock: string;
  resetFilters: string;
  resultsCount: (count: number) => string;
  noResultsTitle: string;
  noResultsDesc: string;
  oemLabel: string;
  compatibleLabel: string;
  engineLabel: string;
  inStockText: (count: number) => string;
  addToCart: string;
  addedToCart: string;
  viewDetails: string;
  originLabel: string;
  crossRefLabel: string;
  technicalSpecsTitle: string;
  quantityLabel: string;
  qualitySectionKicker: string;
  qualitySectionTitle: string;
  qualitySectionSubtitle: string;
  qualityCard1Title: string;
  qualityCard1Desc: string;
  qualityCard2Title: string;
  qualityCard2Desc: string;
  qualityCard3Title: string;
  qualityCard3Desc: string;
  cartTitle: string;
  cartEmptyTitle: string;
  cartEmptyDesc: string;
  subtotalLabel: string;
  shippingLabel: string;
  freeShippingText: string;
  totalLabel: string;
  authRequiredNotice: string;
  authRequiredBtn: string;
  deliveryVerifyTitle: string;
  deliveryVerifySubtitle: string;
  placeOrderBtn: string;
  orderSuccessTitle: string;
  orderSuccessSubtitle: string;
  orderIdLabel: string;
  orderRecipientLabel: string;
  orderAddressLabel: string;
  continueShoppingBtn: string;
  authModalRegisterTab: string;
  authModalLoginTab: string;
  authModalForgotTab: string;
  registerTitle: string;
  registerSubtitle: string;
  loginTitle: string;
  loginSubtitle: string;
  forgotTitle: string;
  forgotSubtitle: string;
  fieldFullName: string;
  fieldFullNamePlaceholder: string;
  fieldMobile: string;
  fieldMobilePlaceholder: string;
  fieldAddress: string;
  fieldAddressPlaceholder: string;
  fieldEmail: string;
  fieldEmailHint: string;
  fieldEmailPlaceholder: string;
  fieldPassword: string;
  fieldPasswordHint: string;
  fieldPasswordPlaceholder: string;
  showPassword: string;
  hidePassword: string;
  registerSubmitBtn: string;
  loginSubmitBtn: string;
  forgotSubmitBtn: string;
  forgotPasswordLink: string;
  backToLoginLink: string;
  newPasswordLabel: string;
  resetSuccessMsg: string;
  profileTitle: string;
  profileSubtitle: string;
  profileEmailReadonlyHint: string;
  saveProfileBtn: string;
  profileSavedMsg: string;
  logoutBtn: string;
  orderHistoryTitle: string;
  noOrdersText: string;
  orderStatusConfirmed: string;
  footerTagline: string;
  footerRegions: string;
  footerCopyright: string;
  quickInquiryLabel: string;
  priceUpdatedNotice: string;
  instantPriceBtn: string;
}

export const TRANSLATIONS: Record<Language, UIStrings> = {
  fa: {
    brandName: 'رنوپارتس دایرکت',
    navCatalog: 'کاتالوگ قطعات',
    navModels: 'مدل‌های خودرو',
    navQuality: 'اصالت و استاندارد',
    navAccount: 'حساب کاربری',
    navOrders: 'سفارش‌ها',
    cartButton: 'سبد خرید',
    installApp: 'نصب وب‌اپلیکیشن',
    installIosTitle: 'نصب اپلیکیشن در آیفون و آیپد',
    installIosStep1: '۱. در مرورگر سافاری روی دکمه Share (اشتراک‌گذاری) بزنید.',
    installIosStep2: '۲. گزینه Add to Home Screen را انتخاب کنید.',
    close: 'بستن',
    offlineBanner: 'حالت آفلاین فعال است — کاتالوگ از حافظه کش نمایش داده می‌شود.',
    heroKicker: 'تامین مستقیم قطعات یدکی اصلی رنو · ایران · ترکیه · بین‌الملل',
    heroTitle: 'مهندسی دقیق و قطعات فابریک OEM برای تمامی خودروهای رنو',
    heroSubtitle:
      'جستجوی زنده بر اساس شماره فنی (OEM)، کد موتور یا مدل خودرو برای مگان، کلیو، داستر، تندر ۹۰ (سیمبل)، تالیسمان و کجار با ضمانت اصالت کارخانه.',
    heroPrimaryCta: 'مشاهده کاتالوگ قطعات',
    heroSecondaryCta: 'ثبت‌نام / حساب مشتری',
    heroStatParts: '۹ قطعه کلیدی OEM با کد فنی معتبر',
    heroStatModels: 'پوشش ۶ پلتفرم اصلی رنو (K4M / F4R / TCe / dCi)',
    heroStatDelivery: 'ارسال سریع در تهران، استانبول و سراسر منطقه',
    searchPlaceholder: 'جستجو با نام قطعه، کد فنی OEM (مثلاً 130C17529R) یا کد موتور (K4M)...',
    filterModelLabel: 'فیلتر بر اساس مدل رنو',
    filterCategoryLabel: 'دسته‌بندی فنی قطعه',
    filterInStockOnly: 'فقط قطعات موجود در انبار',
    sortLabel: 'مرتب‌سازی',
    sortFeatured: 'منتخب مهندسی',
    sortPriceAsc: 'ارزان‌ترین قیمت',
    sortPriceDesc: 'گران‌ترین قیمت',
    sortStock: 'بیشترین موجودی',
    resetFilters: 'پاک‌سازی فیلترها',
    resultsCount: (count) => `${count} قطعه اصلی یافت شد`,
    noResultsTitle: 'قطعه‌ای با این مشخصات یافت نشد',
    noResultsDesc: 'کد فنی OEM، مدل خودرو یا دسته‌بندی انتخاب‌شده را تغییر دهید.',
    oemLabel: 'کد فنی OEM',
    compatibleLabel: 'مناسب برای',
    engineLabel: 'کد موتور',
    inStockText: (count) => `موجود در انبار (${count} عدد)`,
    addToCart: 'افزودن به سبد خرید',
    addedToCart: 'به سبد اضافه شد',
    viewDetails: 'مشخصات فنی',
    originLabel: 'ساخت و اصالت',
    crossRefLabel: 'کدهای فنی معادل',
    technicalSpecsTitle: 'جدول مشخصات فنی و استاندارد قطعه',
    quantityLabel: 'تعداد',
    qualitySectionKicker: 'استاندارد فنی و زنجیره تامین',
    qualitySectionTitle: 'چرا تعمیرگاه‌های تخصصی و مالکان رنو از رنوپارتس خرید می‌کنند؟',
    qualitySectionSubtitle:
      'تمامی قطعات بر اساس کاتالوگ فنی Dialogys رنو با شماره شاسی و کد موتور تطبیق داده شده‌اند.',
    qualityCard1Title: '۰۱. تطابق ۱۰۰٪ با کد فنی OEM و موتور',
    qualityCard1Desc:
      'هر قطعه با کد فنی ۱۰ رقمی رنو و کدهای موتور K4M، F4R، H4M، H5Ht TCe و گیربکس EDC ثبت شده تا احتمال خطای خرید به صفر برسد.',
    qualityCard2Title: '۰۲. تامین مستقیم از خطوط فرانسه و بورسا ترکیه',
    qualityCard2Desc:
      'تامین قطعات از تولیدکنندگان خط اول رنو (Renault Mais، Valeo، Purflux، LuK و BorgWarner) بدون واسطه‌های غیرمعتبر.',
    qualityCard3Title: '۰۳. معماری سبک، سریع و قابل نصب (PWA)',
    qualityCard3Desc:
      'طراحی کم‌مصرف با کش هوشمند آفلاین برای استفاده سریع در تعمیرگاه‌ها و موبایل حتی با اینترنت ضعیف.',
    cartTitle: 'سبد خرید و ثبت سفارش',
    cartEmptyTitle: 'سبد خرید شما خالی است',
    cartEmptyDesc: 'قطعات مورد نظر خود را از کاتالوگ انتخاب و به سبد خرید اضافه کنید.',
    subtotalLabel: 'جمع کل قطعات',
    shippingLabel: 'هزینه بسته‌بندی و ارسال',
    freeShippingText: 'رایگان (سفارش بالای ۱۵۰ دلار)',
    totalLabel: 'مبلغ قابل پرداخت',
    authRequiredNotice:
      'برای نهایی‌سازی خرید و ثبت سفارش، تکمیل ثبت‌نام ساختاریافته یا ورود به حساب کاربری الزامی است.',
    authRequiredBtn: 'ورود یا ثبت‌نام مشتری برای ثبت سفارش',
    deliveryVerifyTitle: 'اطلاعات گیرنده و آدرس ارسال سفارش',
    deliveryVerifySubtitle: 'مشخصات زیر از حساب کاربری شما خوانده شده است. پیش از ثبت نهایی می‌توانید آدرس را ویرایش کنید.',
    placeOrderBtn: 'تایید نهایی و ثبت سفارش',
    orderSuccessTitle: 'سفارش شما با موفقیت ثبت شد',
    orderSuccessSubtitle: 'واحد فنی انبار در حال آماده‌سازی و بسته‌بندی قطعات اصلی رنو برای ارسال به آدرس شماست.',
    orderIdLabel: 'شماره پیگیری سفارش',
    orderRecipientLabel: 'تحویل‌گیرنده و موبایل',
    orderAddressLabel: 'آدرس مقصد',
    continueShoppingBtn: 'بازگشت به فروشگاه',
    authModalRegisterTab: 'ثبت‌نام مشتری جدید',
    authModalLoginTab: 'ورود به حساب',
    authModalForgotTab: 'بازیابی پسوورد',
    registerTitle: 'ثبت‌نام رسمی مشتریان رنوپارتس',
    registerSubtitle: 'لطفاً هر ۵ فیلد الزامی زیر را به دقت تکمیل نمایید. ایمیل شما به عنوان نام کاربری ورود استفاده می‌شود.',
    loginTitle: 'ورود به حساب کاربری',
    loginSubtitle: 'با ایمیل ثبت‌شده (نام کاربری) و پسوورد خود وارد شوید.',
    forgotTitle: 'بازیابی و تغییر پسوورد با ایمیل',
    forgotSubtitle: 'ایمیل ثبت‌شده خود را وارد کرده و پسوورد جدیدی برای حساب کاربری خود تنظیم کنید.',
    fieldFullName: 'اسم و فامیل کامل',
    fieldFullNamePlaceholder: 'مثال: علی رضایی',
    fieldMobile: 'شماره موبایل (با کد کشور یا صفر)',
    fieldMobilePlaceholder: 'مثال: +989123456789 یا 09123456789',
    fieldAddress: 'آدرس کامل پستی (شهر، خیابان، پلاک، واحد، کد پستی)',
    fieldAddressPlaceholder: 'مثال: تهران، خیابان آزادی، کوچه ۱۲، پلاک ۸، واحد ۴، کدپستی ۱۴۵۶۷۸۹۱۲۳',
    fieldEmail: 'آدرس ایمیل (نام کاربری ورود و بازیابی پسوورد)',
    fieldEmailHint: 'ایمیل شما منحصراً به عنوان نام کاربری ورود و بازیابی رمز عبور استفاده می‌شود.',
    fieldEmailPlaceholder: 'name@example.com',
    fieldPassword: 'پسوورد (رمز عبور)',
    fieldPasswordHint: 'حداقل ۸ کاراکتر شامل حروف انگلیسی و عدد.',
    fieldPasswordPlaceholder: 'حداقل ۸ کاراکتر (حروف و عدد)',
    showPassword: 'نمایش پسوورد',
    hidePassword: 'مخفی کردن پسوورد',
    registerSubmitBtn: 'تکمیل ثبت‌نام و ایجاد حساب',
    loginSubmitBtn: 'ورود به حساب کاربری',
    forgotSubmitBtn: 'بروزرسانی پسوورد حساب',
    forgotPasswordLink: 'پسوورد خود را فراموش کرده‌اید؟ بازیابی با ایمیل',
    backToLoginLink: 'بازگشت به صفحه ورود',
    newPasswordLabel: 'پسوورد جدید (حداقل ۸ کاراکتر شامل حرف و عدد)',
    resetSuccessMsg: 'پسوورد حساب شما با موفقیت تغییر یافت. اکنون می‌توانید وارد شوید.',
    profileTitle: 'پروفایل مشتری و سوابق سفارش',
    profileSubtitle: 'ویرایش مشخصات تماس و آدرس ارسال قطعات',
    profileEmailReadonlyHint: 'شناسه کاربری (ایمیل ثبت‌شده - غیرقابل تغییر)',
    saveProfileBtn: 'ذخیره تغییرات پروفایل',
    profileSavedMsg: 'مشخصات حساب کاربری و آدرس با موفقیت بروزرسانی شد.',
    logoutBtn: 'خروج از حساب',
    orderHistoryTitle: 'سوابق سفارش‌های ثبت‌شده',
    noOrdersText: 'هنوز سفارشی در حساب شما ثبت نشده است.',
    orderStatusConfirmed: 'تایید شده — در حال آماده‌سازی انبار',
    footerTagline: 'پلتفرم تخصصی تامین قطعات یدکی اصلی رنو برای بازار ایران، ترکیه و بین‌الملل.',
    footerRegions: 'تهران · استانبول · پاریس — پشتیبانی فنی کدهای OEM Dialogys',
    footerCopyright: '© ۲۰۲۶ رنوپارتس دایرکت (RenoParts Direct). تمامی حقوق محفوظ است.',
    quickInquiryLabel: 'استعلام فوری قیمت روز بر اساس خودروی شما:',
    priceUpdatedNotice: 'لیست قیمت روز انبار و موجودی قطعات اصلی رنو (بروزرسانی زنده)',
    instantPriceBtn: 'استعلام قیمت و مشخصات',
  },
  tr: {
    brandName: 'RenoParts Direct',
    navCatalog: 'Yedek Parça Kataloğu',
    navModels: 'Araç Modelleri',
    navQuality: 'OEM Kalite Standartları',
    navAccount: 'Müşteri Hesabı',
    navOrders: 'Siparişlerim',
    cartButton: 'Sepetim',
    installApp: 'Uygulamayı Yükle',
    installIosTitle: 'iPhone / iPad Ana Ekrana Ekle',
    installIosStep1: '1. Safari alt çubuğundaki Paylaş (Share) düğmesine dokunun.',
    installIosStep2: '2. Ana Ekrana Ekle (Add to Home Screen) seçeneğini seçin.',
    close: 'Kapat',
    offlineBanner: 'Çevrimdışı Mod — Katalog önbellekten görüntüleniyor.',
    heroKicker: 'ORİJİNAL RENAULT YEDEK PARÇA MERKEZİ · TÜRKİYE · İRAN · GLOBAL',
    heroTitle: 'Renault Araçlar İçin Fabrika Standardında Orijinal OEM Yedek Parçalar',
    heroSubtitle:
      'Megane, Clio, Duster, Symbol / Taliant, Talisman ve Kadjar modelleri için OEM referans numarası, motor kodu (K4M, TCe, dCi) veya kategoriye göre canlı parça sorgulama.',
    heroPrimaryCta: 'Parça Kataloğunu İncele',
    heroSecondaryCta: 'Kayıt Ol / Giriş Yap',
    heroStatParts: '9 Anahtar OEM Parça Grubu & Referans Kodu',
    heroStatModels: '6 Ana Renault Platformu (K4M / F4R / TCe / dCi)',
    heroStatDelivery: 'İstanbul, Tahran ve Uluslararası Hızlı Sevkiyat',
    searchPlaceholder: 'Parça adı, OEM kodu (örn: 130C17529R) veya motor kodu (K4M, TCe) ile ara...',
    filterModelLabel: 'Renault Modeline Göre Filtrele',
    filterCategoryLabel: 'Parça Kategorisi',
    filterInStockOnly: 'Sadece Stokta Olanlar',
    sortLabel: 'Sıralama',
    sortFeatured: 'Mühendislik Seçimi',
    sortPriceAsc: 'En Düşük Fiyat',
    sortPriceDesc: 'En Yüksek Fiyat',
    sortStock: 'En Yüksek Stok',
    resetFilters: 'Filtreleri Sıfırla',
    resultsCount: (count) => `${count} orijinal yedek parça listeleniyor`,
    noResultsTitle: 'Aramanızla eşleşen yedek parça bulunamadı',
    noResultsDesc: 'Lütfen OEM kodunu, araç modelini veya kategori filtresini sıfırlayarak tekrar deneyin.',
    oemLabel: 'OEM Referans',
    compatibleLabel: 'Uyumlu Modeller',
    engineLabel: 'Motor Kodu',
    inStockText: (count) => `Stokta Mevcut (${count} Adet)`,
    addToCart: 'Sepete Ekle',
    addedToCart: 'Sepete Eklendi',
    viewDetails: 'Teknik Detay',
    originLabel: 'Menşei & Üretici',
    crossRefLabel: 'Muadil OEM Kodları',
    technicalSpecsTitle: 'Teknik Özellikler ve OEM Standart Tablosu',
    quantityLabel: 'Adet',
    qualitySectionKicker: 'TEKNİK DOĞRULAMA VE TEDARİK ZİNCİRİ',
    qualitySectionTitle: 'Renault Servisleri ve Araç Sahipleri Neden RenoParts Direct’i Tercih Ediyor?',
    qualitySectionSubtitle:
      'Tüm parçalar Renault Dialogys teknik kataloğu, şasi ve motor kodlarıyla birebir eşleştirilmiştir.',
    qualityCard1Title: '01. %100 OEM Referans ve Motor Kodu Uyumu',
    qualityCard1Desc:
      'Her yedek parça 10 haneli Renault OEM numarası ve K4M, F4R, H4M, 1.3 TCe ile EDC şanzıman kodlarıyla doğrulanmıştır.',
    qualityCard2Title: '02. Fransa ve Bursa Mais Orijinal Tedarik Ağı',
    qualityCard2Desc:
      'Renault Mais, Valeo, Purflux, LuK ve BorgWarner birinci sınıf OEM üreticilerinden doğrudan, garantili tedarik.',
    qualityCard3Title: '03. Düşük Veri Tüketimli Ultra Hızlı PWA Mimarisi',
    qualityCard3Desc:
      'Atölye ve mobil kullanımda düşük internet hızlarında bile anında açılan, ana ekrana kurulabilir modern Web Uygulaması.',
    cartTitle: 'Alışveriş Sepeti ve Sipariş Onayı',
    cartEmptyTitle: 'Alışveriş sepetiniz şu anda boş',
    cartEmptyDesc: 'Katalogdan aracınıza uygun Renault yedek parçalarını sepetinize ekleyebilirsiniz.',
    subtotalLabel: 'Ara Toplam',
    shippingLabel: 'Kargo ve Paketleme',
    freeShippingText: 'Ücretsiz ($150 Üzeri Sipariş)',
    totalLabel: 'Ödenecek Toplam Tutar',
    authRequiredNotice:
      'Sipariş vermek ve teslimat bilgilerinizi kaydetmek için müşteri kaydınızı tamamlamanız veya giriş yapmanız gerekmektedir.',
    authRequiredBtn: 'Sipariş İçin Giriş Yap veya Kayıt Ol',
    deliveryVerifyTitle: 'Teslimat Alıcısı ve Açık Adres Kontrolü',
    deliveryVerifySubtitle: 'Aşağıdaki bilgiler müşteri hesabınızdan alınmıştır. Siparişi tamamlamadan önce adresinizi güncelleyebilirsiniz.',
    placeOrderBtn: 'Siparişi Onayla ve Gönder',
    orderSuccessTitle: 'Siparişiniz Başarıyla Alındı',
    orderSuccessSubtitle: 'Depo ekibimiz orijinal Renault parçalarınızı kayıtlı teslimat adresinize sevk etmek üzere hazırlıyor.',
    orderIdLabel: 'Sipariş Takip No',
    orderRecipientLabel: 'Alıcı Adı ve Cep Telefonu',
    orderAddressLabel: 'Teslimat Adresi',
    continueShoppingBtn: 'Kataloğa Geri Dön',
    authModalRegisterTab: 'Yeni Müşteri Kaydı',
    authModalLoginTab: 'Giriş Yap',
    authModalForgotTab: 'Şifre Sıfırlama',
    registerTitle: 'Zorunlu Müşteri Kayıt Formu',
    registerSubtitle: 'Sipariş oluşturmak için lütfen 5 zorunlu alanı eksiksiz doldurun. E-posta adresiniz kullanıcı adınız olacaktır.',
    loginTitle: 'Müşteri Girişi',
    loginSubtitle: 'Kayıtlı E-posta adresiniz (kullanıcı adınız) ve şifrenizle giriş yapın.',
    forgotTitle: 'E-posta ile Şifre Kurtarma',
    forgotSubtitle: 'Kayıtlı e-posta kullanıcı adınızı girerek hesabınız için yeni bir şifre belirleyin.',
    fieldFullName: 'Ad ve Soyad (Tam İsim)',
    fieldFullNamePlaceholder: 'Örn: Ahmet Yılmaz',
    fieldMobile: 'Cep Telefonu Numarası (Ülke Kodu ile)',
    fieldMobilePlaceholder: 'Örn: +90 532 123 4567 veya +98 912 345 6789',
    fieldAddress: 'Tam Teslimat Adresi (Mahalle, Cadde, Bina/Daire, İlçe/İl, Posta Kodu)',
    fieldAddressPlaceholder: 'Örn: Maslak Mah. Atatürk Oto Sanayi Sitesi 2. Kısım No: 42 Sarıyer / İstanbul 34398',
    fieldEmail: 'E-posta Adresi (Giriş Kullanıcı Adı & Şifre Kurtarma)',
    fieldEmailHint: 'E-posta adresiniz yalnızca sisteme giriş kullanıcı adı ve şifre sıfırlama için kullanılır.',
    fieldEmailPlaceholder: 'isim@ornek.com',
    fieldPassword: 'Şifre',
    fieldPasswordHint: 'En az 8 karakter, en az bir harf ve bir rakam içermelidir.',
    fieldPasswordPlaceholder: 'En az 8 karakter (harf ve rakam)',
    showPassword: 'Şifreyi Göster',
    hidePassword: 'Şifreyi Gizle',
    registerSubmitBtn: 'Kaydı Tamamla ve Hesap Oluştur',
    loginSubmitBtn: 'Hesaba Giriş Yap',
    forgotSubmitBtn: 'Şifremi Güncelle',
    forgotPasswordLink: 'Şifrenizi mi unuttunuz? E-posta ile sıfırlayın',
    backToLoginLink: 'Giriş ekranına dön',
    newPasswordLabel: 'Yeni Şifre (En az 8 karakter, harf ve rakam)',
    resetSuccessMsg: 'Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz.',
    profileTitle: 'Müşteri Profili ve Sipariş Geçmişi',
    profileSubtitle: 'İletişim bilgilerinizi ve kayıtlı teslimat adresinizi yönetin',
    profileEmailReadonlyHint: 'Giriş Kullanıcı Adı (Kayıtlı E-posta — Değiştirilemez)',
    saveProfileBtn: 'Profil Bilgilerini Kaydet',
    profileSavedMsg: 'Müşteri profiliniz ve teslimat adresiniz başarıyla güncellendi.',
    logoutBtn: 'Çıkış Yap',
    orderHistoryTitle: 'Geçmiş Siparişlerim',
    noOrdersText: 'Henüz hesabınıza kayıtlı bir sipariş bulunmamaktadır.',
    orderStatusConfirmed: 'Onaylandı — Sevkiyata Hazırlanıyor',
    footerTagline: 'Türkiye, İran ve uluslararası pazarlar için orijinal Renault OEM yedek parça platformu.',
    footerRegions: 'İstanbul · Tahran · Paris — Dialogys OEM Referans Doğrulama Sistemi',
    footerCopyright: '© 2026 RenoParts Direct. Tüm hakları saklıdır.',
    quickInquiryLabel: 'Aracınıza Göre Anlık Güncel Fiyat Sorgulama:',
    priceUpdatedNotice: 'Güncel Depo Fiyat Listesi ve Orijinal OEM Stok Durumu (Canlı)',
    instantPriceBtn: 'Fiyat & Teknik Detay',
  },
  en: {
    brandName: 'RenoParts Direct',
    navCatalog: 'Parts Catalog',
    navModels: 'Vehicle Models',
    navQuality: 'OEM Engineering',
    navAccount: 'Customer Account',
    navOrders: 'My Orders',
    cartButton: 'Cart',
    installApp: 'Install Web App',
    installIosTitle: 'Install on iPhone / iPad',
    installIosStep1: '1. Tap the Share button in your Safari toolbar.',
    installIosStep2: '2. Scroll down and select Add to Home Screen.',
    close: 'Close',
    offlineBanner: 'Offline Mode Active — Displaying cached OEM spare parts catalog.',
    heroKicker: 'DIRECT RENAULT OEM SPARE PARTS SUPPLY · IRAN · TURKEY · INTERNATIONAL',
    heroTitle: 'Precision OEM Spare Parts Engineered for Modern Renault Vehicles',
    heroSubtitle:
      'Live lookup by 10-digit OEM part code, engine designation (K4M, F4R, TCe, dCi), or model compatibility across Megane, Clio, Duster, Symbol / Logan, Talisman, and Kadjar.',
    heroPrimaryCta: 'Browse OEM Catalog',
    heroSecondaryCta: 'Register / Sign In',
    heroStatParts: '9 Core OEM Assemblies with Verified Cross-Refs',
    heroStatModels: '6 Renault Platforms Covered (K4M / F4R / TCe / dCi)',
    heroStatDelivery: 'Direct Regional Dispatch across Tehran, Istanbul & Global Hubs',
    searchPlaceholder: 'Search by part name, OEM code (e.g. 130C17529R), or engine code (K4M, TCe)...',
    filterModelLabel: 'Filter by Renault Model',
    filterCategoryLabel: 'Component Category',
    filterInStockOnly: 'In-Stock Parts Only',
    sortLabel: 'Sort By',
    sortFeatured: 'Engineering Featured',
    sortPriceAsc: 'Price: Low to High',
    sortPriceDesc: 'Price: High to Low',
    sortStock: 'Highest Stock Availability',
    resetFilters: 'Reset Filters',
    resultsCount: (count) => `Showing ${count} genuine OEM spare parts`,
    noResultsTitle: 'No matching Renault spare parts found',
    noResultsDesc: 'Try clearing your search query or switching the vehicle model and category filters.',
    oemLabel: 'OEM Ref',
    compatibleLabel: 'Fits Models',
    engineLabel: 'Engine Code',
    inStockText: (count) => `In Stock (${count} units)`,
    addToCart: 'Add to Cart',
    addedToCart: 'Added to Cart',
    viewDetails: 'Specs & Fitment',
    originLabel: 'Manufacturing Origin',
    crossRefLabel: 'Interchange OEM Codes',
    technicalSpecsTitle: 'Technical Specifications & Fitment Data',
    quantityLabel: 'Qty',
    qualitySectionKicker: 'TECHNICAL VERIFICATION & OEM SUPPLY CHAIN',
    qualitySectionTitle: 'Why Independent Workshops and Renault Owners Rely on RenoParts Direct',
    qualitySectionSubtitle:
      'Every component is indexed against Renault Dialogys OEM part numbers, chassis platforms, and engine families.',
    qualityCard1Title: '01. Exact 10-Digit OEM & Engine Code Fitment',
    qualityCard1Desc:
      'Each listing specifies exact Renault OEM reference numbers and compatible engine codes (K4M, F4R, H4M, 1.3 TCe, and EDC) to eliminate fitment errors.',
    qualityCard2Title: '02. Tier-1 French & Bursa Factory Sourcing',
    qualityCard2Desc:
      'Direct sourcing from original equipment manufacturers including Renault Mais, Valeo, Purflux, LuK, and BorgWarner.',
    qualityCard3Title: '03. Ultra-Fast, Low-Data Installable PWA',
    qualityCard3Desc:
      'Engineered with offline service-worker caching and lightweight vector diagrams for instant workshop lookup on mobile and desktop.',
    cartTitle: 'Shopping Cart & Order Dispatch',
    cartEmptyTitle: 'Your shopping cart is empty',
    cartEmptyDesc: 'Browse the Renault OEM catalog and add spare parts to prepare your order.',
    subtotalLabel: 'Parts Subtotal',
    shippingLabel: 'Packaging & Regional Dispatch',
    freeShippingText: 'Free (Orders over $150)',
    totalLabel: 'Order Total',
    authRequiredNotice:
      'Structured customer registration or account login is mandatory to submit an order and verify your delivery address.',
    authRequiredBtn: 'Sign In or Register to Place Order',
    deliveryVerifyTitle: 'Verified Recipient & Delivery Address',
    deliveryVerifySubtitle: 'Pulled from your authenticated customer profile. You may review or update your delivery address before submitting.',
    placeOrderBtn: 'Confirm & Submit Order',
    orderSuccessTitle: 'Order Confirmed & Queued for Dispatch',
    orderSuccessSubtitle: 'Our regional warehouse is preparing your genuine Renault OEM components for shipment to your registered address.',
    orderIdLabel: 'Order Reference ID',
    orderRecipientLabel: 'Recipient & Mobile',
    orderAddressLabel: 'Delivery Destination',
    continueShoppingBtn: 'Return to Storefront',
    authModalRegisterTab: 'Customer Registration',
    authModalLoginTab: 'Sign In',
    authModalForgotTab: 'Password Recovery',
    registerTitle: 'Mandatory Customer Registration',
    registerSubtitle: 'Complete all 5 structured customer fields below to order parts. Your Email serves strictly as your login username.',
    loginTitle: 'Customer Account Sign In',
    loginSubtitle: 'Sign in using your registered Email address (username) and password.',
    forgotTitle: 'Email Password Recovery & Reset',
    forgotSubtitle: 'Enter your registered login Email address to verify your account and set a new password.',
    fieldFullName: 'Full Name (First & Last Name)',
    fieldFullNamePlaceholder: 'e.g. Darius Rostami / Kerem Demir',
    fieldMobile: 'Mobile Number (with Country Code)',
    fieldMobilePlaceholder: 'e.g. +98 912 345 6789 or +90 532 123 4567',
    fieldAddress: 'Full Delivery Address (Street, Building/Unit, City/District, Postal Code)',
    fieldAddressPlaceholder: 'e.g. Unit 4, No. 18 Azadi Ave, Tehran 14567 / Maslak Auto Industrial Zone, Sariyer, Istanbul 34398',
    fieldEmail: 'Email Address (Login Username & Password Recovery)',
    fieldEmailHint: 'Used strictly as your unique account login username and for password recovery.',
    fieldEmailPlaceholder: 'customer@example.com',
    fieldPassword: 'Password',
    fieldPasswordHint: 'Minimum 8 characters including at least one letter and one number.',
    fieldPasswordPlaceholder: 'Min 8 chars (letters & numbers)',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    registerSubmitBtn: 'Complete Registration & Create Account',
    loginSubmitBtn: 'Sign In to Account',
    forgotSubmitBtn: 'Reset Account Password',
    forgotPasswordLink: 'Forgot your password? Recover via Email',
    backToLoginLink: 'Back to Sign In',
    newPasswordLabel: 'New Password (Min 8 characters with letter & number)',
    resetSuccessMsg: 'Your password has been reset. You may now sign in with your Email and new password.',
    profileTitle: 'Customer Profile & Order History',
    profileSubtitle: 'View and update your saved Full Name, Mobile Number, and Full Delivery Address',
    profileEmailReadonlyHint: 'Login Username (Registered Email — Read-only)',
    saveProfileBtn: 'Save Profile Changes',
    profileSavedMsg: 'Your customer profile and delivery address have been updated.',
    logoutBtn: 'Sign Out',
    orderHistoryTitle: 'Submitted Orders',
    noOrdersText: 'You have not placed any orders yet.',
    orderStatusConfirmed: 'Confirmed — Preparing Warehouse Dispatch',
    footerTagline: 'Dedicated Renault OEM spare parts storefront & PWA for Iran, Turkey, and international markets.',
    footerRegions: 'Tehran · Istanbul · Paris — Dialogys OEM Reference Architecture',
    footerCopyright: '© 2026 RenoParts Direct. All rights reserved.',
    quickInquiryLabel: 'Instant Live Price Inquiry by Your Renault Model:',
    priceUpdatedNotice: 'Live Warehouse OEM Price List & Stock Availability',
    instantPriceBtn: 'Check Price & Specs',
  },
};
