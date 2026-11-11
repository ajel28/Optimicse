/**
 * Username support.
 *
 * Lookup helpers for the per-account username: validation-friendly
 * normalization plus an availability check against the sync server
 * (used at signup and when editing the profile handle).
 */

import { apiBase } from "./config.js";

export const USERNAME_RE = /^[a-zA-Z0-9._-]{3,20}$/;

export function normalizeUsername(value) {
  return String(value || "").trim().toLowerCase();
}

/**
 * Ask the server whether a username is free.
 * @param {string} name
 * @param {string} [exclude] own username to ignore (profile edits)
 * @returns {Promise<{valid: boolean, available: boolean}|null>} null
 *   when the server is unreachable (treat as "don't know").
 */
export async function checkUsername(name, exclude = "") {
  const normalized = normalizeUsername(name);
  if(normalized&&normalized===normalizeUsername(exclude))return {valid:true,available:true};
  if (!USERNAME_RE.test(normalized)) {
    return { valid: false, available: false };
  }
  try {
    const qs = exclude ? `?exclude=${encodeURIComponent(exclude)}` : "";
    const res = await fetch(`${apiBase()}/api/username/${encodeURIComponent(normalized)}${qs}`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.warn("Username check failed:", err);
    return null;
  }
}