/**
 * Runtime environment config.
 *
 * Web (same-origin): the API lives at the same origin the app is served
 * from, so the base is "".
 *
 * Native (Capacitor): static assets are bundled on-device while the API
 * lives on the deployed backend. The build script bakes the backend URL
 * into `www/index.html` as `window.OPTIMICSE_API_BASE`; here we read it
 * so every request targets the live server.
 */
export function apiBase() {
  if (typeof window !== "undefined" && window.OPTIMICSE_API_BASE) {
    return window.OPTIMICSE_API_BASE.replace(/\/$/, "");
  }
  return "";
}