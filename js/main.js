import { initNavigationMotion } from "./modules/navigationMotion.js";
import { initSyncFeedback } from "./modules/syncFeedback.js";
import { loadState } from "./modules/state.js";
import { route } from "./modules/router.js";
import { initAuth } from "./modules/auth0.js";
import { initTheme } from "./modules/theme.js";

async function main() {
  // A browser-restored tab can retain a previous workspace hash. Start each
  // document load at Home, preserving query parameters needed by sign-in.
  const params=new URLSearchParams(location.search);
  const authCallback=params.has('state')&&(params.has('code')||params.has('error'));
  const startHash=authCallback?'#/auth':/^#\/auth(?:\?|$)/.test(location.hash)?location.hash:'#/';
  window.history.replaceState(window.history.state, "", `${location.pathname}${location.search}${startHash}`);
  loadState();
  initSyncFeedback();
  initTheme();
  initNavigationMotion();
  window.addEventListener("hashchange", route);
  // Public content must not wait for Auth0's network/session checks.
  route();
  try {
    await initAuth();
  } catch (error) {
    console.warn("Sign-in initialization is unavailable:", error);
  }
  // Refresh account navigation once the session is known. Avoid replacing an
  // in-progress form if someone already moved on while sign-in was loading.
  if (authCallback || !document.querySelector("#app form") || document.querySelector("#app .guard")) route();
}

main();

const skipLink=document.getElementById('skip-link');
skipLink?.addEventListener('click',event=>{event.preventDefault();document.getElementById('app').focus();});

// QA preview and Capacitor serve their own shell; register only on the web origin.
if('serviceWorker' in navigator&&location.port!=='4173'&&!window.Capacitor&&location.protocol.startsWith('http')){
 window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
}
