# HoldemLab iOS App (`apps/mobile`)

Capacitor 7 + Swift Package Manager (SPM) iOS wrapper around the static Next.js export in `apps/web/out/`.

- **Bundle ID**: `com.holdemlab.app`
- **URL Scheme**: `holdemlab://auth-callback` (for optional Supabase Email Magic Link sync)
- **Zero engine changes**: All poker math, bots, advisor grading, and IndexedDB v2 schemas stay in `@holdem/poker-engine` and `@holdem/web`.
- **Web deploy isolation**: `@capacitor/*` dependencies live only in `apps/mobile/package.json`. `apps/web/src/lib/platformBridge.ts` safely detects `window.Capacitor` at runtime.

---

## 1. Local Windows Commands

From the repo root (`C:\Users\robjw\Projects\HoldemWeb`):

```bat
scripts\run-npm.bat run mobile:sync
```

This builds `@holdem/poker-engine`, exports `@holdem/web` to `apps/web/out/`, and syncs the bundle + plugins into `apps/mobile/ios/App/`.

To regenerate opaque iOS AppIcons, splash screens, and PWA icons:

```bat
node scripts/generate-ios-assets.mjs
```

---

## 2. Personal Testing on iPhone (Free Apple ID — Windows Only)

No Mac and no paid Apple Developer account required:

1. Push this repo to **GitHub**.
2. Open **Actions → Build iOS App → Run workflow**.
3. Leave **mode** set to **`unsigned`** and click **Run workflow**.
4. When the `macos-latest` build finishes (~3–5 minutes), download the **`HoldemLab-unsigned-ipa`** artifact and unzip **`HoldemLab-unsigned.ipa`**.
5. Install it onto your iPhone from Windows using **Sideloadly** (https://sideloadly.io) or **AltStore** (https://altstore.io):
   - Connect your iPhone via USB and install iTunes/iCloud (non-Microsoft Store version if required by Sideloadly).
   - Sign in with a free Apple ID and sideload `HoldemLab-unsigned.ipa`.
   - On your iPhone, go to **Settings → General → VPN & Device Management**, tap your Apple ID profile, and tap **Trust**.
   - Launch **HoldemLab**! Free Apple ID builds remain signed for **7 days** (re-run Sideloadly / AltStore refresh to renew).

---

## 3. Switching to TestFlight & Apple App Store Later

Once you enroll in the Apple Developer Program (\$99/year):

1. Register App ID `com.holdemlab.app`, create an **Apple Distribution** certificate (`.p12`), an **App Store** provisioning profile (`.mobileprovision`), and an **App Store Connect API Key** (`.p8`).
2. Add these 7 **GitHub Actions secrets** in your repository settings:
   - `APPLE_CERT_P12_BASE64`
   - `APPLE_CERT_PASSWORD`
   - `APPLE_PROVISIONING_PROFILE_BASE64`
   - `APPLE_TEAM_ID`
   - `ASC_KEY_ID`
   - `ASC_ISSUER_ID`
   - `ASC_KEY_BASE64`
3. If using optional Supabase Cloud Sync, add **`holdemlab://auth-callback`** under **Supabase → Authentication → URL Configuration → Redirect URLs**.
   - Note: Google/GitHub OAuth buttons are automatically hidden on iOS to comply with Apple Guideline 4.8. Before public App Store submission with accounts enabled, also implement **In-App Account Deletion** (Apple Guideline 5.1.1(v)).
4. Run **Actions → Build iOS App → Run workflow** with **mode = `testflight`**. (Pushing a tag matching `ios-v*` builds an unsigned sideload `.ipa` artifact automatically.)
