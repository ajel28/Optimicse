/**
 * Theme (light/dark) management.
 *
 * Modes:
 *   "dark"   — apply .theme-light? no (dark is the :root default)
 *   "light"  — add .theme-light to <html>
 *
 * A per-account preference is stored in localStorage (keyed the same
 * way as other per-user data). When no preference is set, the OS
 * `prefers-color-scheme` decides; if the OS preference changes while
 * the user has not overridden, the theme follows live.
 */

import { userKey } from "./state.js";

// Resolve the preference key per call so switching users mid-session
// reads/writes the correct account's theme.
function prefKey() {
  return userKey("theme");
}

function systemPrefers() {
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function readPref() {
  try {
    return localStorage.getItem(prefKey());
  } catch (e) {
    return null;
  }
}

function writePref(mode) {
  try {
    localStorage.setItem(prefKey(), mode);
  } catch (e) {
    /* non-fatal */
  }
}

export function currentMode() {
  const pref = readPref();
  if (pref === "light" || pref === "dark") return pref;
  return systemPrefers();
}

export function apply() {
  const mode = currentMode();
  document.documentElement.classList.toggle("theme-light", mode === "light");
  document.documentElement.dataset.theme = mode;
  syncButton();
  return mode;
}

export function toggle() {
  const next = currentMode() === "light" ? "dark" : "light";
  writePref(next);
  apply();
  syncMeta();
  return next;
}

export function reset() {
  try {
    localStorage.removeItem(prefKey());
  } catch (e) {
    /* non-fatal */
  }
  apply();
}

function syncButton() {
  const btn = document.querySelector("#theme-toggle");
  if (!btn) return;
  const mode = currentMode();
  btn.setAttribute("aria-pressed", String(mode === "dark"));
  btn.innerHTML = mode === "light" ? moonIconHtml() : sunIconHtml();
  const label = mode === "light" ? "Switch to dark theme" : "Switch to light theme";
  btn.setAttribute("aria-label", label);
  btn.title = label;
}

function sunIconHtml() {
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`;
}

function moonIconHtml() {
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/></svg>`;
}

// Keep the <meta name="theme-color"> in sync with the active theme.
const metaColor = document.querySelector('meta[name="theme-color"]');
export function syncMeta() {
  if (!metaColor) return;
  metaColor.setAttribute("content", getComputedStyle(document.documentElement).getPropertyValue("--bg-base").trim());
}

export function initTheme() {
  const mq = window.matchMedia("(prefers-color-scheme: light)");
  if (mq.addEventListener) {
    mq.addEventListener("change", () => {
      if (!readPref()) {
        apply();
        syncMeta();
      }
    });
  }
  apply();
  syncMeta();
}
