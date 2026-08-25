import { loadState } from "./modules/state.js";
import { route } from "./modules/router.js";
import { initAuth } from "./modules/auth0.js";

async function main() {
  loadState();
  await initAuth();
  route();
}

main();

window.addEventListener("hashchange", route);
