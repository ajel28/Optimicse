/**
 * Capacitor native bridge (additive).
 *
 * Everything in this module is a no-op on the web — the app behaves
 * identically with or without the native wrapper. When running inside
 * a Capacitor shell on iOS / Android the helpers lean on the installed
 * Capacitor plugins and degrade gracefully (null / no-op) when a plugin
 * is missing, so the web bundle never depends on native code.
 */

export function isNative() {
  return (
    typeof window !== "undefined" &&
    !!window.Capacitor &&
    typeof window.Capacitor.isNativePlatform === "function" &&
    window.Capacitor.isNativePlatform()
  );
}

/**
 * Take / pick a profile photo through the native camera or gallery.
 *
 * Requires the `@capacitor/camera` plugin in the native shell.
 * @returns {Promise<{dataUrl: string, mediaType: string}|null>}
 */
export async function pickPhoto() {
  const Camera = window.Capacitor?.Plugins?.Camera;
  if (!isNative() || !Camera) return null;

  try {
    const res = await Camera.getPhoto({
      resultType: "dataUrl",
      source: "PROMPT",
      correctOrientation: true,
      quality: 85,
      width: 1024,
    });
    if (!res || !res.dataUrl) return null;
    return { dataUrl: res.dataUrl };
  } catch (err) {
    console.warn("Native photo pick cancelled/failed:", err);
    return null;
  }
}

/**
 * Push-notification hook (placeholder).
 *
 * Wire the `@capacitor/push-notifications` plugin here once a push
 * relay exists on the backend; until then this is a documented seam.
 */
export async function setupPushNotifications() {
  if (!isNative()) return;
  const PushNotifications = window.Capacitor?.Plugins?.PushNotifications;
  if (!PushNotifications) return;
  await PushNotifications.requestPermissions();
  await PushNotifications.register();
}