/**
 * Auth0 integration module.
 *
 * ── Setup ─────────────────────────────────────────────────────────
 *
 * 1. Create an Auth0 application at https://manage.auth0.com
 * 2. In your application settings, set:
 *      - Allowed Callback URLs:  your-domain/#/auth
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

import { createAuth0Client } from "https://esm.sh/@auth0/auth0-spa-js@2";
import { getState, setState, switchUser } from "./state.js";

// ── Configuration ──────────────────────────────────────────────────
// Replace these with your Auth0 application credentials.

const AUTH0_DOMAIN = "dev-q0ifv2kkqu2dra0z.us.auth0.com";
const AUTH0_CLIENT_ID = "5LJ4kV7yH3ah3XtnZ3stcnUgzdXboSGt";
const AUTH0_REDIRECT_URI = window.location.origin + "/#/auth";

// ── Singleton ──────────────────────────────────────────────────────

let auth0 = null;

/**
 * Initialise the Auth0 client.
 * Must be called once before any other auth function.
 * Handles the redirect callback automatically.
 */
export async function initAuth() {
  try {
    auth0 = await createAuth0Client({
      domain: AUTH0_DOMAIN,
      clientId: AUTH0_CLIENT_ID,
      authorizationParams: {
        redirect_uri: AUTH0_REDIRECT_URI,
      },
      cacheLocation: "localstorage",
    });

    // Handle redirect callback (when user returns from Auth0 login)
    if (
      window.location.search.includes("code=") &&
      window.location.search.includes("state=")
    ) {
      await auth0.handleRedirectCallback();
      // Clean up the URL
      window.history.replaceState({}, document.title, "/#/auth");
    }

    // Sync user into app state
    await syncUser();
  } catch (err) {
    console.error("Auth0 init failed:", err);
  }
}

/**
 * Redirect to Auth0's Universal Login page.
 */
export async function loginWithRedirect() {
  if (!auth0) {
    console.warn("Auth0 not initialised");
    return;
  }
  await auth0.loginWithRedirect();
}

/**
 * Log out via Auth0 and clear local state.
 */
export async function logout() {
  if (!auth0) return;

  auth0.logout({
    logoutParams: {
      returnTo: window.location.origin + "/#/auth",
    },
  });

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
 * Sync the Auth0 user profile into the app's global state.
 * Called automatically after init and after login.
 */
export async function syncUser() {
  if (!auth0) return;

  const isAuth = await auth0.isAuthenticated();
  const state = getState();

  if (isAuth) {
    const profile = await auth0.getUser();
    const newUser = {
      email: profile.email || "",
      name: profile.name || profile.nickname || "",
      role: profile["https://optimicse.com/role"] || "player",
      picture: profile.picture || "",
      sub: profile.sub || "",
    };

    // Only switch if the user actually changed
    if (!state.user || state.user.sub !== newUser.sub) {
      switchUser(newUser);
    } else {
      setState({ ...state, user: newUser });
    }
  } else {
    if (state.user) {
      switchUser(null);
    }
  }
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
