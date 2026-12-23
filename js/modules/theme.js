/** Dark by default, like the app. A choice in Settings is kept on this device for each account. */
import { userKey } from "./state.js";

// Resolved per call so that switching accounts reads the right preference.
function prefKey() {
  return userKey("theme");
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
  return readPref() === "light" ? "light" : "dark";
}

export function applyTheme() {
  document.documentElement.classList.toggle("theme-light", currentMode() === "light");
}

export function setMode(mode) {
  writePref(mode);
  applyTheme();
}
