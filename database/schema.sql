-- RenoParts Direct — Renault OEM Spare Parts MySQL / MariaDB Schema
-- Ready for import into cPanel phpMyAdmin (MySQL 8.0+ / MariaDB 10.5+)

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `full_name` VARCHAR(160) NOT NULL,
  `mobile` VARCHAR(32) NOT NULL,
  `full_address` TEXT NOT NULL,
  `email` VARCHAR(190) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `reset_token` VARCHAR(255) DEFAULT NULL,
  `reset_expires_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_users_email` (`email`),
  KEY `idx_users_mobile` (`mobile`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `parts` (
  `id` VARCHAR(64) NOT NULL,
  `oem_code` VARCHAR(32) NOT NULL,
  `cross_ref_codes` VARCHAR(255) NOT NULL DEFAULT '',
  `renault_model` VARCHAR(190) NOT NULL COMMENT 'Comma-separated model IDs: megane,clio,duster,symbol,talisman,kadjar',
  `engine_codes` VARCHAR(190) NOT NULL DEFAULT '',
  `category` ENUM('engine','brakes','suspension','filters','ignition','transmission') NOT NULL,
  `name_fa` VARCHAR(255) NOT NULL,
  `name_tr` VARCHAR(255) NOT NULL,
  `name_en` VARCHAR(255) NOT NULL,
  `desc_fa` TEXT NOT NULL,
  `desc_tr` TEXT NOT NULL,
  `desc_en` TEXT NOT NULL,
  `origin_fa` VARCHAR(160) NOT NULL,
  `origin_tr` VARCHAR(160) NOT NULL,
  `origin_en` VARCHAR(160) NOT NULL,
  `specs_json` JSON NOT NULL,
  `price` DECIMAL(10,2) NOT NULL,
  `stock` INT UNSIGNED NOT NULL DEFAULT 0,
  `image_webp` VARCHAR(255) DEFAULT NULL,
  `svg_type` VARCHAR(32) NOT NULL DEFAULT 'timing',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_parts_oem_code` (`oem_code`),
  KEY `idx_parts_category` (`category`),
  KEY `idx_parts_stock` (`stock`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `orders` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_code` VARCHAR(32) NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `customer_email` VARCHAR(190) NOT NULL,
  `customer_name` VARCHAR(160) NOT NULL,
  `customer_mobile` VARCHAR(32) NOT NULL,
  `delivery_address` TEXT NOT NULL,
  `subtotal` DECIMAL(10,2) NOT NULL,
  `shipping` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `total` DECIMAL(10,2) NOT NULL,
  `status` ENUM('confirmed','preparing','shipped') NOT NULL DEFAULT 'confirmed',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_orders_code` (`order_code`),
  KEY `idx_orders_user_id` (`user_id`),
  CONSTRAINT `fk_orders_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `order_items` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` INT UNSIGNED NOT NULL,
  `part_id` VARCHAR(64) NOT NULL,
  `oem_code` VARCHAR(32) NOT NULL,
  `title_fa` VARCHAR(255) NOT NULL,
  `title_tr` VARCHAR(255) NOT NULL,
  `title_en` VARCHAR(255) NOT NULL,
  `unit_price` DECIMAL(10,2) NOT NULL,
  `quantity` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_order_items_order_id` (`order_id`),
  CONSTRAINT `fk_order_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed Core Renault OEM Spare Parts
INSERT INTO `parts` (
  `id`, `oem_code`, `cross_ref_codes`, `renault_model`, `engine_codes`, `category`,
  `name_fa`, `name_tr`, `name_en`,
  `desc_fa`, `desc_tr`, `desc_en`,
  `origin_fa`, `origin_tr`, `origin_en`,
  `specs_json`, `price`, `stock`, `image_webp`, `svg_type`
) VALUES
(
  'ren-130c17529r', '130C17529R', '7701477023,130C13191R,CT1126WP1', 'megane,duster,symbol', 'K4M 1.6 16V,F4R 2.0 16V', 'engine',
  'کیت کامل تسمه تایم و واترپمپ اصلی رنو',
  'Orijinal Renault Triger Kayışı ve Devirdaim Pompası Seti',
  'Genuine Renault OEM Timing Belt & Water Pump Kit',
  'شامل تسمه تایم ۱۳۲ دندانه تفلون، هرزگردهای فولادی، واترپمپ واشر فلزی و پیچ‌های فابریک موتور K4M.',
  '132 dişli güçlendirilmiş triger kayışı, çelik gergi rulmanları, metal contalı su pompası ve K4M motor bağlantı cıvataları.',
  'Includes 132-tooth reinforced PTFE timing belt, steel tensioner pulleys, metal-gasket water pump, and K4M mounting bolts.',
  'اصلی فرانسه (Renault Genuine Parts)', 'Fransa Üretimi (Mais Orijinal)', 'Made in France (Renault Genuine)',
  '[{"label":{"fa":"تعداد دندانه و عرض","tr":"Diş Sayısı / Genişlik","en":"Teeth / Belt Width"},"value":"132 Teeth / 27.0 mm"}]',
  138.00, 24, '/src/assets/images/part_timing_belt_kit_1796014133172.jpg', 'timing'
),
(
  'ren-402060010r', '402060010R', '410607115R,402064151R,DF4381S', 'megane,talisman,kadjar', 'H5Mt 1.6 TCe,H5Ht 1.3 TCe,K9K 1.5 dCi', 'brakes',
  'ست دیسک ترمز جلو خنک‌شونده و لنت سرامیکی رنو',
  'Renault Ön Havalandırmalı Fren Diski ve Seramik Balata Takımı',
  'Ventilated Front Brake Rotor Discs & Ceramic Pad Set',
  'دیسک ترمز کربن بالا ۲۹۶ میلی‌متری ضد تاب‌برداشتن به همراه دست کامل لنت ترمز جلو بدون آزبست و بدون سوت.',
  '296 mm yüksek karbonlu çift katmanlı ön fren diskleri ve toz/ses yapmayan seramik ön fren balata seti.',
  'High-carbon 296mm bi-metallic ventilated front brake rotors paired with low-dust, zero-squeal ceramic brake pads.',
  'اصلی اروپا (Renault Eurorepar)', 'Avrupa OEM (Mais / Brembo Spec)', 'EU OEM Spec (France / Spain)',
  '[{"label":{"fa":"قطر و ضخامت دیسک","tr":"Disk Çapı ve Kalınlık","en":"Rotor Diameter / Thickness"},"value":"296 mm / 26.0 mm (5-Bolt)"}]',
  164.00, 18, '/src/assets/images/part_front_brake_disc_pads_1796014134423.jpg', 'brakes'
),
(
  'ren-543020058r', '543020058R', '543024726R,8200811407,KYB-338738', 'duster,kadjar,megane', 'F4R 2.0 16V,H4M 1.6 SCe,H5Ht 1.3 TCe', 'suspension',
  'کمک‌فنر و فنر لول کامل جلو گازی-روغنی رنو',
  'Renault Ön Amortisör, Helezon Yay ve Üst Takoz Komple Seti',
  'Front MacPherson Suspension Strut & Coil Spring Assembly',
  'مجموعه کامل کمک‌فنر گازی فشار قوی، فنر لول کوره دیده، توپی سرکمک و گردگیر مقاوم در برابر جاده‌های ناهموار.',
  'Ağır yol koşullarına dayanıklı gazlı ön amortisör, ısıl işlemli helezon yay, amortisör bilyası ve körük takımı.',
  'Complete nitrogen-charged twin-tube MacPherson strut assembly with powder-coated coil spring and top bearing mount.',
  'اصلی ترکیه / فرانسه (Renault Mais)', 'Orijinal Mais / Bursa Fabrika', 'Renault OEM (Bursa / Douai Plant)',
  '[{"label":{"fa":"نوع عملکرد کمک","tr":"Amortisör Tipi","en":"Damping System"},"value":"Twin-Tube Gas Pressurized"}]',
  129.00, 15, '/src/assets/images/part_suspension_shock_absorber_1796014134359.jpg', 'suspension'
)
ON DUPLICATE KEY UPDATE `stock` = VALUES(`stock`), `price` = VALUES(`price`);

SET FOREIGN_KEY_CHECKS = 1;
