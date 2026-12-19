/**
 * The few places the Android app behaves differently from the website.
 *
 * The game is one web build in both. Capacitor wraps it for Android and
 * `Capacitor.isNativePlatform()` is the only switch: in a browser every export
 * here is a no-op, so nothing calls into a plugin that has no native side.
 *
 * Kept to three things the WebView cannot do on its own: hiding the launch
 * splash once the first frame is painted, matching the status-bar icons to the
 * in-app theme, and routing the system back gesture through the app's own
 * screens instead of closing the activity.
 */

import { App } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import type { Theme } from '../game/preferences';

/** True inside the Android (or any Capacitor) shell, false in a browser. */
export const isNativeApp = Capacitor.isNativePlatform();

/**
 * One-time setup at boot, before the first render.
 *
 * `kk-native` on <html> lets the stylesheet turn off browser-isms that make a
 * WebView feel like a web page (tap flashes, long-press text selection,
 * overscroll glow) without changing the website. The splash is held until the
 * second animation frame, which is after React's first paint, so the app never
 * flashes an empty page between the splash and the cover.
 */
export function initNativeShell(): void {
  if (!isNativeApp) return;
  document.documentElement.classList.add('kk-native');
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      void SplashScreen.hide().catch(() => {});
    }),
  );
}

/**
 * Point the status- and navigation-bar icons at the palette in use.
 *
 * The page draws under both bars, so their icons sit on the app's own
 * background. A player who picks Dark on a phone in light mode would otherwise
 * get dark icons on a dark page. Capacitor's naming is by background: `Dark`
 * means light icons for a dark page.
 */
export function syncSystemBars(theme: Theme): void {
  if (!isNativeApp) return;
  const style =
    theme === 'dark'
      ? SystemBarsStyle.Dark
      : theme === 'light'
        ? SystemBarsStyle.Light
        : SystemBarsStyle.Default;
  void SystemBars.setStyle({ style }).catch(() => {});
}

/**
 * Take over the system back button / gesture. Returns the unsubscribe.
 *
 * Registering a listener replaces Capacitor's default (WebView history, then
 * finish the activity), so the handler is responsible for every press; call
 * `leaveApp` when there is nothing left inside the app to go back from.
 */
export function onBackButton(handler: () => void): () => void {
  if (!isNativeApp) return () => {};
  const registration = App.addListener('backButton', handler);
  return () => {
    void registration.then((handle) => handle.remove());
  };
}

/**
 * Back from the title screen: send the app to the background, as Android does
 * for a root activity, rather than killing it. The saved game is in storage
 * either way, but this keeps the process warm for the next launch.
 */
export function leaveApp(): void {
  if (!isNativeApp) return;
  void App.minimizeApp().catch(() => {});
}
