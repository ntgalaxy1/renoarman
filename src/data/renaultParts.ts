import { SparePart, RenaultModelId, PartCategoryId, LocalizedText } from '../types/store';

export interface RenaultModelDefinition {
  id: RenaultModelId;
  name: LocalizedText;
  shortName: LocalizedText;
  years: string;
  imageUrl: string;
  engineSummary: string;
}

export const HERO_IMAGE_URL = '/assets/aistudio/hero_renoarman.webp';

export const RENAULT_MODELS: RenaultModelDefinition[] = [
  {
    id: 'all',
    name: {
      fa: 'همه مدل‌های رنو',
      tr: 'Tüm Renault Modelleri',
      en: 'All Renault Models',
    },
    shortName: {
      fa: 'همه مدل‌ها',
      tr: 'Tüm Modeller',
      en: 'All Models',
    },
    years: '2006–2026',
    imageUrl: HERO_IMAGE_URL,
    engineSummary: 'K4M · F4R · M4R · 2TR · TCe · EDC',
  },
  {
    id: 'l90',
    name: {
      fa: 'لوازم یدکی رنو ال 90',
      tr: 'Renault L90 Yedek Parça',
      en: 'Renault L90 Spare Parts',
    },
    shortName: {
      fa: 'رنو ال 90',
      tr: 'Renault L90',
      en: 'Renault L90',
    },
    years: '2007–2024',
    imageUrl: '/assets/renault/car_renault_l90.webp',
    engineSummary: 'K4M 1.6 16V · JH3 / DP2',
  },
  {
    id: 'sandero',
    name: {
      fa: 'لوازم یدکی رنو ساندرو',
      tr: 'Renault Sandero Yedek Parça',
      en: 'Renault Sandero Spare Parts',
    },
    shortName: {
      fa: 'رنو ساندرو',
      tr: 'Renault Sandero',
      en: 'Renault Sandero',
    },
    years: '2015–2025',
    imageUrl: '/assets/renault/car_renault_sandero.webp',
    engineSummary: 'K4M 1.6 16V · H4M · DP2',
  },
  {
    id: 'megane',
    name: {
      fa: 'لوازم یدکی رنو مگان',
      tr: 'Renault Megane Yedek Parça',
      en: 'Renault Megane Spare Parts',
    },
    shortName: {
      fa: 'رنو مگان',
      tr: 'Renault Megane',
      en: 'Renault Megane',
    },
    years: '2006–2025',
    imageUrl: '/assets/renault/car_renault_megane.webp',
    engineSummary: 'K4M 1.6 · F4R 2.0 16V',
  },
  {
    id: 'stepway',
    name: {
      fa: 'لوازم یدکی رنو استپوی',
      tr: 'Renault Sandero Stepway Yedek Parça',
      en: 'Renault Stepway Spare Parts',
    },
    shortName: {
      fa: 'رنو استپوی',
      tr: 'Renault Stepway',
      en: 'Renault Stepway',
    },
    years: '2016–2025',
    imageUrl: '/assets/renault/car_renault_stepway.webp',
    engineSummary: 'K4M 1.6 16V · AL4 / JH3',
  },
  {
    id: 'talisman',
    name: {
      fa: 'لوازم یدکی رنو تالیسمان',
      tr: 'Renault Talisman Yedek Parça',
      en: 'Renault Talisman Spare Parts',
    },
    shortName: {
      fa: 'رنو تالیسمان',
      tr: 'Renault Talisman',
      en: 'Renault Talisman',
    },
    years: '2016–2024',
    imageUrl: '/assets/renault/car_renault_talisman.webp',
    engineSummary: 'M5Mt 1.6 TCe · 7DCT300',
  },
  {
    id: 'duster',
    name: {
      fa: 'لوازم یدکی رنو داستر',
      tr: 'Renault Duster Yedek Parça',
      en: 'Renault Duster Spare Parts',
    },
    shortName: {
      fa: 'رنو داستر',
      tr: 'Renault Duster',
      en: 'Renault Duster',
    },
    years: '2012–2025',
    imageUrl: '/assets/renault/car_renault_duster.webp',
    engineSummary: 'F4R 2.0 4WD · K4M 1.6',
  },
  {
    id: 'koleos',
    name: {
      fa: 'لوازم یدکی رنو کولئوس',
      tr: 'Renault Koleos Yedek Parça',
      en: 'Renault Koleos Spare Parts',
    },
    shortName: {
      fa: 'رنو کولئوس',
      tr: 'Renault Koleos',
      en: 'Renault Koleos',
    },
    years: '2014–2025',
    imageUrl: '/assets/renault/car_renault_koleos.webp',
    engineSummary: '2TR 2.5L 16V · X-Tronic',
  },
  {
    id: 'symbol',
    name: {
      fa: 'لوازم یدکی رنو سیمبل',
      tr: 'Renault Symbol Yedek Parça',
      en: 'Renault Symbol Spare Parts',
    },
    shortName: {
      fa: 'رنو سیمبل',
      tr: 'Renault Symbol',
      en: 'Renault Symbol',
    },
    years: '2013–2024',
    imageUrl: '/assets/renault/car_renault_symbol.webp',
    engineSummary: 'K4M 1.6 16V · 1.5 dCi',
  },
  {
    id: 'fluence',
    name: {
      fa: 'لوازم یدکی رنو فلوئنس',
      tr: 'Renault Fluence Yedek Parça',
      en: 'Renault Fluence Spare Parts',
    },
    shortName: {
      fa: 'رنو فلوئنس',
      tr: 'Renault Fluence',
      en: 'Renault Fluence',
    },
    years: '2010–2022',
    imageUrl: '/assets/renault/car_renault_fluence.webp',
    engineSummary: 'M4R 2.0 16V · CVT / MT',
  },
  {
    id: 'safrane',
    name: {
      fa: 'لوازم یدکی رنو سفران',
      tr: 'Renault Safrane Yedek Parça',
      en: 'Renault Safrane Spare Parts',
    },
    shortName: {
      fa: 'رنو سفران',
      tr: 'Renault Safrane',
      en: 'Renault Safrane',
    },
    years: '2011–2020',
    imageUrl: '/assets/renault/car_renault_safrane.webp',
    engineSummary: '2ZV 2.5L V6 · M4R 2.0',
  },
  {
    id: 'scala',
    name: {
      fa: 'لوازم یدکی رنو اسکالا',
      tr: 'Renault Scala Yedek Parça',
      en: 'Renault Scala Spare Parts',
    },
    shortName: {
      fa: 'رنو اسکالا',
      tr: 'Renault Scala',
      en: 'Renault Scala',
    },
    years: '2013–2021',
    imageUrl: '/assets/renault/car_renault_scala.webp',
    engineSummary: 'M4R 2.0 · K4M 1.6 · CVT',
  },
  {
    id: 'captur',
    name: {
      fa: 'لوازم یدکی رنو کپچر',
      tr: 'Renault Captur Yedek Parça',
      en: 'Renault Captur Spare Parts',
    },
    shortName: {
      fa: 'رنو کپچر',
      tr: 'Renault Captur',
      en: 'Renault Captur',
    },
    years: '2015–2025',
    imageUrl: '/assets/renault/car_renault_captur.webp',
    engineSummary: 'H5Ft 1.2 TCe · EDC 6',
  },
];

export interface CategoryTileDefinition {
  id: PartCategoryId;
  name: LocalizedText;
  iconUrl?: string;
}

export const PART_CATEGORIES: CategoryTileDefinition[] = [
  {
    id: 'all',
    name: { fa: 'همه دسته‌ها', tr: 'Tüm Kategoriler', en: 'All Categories' },
  },
  {
    id: 'filters',
    name: { fa: 'سیستم تهویه', tr: 'Klima & Filtre', en: 'A/C & Filters' },
    iconUrl: '/assets/renault/cat_cooling.webp',
  },
  {
    id: 'transmission',
    name: { fa: 'گیربکس', tr: 'Şanzıman', en: 'Gearbox' },
    iconUrl: '/assets/renault/cat_gearbox.webp',
  },
  {
    id: 'body',
    name: { fa: 'بدنه و کابین', tr: 'Kaporta & Kabin', en: 'Body & Cabin' },
    iconUrl: '/assets/renault/cat_body.webp',
  },
  {
    id: 'engine',
    name: { fa: 'موتوری', tr: 'Motor Parçaları', en: 'Engine Parts' },
    iconUrl: '/assets/renault/cat_engine.webp',
  },
  {
    id: 'ignition',
    name: { fa: 'برقی', tr: 'Elektrik & Akü', en: 'Electrical' },
    iconUrl: '/assets/renault/cat_electrical.webp',
  },
  {
    id: 'suspension',
    name: { fa: 'جلوبندی', tr: 'Ön Takım', en: 'Suspension' },
    iconUrl: '/assets/renault/cat_suspension.webp',
  },
  {
    id: 'brakes',
    name: { fa: 'سیستم ترمز', tr: 'Fren Sistemi', en: 'Brake System' },
    iconUrl: '/assets/renault/cat_brakes.webp',
  },
];

export const RENAULT_SPARE_PARTS: SparePart[] = [
  {
    id: 'ren-8200568671',
    vehicleId: 3,
    categoryId: 5,
    oemCode: '8200568671',
    crossRefCodes: ['7700875000', '2244800Q0A', '224018760R'],
    category: 'ignition',
    compatibleModels: ['megane', 'l90', 'sandero', 'stepway', 'symbol', 'duster', 'fluence', 'scala'],
    engineCodes: ['K4M 1.6 16V', 'F4R 2.0 16V', 'M4R 2.0 16V'],
    name: {
      fa: 'شمع رنو مگان',
      tr: 'Renault Megane Orijinal İridyum Ateşleme Bujisi',
      en: 'Genuine Renault Megane Laser Iridium Spark Plug',
    },
    shortDesc: {
      fa: 'شمع ایریدیوم سوزنی و کوئل جرقه‌زنی دقیق فابریک موتور K4M و F4R رنو مگان، ال ۹۰، ساندرو، استپوی و سیمبل با کاهش مصرف سوخت و شتاب‌گیری عالی.',
      tr: 'Yüksek ısıya dayanıklı kalem ateşleme bobini uyumlu, yakıt tasarrufu sağlayan orijinal lazer iridyum Renault Megane ateşleme bujisi.',
      en: 'High-output laser iridium spark plug engineered for Renault Megane, L90, Sandero, Stepway, and Symbol engines with optimal cold-start ignition.',
    },
    specs: [
      {
        label: { fa: 'فاصله دهانه شمع', tr: 'Buji Tırnak Aralığı', en: 'Spark Plug Electrode Gap' },
        value: '0.9 mm Iridium-Platinum',
      },
      {
        label: { fa: 'ولتاژ و مقاومت', tr: 'Çıkış Voltajı', en: 'Dielectric Rating' },
        value: '34,000 V Peak / 5 kΩ Resistor',
      },
      {
        label: { fa: 'کد فنی رنو', tr: 'Buji OEM Kodu', en: 'Renault OEM Code' },
        value: '224018760R / 8200568671',
      },
    ],
    priceUsd: 18,
    priceToman: 1170000,
    priceTry: 621,
    stockCount: 38,
    origin: {
      fa: 'اصلی فرانسه (Renault / NGK OEM)',
      tr: 'Orijinal Fransa (Mais / NGK)',
      en: 'Made in France (Renault / NGK OEM)',
    },
    imageUrl: '/assets/renault/prod_megane_sparkplug.webp',
    svgDiagramType: 'ignition',
  },
  {
    id: 'ren-963010191r',
    vehicleId: 3,
    categoryId: 3,
    oemCode: '963010191R',
    crossRefCodes: ['963020183R', '7701477251', '963650005R'],
    category: 'body',
    compatibleModels: ['megane', 'fluence', 'scala', 'symbol', 'safrane'],
    engineCodes: ['K4M 1.6 16V', 'F4R 2.0 16V', 'M4R 2.0 16V'],
    name: {
      fa: 'آینه بغل مگان',
      tr: 'Renault Megane Elektrikli Isıtmalı Yan Ayna Komple',
      en: 'Renault Megane Heated Power Side Wing Mirror Assembly',
    },
    shortDesc: {
      fa: 'آینه بغل کامل برقی رنو مگان، فلوئنس و اسکالا با گرم‌کن شیشه ضدبخار، سنسور دمای محیط و پایه تاشو مقاوم فابریک کارخانه.',
      tr: 'Elektrikli ayarlanabilir, buğu önleyici rezistanslı cam ve dış sıcaklık sensörlü orijinal Renault Megane komple yan ayna.',
      en: 'Complete electric side mirror assembly for Renault Megane, Fluence, and Scala featuring heated wide-angle glass and ambient temperature sensor.',
    },
    specs: [
      {
        label: { fa: 'مکانیزم تنظیم', tr: 'Ayar Mekanizması', en: 'Adjustment Type' },
        value: 'Electric Motor + Heated Glass',
      },
      {
        label: { fa: 'سوکت اتصال', tr: 'Soket Yapısı', en: 'Connector Pinout' },
        value: '7-Pin OEM Waterproof Plug',
      },
      {
        label: { fa: 'نوع شیشه آینه', tr: 'Ayna Camı Tipi', en: 'Mirror Lens' },
        value: 'Aspherical Anti-Glare Chrome',
      },
    ],
    priceUsd: 68,
    priceToman: 4420000,
    priceTry: 2346,
    stockCount: 16,
    origin: {
      fa: 'اصلی فرانسه / ترکیه (Renault Mais)',
      tr: 'Orijinal Mais Üretimi',
      en: 'Renault Mais OEM Genuine',
    },
    imageUrl: '/assets/renault/prod_megane_mirror.webp',
    svgDiagramType: 'alternator',
  },
  {
    id: 'ren-152089599r',
    vehicleId: 2,
    categoryId: 1,
    oemCode: '152089599R',
    crossRefCodes: ['8200768913', '165467674R', '164004350R'],
    category: 'filters',
    compatibleModels: ['sandero', 'stepway', 'l90', 'symbol', 'megane', 'duster', 'captur', 'koleos'],
    engineCodes: ['K4M 1.6 16V', 'H4M 1.6 SCe', 'H5Ft 1.2 TCe', '2TR 2.5L'],
    name: {
      fa: 'فیلتر روغن ساندرو',
      tr: 'Renault Sandero / Stepway Orijinal Çekvalfli Yağ Filtresi',
      en: 'Genuine Renault Sandero & Stepway Spin-On Oil Filter',
    },
    shortDesc: {
      fa: 'فیلتر روغن سوپاپ‌دار اصلی رنو ساندرو، استپوی، ال ۹۰، سیمبل و مگان با کاغذ سلولزی نانو و راندمان تصفیه ۹۹.۶ درصد ساخت Purflux فرانسه.',
      tr: 'Çekvalfli orijinal Purflux / Mais yağ filtresi; Sandero, Stepway, Symbol, L90 ve Duster motorlar için %99.6 filtrasyon.',
      en: 'Anti-drainback genuine Purflux spin-on oil filter for Renault Sandero, Stepway, L90, Symbol, and Megane with 99.6% micron efficiency.',
    },
    specs: [
      {
        label: { fa: 'رزوه فیلتر روغن', tr: 'Yağ Filtresi Diş Ölçüsü', en: 'Oil Filter Thread' },
        value: 'M20 x 1.5 (1.3 Bar Bypass)',
      },
      {
        label: { fa: 'دقت فیلتراسیون', tr: 'Filtrasyon Hassasiyeti', en: 'Filtration Efficiency' },
        value: '99.6% @ 15 Microns',
      },
      {
        label: { fa: 'کد فنی اصلی رنو', tr: 'Orijinal OEM Kodu', en: 'Genuine OEM Code' },
        value: '152089599R / 8200768913',
      },
    ],
    priceUsd: 14,
    priceToman: 910000,
    priceTry: 483,
    stockCount: 64,
    origin: {
      fa: 'اصلی فرانسه (Purflux / Renault OEM)',
      tr: 'Fransa Orijinal (Purflux / Mais)',
      en: 'Made in France (Purflux OEM)',
    },
    imageUrl: '/assets/renault/prod_sandero_filter.webp',
    svgDiagramType: 'filters',
  },
  {
    id: 'ren-402060010r',
    vehicleId: 1,
    categoryId: 7,
    oemCode: '402060010R',
    crossRefCodes: ['410607115R', '402064151R', 'DF4381S'],
    category: 'brakes',
    compatibleModels: ['l90', 'sandero', 'stepway', 'symbol', 'megane', 'talisman', 'koleos', 'safrane'],
    engineCodes: ['K4M 1.6 16V', 'M5Mt 1.6 TCe', '2TR 2.5L', '2ZV 2.5 V6'],
    name: {
      fa: 'دیسک ترمز ال ۹۰',
      tr: 'Renault L90 / Symbol Ön Havalandırmalı Fren Diski',
      en: 'Ventilated Front Brake Rotor Disc (Renault L90 & Sandero)',
    },
    shortDesc: {
      fa: 'دیسک ترمز جلو خنک‌شونده آلیاژ کربن بالا ضد تاب‌برداشتن و ضد سوت مخصوص رنو ال ۹۰، ساندرو، استپوی، سیمبل و مگان.',
      tr: 'Yüksek karbonlu çift katmanlı, ısınmaya ve eğilmeye dayanıklı orijinal Renault ön havalandırmalı fren diski.',
      en: 'High-carbon bi-metallic ventilated front brake rotor disc engineered for zero thermal warping and smooth braking.',
    },
    specs: [
      {
        label: { fa: 'قطر و ضخامت دیسک', tr: 'Disk Çapı ve Kalınlık', en: 'Rotor Diameter / Thickness' },
        value: '280–296 mm / 24.0 mm Ventilated',
      },
      {
        label: { fa: 'آلیاژ و پوشش', tr: 'Alaşım ve Kaplama', en: 'Metallurgy & Coating' },
        value: 'GG15HC High-Carbon Anti-Rust',
      },
      {
        label: { fa: 'شماره فنی رنو', tr: 'Renault OEM Kodu', en: 'Renault OEM Ref' },
        value: '402060010R / 7701207829',
      },
    ],
    priceUsd: 88,
    priceToman: 5720000,
    priceTry: 3036,
    stockCount: 24,
    origin: {
      fa: 'اصلی فرانسه (Renault Genuine)',
      tr: 'Avrupa OEM (Mais / Brembo Spec)',
      en: 'EU OEM Spec (France / Spain)',
    },
    imageUrl: '/assets/renault/prod_l90_disc.webp',
    svgDiagramType: 'brakes',
  },
  {
    id: 'ren-543020058r',
    vehicleId: 1,
    categoryId: 6,
    oemCode: '543020058R',
    crossRefCodes: ['543024726R', '8200811407', 'KYB-338738'],
    category: 'suspension',
    compatibleModels: ['l90', 'sandero', 'stepway', 'duster', 'symbol', 'koleos', 'captur'],
    engineCodes: ['K4M 1.6 16V', 'F4R 2.0 16V', '2TR 2.5L', 'H5Ft 1.2 TCe'],
    name: {
      fa: 'کمک فنر جلو ال ۹۰',
      tr: 'Renault L90 / Stepway & Duster Gazlı Ön Amortisör',
      en: 'Front Gas-Pressurized Shock Absorber Strut (L90 & Duster)',
    },
    shortDesc: {
      fa: 'کمک‌فنر جلو گازی-روغنی فشار قوی اصلی تندر ۹۰ (ال ۹۰)، ساندرو، استپوی، داستر و کپچر با میله کروم سخت‌شده برای جذب کامل ضربات جاده.',
      tr: 'Ağır yol koşullarına dayanıklı gazlı ön amortisör; L90, Sandero, Stepway ve Duster modelleri için orijinal konfor.',
      en: 'Heavy-duty nitrogen gas-charged twin-tube front shock absorber strut with hard-chrome piston rod for superior ride comfort.',
    },
    specs: [
      {
        label: { fa: 'نوع عملکرد کمک', tr: 'Amortisör Tipi', en: 'Damping System' },
        value: 'Twin-Tube Gas Pressurized',
      },
      {
        label: { fa: 'قطر میله پیستون', tr: 'Piston Mili Çapı', en: 'Piston Rod Diameter' },
        value: '22.0 mm Hard-Chrome',
      },
      {
        label: { fa: 'محور نصب', tr: 'Montaj Konumu', en: 'Axle Position' },
        value: 'Front Left / Right Symmetric',
      },
    ],
    priceUsd: 74,
    priceToman: 4810000,
    priceTry: 2553,
    stockCount: 19,
    origin: {
      fa: 'اصلی فرانسه / رومانی (Renault OEM)',
      tr: 'Orijinal Mais / Monroe OEM',
      en: 'Renault OEM Genuine',
    },
    imageUrl: '/assets/renault/prod_l90_shock.webp',
    svgDiagramType: 'suspension',
  },
  {
    id: 'ren-260109807r',
    vehicleId: 3,
    categoryId: 3,
    oemCode: '260109807R',
    crossRefCodes: ['260605636R', '7701063218', 'VALEO-043821'],
    category: 'body',
    compatibleModels: ['megane', 'talisman', 'fluence', 'safrane', 'scala', 'koleos', 'captur'],
    engineCodes: ['K4M 1.6 16V', 'F4R 2.0 16V', 'M5Mt 1.6 TCe', 'M4R 2.0'],
    name: {
      fa: 'چراغ جلو رنو مگان',
      tr: 'Renault Megane Mercekli Komple Ön Far Lambası',
      en: 'Renault Megane Projector Headlamp Assembly (OEM Valeo)',
    },
    shortDesc: {
      fa: 'چراغ جلو کامل لنزدار (عدسی‌دار) فابریک رنو مگان، تالیسمان، فلوئنس و سفران با طلق پلی‌کربنات ضد زردشدگی و موتور تنظیم ارتفاع نور برقی.',
      tr: 'UV korumalı sararmayan polikarbonat camlı, elektrikli yükseklik ayar motorlu orijinal Valeo Renault Megane ön far.',
      en: 'Genuine Valeo optical projector headlight assembly for Renault Megane, Talisman, and Fluence with UV-coated polycarbonate lens.',
    },
    specs: [
      {
        label: { fa: 'سیستم اپتیکال', tr: 'Optik Sistem', en: 'Optical Assembly' },
        value: 'Ellipsoidal Projector + LED DRL',
      },
      {
        label: { fa: 'موتور تنظیم نور', tr: 'Seviye Motoru', en: 'Beam Leveling' },
        value: 'Integrated Electric Actuator',
      },
      {
        label: { fa: 'پوشش طلق', tr: 'Cam Kaplaması', en: 'Lens Coating' },
        value: 'Anti-UV Scratch-Resistant Hardcoat',
      },
    ],
    priceUsd: 112,
    priceToman: 7280000,
    priceTry: 3864,
    stockCount: 14,
    origin: {
      fa: 'اصلی فرانسه (Valeo Original)',
      tr: 'Fransa Orijinal (Valeo / Mais)',
      en: 'Made in France (Valeo OEM)',
    },
    imageUrl: '/assets/renault/prod_megane_headlight.webp',
    svgDiagramType: 'alternator',
  },
  {
    id: 'ren-130c17529r',
    vehicleId: 1,
    categoryId: 4,
    oemCode: '130C17529R',
    crossRefCodes: ['7701477023', '130C13191R', 'CT1126WP1'],
    category: 'engine',
    compatibleModels: ['l90', 'sandero', 'stepway', 'megane', 'duster', 'symbol', 'fluence', 'scala'],
    engineCodes: ['K4M 1.6 16V', 'F4R 2.0 16V'],
    name: {
      fa: 'کیت کامل تسمه تایم و واترپمپ اصلی رنو',
      tr: 'Orijinal Renault Triger Kayışı ve Devirdaim Pompası Seti',
      en: 'Genuine Renault OEM Timing Belt & Water Pump Kit',
    },
    shortDesc: {
      fa: 'شامل تسمه تایم ۱۳۲ دندانه تفلون، هرزگردهای فولادی و واترپمپ اصلی موتور K4M برای ال ۹۰، ساندرو، استپوی، مگان، داستر و سیمبل.',
      tr: '132 dişli güçlendirilmiş triger kayışı, çelik gergi rulmanları ve K4M motor uyumlu orijinal su pompası seti.',
      en: 'Includes 132-tooth reinforced PTFE timing belt, steel tensioner pulleys, and metal-gasket water pump for K4M engines.',
    },
    specs: [
      {
        label: { fa: 'تعداد دندانه و عرض', tr: 'Diş Sayısı / Genişlik', en: 'Teeth / Belt Width' },
        value: '132 Teeth / 27.0 mm',
      },
      {
        label: { fa: 'بازه تعویض استاندارد', tr: 'Önerilen Değişim Aralığı', en: 'Service Interval' },
        value: '60,000 km / 4 Years',
      },
      {
        label: { fa: 'کد فنی جایگزین', tr: 'Alternatif OEM Kodu', en: 'Cross-Reference OEM' },
        value: '7701477023',
      },
    ],
    priceUsd: 138,
    priceToman: 8970000,
    priceTry: 4761,
    stockCount: 24,
    origin: {
      fa: 'اصلی فرانسه (Renault Genuine Parts)',
      tr: 'Fransa Üretimi (Mais Orijinal)',
      en: 'Made in France (Renault Genuine)',
    },
    imageUrl: '/assets/renault/prod_timing_belt.webp',
    svgDiagramType: 'timing',
  },
  {
    id: 'ren-302057505r',
    vehicleId: 5,
    categoryId: 2,
    oemCode: '302057505R',
    crossRefCodes: ['7701479062', '306206219R', '622316233'],
    category: 'transmission',
    compatibleModels: ['talisman', 'captur', 'megane', 'koleos', 'fluence', 'safrane', 'scala'],
    engineCodes: ['DC4 6DCT250 EDC', 'DW5 7DCT300 EDC', 'FK0 X-Tronic'],
    name: {
      fa: 'کیت کلاچ دوبل و گیربکس اتوماتیک EDC رنو',
      tr: 'Renault EDC Otomatik Şanzıman Çift Kavrama ve Rulman Seti',
      en: 'EDC Dual-Clutch Pack & Transmission Actuator Kit',
    },
    shortDesc: {
      fa: 'مجموعه کلاچ خشک دوبل ۶ و ۷ سرعته اتوماتیک به همراه دوشاخه و بلبرینگ هیدرولیکی گیربکس تالیسمان، کپچر، مگان، فلوئنس و کولئوس.',
      tr: 'EDC 6 ve 7 ileri çift kavramalı şanzımanlar için komple kavrama tamburu, çatallar ve hidrolik rulman takımı.',
      en: 'Complete dry dual-clutch drum assembly with engagement forks and concentric actuator bearings for Renault EDC gearboxes.',
    },
    specs: [
      {
        label: { fa: 'سازگاری گیربکس', tr: 'Uyumlu Şanzıman Tipi', en: 'Transmission Code' },
        value: 'Renault EDC DC4 / DW5',
      },
      {
        label: { fa: 'قطر صفحه کلاچ', tr: 'Kavrama Çapı', en: 'Clutch Disc Diameter' },
        value: '215 mm / Dual Friction',
      },
      {
        label: { fa: 'تجهیزات همراه', tr: 'Set İçeriği', en: 'Kit Contents' },
        value: 'Clutch Drum + Fork A/B + Bearings',
      },
    ],
    priceUsd: 495,
    priceToman: 32175000,
    priceTry: 17077.5,
    stockCount: 9,
    origin: {
      fa: 'اصلی آلمان / فرانسه (LuK / Renault OEM)',
      tr: 'Almanya Üretimi (LuK / Mais Orijinal)',
      en: 'Made in Germany (LuK / Renault OEM)',
    },
    imageUrl: '/assets/renault/prod_edc_clutch.webp',
    svgDiagramType: 'clutch',
  },
  {
    id: 'ren-214100063r',
    vehicleId: 1,
    categoryId: 1,
    oemCode: '214100063R',
    crossRefCodes: ['8200735039', '214104318R', 'NRF-53814'],
    category: 'filters',
    compatibleModels: ['l90', 'sandero', 'stepway', 'duster', 'symbol', 'talisman', 'koleos', 'fluence', 'safrane', 'scala', 'captur'],
    engineCodes: ['K4M 1.6 16V', 'F4R 2.0 16V', 'M5Mt 1.6 TCe', '2TR 2.5L'],
    name: {
      fa: 'پنل کنترل تهویه و رادیاتور کولر اصلی رنو',
      tr: 'Renault Dijital Klima Kontrol Paneli ve Soğutma Radyatörü',
      en: 'Renault Digital Climate Control A/C Module & Condenser',
    },
    shortDesc: {
      fa: 'مجموعه پنل دیجیتال سیستم تهویه مطبوع و رادیاتور خنک‌کننده آلومینیومی فابریک رنو با عملکرد فوق‌العاده در مناطق گرمسیر برای کلیه خودروهای رنو.',
      tr: 'Sıcak iklim koşulları için güçlendirilmiş dijital klima kontrol ünitesi ve yüksek verimli alüminyum soğutma peteği.',
      en: 'OEM digital automatic climate control unit and high-efficiency brazed aluminum A/C cooling condenser for Renault vehicles.',
    },
    specs: [
      {
        label: { fa: 'استاندارد گاز مبرد', tr: 'Soğutucu Gaz Tipi', en: 'Refrigerant Spec' },
        value: 'R134a / R1234yf Dual-Spec',
      },
      {
        label: { fa: 'فشار تست هیدرولیک', tr: 'Test Basıncı', en: 'Pressure Tested' },
        value: '2.5 Bar Leak-Verified',
      },
      {
        label: { fa: 'ساختار شبکه', tr: 'Malzeme Yapısı', en: 'Material Construction' },
        value: '3003 Aluminum + Digital LIN-Bus',
      },
    ],
    priceUsd: 98,
    priceToman: 6370000,
    priceTry: 3381,
    stockCount: 22,
    origin: {
      fa: 'اصلی فرانسه / ترکیه (Valeo OEM)',
      tr: 'Bursa Valeo / Mais Orijinal Üretim',
      en: 'Made in France / Turkey (Valeo OEM)',
    },
    imageUrl: '/assets/renault/prod_ac_radiator.webp',
    svgDiagramType: 'radiator',
  },
];
