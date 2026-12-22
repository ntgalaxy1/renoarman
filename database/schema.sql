-- ============================================================================
-- RENOARMAN (رنوآرمان) — Relational Trilingual Renault Spare Parts MySQL Schema
-- Engine: MySQL 8.0+ / MariaDB 10.6+ (InnoDB / utf8mb4_unicode_ci)
-- Target Environment: Shared / VPS cPanel Hosting + PHP 8+ PDO
-- ============================================================================

SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET time_zone = '+00:00';

CREATE DATABASE IF NOT EXISTS renoarman_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE renoarman_db;

-- ----------------------------------------------------------------------------
-- 1. Customers & Accounts Table
--    Email serves as the unique login username. Passwords are stored strictly
--    as password_hash(..., PASSWORD_DEFAULT) digests and never returned in APIs.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(120) NOT NULL,
  mobile VARCHAR(32) NOT NULL,
  full_address TEXT NOT NULL,
  email VARCHAR(191) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  password_updated_at TIMESTAMP NULL DEFAULT NULL,
  role ENUM('customer','admin') NOT NULL DEFAULT 'customer',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_users_email (email),
  KEY idx_users_mobile (mobile),
  KEY idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 1b. Dedicated Admin Accounts Table (renoarman.ir/admin)
--     Supports Username + Password authentication, session revocation via
--     session_version, and brute-force lockout tracking. Passwords stored
--     strictly via password_hash(..., PASSWORD_DEFAULT).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(64) NOT NULL,
  email VARCHAR(191) NOT NULL,
  full_name VARCHAR(120) NOT NULL DEFAULT 'RENOARMAN Admin',
  password_hash VARCHAR(255) NOT NULL,
  session_version INT UNSIGNED NOT NULL DEFAULT 1,
  failed_login_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL DEFAULT NULL,
  last_login_at TIMESTAMP NULL DEFAULT NULL,
  password_updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_admin_users_username (username),
  UNIQUE KEY uniq_admin_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Renault Vehicles Table (Trilingual: fa / tr / en)
--    Referenced by parts.vehicle_id (ON DELETE SET NULL ON UPDATE CASCADE).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vehicles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(100) NOT NULL,
  name_fa VARCHAR(160) NOT NULL,
  name_tr VARCHAR(160) NOT NULL,
  name_en VARCHAR(160) NOT NULL,
  short_name_fa VARCHAR(100) NOT NULL DEFAULT '',
  short_name_tr VARCHAR(100) NOT NULL DEFAULT '',
  short_name_en VARCHAR(100) NOT NULL DEFAULT '',
  year_range VARCHAR(40) NOT NULL DEFAULT '',
  engine_summary VARCHAR(160) NOT NULL DEFAULT '',
  image_path VARCHAR(255) DEFAULT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_vehicles_slug (slug),
  KEY idx_vehicles_active_sort (is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO vehicles (
  slug, name_fa, name_tr, name_en, short_name_fa, short_name_tr, short_name_en,
  year_range, engine_summary, image_path, sort_order, is_active
) VALUES
('l90', 'لوازم یدکی رنو ال 90', 'Renault L90 Yedek Parça', 'Renault L90 Spare Parts', 'رنو ال 90', 'Renault L90', 'Renault L90', '2007–2024', 'K4M 1.6 16V · JH3 / DP2', '/assets/renault/car_renault_l90.webp', 1, 1),
('sandero', 'لوازم یدکی رنو ساندرو', 'Renault Sandero Yedek Parça', 'Renault Sandero Spare Parts', 'رنو ساندرو', 'Renault Sandero', 'Renault Sandero', '2015–2025', 'K4M 1.6 16V · H4M · DP2', '/assets/renault/car_renault_sandero.webp', 2, 1),
('megane', 'لوازم یدکی رنو مگان', 'Renault Megane Yedek Parça', 'Renault Megane Spare Parts', 'رنو مگان', 'Renault Megane', 'Renault Megane', '2006–2025', 'K4M 1.6 · F4R 2.0 16V', '/assets/renault/car_renault_megane.webp', 3, 1),
('stepway', 'لوازم یدکی رنو استپوی', 'Renault Sandero Stepway Yedek Parça', 'Renault Stepway Spare Parts', 'رنو استپوی', 'Renault Stepway', 'Renault Stepway', '2016–2025', 'K4M 1.6 16V · AL4 / JH3', '/assets/renault/car_renault_stepway.webp', 4, 1),
('talisman', 'لوازم یدکی رنو تالیسمان', 'Renault Talisman Yedek Parça', 'Renault Talisman Spare Parts', 'رنو تالیسمان', 'Renault Talisman', 'Renault Talisman', '2016–2024', 'M5Mt 1.6 TCe · 7DCT300', '/assets/renault/car_renault_talisman.webp', 5, 1),
('duster', 'لوازم یدکی رنو داستر', 'Renault Duster Yedek Parça', 'Renault Duster Spare Parts', 'رنو داستر', 'Renault Duster', 'Renault Duster', '2012–2025', 'F4R 2.0 4WD · K4M 1.6', '/assets/renault/car_renault_duster.webp', 6, 1),
('koleos', 'لوازم یدکی رنو کولئوس', 'Renault Koleos Yedek Parça', 'Renault Koleos Spare Parts', 'رنو کولئوس', 'Renault Koleos', 'Renault Koleos', '2014–2025', '2TR 2.5L 16V · X-Tronic', '/assets/renault/car_renault_koleos.webp', 7, 1),
('symbol', 'لوازم یدکی رنو سیمبل', 'Renault Symbol Yedek Parça', 'Renault Symbol Spare Parts', 'رنو سیمبل', 'Renault Symbol', 'Renault Symbol', '2013–2024', 'K4M 1.6 16V · 1.5 dCi', '/assets/renault/car_renault_symbol.webp', 8, 1),
('fluence', 'لوازم یدکی رنو فلوئنس', 'Renault Fluence Yedek Parça', 'Renault Fluence Spare Parts', 'رنو فلوئنس', 'Renault Fluence', 'Renault Fluence', '2010–2022', 'M4R 2.0 16V · CVT / MT', '/assets/renault/car_renault_fluence.webp', 9, 1),
('safrane', 'لوازم یدکی رنو سفران', 'Renault Safrane Yedek Parça', 'Renault Safrane Spare Parts', 'رنو سفران', 'Renault Safrane', 'Renault Safrane', '2009–2018', '2ZV 2.5 V6 · M4R 2.0', '/assets/renault/car_renault_safrane.webp', 10, 1),
('scala', 'لوازم یدکی رنو اسکالا', 'Renault Scala Yedek Parça', 'Renault Scala Spare Parts', 'رنو اسکالا', 'Renault Scala', 'Renault Scala', '2013–2019', 'M4R 2.0 16V · K4M 1.6', '/assets/renault/car_renault_scala.webp', 11, 1),
('captur', 'لوازم یدکی رنو کپچر', 'Renault Captur Yedek Parça', 'Renault Captur Spare Parts', 'رنو کپچر', 'Renault Captur', 'Renault Captur', '2015–2025', 'H5Ft 1.2 TCe · DC4 EDC', '/assets/renault/car_renault_captur.webp', 12, 1);

-- ----------------------------------------------------------------------------
-- 3. Spare-Part Categories Table (Trilingual: fa / tr / en)
--    Referenced by parts.category_id (ON DELETE RESTRICT ON UPDATE CASCADE).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  parent_id BIGINT UNSIGNED NULL DEFAULT NULL,
  slug VARCHAR(120) NOT NULL,
  name_fa VARCHAR(160) NOT NULL,
  name_tr VARCHAR(160) NOT NULL,
  name_en VARCHAR(160) NOT NULL,
  description_fa TEXT NULL,
  description_tr TEXT NULL,
  description_en TEXT NULL,
  image_path VARCHAR(255) DEFAULT NULL,
  accent_icon VARCHAR(40) NOT NULL DEFAULT 'timing',
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_categories_slug (slug),
  KEY idx_categories_parent_id (parent_id),
  KEY idx_categories_active_sort (is_active, sort_order),
  CONSTRAINT fk_categories_parent
    FOREIGN KEY (parent_id) REFERENCES categories (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO categories (
  slug, name_fa, name_tr, name_en, description_fa, description_tr, description_en,
  image_path, accent_icon, sort_order, is_active
) VALUES
('filters', 'سیستم تهویه', 'Klima ve Filtreler', 'HVAC & Filters', 'فیلتر روغن، فیلتر هوا، فیلتر کابین و قطعات تهویه مطبوع اصلی رنو', 'Orijinal Renault yağ, hava, polen filtreleri ve klima parçaları', 'Genuine Renault oil, air, cabin filters and climate control components', '/assets/renault/cat_cooling.webp', 'filters', 1, 1),
('transmission', 'گیربکس', 'Şanzıman', 'Gearbox', 'کیت کلاچ، گیربکس اتوماتیک EDC، بلبرینگ و قطعات انتقال قدرت', 'EDC çift kavrama seti, baskı balata ve şanzıman aktarma parçaları', 'EDC dual-clutch packs, clutch kits, actuators and drivetrain components', '/assets/renault/cat_gearbox.webp', 'clutch', 2, 1),
('body', 'بدنه و کابین', 'Kaporta ve Kabin', 'Body & Cabin', 'چراغ جلو، آینه بغل، سپر، جلوپنجره و تزئینات بدنه اصلی رنو', 'Orijinal far, yan ayna, tampon ve kaporta trim parçaları', 'Headlamps, power mirrors, bumpers and exterior cabin trims', '/assets/renault/cat_body.webp', 'radiator', 3, 1),
('engine', 'موتوری', 'Motor Parçaları', 'Engine Parts', 'کیت تسمه تایم، واترپمپ، واشر سرسیلندر و قطعات داخلی موتور K4M و F4R', 'Triger seti, devirdaim, conta ve K4M/F4R motor mekanik parçaları', 'Timing belt kits, water pumps, gaskets and core Renault engine components', '/assets/renault/cat_engine.webp', 'timing', 4, 1),
('ignition', 'برقی', 'Elektrik ve Ateşleme', 'Electrical', 'شمع ایریدیوم، کوئل، سنسورها، دینام و قطعات الکترونیکی خودروهای رنو', 'İridyum buji, ateşleme bobini, sensörler ve elektrik aksamı', 'Laser iridium spark plugs, ignition coils, sensors and alternators', '/assets/renault/cat_electrical.webp', 'ignition', 5, 1),
('suspension', 'جلوبندی', 'Ön Takım', 'Suspension', 'کمک‌فنر، طبق، سیبک، میل موجگیر و قطعات سیستم تعلیق و فرمان', 'Gazlı amortisör, salıncak, rotil ve süspansiyon ön takım parçaları', 'Gas shock absorbers, control arms, ball joints and steering linkage', '/assets/renault/cat_suspension.webp', 'suspension', 6, 1),
('brakes', 'سیستم ترمز', 'Fren Sistemi', 'Brake System', 'دیسک ترمز، لنت جلو و عقب، بوستر و قطعات ایمنی ترمز اصلی رنو', 'Havalandırmalı fren diski, ön/arka balata ve fren hidrolik parçaları', 'Ventilated brake rotors, ceramic brake pads and hydraulic safety parts', '/assets/renault/cat_brakes.webp', 'brakes', 7, 1);

-- ----------------------------------------------------------------------------
-- 4. Password Reset Tokens Table (Time-Limited, Single-Use SHA-256 Digests)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS password_resets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  email VARCHAR(191) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_password_resets_token_hash (token_hash),
  KEY idx_password_resets_email_expires (email, expires_at),
  KEY idx_password_resets_user_used (user_id, used_at),
  CONSTRAINT fk_password_resets_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Renault Genuine & OEM Spare Parts Catalog (Relational + Trilingual)
--    Explicit Foreign Keys:
--      - vehicle_id  -> vehicles(id)   ON DELETE SET NULL ON UPDATE CASCADE
--      - category_id -> categories(id) ON DELETE RESTRICT ON UPDATE CASCADE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS parts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  vehicle_id BIGINT UNSIGNED NULL,
  category_id BIGINT UNSIGNED NOT NULL,
  slug VARCHAR(80) NOT NULL,
  oem_code VARCHAR(64) NOT NULL,
  cross_ref_codes VARCHAR(255) NOT NULL DEFAULT '',
  category VARCHAR(120) NOT NULL,
  renault_model VARCHAR(255) NOT NULL DEFAULT '' COMMENT 'Comma-separated compatible Renault vehicle slugs',
  engine_codes VARCHAR(255) NOT NULL DEFAULT '',
  name_fa VARCHAR(220) NOT NULL,
  name_tr VARCHAR(220) NOT NULL,
  name_en VARCHAR(220) NOT NULL,
  description_fa TEXT NOT NULL,
  description_tr TEXT NOT NULL,
  description_en TEXT NOT NULL,
  origin_fa VARCHAR(160) NOT NULL DEFAULT '',
  origin_tr VARCHAR(160) NOT NULL DEFAULT '',
  origin_en VARCHAR(160) NOT NULL DEFAULT '',
  specs_json JSON NOT NULL,
  price DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  price_toman BIGINT UNSIGNED DEFAULT NULL,
  price_try DECIMAL(14,2) DEFAULT NULL,
  is_call_for_price TINYINT(1) NOT NULL DEFAULT 0,
  stock_qty INT NOT NULL DEFAULT 0,
  featured_priority SMALLINT UNSIGNED NOT NULL DEFAULT 100,
  image_path VARCHAR(255) DEFAULT NULL,
  svg_diagram_type VARCHAR(32) NOT NULL DEFAULT 'timing',
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_parts_slug (slug),
  UNIQUE KEY uniq_parts_oem_code (oem_code),
  KEY idx_parts_vehicle_id (vehicle_id),
  KEY idx_parts_category_id (category_id),
  KEY idx_parts_oem_code (oem_code),
  KEY idx_parts_active_id (is_active, id),
  KEY idx_parts_active_featured (is_active, is_featured, featured_priority, created_at, id),
  KEY idx_parts_active_category (is_active, category, stock_qty, price),
  KEY idx_parts_renault_model (renault_model),
  CONSTRAINT fk_parts_vehicle
    FOREIGN KEY (vehicle_id) REFERENCES vehicles (id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_parts_category
    FOREIGN KEY (category_id) REFERENCES categories (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5b. Spare Part Price Change History Table (Relational Audit Trail)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS part_price_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  part_id BIGINT UNSIGNED NOT NULL,
  oem_code VARCHAR(64) NOT NULL DEFAULT '',
  old_price DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  new_price DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  old_price_toman BIGINT UNSIGNED DEFAULT NULL,
  new_price_toman BIGINT UNSIGNED DEFAULT NULL,
  old_price_try DECIMAL(14,2) DEFAULT NULL,
  new_price_try DECIMAL(14,2) DEFAULT NULL,
  old_call_for_price TINYINT(1) NOT NULL DEFAULT 0,
  new_call_for_price TINYINT(1) NOT NULL DEFAULT 0,
  currency_context VARCHAR(32) NOT NULL DEFAULT 'USD',
  changed_by VARCHAR(191) NOT NULL,
  change_reason VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_part_price_history_part_created (part_id, created_at),
  KEY idx_part_price_history_created (created_at, id),
  CONSTRAINT fk_part_price_history_part
    FOREIGN KEY (part_id) REFERENCES parts (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5c. Store Tri-Currency Live Exchange Rate Settings (IRT / IRR, USD, TRY)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS currency_settings (
  id TINYINT UNSIGNED NOT NULL DEFAULT 1,
  base_currency ENUM('USD','IRT','TRY') NOT NULL DEFAULT 'IRT',
  rate_mode ENUM('live','manual') NOT NULL DEFAULT 'live',
  usd_to_irt_rate DECIMAL(14,2) NOT NULL DEFAULT 298000.00,
  usd_to_try_rate DECIMAL(10,4) NOT NULL DEFAULT 38.0000,
  try_to_irt_rate DECIMAL(14,2) NOT NULL DEFAULT 7842.11,
  irt_to_irr_multiplier TINYINT UNSIGNED NOT NULL DEFAULT 10,
  margin_percent DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  cache_ttl_seconds SMALLINT UNSIGNED NOT NULL DEFAULT 60,
  live_source VARCHAR(64) NOT NULL DEFAULT 'live_feed',
  live_fetched_at DATETIME DEFAULT NULL,
  pricing_note_fa VARCHAR(255) NOT NULL DEFAULT 'قیمت‌ها به‌صورت لحظه‌ای از نرخ روز ارز (دلار و لیر) محاسبه شده و در فاکتور نهایی تثبیت می‌شوند.',
  pricing_note_tr VARCHAR(255) NOT NULL DEFAULT 'USD ve TRY fiyatları güncel canlı döviz kuru üzerinden anlık hesaplanır ve siparişte sabitlenir.',
  pricing_note_en VARCHAR(255) NOT NULL DEFAULT 'USD and TRY prices recalculate dynamically from live exchange rates and lock at checkout.',
  updated_by VARCHAR(191) NOT NULL DEFAULT 'system',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO currency_settings (
  id, base_currency, rate_mode, usd_to_irt_rate, usd_to_try_rate, try_to_irt_rate,
  irt_to_irr_multiplier, margin_percent, cache_ttl_seconds, live_source, updated_by
) VALUES (
  1, 'IRT', 'live', 298000.00, 38.0000, 7842.11, 10, 0.00, 60, 'live_feed', 'system'
);

-- ----------------------------------------------------------------------------
-- 6. Customer Orders Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_code VARCHAR(32) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  customer_email VARCHAR(191) NOT NULL,
  customer_name VARCHAR(120) NOT NULL,
  customer_mobile VARCHAR(32) NOT NULL,
  delivery_address TEXT NOT NULL,
  delivery_method ENUM('standard','express') NOT NULL DEFAULT 'standard',
  payment_method ENUM('online','cod','bank_transfer') NOT NULL DEFAULT 'online',
  tracking_code VARCHAR(80) DEFAULT NULL,
  currency_code ENUM('IRT','IRR','USD','TRY') NOT NULL DEFAULT 'IRT',
  exchange_rate_irt DECIMAL(14,2) NOT NULL DEFAULT 298000.00,
  exchange_rate_try DECIMAL(10,4) NOT NULL DEFAULT 38.0000,
  exchange_rate_try_irt DECIMAL(14,2) NOT NULL DEFAULT 7842.11,
  rate_source VARCHAR(64) NOT NULL DEFAULT 'live_feed',
  subtotal DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  shipping DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  total DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  subtotal_irt BIGINT UNSIGNED NOT NULL DEFAULT 0,
  shipping_irt BIGINT UNSIGNED NOT NULL DEFAULT 0,
  total_irt BIGINT UNSIGNED NOT NULL DEFAULT 0,
  total_irr BIGINT UNSIGNED NOT NULL DEFAULT 0,
  total_try DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  status ENUM('pending','paid','confirmed','preparing','processing','shipped','delivered','cancelled') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_orders_code (order_code),
  KEY idx_orders_user_created (user_id, created_at),
  KEY idx_orders_status_created (status, created_at),
  KEY idx_orders_currency_created (currency_code, created_at),
  CONSTRAINT fk_orders_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Order Line Items Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  part_db_id BIGINT UNSIGNED DEFAULT NULL,
  part_id VARCHAR(80) NOT NULL,
  oem_code VARCHAR(64) NOT NULL,
  title_fa VARCHAR(220) NOT NULL,
  title_tr VARCHAR(220) NOT NULL,
  title_en VARCHAR(220) NOT NULL,
  unit_price DECIMAL(14,2) NOT NULL,
  line_total DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  unit_price_irt BIGINT UNSIGNED NOT NULL DEFAULT 0,
  unit_price_try DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  line_total_irt BIGINT UNSIGNED NOT NULL DEFAULT 0,
  line_total_try DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  quantity INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY idx_order_items_order (order_id),
  KEY idx_order_items_part_db (part_db_id),
  KEY idx_order_items_part (part_id),
  CONSTRAINT fk_order_items_order
    FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_order_items_part_db
    FOREIGN KEY (part_db_id) REFERENCES parts (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. Payments & Transactions Ledger Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED DEFAULT NULL,
  reference_code VARCHAR(64) NOT NULL,
  tracking_code VARCHAR(80) NOT NULL DEFAULT '',
  currency_code ENUM('IRT','IRR','USD','TRY') NOT NULL DEFAULT 'IRT',
  amount_toman BIGINT UNSIGNED NOT NULL DEFAULT 0,
  amount_irr BIGINT UNSIGNED NOT NULL DEFAULT 0,
  amount_usd DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  amount_try DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  payment_method ENUM('online_gateway','card_to_card','cod') NOT NULL DEFAULT 'online_gateway',
  receipt_url VARCHAR(255) DEFAULT NULL,
  payer_name VARCHAR(120) NOT NULL DEFAULT '',
  payer_mobile VARCHAR(32) NOT NULL DEFAULT '',
  payer_email VARCHAR(191) NOT NULL DEFAULT '',
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  verified_by VARCHAR(191) DEFAULT NULL,
  verified_at DATETIME DEFAULT NULL,
  notes VARCHAR(500) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_payments_reference (reference_code),
  KEY idx_payments_order (order_id),
  KEY idx_payments_status_created (status, created_at),
  CONSTRAINT fk_payments_order
    FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. Supplier Partnership Applications Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS supplier_applications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reference_code VARCHAR(32) NOT NULL,
  company_name VARCHAR(160) NOT NULL,
  contact_person VARCHAR(120) NOT NULL,
  mobile VARCHAR(32) NOT NULL,
  email VARCHAR(191) NOT NULL,
  city VARCHAR(100) NOT NULL,
  part_categories VARCHAR(255) NOT NULL COMMENT 'Comma-separated category slugs',
  notes TEXT NOT NULL,
  status ENUM('pending','reviewed','approved','rejected') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uniq_supplier_reference (reference_code),
  KEY idx_supplier_status_created (status, created_at, id),
  KEY idx_supplier_created_id (created_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. Admin Activity Audit Logs Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_email VARCHAR(191) NOT NULL,
  action VARCHAR(64) NOT NULL,
  entity_type VARCHAR(48) NOT NULL,
  entity_id VARCHAR(64) NOT NULL DEFAULT '',
  summary VARCHAR(500) NOT NULL,
  ip_address VARCHAR(64) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_admin_logs_created (created_at, id),
  KEY idx_admin_logs_entity (entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. Idempotent Starter Parts Seed (Never overwrites existing edited records)
--     Links each part to real vehicles(id) and categories(id) via subqueries.
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO parts (
  vehicle_id, category_id, slug, oem_code, cross_ref_codes, category, renault_model, engine_codes,
  name_fa, name_tr, name_en,
  description_fa, description_tr, description_en,
  origin_fa, origin_tr, origin_en,
  specs_json, price, price_toman, price_try, is_call_for_price, stock_qty, featured_priority,
  image_path, svg_diagram_type, is_featured, is_active
) VALUES
(
  (SELECT id FROM vehicles WHERE slug = 'megane' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'ignition' LIMIT 1),
  'ren-8200568671',
  '8200568671',
  '7700875000,2244800Q0A,224018760R',
  'ignition',
  'megane,l90,sandero,stepway,symbol,duster,fluence,scala',
  'K4M 1.6 16V,F4R 2.0 16V,M4R 2.0 16V',
  'شمع رنو مگان',
  'Renault Megane Orijinal İridyum Ateşleme Bujisi',
  'Genuine Renault Megane Laser Iridium Spark Plug',
  'شمع ایریدیوم سوزنی و کوئل جرقه‌زنی دقیق فابریک موتور K4M و F4R رنو مگان، ال ۹۰، ساندرو، استپوی و سیمبل با کاهش مصرف سوخت و شتاب‌گیری عالی.',
  'Yüksek ısıya dayanıklı kalem ateşleme bobini uyumlu, yakıt tasarrufu sağlayan orijinal lazer iridyum Renault Megane ateşleme bujisi.',
  'High-output laser iridium spark plug engineered for Renault Megane, L90, Sandero, Stepway, and Symbol engines with optimal cold-start ignition.',
  'اصلی فرانسه (Renault / NGK OEM)',
  'Orijinal Fransa (Mais / NGK)',
  'Made in France (Renault / NGK OEM)',
  '[{"label":{"fa":"فاصله دهانه شمع","tr":"Buji Tırnak Aralığı","en":"Spark Plug Electrode Gap"},"value":"0.9 mm Iridium-Platinum"},{"label":{"fa":"ولتاژ و مقاومت","tr":"Çıkış Voltajı","en":"Dielectric Rating"},"value":"34,000 V Peak / 5 kΩ Resistor"},{"label":{"fa":"کد فنی رنو","tr":"Buji OEM Kodu","en":"Renault OEM Code"},"value":"224018760R / 8200568671"}]',
  18.00, 1170000, 621.00, 0, 38, 190, '/assets/renault/prod_megane_sparkplug.webp', 'ignition', 1, 1
),
(
  (SELECT id FROM vehicles WHERE slug = 'megane' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'body' LIMIT 1),
  'ren-963010191r',
  '963010191R',
  '963020183R,7701477251,963650005R',
  'body',
  'megane,fluence,scala,symbol,safrane',
  'K4M 1.6 16V,F4R 2.0 16V,M4R 2.0 16V',
  'آینه بغل مگان',
  'Renault Megane Elektrikli Isıtmalı Yan Ayna Komple',
  'Renault Megane Heated Power Side Wing Mirror Assembly',
  'آینه بغل کامل برقی رنو مگان، فلوئنس و اسکالا با گرم‌کن شیشه ضدبخار، سنسور دمای محیط و پایه تاشو مقاوم فابریک کارخانه.',
  'Elektrikli ayarlanabilir, buğu önleyici rezistanslı cam ve dış sıcaklık sensörlü orijinal Renault Megane komple yan ayna.',
  'Complete electric side mirror assembly for Renault Megane, Fluence, and Scala featuring heated wide-angle glass and ambient temperature sensor.',
  'اصلی فرانسه / ترکیه (Renault Mais)',
  'Orijinal Mais Üretimi',
  'Renault Mais OEM Genuine',
  '[{"label":{"fa":"مکانیزم تنظیم","tr":"Ayar Mekanizması","en":"Adjustment Type"},"value":"Electric Motor + Heated Glass"},{"label":{"fa":"سوکت اتصال","tr":"Soket Yapısı","en":"Connector Pinout"},"value":"7-Pin OEM Waterproof Plug"},{"label":{"fa":"نوع شیشه آینه","tr":"Ayna Camı Tipi","en":"Mirror Lens"},"value":"Aspherical Anti-Glare Chrome"}]',
  68.00, 4420000, 2346.00, 0, 16, 180, '/assets/renault/prod_megane_mirror.webp', 'alternator', 1, 1
),
(
  (SELECT id FROM vehicles WHERE slug = 'sandero' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'filters' LIMIT 1),
  'ren-152089599r',
  '152089599R',
  '8200768913,165467674R,164004350R',
  'filters',
  'sandero,stepway,l90,symbol,megane,duster,captur,koleos',
  'K4M 1.6 16V,H4M 1.6 SCe,H5Ft 1.2 TCe,2TR 2.5L',
  'فیلتر روغن ساندرو',
  'Renault Sandero / Stepway Orijinal Çekvalfli Yağ Filtresi',
  'Genuine Renault Sandero & Stepway Spin-On Oil Filter',
  'فیلتر روغن سوپاپ‌دار اصلی رنو ساندرو، استپوی، ال ۹۰، سیمبل و مگان با کاغذ سلولزی نانو و راندمان تصفیه ۹۹.۶ درصد ساخت Purflux فرانسه.',
  'Çekvalfli orijinal Purflux / Mais yağ filtresi; Sandero, Stepway, Symbol, L90 ve Duster motorlar için %99.6 filtrasyon.',
  'Anti-drainback genuine Purflux spin-on oil filter for Renault Sandero, Stepway, L90, Symbol, and Megane with 99.6% micron efficiency.',
  'اصلی فرانسه (Purflux / Renault OEM)',
  'Fransa Orijinal (Purflux / Mais)',
  'Made in France (Purflux OEM)',
  '[{"label":{"fa":"رزوه فیلتر روغن","tr":"Yağ Filtresi Diş Ölçüsü","en":"Oil Filter Thread"},"value":"M20 x 1.5 (1.3 Bar Bypass)"},{"label":{"fa":"دقت فیلتراسیون","tr":"Filtrasyon Hassasiyeti","en":"Filtration Efficiency"},"value":"99.6% @ 15 Microns"},{"label":{"fa":"کد فنی اصلی رنو","tr":"Orijinal OEM Kodu","en":"Genuine OEM Code"},"value":"152089599R / 8200768913"}]',
  14.00, 910000, 483.00, 0, 64, 170, '/assets/renault/prod_sandero_filter.webp', 'filters', 1, 1
),
(
  (SELECT id FROM vehicles WHERE slug = 'l90' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'brakes' LIMIT 1),
  'ren-402060010r',
  '402060010R',
  '410607115R,402064151R,DF4381S',
  'brakes',
  'l90,sandero,stepway,symbol,megane,talisman,koleos,safrane',
  'K4M 1.6 16V,M5Mt 1.6 TCe,2TR 2.5L,2ZV 2.5 V6',
  'دیسک ترمز ال ۹۰',
  'Renault L90 / Symbol Ön Havalandırmalı Fren Diski',
  'Ventilated Front Brake Rotor Disc (Renault L90 & Sandero)',
  'دیسک ترمز جلو خنک‌شونده آلیاژ کربن بالا ضد تاب‌برداشتن و ضد سوت مخصوص رنو ال ۹۰، ساندرو، استپوی، سیمبل و مگان.',
  'Yüksek karbonlu çift katmanlı, ısınmaya ve eğilmeye dayanıklı orijinal Renault ön havalandırmalı fren diski.',
  'High-carbon bi-metallic ventilated front brake rotor disc engineered for zero thermal warping and smooth braking.',
  'اصلی فرانسه (Renault Genuine)',
  'Avrupa OEM (Mais / Brembo Spec)',
  'EU OEM Spec (France / Spain)',
  '[{"label":{"fa":"قطر و ضخامت دیسک","tr":"Disk Çapı ve Kalınlık","en":"Rotor Diameter / Thickness"},"value":"280–296 mm / 24.0 mm Ventilated"},{"label":{"fa":"آلیاژ و پوشش","tr":"Alaşım ve Kaplama","en":"Metallurgy & Coating"},"value":"GG15HC High-Carbon Anti-Rust"},{"label":{"fa":"شماره فنی رنو","tr":"Renault OEM Kodu","en":"Renault OEM Ref"},"value":"402060010R / 7701207829"}]',
  88.00, 5720000, 3036.00, 0, 24, 160, '/assets/renault/prod_l90_disc.webp', 'brakes', 1, 1
),
(
  (SELECT id FROM vehicles WHERE slug = 'l90' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'suspension' LIMIT 1),
  'ren-543020058r',
  '543020058R',
  '543024726R,8200811407,KYB-338738',
  'suspension',
  'l90,sandero,stepway,duster,symbol,koleos,captur',
  'K4M 1.6 16V,F4R 2.0 16V,2TR 2.5L,H5Ft 1.2 TCe',
  'کمک فنر جلو ال ۹۰',
  'Renault L90 / Stepway & Duster Gazlı Ön Amortisör',
  'Front Gas-Pressurized Shock Absorber Strut (L90 & Duster)',
  'کمک‌فنر جلو گازی-روغنی فشار قوی اصلی تندر ۹۰ (ال ۹۰)، ساندرو، استپوی، داستر و کپچر با میله کروم سخت‌شده برای جذب کامل ضربات جاده.',
  'Ağır yol koşullarına dayanıklı gazlı ön amortisör; L90, Sandero, Stepway ve Duster modelleri için orijinal konfor.',
  'Heavy-duty nitrogen gas-charged twin-tube front shock absorber strut with hard-chrome piston rod for superior ride comfort.',
  'اصلی فرانسه / رومانی (Renault OEM)',
  'Orijinal Mais / Monroe OEM',
  'Renault OEM Genuine',
  '[{"label":{"fa":"نوع عملکرد کمک","tr":"Amortisör Tipi","en":"Damping System"},"value":"Twin-Tube Gas Pressurized"},{"label":{"fa":"قطر میله پیستون","tr":"Piston Mili Çapı","en":"Piston Rod Diameter"},"value":"22.0 mm Hard-Chrome"},{"label":{"fa":"محور نصب","tr":"Montaj Konumu","en":"Axle Position"},"value":"Front Left / Right Symmetric"}]',
  74.00, 4810000, 2553.00, 0, 19, 150, '/assets/renault/prod_l90_shock.webp', 'suspension', 1, 1
),
(
  (SELECT id FROM vehicles WHERE slug = 'megane' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'body' LIMIT 1),
  'ren-260109807r',
  '260109807R',
  '260605636R,7701063218,VALEO-043821',
  'body',
  'megane,talisman,fluence,safrane,scala,koleos,captur',
  'K4M 1.6 16V,F4R 2.0 16V,M5Mt 1.6 TCe,M4R 2.0',
  'چراغ جلو رنو مگان',
  'Renault Megane Mercekli Komple Ön Far Lambası',
  'Renault Megane Projector Headlamp Assembly (OEM Valeo)',
  'چراغ جلو کامل لنزدار (عدسی‌دار) فابریک رنو مگان، تالیسمان، فلوئنس و سفران با طلق پلی‌کربنات ضد زردشدگی و موتور تنظیم ارتفاع نور برقی.',
  'UV korumalı sararmayan polikarbonat camlı, elektrikli yükseklik ayar motorlu orijinal Valeo Renault Megane ön far.',
  'Genuine Valeo optical projector headlight assembly for Renault Megane, Talisman, and Fluence with UV-coated polycarbonate lens.',
  'اصلی فرانسه (Valeo Original)',
  'Fransa Orijinal (Valeo / Mais)',
  'Made in France (Valeo OEM)',
  '[{"label":{"fa":"سیستم اپتیکال","tr":"Optik Sistem","en":"Optical Assembly"},"value":"Ellipsoidal Projector + LED DRL"},{"label":{"fa":"موتور تنظیم نور","tr":"Seviye Motoru","en":"Beam Leveling"},"value":"Integrated Electric Actuator"},{"label":{"fa":"پوشش طلق","tr":"Cam Kaplaması","en":"Lens Coating"},"value":"Anti-UV Scratch-Resistant Hardcoat"}]',
  112.00, 7280000, 3864.00, 0, 14, 140, '/assets/renault/prod_megane_headlight.webp', 'alternator', 1, 1
),
(
  (SELECT id FROM vehicles WHERE slug = 'l90' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'engine' LIMIT 1),
  'ren-130c17529r',
  '130C17529R',
  '7701477023,130C13191R,CT1126WP1',
  'engine',
  'l90,sandero,stepway,megane,duster,symbol,fluence,scala',
  'K4M 1.6 16V,F4R 2.0 16V',
  'کیت کامل تسمه تایم و واترپمپ اصلی رنو',
  'Orijinal Renault Triger Kayışı ve Devirdaim Pompası Seti',
  'Genuine Renault OEM Timing Belt & Water Pump Kit',
  'شامل تسمه تایم ۱۳۲ دندانه تفلون، هرزگردهای فولادی و واترپمپ اصلی موتور K4M برای ال ۹۰، ساندرو، استپوی، مگان، داستر و سیمبل.',
  '132 dişli güçlendirilmiş triger kayışı, çelik gergi rulmanları ve K4M motor uyumlu orijinal su pompası seti.',
  'Includes 132-tooth reinforced PTFE timing belt, steel tensioner pulleys, and metal-gasket water pump for K4M engines.',
  'اصلی فرانسه (Renault Genuine Parts)',
  'Fransa Üretimi (Mais Orijinal)',
  'Made in France (Renault Genuine)',
  '[{"label":{"fa":"تعداد دندانه و عرض","tr":"Diş Sayısı / Genişlik","en":"Teeth / Belt Width"},"value":"132 Teeth / 27.0 mm"},{"label":{"fa":"بازه تعویض استاندارد","tr":"Önerilen Değişim Aralığı","en":"Service Interval"},"value":"60,000 km / 4 Years"},{"label":{"fa":"کد فنی جایگزین","tr":"Alternatif OEM Kodu","en":"Cross-Reference OEM"},"value":"7701477023"}]',
  138.00, 8970000, 4761.00, 0, 24, 130, '/assets/renault/prod_timing_belt.webp', 'timing', 1, 1
),
(
  (SELECT id FROM vehicles WHERE slug = 'talisman' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'transmission' LIMIT 1),
  'ren-302057505r',
  '302057505R',
  '7701479062,306206219R,622316233',
  'transmission',
  'talisman,captur,megane,koleos,fluence,safrane,scala',
  'DC4 6DCT250 EDC,DW5 7DCT300 EDC,FK0 X-Tronic',
  'کیت کلاچ دوبل و گیربکس اتوماتیک EDC رنو',
  'Renault EDC Otomatik Şanzıman Çift Kavrama ve Rulman Seti',
  'EDC Dual-Clutch Pack & Transmission Actuator Kit',
  'مجموعه کلاچ خشک دوبل ۶ و ۷ سرعته اتوماتیک به همراه دوشاخه و بلبرینگ هیدرولیکی گیربکس تالیسمان، کپچر، مگان، فلوئنس و کولئوس.',
  'EDC 6 ve 7 ileri çift kavramalı şanzımanlar için komple kavrama tamburu, çatallar ve hidrolik rulman takımı.',
  'Complete dry dual-clutch drum assembly with engagement forks and concentric actuator bearings for Renault EDC gearboxes.',
  'اصلی آلمان / فرانسه (LuK / Renault OEM)',
  'Almanya Üretimi (LuK / Mais Orijinal)',
  'Made in Germany (LuK / Renault OEM)',
  '[{"label":{"fa":"سازگاری گیربکس","tr":"Uyumlu Şanzıman Tipi","en":"Transmission Code"},"value":"Renault EDC DC4 / DW5"},{"label":{"fa":"قطر صفحه کلاچ","tr":"Kavrama Çapı","en":"Clutch Disc Diameter"},"value":"215 mm / Dual Friction"},{"label":{"fa":"تجهیزات همراه","tr":"Set İçeriği","en":"Kit Contents"},"value":"Clutch Drum + Fork A/B + Bearings"}]',
  495.00, 32175000, 17077.50, 0, 9, 120, '/assets/renault/prod_edc_clutch.webp', 'clutch', 1, 1
),
(
  (SELECT id FROM vehicles WHERE slug = 'l90' LIMIT 1),
  (SELECT id FROM categories WHERE slug = 'filters' LIMIT 1),
  'ren-214100063r',
  '214100063R',
  '8200735039,214104318R,NRF-53814',
  'filters',
  'l90,sandero,stepway,duster,symbol,talisman,koleos,fluence,safrane,scala,captur',
  'K4M 1.6 16V,F4R 2.0 16V,M5Mt 1.6 TCe,2TR 2.5L',
  'پنل کنترل تهویه و رادیاتور کولر اصلی رنو',
  'Renault Dijital Klima Kontrol Paneli ve Soğutma Radyatörü',
  'Renault Digital Climate Control A/C Module & Condenser',
  'مجموعه پنل دیجیتال سیستم تهویه مطبوع و رادیاتور خنک‌کننده آلومینیومی فابریک رنو با عملکرد فوق‌العاده در مناطق گرمسیر برای کلیه خودروهای رنو.',
  'Sıcak iklim koşulları için güçlendirilmiş dijital klima kontrol ünitesi ve yüksek verimli alüminyum soğutma peteği.',
  'OEM digital automatic climate control unit and high-efficiency brazed aluminum A/C cooling condenser for Renault vehicles.',
  'اصلی فرانسه / ترکیه (Valeo OEM)',
  'Bursa Valeo / Mais Orijinal Üretim',
  'Made in France / Turkey (Valeo OEM)',
  '[{"label":{"fa":"استاندارد گاز مبرد","tr":"Soğutucu Gaz Tipi","en":"Refrigerant Spec"},"value":"R134a / R1234yf Dual-Spec"},{"label":{"fa":"فشار تست هیدرولیک","tr":"Test Basıncı","en":"Pressure Tested"},"value":"2.5 Bar Leak-Verified"},{"label":{"fa":"ساختار شبکه","tr":"Malzeme Yapısı","en":"Material Construction"},"value":"3003 Aluminum + Digital LIN-Bus"}]',
  98.00, 6370000, 3381.00, 0, 22, 110, '/assets/renault/prod_ac_radiator.webp', 'radiator', 1, 1
);
