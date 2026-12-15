(() => {
  const config = window.OPTIMICSE_SITE;
  const platform = /Android/i.test(navigator.userAgent) ? "android"
    : /iPhone|iPad|iPod/i.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "ios"
      : "desktop";
  const stores = { ios: config.iosStoreUrl, android: config.androidStoreUrl };
  const all = (selector) => document.querySelectorAll(selector);
  const storeAvailable = Boolean(stores.ios || stores.android);

  all("[data-store]").forEach((link) => {
    const store = link.dataset.store;
    link.hidden = !stores[store];
    if (stores[store]) link.href = stores[store];
    if (store === platform && stores[store]) link.classList.add("preferred-store");
  });
  all("[data-downloads]").forEach((element) => { element.hidden = !storeAvailable; });
  all("[data-coming-soon]").forEach((element) => { element.hidden = storeAvailable; });
  all("[data-store-qr]").forEach((element) => {
    if (platform !== "desktop" || !storeAvailable || !config.downloadQrImage) return;
    element.src = config.downloadQrImage;
    element.hidden = false;
  });
  if (/^\d+$/.test(config.iosAppId)) {
    const banner = document.createElement("meta");
    banner.name = "apple-itunes-app";
    banner.content = `app-id=${config.iosAppId}`;
    document.head.append(banner);
  }

  all("[data-contact]").forEach((link) => {
    if (config.supportEmail) link.href = `mailto:${config.supportEmail}`;
  });
  all("[data-social]").forEach((link) => {
    const url = config.social[link.dataset.social];
    link.hidden = !url;
    if (url) link.href = url;
  });
  all("[data-web-app]").forEach((link) => {
    link.hidden = !config.webAppUrl;
    if (config.webAppUrl) link.href = config.webAppUrl;
  });

  const menuButton = document.querySelector("[data-menu-button]");
  const menu = document.querySelector("[data-menu]");
  if (menuButton && menu) {
    const setMenuOpen = (open) => {
      menuButton.setAttribute("aria-expanded", String(open));
      menu.toggleAttribute("data-open", open);
    };
    menuButton.addEventListener("click", () => setMenuOpen(menuButton.getAttribute("aria-expanded") !== "true"));
    menu.addEventListener("click", (event) => {
      if (event.target.closest("a")) setMenuOpen(false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || menuButton.getAttribute("aria-expanded") !== "true") return;
      setMenuOpen(false);
      menuButton.focus();
    });
  }

  all("[data-waitlist], [data-support-form]").forEach((form) => {
    const isWaitlist = form.hasAttribute("data-waitlist");
    const enabled = isWaitlist ? config.waitlistEnabled : config.supportFormsEnabled;
    const status = form.querySelector("[data-waitlist-status], [data-form-status]")
      || document.querySelector("[data-waitlist-status]");
    const button = form.querySelector('button[type="submit"]');
    if (!enabled) {
      if (status) status.textContent = isWaitlist
        ? "Email signup opens when the site goes live."
        : "This request form opens when the site goes live.";
      return;
    }
    form.querySelectorAll("[disabled]").forEach((field) => { field.disabled = false; });
    if (status) status.textContent = "";
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      button.disabled = true;
      if (status) status.textContent = "Submitting…";
      try {
        const response = await fetch(form.action, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams(new FormData(form)),
        });
        if (!response.ok) throw new Error("Submission failed");
        form.reset();
        if (status) status.textContent = isWaitlist
          ? "You’re on the list. We’ll email you when OptimiCSe is available."
          : "Your request was received.";
      } catch {
        if (status) status.textContent = "Submission failed. Please try again.";
      } finally {
        button.disabled = false;
      }
    });
  });

  const codeText = document.querySelector("[data-join-code]");
  if (codeText) {
    const pathCode = /^\/join\/([a-z0-9]{6})\/?$/i.exec(location.pathname)?.[1];
    const queryCode = new URLSearchParams(location.search).get("code");
    const code = (pathCode || queryCode || "").toUpperCase();
    if (/^[A-Z0-9]{6}$/.test(code)) {
      codeText.textContent = code;
      const openApp = document.querySelector("[data-open-app]");
      if (config.joinUrlPrefix && platform !== "desktop") {
        openApp.href = config.joinUrlPrefix + encodeURIComponent(code);
        openApp.hidden = false;
        openApp.addEventListener("click", () => {
          if (!stores[platform]) return;
          const fallback = setTimeout(() => {
            if (!document.hidden) location.assign(stores[platform]);
          }, 1800);
          document.addEventListener("visibilitychange", () => {
            if (document.hidden) clearTimeout(fallback);
          }, { once: true });
          window.addEventListener("pagehide", () => clearTimeout(fallback), { once: true });
        });
      }
    } else {
      codeText.textContent = "No valid team code found. Ask your coach for a new link.";
    }
  }

  if (document.querySelector("[data-smart-download]") && stores[platform]) {
    location.replace(stores[platform]);
  }
})();
