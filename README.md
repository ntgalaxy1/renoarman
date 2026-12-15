# RENOARMAN (رنوآرمان) — Renault OEM Spare Parts Storefront, Admin Panel & Android App

Trilingual (`fa` RTL, `tr` LTR, `en` LTR) Renault genuine spare parts e-commerce storefront (`renoarman.ir`), isolated `/admin` PHP 8+ PDO + MySQL management console, PWA, and Capacitor Android app (`com.renoarman.store`) for **Google Play** and **Cafe Bazaar**.

---

## 1. GitHub Repository Structure

```text
renoarman/
├── .github/
│   └── workflows/
│       └── release.yml                # Automated CI/CD: builds Web ZIP + Google Play AAB + Cafe Bazaar AAB/APK & publishes GitHub Releases
├── src/                               # React + TypeScript + Tailwind frontend (Storefront + isolated /admin console)
│   ├── components/                    # Modular UI & src/components/admin/* management views
│   ├── data/                          # Renault 12-model catalog & trilingual copy (fa, tr, en)
│   ├── services/                      # API client (live PHP PDO backend + preview storage fallback)
│   ├── types/                         # Shared TypeScript interfaces
│   └── utils/                         # Pure logic + unit tests (*.test.ts)
├── public/
│   ├── .htaccess                      # Apache SPA routing (/ & /admin), /api/* pass-through, WebP cache & secret protection
│   ├── .well-known/assetlinks.json    # Android Digital Asset Links (App Links verification)
│   ├── api/                           # PHP 8+ PDO MySQL REST API (auth, parts, categories, orders, payments, admin/*)
│   └── assets/                        # Optimized lightweight WebP/SVG visuals
├── database/
│   ├── schema.sql                     # Full MySQL utf8mb4 schema (users, admin_users, categories, parts, orders, payments, logs)
│   └── cpanel.env.example             # Reference template for server-side DB & auth secrets (never commit real .env)
├── android/                           # Capacitor Android project (com.renoarman.store, googlePlay + cafeBazaar flavors)
├── android-release/                   # Signing template & 1-click local build scripts (never commit real .jks or passwords)
├── scripts/                           # Automated packaging, verification, version-bump & local keystore helpers
│   ├── package-web-release.mjs        # Builds clean cPanel public_html ZIP (release/renoarman-web-release.zip)
│   ├── package-android-release.mjs    # Builds clean Android Studio project ZIP (release/renoarman-android-vX.Y.Z.zip)
│   ├── package-github-repo.mjs        # Builds clean GitHub repository archive (release/renoarman-github.zip)
│   ├── post-change-release-check.mjs  # Runs lint, tests, packaging, secret/asset audit, SHA256SUMS & RELEASE_NOTES
│   ├── bump-version.mjs               # Synchronizes versionName & versionCode across package.json, Gradle & TWA manifest
│   ├── auto-build-android.mjs         # One-command local Web + APK + AAB builder
│   └── generate-upload-keystore.mjs   # Local RSA 2048-bit upload keystore generator (stays gitignored)
├── .gitignore                         # Blocks node_modules/, dist/, release/, .env*, keystore.properties, *.jks, *.apk, *.aab
├── capacitor.config.json              # Capacitor native app metadata (com.renoarman.store)
├── twa-manifest.json                  # Synchronized Trusted Web Activity metadata
└── RELEASE_CHECKLIST.md               # Complete step-by-step release & store upload guide
```

---

## 2. Where Every Release Artifact Lives (GitHub Releases)

Every push to `main` / `master`, tag `v*`, or manual run of **Actions -> Renoarman — Automated Web & Android Release Pipeline** automatically builds, verifies, checksums, and publishes all deployable artifacts directly to **GitHub -> Releases** (e.g., `v10.0.1`) AND saves them in **Actions -> Workflow Artifacts** (90-day retention):

| Target Platform | Artifact Filename in GitHub Releases | Purpose |
| --- | --- | --- |
| **Website (cPanel `public_html`)** | `renoarman-web-release.zip` & `renoarman-web-release-vX.Y.Z.zip` | Extract straight into `public_html/` on cPanel |
| **Google Play Store** | `renoarman-google-play-vX.Y.Z.aab` | Signed Android App Bundle for Google Play Console |
| **Cafe Bazaar (AAB)** | `renoarman-cafe-bazaar-vX.Y.Z.aab` | Signed Android App Bundle for Cafe Bazaar Pishkhan |
| **Cafe Bazaar (APK)** | `renoarman-cafe-bazaar-vX.Y.Z-release.apk` | Signed Release APK for Cafe Bazaar Pishkhan |
| **Direct Phone QA Install** | `renoarman-vX.Y.Z-installable.apk` | Direct install APK for Android device verification |
| **Android Studio Archive** | `renoarman-android-project-vX.Y.Z.zip` | Synced native Capacitor Android project |
| **Integrity Verification** | `renoarman-vX.Y.Z-SHA256SUMS.txt` | SHA-256 hashes for verifying downloads |

---

## 3. One-Time GitHub Secrets Setup (Signed Store Releases & Optional Auto-Deploy)

Configure these under **GitHub Repository -> Settings -> Secrets and variables -> Actions**:

### Required for Signed Google Play & Cafe Bazaar Builds
Generate a local keystore once via `npm run android:keystore` (never commit the `.jks` file!) and add:
- `ANDROID_KEYSTORE_BASE64` — Base64-encoded contents of `upload-keystore.jks`
- `ANDROID_KEYSTORE_PASSWORD` — Keystore store password
- `ANDROID_KEY_ALIAS` — Key alias (e.g., `renoarman-upload`)
- `ANDROID_KEY_PASSWORD` — Key password

### Optional for Automatic cPanel Website Deployment
- `CPANEL_FTP_SERVER` — cPanel FTP/FTPS hostname (e.g., `ftp.renoarman.ir`)
- `CPANEL_FTP_USERNAME` — cPanel FTP account username
- `CPANEL_FTP_PASSWORD` — cPanel FTP account password
- `CPANEL_FTP_DIR` — Target directory (defaults to `/public_html/`)

---

## 4. Common Commands

```bash
# Run TypeScript check + all unit tests + build Web/Android/GitHub ZIPs + secret audit
npm run release:all

# Bump versionName & versionCode cleanly before a new store release
npm run version:bump -- patch
# Or specify explicit versionName and versionCode:
npm run version:bump -- 10.0.2 100002

# Push tagged release to trigger GitHub Actions Release Pipeline
git tag v10.0.2 && git push --follow-tags
```

See [`RELEASE_CHECKLIST.md`](./RELEASE_CHECKLIST.md) for detailed **cPanel `public_html`**, **Cafe Bazaar**, and **Google Play** upload steps.
