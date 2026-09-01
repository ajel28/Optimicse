import { loadState } from "./modules/state.js";
import { route } from "./modules/router.js";
import { initAuth } from "./modules/auth0.js";
import { initTheme } from "./modules/theme.js";

async function main() {
  loadState();
  initTheme();
  await initAuth();
  route();
}

main();

window.addEventListener("hashchange", route);
