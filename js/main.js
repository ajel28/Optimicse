import { initNavigationMotion } from "./modules/navigationMotion.js";
import { initSyncFeedback } from "./modules/syncFeedback.js";
import { loadState } from "./modules/state.js";
import { route } from "./modules/router.js";
import { initAuth } from "./modules/auth0.js";
import { initTheme } from "./modules/theme.js";

async function main() {
  loadState();
  initSyncFeedback();
  initTheme();
  initNavigationMotion();
  await initAuth();
  route();
}

main();

window.addEventListener("hashchange", route);

const skipLink=document.getElementById('skip-link');
skipLink?.addEventListener('click',event=>{event.preventDefault();document.getElementById('app').focus();});

// QA preview and Capacitor serve their own shell; register only on the web origin.
if('serviceWorker' in navigator&&location.port!=='4173'&&!window.Capacitor&&location.protocol.startsWith('http')){
 window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
}
