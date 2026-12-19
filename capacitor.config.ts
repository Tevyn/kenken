import type { CapacitorConfig } from '@capacitor/cli';

/*
 * The Android shell around the web build (see docs/ANDROID.md).
 *
 * `appId` becomes the Play Store package name, and Google never lets a package
 * name change once an app is published. Change it here, before the first
 * upload, if you want a different one; after that it is permanent.
 */
const config: CapacitorConfig = {
  appId: 'com.tevyn.cagey',
  appName: 'Cagey',
  webDir: 'dist',
  android: {
    // Release builds must not be debuggable through chrome://inspect.
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      // Hidden by the app after its first paint (src/platform/native.ts), so
      // there is no blank frame between the splash and the title screen.
      launchAutoHide: false,
      launchFadeOutDuration: 200,
      showSpinner: false,
    },
    SystemBars: {
      // With `viewport-fit=cover` (index.html) on WebView 140+, the page draws
      // edge to edge and env(safe-area-inset-*) carries the bar sizes, which
      // the stylesheet pads with (index.css `--safe-*`). Older WebViews are
      // inset natively instead, with env() reading 0, so nothing is doubled.
      insetsHandling: 'native',
    },
  },
};

export default config;
