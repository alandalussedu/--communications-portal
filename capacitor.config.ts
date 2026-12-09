import type { CapacitorConfig } from "@capacitor/cli"

// the website the live updates come from (same value as SITE_URL in src/config.ts)
const SITE = "https://alandalussedu.github.io/--communications-portal/"

/**
 * The iOS and Android apps wrap the same build as the website (dist/). Data comes
 * from Supabase exactly as on the site; nothing secret lives in the apps.
 * Android build: `npx vite build --mode android && npx cap sync android` (see ANDROID_SETUP.md).
 */
const config: CapacitorConfig = {
  appId: "sa.edu.andalus.portal",
  appName: "بوابة التواصل",
  webDir: "dist",
  ios: {
    // the page already pads for the notch and home bar (safe-area insets)
    contentInset: "never",
    backgroundColor: "#212178",
    preferredContentMode: "mobile",
  },
  android: {
    backgroundColor: "#212178",
    // the site is served from https://localhost inside the app; no plain http anywhere
    allowMixedContent: false,
  },
  plugins: {
    // Android edge to edge: the page already pads with env(safe-area-inset-*) (viewport-fit=cover)
    SystemBars: {
      insetsHandling: "css",
      initialViewportFitValueHint: "cover",
    },
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      backgroundColor: "#212178",
      showSpinner: false,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#212178",
      overlaysWebView: true,
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
    // Live updates (src/lib/liveUpdate.ts): our own check against app/update.json on the site.
    // Automatic checks and statistics are off, so nothing is sent to Capgo's servers.
    CapacitorUpdater: {
      autoUpdate: false,
      statsUrl: "",
      updateUrl: `${SITE}app/update.json`,
      channelUrl: `${SITE}app/update.json`,
      appReadyTimeout: 10000,
      responseTimeout: 60,
      autoDeleteFailed: true,
      autoDeletePrevious: true,
      resetWhenUpdate: true,
      keepUrlPathAfterReload: true,
    },
  },
}

export default config
