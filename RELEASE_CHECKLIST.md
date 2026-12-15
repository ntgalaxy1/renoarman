# Release Checklist & Packaging Guide — Renoarman / رنوآرمان

Follow this repeatable checklist after every code or asset change to build and deploy both the **cPanel Website Release (`.zip`)** and the **Android Store Releases (Google Play & Cafe Bazaar)**.

---

## 1. Pre-Release Quality & Security Checks

- [ ] Run TypeScript type check & unit tests:
  ```bash
  npm run lint
  npm test
  ```
- [ ] Verify trilingual UI (`fa`, `tr`, `en`), RTL/LTR switching, `/admin` route isolation, zero duplicated sections, and zero horizontal overflow (`320px+`).
- [ ] Confirm zero secrets are embedded in `src/`, `dist/`, `twa-manifest.json`, or `capacitor.config.json`:
  - Database credentials live **only** in cPanel server environment variables or an unbundled `.env` outside `public_html`.
  - Android keystore credentials live **only** in gitignored `android/keystore.properties` or CI env vars (`ANDROID_KEYSTORE_*`).

---

## 2. Website Upload Package (`.zip` Ready for Hosting / cPanel)

### Build & Package Command
```bash
npm run release:web
```
This runs the production Vite build, verifies **0 broken asset paths**, strips dev clutter (`node_modules/`, `.git/`, tests, source maps, `.env`, unreferenced raw `.jpg` files), and generates:
- **`release/renoarman-web-release.zip`**

### Clean Deployable Package Structure (`renoarman-web-release.zip`)
```text
renoarman-web-release.zip
├── .htaccess                      # Apache SPA fallback (/ & /admin), /api/* PHP pass-through, WebP cache & secret protection
├── .well-known/
│   └── assetlinks.json            # Android Digital Asset Links (replace SHA-256 fingerprints before Play launch)
├── index.html                     # Production SPA entry point
├── manifest.webmanifest           # PWA manifest
├── sw.js & workbox-*.js           # Service worker for offline shell + WebP/API caching
├── icon.svg                       # Vector icon
├── apple-touch-icon.png           # iOS home screen icon
├── pwa-192x192.png                # PWA / Android launcher icon
├── pwa-512x512.png                # High-res PWA / store icon
├── pwa-maskable-512x512.png       # Adaptive maskable Android icon
├── assets/
│   ├── *.js & *.css               # Code-split, minified Vite bundles (no sourcemaps)
│   ├── aistudio/
│   │   └── hero_renoarman.webp    # Optimized WebP hero banner
│   └── renault/
│       ├── car_renault_*.webp     # 12 lightweight WebP Renault model visuals
│       ├── cat_*.webp             # 7 lightweight WebP category visuals
│       ├── prod_*.webp            # Optimized WebP spare part visuals
│       ├── badge_*.webp           # 3 assurance badges
│       └── renoarman-logo.svg     # Standalone brand vector logo
├── api/                           # PHP 8+ PDO MySQL backend endpoints
│   ├── config.php & db.php
│   ├── auth/                      # register, login, forgot-password, reset-password
│   ├── parts/                     # paginated list.php (LIMIT/OFFSET)
│   ├── profile/                   # update.php
│   ├── orders/                    # create.php, list.php
│   ├── suppliers/                 # apply.php
│   └── admin/                     # role-protected parts, orders, suppliers endpoints
└── database/                      # Protected from HTTP access by .htaccess
    ├── schema.sql                 # Import once in cPanel phpMyAdmin
    └── cpanel.env.example         # Reference template for cPanel DB env vars
```

### cPanel Deployment Steps (`public_html`)
1. Open **cPanel -> File Manager -> `public_html`**.
2. Upload **`release/renoarman-web-release.zip`** and click **Extract**.
3. Open **phpMyAdmin**, select your MySQL database, and import `database/schema.sql` (then delete `database/` from `public_html` once imported).
4. Configure your MySQL credentials (`DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS`, `JWT_SECRET`, `ADMIN_EMAIL`) via cPanel environment variables or server-side config outside `public_html` using `database/cpanel.env.example` as reference.
5. Verify in a browser:
   - `https://yourdomain.com/` loads cleanly in `fa` / `tr` / `en` with WebP images and zero console errors.
   - `https://yourdomain.com/admin` loads the isolated admin dashboard.
   - `https://yourdomain.com/api/parts/list.php?lang=fa&page=1&limit=8` returns valid paginated JSON.
   - `https://yourdomain.com/.well-known/assetlinks.json` returns `200 OK` JSON.

---

## 3. Capacitor Android Wrapper Release Packaging (Google Play & Cafe Bazaar)

The native Capacitor Android project is initialized in `android/` with:
- **App Name:** `Renoarman | رنوآرمان` (`android/app/src/main/res/values/strings.xml`)
- **Application ID / Package ID:** `com.renoarman.store`
- **Version:** `versionCode 100001` / `versionName "10.0.1"` (kept aligned across `android/app/build.gradle` and `twa-manifest.json`)
- **Icon & Splash:** Matte `#0D0D0D` adaptive launcher icon (`@drawable/ic_launcher_foreground`) and dark splash theme (`values/styles.xml`)
- **Verified HTTPS App Links:** `android:autoVerify="true"` for `https://renoarman.com/` matching `/.well-known/assetlinks.json`
- **Store Product Flavors:** `googlePlay` and `cafeBazaar` configured in `android/app/build.gradle`
- **Automated Archives:** `npm run release:all` produces `release/renoarman-github.zip`, `release/renoarman-web-release.zip`, and `release/renoarman-android-v10.0.1.zip`

### Pre-Build Setup (One-Time)
1. Generate an upload keystore (store safely outside git):
   ```bash
   keytool -genkeypair -v -keystore android-release/upload-keystore.jks \
     -alias renoarman-release -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Copy `android-release/keystore.properties.example` to `android/keystore.properties` (gitignored) and enter your keystore path, alias, and passwords — or supply `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` in CI.
3. Replace the SHA-256 placeholders in `public/.well-known/assetlinks.json` with your Google Play App Signing and Cafe Bazaar release certificate SHA-256 fingerprints, then re-run `npm run release:web` and upload to your domain.

### Capacitor Android Wrapper Build Commands
```bash
# 1. Build latest production frontend & sync into Android wrapper
npm run build && npx cap sync android
# (Shortcut: npm run release:android:sync)

# 2. Google Play — Signed Android App Bundle (.aab)
cd android && ./gradlew bundleGooglePlayRelease
# (Shortcut: npm run release:android:play)
# Output: android/app/build/outputs/bundle/googlePlayRelease/app-googlePlay-release.aab

# 3. Cafe Bazaar — Signed App Bundle (.aab) & Release APK (.apk)
cd android && ./gradlew bundleCafeBazaarRelease assembleCafeBazaarRelease
# (Shortcut: npm run release:android:bazaar)
# Outputs:
#   android/app/build/outputs/bundle/cafeBazaarRelease/app-cafeBazaar-release.aab
#   android/app/build/outputs/apk/cafeBazaar/release/app-cafeBazaar-release.apk
```

---

## 4. Automated Post-Change Release Checklist

Run the automated post-change verifier after every code or asset edit:
```bash
npm run release:check
```

- [ ] Run `npm run lint`, `npm test`, and `npm run release:web` after every change.
- [ ] Sync Android wrapper via `npm run build && npx cap sync android`.
- [ ] Extract `release/renoarman-web-release.zip` into cPanel `public_html` and verify `/`, `/admin`, `/api/parts/list.php`, and `/.well-known/assetlinks.json` over HTTPS.
- [ ] Confirm zero secrets (database passwords, API keys, or keystore credentials) exist in `dist/`, `release/`, or tracked Android configs.
- [ ] Increment Android `versionCode` (and `versionName` as needed) in `android/app/build.gradle` and `twa-manifest.json`, then upload the signed `.aab` (`bundleGooglePlayRelease`) to **Google Play Console** and the signed `.aab` / `.apk` (`bundleCafeBazaarRelease` / `assembleCafeBazaarRelease`) to **Cafe Bazaar Developer Panel**.

