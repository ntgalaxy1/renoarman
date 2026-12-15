# Release Checklist & GitHub CI/CD Guide — Renoarman / رنوآرمان

Follow this repeatable checklist after every code or asset change so **all source files, website upload `.zip` archives, and signed Android release artifacts (Google Play & Cafe Bazaar)** are cleanly built, verified, and published in **GitHub Releases**.

---

## 1. Repository & Artifact Locations

| Item | Location | Tracked in Git? |
| --- | --- | --- |
| Frontend source (`fa`/`tr`/`en`, Storefront + `/admin`) | `src/` | Yes |
| PHP 8+ PDO MySQL APIs & Apache `.htaccess` | `public/api/`, `public/.htaccess`, `public/.well-known/assetlinks.json` | Yes |
| MySQL schema & env template | `database/schema.sql`, `database/cpanel.env.example` | Yes |
| Capacitor Android wrapper (`com.renoarman.store`) | `android/` | Yes (excluding `build/`, `.gradle/`, `assets/public/`) |
| Automated GitHub Actions release pipeline | `.github/workflows/release.yml` | Yes |
| Local build, check & version-bump scripts | `scripts/*.mjs` | Yes |
| Website upload `.zip` (`renoarman-web-release.zip`) | **GitHub Releases** & Actions Artifacts (`release/` locally) | No (`.gitignore`) |
| Google Play `.aab` & Cafe Bazaar `.aab` / `.apk` | **GitHub Releases** & Actions Artifacts (`release/` locally) | No (`.gitignore`) |
| Real secrets (`.env`, `keystore.properties`, `*.jks`) | **GitHub Secrets** / cPanel server env only | **NEVER** |

---

## 2. Automated Post-Change Release Workflow (Every Change)

### Step A — Bump Version (Required before each store upload)
```bash
npm run version:bump -- patch
# Or explicit: npm run version:bump -- 10.0.2 100002
```
This synchronizes `versionName` and `versionCode` across `package.json`, `android/app/build.gradle`, and `twa-manifest.json`.

### Step B — Run Local Verification & Packaging
```bash
npm run release:all
```
This automatically executes:
1. `npm run lint` (`tsc --noEmit`)
2. `npm test` (all unit test suites)
3. `npm run release:web` (Vite production build + 0 broken asset check -> `release/renoarman-web-release.zip`)
4. `npx cap sync android` (syncs latest production bundle into `android/`)
5. `npm run release:android:zip` & `npm run release:github`
6. Security & consistency audit (`.gitignore`, `.github/workflows/release.yml`, matching `com.renoarman.store` package ID and version, zero secrets in `dist/` or `release/`)
7. Generates `release/SHA256SUMS.txt` and `release/RELEASE_NOTES.md`

### Step C — Push to GitHub (Triggers Automated GitHub Release)
```bash
git add -A
git commit -m "Release v10.0.1"
git push origin main
# Optional explicit version tag:
git tag v10.0.1 && git push origin v10.0.1
```
GitHub Actions (`.github/workflows/release.yml`) automatically builds and publishes to **GitHub -> Releases (`v10.0.1`)**:
- `renoarman-web-release.zip` & `renoarman-web-release-v10.0.1.zip`
- `renoarman-google-play-v10.0.1.aab`
- `renoarman-cafe-bazaar-v10.0.1.aab`
- `renoarman-cafe-bazaar-v10.0.1-release.apk`
- `renoarman-v10.0.1-installable.apk`
- `renoarman-android-project-v10.0.1.zip`
- `renoarman-v10.0.1-SHA256SUMS.txt`

Verify integrity of any downloaded file with:
```bash
sha256sum -c renoarman-v10.0.1-SHA256SUMS.txt
```

---

## 3. cPanel (`public_html`) Website Upload Steps

1. Download **`renoarman-web-release.zip`** from the latest **GitHub Release** (or local `release/renoarman-web-release.zip`).
2. Open **cPanel -> File Manager -> `public_html`**.
3. Click **Upload**, select `renoarman-web-release.zip`, then right-click -> **Extract** into `public_html`.
4. **First-time database setup only:**
   - Open **phpMyAdmin**, select your MySQL database, and import `database/schema.sql`.
   - Delete `public_html/database/` after import.
   - Set server environment variables (`RENOARMAN_DB_HOST`, `RENOARMAN_DB_NAME`, `RENOARMAN_DB_USER`, `RENOARMAN_DB_PASS`, `RENOARMAN_AUTH_SECRET`) using `database/cpanel.env.example` as reference.
5. Verify live URLs over HTTPS:
   - `https://renoarman.ir/` — trilingual (`fa`, `tr`, `en`), RTL/LTR, WebP assets, zero horizontal overflow (`320px+`), zero admin controls.
   - `https://renoarman.ir/admin` — isolated Admin Management Panel (set your initial admin password on first visit).
   - `https://renoarman.ir/api/parts/list.php?lang=fa&page=1&limit=8` — valid JSON response.
   - `https://renoarman.ir/.well-known/assetlinks.json` — valid JSON `200 OK`.

> **Optional Automatic cPanel Deploy:** Add `CPANEL_FTP_SERVER`, `CPANEL_FTP_USERNAME`, `CPANEL_FTP_PASSWORD` (and optional `CPANEL_FTP_DIR`) in GitHub Repository Secrets to deploy `renoarman-web-release.zip` automatically after every GitHub Actions build.

---

## 4. Google Play & Cafe Bazaar Upload Steps

### One-Time Signing Setup
1. Generate a private upload keystore once locally:
   ```bash
   npm run android:keystore
   ```
   Back up `android-release/upload-keystore.jks` securely offline (it is gitignored and must NEVER be committed).
2. Add the 4 printed values to **GitHub -> Settings -> Secrets and variables -> Actions**:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
3. Add your Google Play App Signing and Cafe Bazaar release certificate SHA-256 fingerprints to `public/.well-known/assetlinks.json`.

### Uploading to Google Play Console
1. Download **`renoarman-google-play-v10.0.1.aab`** from **GitHub Releases**.
2. Open **Google Play Console -> Renoarman (`com.renoarman.store`) -> Release -> Production** (or Internal/Closed Testing).
3. Click **Create new release**, upload `renoarman-google-play-v10.0.1.aab`, confirm `versionCode` (`100001`) incremented above the prior upload, paste release notes, and click **Review release -> Start rollout**.

### Uploading to Cafe Bazaar Developer Panel (Pishkhan)
1. Download **`renoarman-cafe-bazaar-v10.0.1.aab`** (recommended) or **`renoarman-cafe-bazaar-v10.0.1-release.apk`** from **GitHub Releases**.
2. Open **Pishkhan Cafe Bazaar (`pishkhan.cafebazaar.ir`) -> Apps -> Renoarman (`com.renoarman.store`) -> New Release**.
3. Upload the signed `.aab` or `.apk` file, verify `versionCode` (`100001`) and `versionName` (`10.0.1`), add Persian changelog notes, and submit for review.
