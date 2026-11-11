export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  }[char]));
}

export function debounce(fn, delay = 180) {
  let timeoutId;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  };
}

export function throttle(fn, limit = 180) {
  let inThrottle;
  return (...args) => {
    if (!inThrottle) {
      fn(...args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
}

export function button(text, href, secondary = false) {
  const cls = secondary ? "button--secondary" : "button--primary";
  return `<a class="button ${cls}" href="#/${href}">${esc(text)} <span>&rarr;</span></a>`;
}

export function emptyState(title, text, action = "") {
  return `<div class="empty-state">
    <div class="empty-icon">+</div>
    <h3>${esc(title)}</h3>
    <p>${esc(text)}</p>
    ${action}
  </div>`;
}

/**
 * Parse a date value into a local-time Date object.
 * Bare `YYYY-MM-DD` strings are treated as local calendar dates —
 * `new Date("2026-08-30")` would otherwise parse as UTC midnight and
 * roll back a day in negative timezones (e.g. EDT → Aug 29).
 */
export function parseDateLocal(value) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(value);
}

export function formatDate(dateString) {
  return parseDateLocal(dateString).toLocaleDateString();
}

export function formatNumber(num, decimals = 1) {
  return Number(num || 0).toFixed(decimals);
}

/**
 * The handle to address the player by — their username when set.
 */
export function playerHandle(state) {
  const username =
    (state?.profile && state.profile.username) ||
    (state?.user && state.user.username) ||
    "";
  return username ? `@${username}` : "";
}

/**
 * A friendly display name for the current account:
 * username first, then full name, then email prefix.
 */
export function displayName(state, fallback = "Athlete") {
  const handle = playerHandle(state);
  if (handle) return handle;
  const u = state?.user || {};
  return u.name || u.email?.split("@")[0] || fallback;
}

export function sumBy(array, key) {
  return array.reduce((sum, item) => sum + Number(item[key] || 0), 0);
}

export function classNames(...classes) {
  return classes.filter(Boolean).join(" ");
}

export function createElement(html) {
  const template = document.createElement("template");
  template.innerHTML = html.trim();
  return template.content.firstElementChild;
}

export function removeChildren(element) {
  while (element.firstChild) {
    element.removeChild(element.firstChild);
  }
}

export function trapFocus(element) {
  const focusableElements = element.querySelectorAll(
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
  );
  const firstElement = focusableElements[0];
  const lastElement = focusableElements[focusableElements.length - 1];

  function handleTab(e) {
    if (e.key !== "Tab") return;
    if (e.shiftKey) {
      if (document.activeElement === firstElement) {
        e.preventDefault();
        lastElement.focus();
      }
    } else {
      if (document.activeElement === lastElement) {
        e.preventDefault();
        firstElement.focus();
      }
    }
  }

  element.addEventListener("keydown", handleTab);
  return () => element.removeEventListener("keydown", handleTab);
}

export function announceToScreenReader(message, priority = "polite") {
  const announcer = document.getElementById("sr-announcer") || createAnnouncer();
  announcer.setAttribute("aria-live", priority);
  announcer.textContent = message;
}

function createAnnouncer() {
  const div = document.createElement("div");
  div.id = "sr-announcer";
  div.className = "sr-only";
  div.setAttribute("aria-live", "polite");
  div.setAttribute("aria-atomic", "true");
  document.body.appendChild(div);
  return div;
}