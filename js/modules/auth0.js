/**
 * Auth0 integration module.
 *
 * ── Setup ─────────────────────────────────────────────────────────
 *
 * 1. Create an Auth0 application at https://manage.auth0.com
 * 2. In your application settings, set:
 *      - Allowed Callback URLs:  your-domain/
 *      - Allowed Logout URLs:    your-domain/
 *      - Allowed Web Origins:    your-domain
 * 3. Fill in the domain and clientId below.
 *
 * ── How it works ──────────────────────────────────────────────────
 *
 * On first load, `initAuth()` checks for an Auth0 callback (hash
 * fragment with `code` + `state` params). If found, it exchanges
 * them for tokens silently. Otherwise it restores an existing
 * session if one exists.
 *
 * `loginWithRedirect()` triggers Auth0's Universal Login.
 * `logout()` clears the session and redirects.
 * `getUser()` returns the current user profile or null.
 * `isAuthenticated()` returns a boolean.
 *
 * The module also syncs the Auth0 user into the app's global state
 * via `setState()` so the rest of the app can read `state.user`.
 */


import { getState, setState, switchUser } from "./state.js";

// ── Configuration ──────────────────────────────────────────────────
// Replace these with your Auth0 application credentials.

let AUTH0_DOMAIN = "dev-q0ifv2kkqu2dra0z.us.auth0.com";
let AUTH0_CLIENT_ID = "5LJ4kV7yH3ah3XtnZ3stcnUgzdXboSGt";
const AUTH0_REDIRECT_URI = window.location.origin + "/";

// ── Singleton ──────────────────────────────────────────────────────

let auth0 = null;
let audience = "";
let authError = "";
export function getAuthError() { return authError; }

/**
 * Initialise the Auth0 client.
 * Must be called once before any other auth function.
 * Handles the redirect callback automatically.
 */
export async function initAuth() {
  if(!navigator.onLine)return;
  const params=new URLSearchParams(window.location.search);
  const isCallback=params.has('state')&&(params.has('code')||params.has('error'));
  try {
    const {createAuth0Client}=await import("/assets/vendor/auth0-spa-js.js");
    try {const {request}=await import('./api.js');const config=await request('/api/config',{auth:false});AUTH0_DOMAIN=config.auth0?.domain||AUTH0_DOMAIN;AUTH0_CLIENT_ID=config.auth0?.clientId||AUTH0_CLIENT_ID;audience=config.auth0?.audience||"";}catch{/* Existing configured installations remain usable before their server upgrade. */}
    auth0 = await createAuth0Client({
      domain: AUTH0_DOMAIN,
      clientId: AUTH0_CLIENT_ID,
      authorizationParams: {
        redirect_uri: AUTH0_REDIRECT_URI,
        ...(audience?{audience}:{}),
      },
      cacheLocation: "localstorage",
    });

    // Handle redirect callback (when user returns from Auth0 login)
    if (isCallback) {
      let callbackOk = false;
      try {
        await auth0.handleRedirectCallback();
        callbackOk = true;
      } catch (cbErr) {
        authError = "Secure sign-in is temporarily unavailable. Please try again later.";
        console.warn("Auth0 callback handling failed:", cbErr);
      }
      // Clean up the URL
      window.history.replaceState({}, document.title, "/#/auth");

      // Provider errors also return state, but no code. Keep them on the
      // account screen rather than silently treating them as a fresh launch.
      if (!callbackOk) return;

      // Sync user then open the same Home screen as a fresh app launch.
      await syncUser();
      if (callbackOk && getState().user) {
        window.history.replaceState({}, document.title, "/#/");
      }
      return;
    }

    // Sync user into app state
    await syncUser();
  } catch (err) {
    if(isCallback){
      authError = "Secure sign-in is temporarily unavailable. Please try again later.";
      window.history.replaceState({}, document.title, "/#/auth");
    }
    console.error("Auth0 init failed:", err);
  }
}

/**
 * Redirect to Auth0's Universal Login page.
 */
export async function loginWithRedirect(options = {}) {
  if (!auth0) {
    throw new Error("Secure sign-in is unavailable. Please refresh and try again.");
  }
  await auth0.loginWithRedirect(options);
}

/**
 * Log out via Auth0 and clear local state.
 */
export async function logout() {
  if (!auth0) return;

  auth0.logout({
    logoutParams: {
      returnTo: window.location.origin + "/",
    },
  });

  (await import("./live.js")).stopLiveUpdates();
  switchUser(null);
}

/**
 * Return the current Auth0 user profile, or null.
 */
export async function getUser() {
  if (!auth0) return null;
  return await auth0.getUser();
}

/**
 * Return true if the user has a valid session.
 */
export async function isAuthenticated() {
  if (!auth0) return false;
  return await auth0.isAuthenticated();
}

/**
 * Get the raw Auth0 access token (for API calls if needed).
 */
export async function getToken() {
  if (!auth0) return null;
  return await auth0.getTokenSilently();
}

/**
 * Save extra user metadata (name, sport, role) to localStorage
 * after sign-up. Auth0's /dbconnections/signup only accepts
 * email + password, so we persist these locally and merge them
 * back when syncUser() runs.
 */
export function saveUserMeta(meta) {
  try {
    localStorage.setItem("optimicse-user-meta", JSON.stringify(meta));
  } catch (_) {}
}

function loadUserMeta() {
  try {
    return JSON.parse(localStorage.getItem("optimicse-user-meta") || "null");
  } catch (_) {
    return null;
  }
}

/**
 * Sync the Auth0 user profile into the app's global state.
 * Called automatically after init and after login.
 */
export async function syncUser() {
  if (!auth0) return;

  const isAuth = await auth0.isAuthenticated();
  const state = getState();

  if (isAuth) {
    const profile = await auth0.getUser();
    const meta = loadUserMeta();
    const newUser = {
      email: profile.email || "",
      name: profile.name || profile.nickname || meta?.name || "",
      username: meta?.username || "",
      role: "pending",
      sport: meta?.sport || "",
      picture: profile.picture || "",
      sub: profile.sub || "",
    };

    // Only switch if the user actually changed
    if (!state.user || state.user.sub !== newUser.sub) {
      switchUser(newUser);
    } else {
      setState({ ...state, user: newUser });
    }

    // Roles are enrolled once on the server. Browser metadata is a requested role only.
    const {request}=await import('./api.js');
    let account=await request('/api/account');
    if(!account.role){
      // They opened the terms or privacy policy from the question below. Let them read it.
      if(/^#\/(terms|privacy)$/.test(location.hash))return;
      // Someone new who came straight to sign-in, such as with Google, hasn't said which they are. The role can't be changed later.
      const {chooseRole}=await import('./ui.js');
      const role=['player','coach'].includes(meta?.role)?meta.role:await chooseRole();
      account=await request('/api/account',{method:'POST',body:{role}});
    }
    setState({user:{...getState().user,role:account.role}});

    const { loadAccount, createAccount } = await import("./account.js");
    try {
      if (!await loadAccount()) await createAccount(meta || {});
      // Keep the sign-up details until the account has them.
      if (meta) localStorage.removeItem("optimicse-user-meta");
    } catch { /* The live refresh below retries and reports a failed load. */ }
    const { startLiveUpdates } = await import("./live.js");
    await startLiveUpdates();
  } else {
    if (state.user) {
      switchUser(null);
    }
  }
}

/**
 * Sign up a new user via Auth0's Database Connection.
 * Calls the /dbconnections/signup endpoint directly (the SPA SDK
 * does not expose a sign-up method).
 * Returns the Auth0 user profile on success.
 * Throws an Error with a user-friendly message on failure.
 */
export async function signupWithCredentials(email, password) {
  const res = await fetch(`https://${AUTH0_DOMAIN}/dbconnections/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: AUTH0_CLIENT_ID,
      email,
      password,
      connection: "Username-Password-Authentication",
    }),
  });

  const data = await res.json();

  if (!res.ok) {
    const msg = data.description || data.message || "Sign-up failed";
    throw new Error(msg);
  }

  return data;
}

/**
 * Log in an existing user with email + password using Auth0's
 * Database Connection via the SPA SDK.
 * Performs cross-origin authentication and returns tokens
 * directly — no redirect or callback needed.
 * Throws an Error with a user-friendly message on failure.
 */
export async function loginWithCredentials(email, password) {
  if (!auth0) throw new Error("Auth0 not initialised");

  await loginWithRedirect({authorizationParams:{login_hint:email}});
}

/**
 * Check if Auth0 is configured (domain is not the placeholder).
 */
export function isConfigured() {
  return (
    AUTH0_DOMAIN !== "YOUR_AUTH0_DOMAIN.auth0.com" &&
    AUTH0_CLIENT_ID !== "YOUR_AUTH0_CLIENT_ID"
  );
}
