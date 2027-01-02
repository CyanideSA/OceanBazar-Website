# Blooming Buy Native Mobile Apps (`storefront-mobile` & `admin-crm-mobile`)

Two standalone, production-ready native apps sharing one typed monorepo core (`@bloomingbuy/shared-core` & `@bloomingbuy/design-system`), wired directly to the live Contabo backend at `https://api.bloomingbuy.shop/api`.

| App | Package / Bundle ID | Theme | Distribution |
| --- | --- | --- | --- |
| **Blooming Buy** (Storefront) | `com.bloomingbuy.store` | Warm Ivory Light-Only (`#FAF8F4` / `#4B004B` / `#C9A86A`) | Public Google Play Store & Apple App Store |
| **Blooming Buy Admin** (Admin CRM) | `com.bloomingbuy.admin` | Light & Dark Toggle | **Private Invite-Only** (Google Play Internal/Closed Track + Apple Unlisted / TestFlight — invisible to shoppers) |

---

## Key Features Implemented

### 1. Blooming Buy Store (`mobile/apps/storefront-mobile`)
- **First-Launch Language Welcome Modal**: 1-second Warm Ivory luxury prompt (`বাংলা নাকি English?`), persisted in `SecureStore`, switchable anytime in Account → Settings.
- **Combined Personal + Verified Wholesale Mode**: Personal shopping by default; once Admin CRM approves a wholesale account (`userType === 'wholesale'`), a **`Personal | Wholesale`** switcher automatically unlocks at the top of Home & Shop.
- **Blooming Blog**: Auto-sliding Homepage carousel, `/blog` Hub + Group Libraries, **50%-volume auto-starting native video** (customer adjustable), **"Shop This Post"** product rail, bidirectional **"Featured in Blooming Blog"** on Product Detail, and logged-in Customer Comments.
- **Luxury Checkout**: Cash on Delivery (COD) only, dynamic live VAT breakdown from Contabo (`taxInclusive` / `vatRatePercent`), coupons, mandatory policy consent, and **zero WhatsApp / zero SSLCommerz**.
- **In-App & Store Updates**: **Account → App Updates** supports both `$0/mo` self-hosted Contabo OTA updates and Google Play / App Store updates (user's choice).

### 2. Blooming Buy Admin CRM (`mobile/apps/admin-crm-mobile`)
- **Private Staff Security**: Zero public signup, mandatory Admin Login + TOTP 2FA, optional Face ID / Fingerprint biometric shield, dynamic 4G/5G device header (`X-Client-Platform: mobile` + `X-Device-Id`).
- **5 Daily Ops Tabs**: Live Pulse Dashboard, COD Orders + Courier Dispatch (`Pathao / Steadfast / RedX / Paperfly / Manual`) + 1-page Blooming Buy Logo-Only PDF Invoice share, Unified Inbox (Live Chat, Tickets, Returns, Blooming Blog Comment Moderation), Camera-First Catalog (SKU Barcode Scanner + Cloudinary Photo Upload + Stock Stepper), and RBAC-gated Command Hub (Wholesale Approvals, Finance & VAT Policy, Blooming Blog, Flash Sales, Coupons, Brevo Email Logs, Audit Logs, Mobile App Updates Control).

---

## $0/mo Build & Release Options (100% Owner-Controlled)

### Option A — GitHub Actions CI (`$0/mo`, Recommended)
1. Push your branch to GitHub.
2. Add optional signing secrets in **GitHub Repo → Settings → Secrets → Actions**:
   - `STORE_GOOGLE_SERVICES_JSON_B64` / `ADMIN_GOOGLE_SERVICES_JSON_B64` (base64 of Firebase `google-services.json`)
   - `STORE_KEYSTORE_B64` / `ADMIN_KEYSTORE_B64` (base64 of your Android `.keystore`)
   - `ANDROID_KEY_ALIAS`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_PASSWORD`
3. Open **GitHub → Actions → Build Blooming Buy Android App → Run workflow**, choose `storefront-mobile` or `admin-crm-mobile` and `apk` (direct phone install) or `aab` (Google Play upload).

### Option B — Local Android Gradle Build (`$0/mo`, Offline)
```bash
cd mobile
npm install --legacy-peer-deps
cd apps/storefront-mobile
npx expo prebuild --platform android --clean
cd android && ./gradlew assembleRelease   # or ./gradlew bundleRelease for .aab
```

### Option C — EAS Free Tier (`$0/mo`, 30 cloud builds/month under your own Expo account)
```bash
cd mobile/apps/storefront-mobile
npx eas login
npm run eas:android      # Play Store .aab
npm run eas:android:apk  # Direct test .apk
```

---

## Keeping Admin CRM Strictly Private (Zero Shopper Access)
1. **Google Play Console**: Create a separate app entry for `com.bloomingbuy.admin` and publish **ONLY** to an **Internal Testing** or **Closed Testing (Invite-Only Email List)** track — **never** promote to Production. Only whitelisted admin Google emails can see or download it.
2. **Apple App Store**: Distribute `com.bloomingbuy.admin` via **Unlisted App Distribution** (direct invite link only, hidden from App Store search) or **TestFlight**.
3. **Server-Side Lock**: Even if an APK were ever sideloaded by a non-admin, the app requires an Admin CRM account + mandatory TOTP 2FA and has zero customer login or signup path.

---

## Final Store Checklist Before First Play Store Upload
1. Download `google-services.json` from Firebase project `bloomingbuybd` for `com.bloomingbuy.store` (and `com.bloomingbuy.admin`) and save to each app directory (or GitHub Secrets).
2. Add your Firebase Admin Service Account JSON to Contabo `/root/bloomingbuy/.env` as `FIREBASE_SERVICE_ACCOUNT_JSON` (or `FIREBASE_SERVICE_ACCOUNT_PATH`) so FCM push notifications deliver to phones.
3. After Google Play App Signing generates your SHA-256 fingerprint, replace `REPLACE_WITH_GOOGLE_PLAY_APP_SIGNING_SHA256_FINGERPRINT` in `frontend/public/.well-known/assetlinks.json`.
4. To push instant `$0/mo` OTA updates to installed apps:
   ```bash
   cd mobile
   node scripts/publish-ota.mjs --app store --otaVersion 1.0.0-ota.2 --notesEn "UI polish" --notesBn "ডিজাইন আপডেট"
   ```
