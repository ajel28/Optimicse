#!/usr/bin/env node
/**
 * Build the Capacitor web bundle (www/).
 *
 * Copies the static app shell (index.html, styles, JS) so the native
 * wrapper can serve it on-device, and bakes the backend API URL into
 * the copy so every request reaches the live server.
 *
 * Usage:  node scripts/build-www.mjs
 * Env:    OPTIMICSE_API_URL  default https://optimicse.onrender.com
 *
 * The web app is unaffected — this produces a standalone www/ tree only.
 */

import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url)) + "/..";
const API_URL = process.env.OPTIMICSE_API_URL || "https://optimicse.onrender.com";
const WWW = join(ROOT, "www");

await import("./build-public.mjs");
const shellFiles = ["index.html", "styles.css", "manifest.webmanifest", "sw.js"];
const shellDirs = ["css", "js", "assets"];

await rm(WWW, { recursive: true, force: true });
await mkdir(WWW, { recursive: true });

for (const f of shellFiles) {
  await cp(join(ROOT, f), join(WWW, f));
}
for (const d of shellDirs) {
  await cp(join(ROOT, d), join(WWW, d), { recursive: true });
}

// Bake the API base into the on-device copy. The module bundle reads
// it through js/modules/config.js (apiBase()).
let index = await readFile(join(WWW, "index.html"), "utf8");
index = index.replace(
  "<script type=\"module\"",
  `<script>window.OPTIMICSE_API_BASE = ${JSON.stringify(API_URL)};</script>\n  <script type="module"`
);
await writeFile(join(WWW, "index.html"), index);

console.log(`www/ built (${API_URL})`);
console.log("");
console.log("Next steps for the native shell:");
console.log("  npm i @capacitor/ios @capacitor/android @capacitor/camera @capacitor/push-notifications");
console.log("  npx cap add ios && npx cap add android");
console.log("  npx @capacitor/assets generate --iconBackground \"#0c0b13\"  # icons + splash");
console.log("  npx cap sync");
console.log("");
console.log("Auth0: add the native origins to Allowed Callback URLs / Logout URLs / Web Origins:");
console.log("  ios:                    capacitor://localhost");
console.log("  android:                https://localhost");
console.log("  (use the origin root with trailing slash as callback; SPA routes are applied after callback handling)");
