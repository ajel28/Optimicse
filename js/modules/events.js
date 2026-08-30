/**
 * Event Management Module
 * Handles binding and cleanup of route-specific event listeners
 * to prevent memory leaks and duplicate listener issues
 */

import { navigate, showToast } from "./router.js";
import { getState, setState, switchUser, SPORTS } from "./state.js";
import { debounce, esc } from "./utils.js";
import { validateField, validateForm, clearFormErrors } from "./validation.js";
import { changeMonth } from "./renderers/tracker.js";
import { computeLoad } from "./load.js";
import {
  loginWithRedirect,
  logout as auth0Logout,
  isConfigured,
  syncUser,
  signupWithCredentials,
  saveUserMeta,
} from "./auth0.js";

export function bindEvents(route) {
  const cleanupFunctions = [];

  // Global menu toggle for mobile
  const menuButton = document.querySelector("#menu-button");
  const mainNav = document.querySelector("#main-nav");
  
  if (menuButton && mainNav) {
    const toggleMenu = () => {
      mainNav.classList.toggle("is-open");
      menuButton.setAttribute("aria-expanded", String(mainNav.classList.contains("is-open")));
    };

    const handleNavClick = (e) => {
      if (e.target.tagName === "A") {
        mainNav.classList.remove("is-open");
        menuButton.setAttribute("aria-expanded", "false");
      }
    };
    
    menuButton.addEventListener("click", toggleMenu);
    mainNav.addEventListener("click", handleNavClick);
    
    cleanupFunctions.push(() => {
      menuButton.removeEventListener("click", toggleMenu);
      mainNav.removeEventListener("click", handleNavClick);
    });
  }

  // Global nav avatar dropdown
  const navAvatar = document.querySelector("#nav-avatar");
  const navDropdown = document.querySelector("#nav-dropdown");
  const navLogout = document.querySelector("#nav-logout");

  if (navAvatar && navDropdown) {
    const toggleDropdown = (e) => {
      e.stopPropagation();
      const isOpen = !navDropdown.hidden;
      navDropdown.hidden = isOpen;
      navAvatar.setAttribute("aria-expanded", String(!isOpen));
    };

    const closeDropdown = () => {
      navDropdown.hidden = true;
      navAvatar.setAttribute("aria-expanded", "false");
    };

    navAvatar.addEventListener("click", toggleDropdown);
    document.addEventListener("click", closeDropdown);
    navDropdown.addEventListener("click", (e) => e.stopPropagation());

    cleanupFunctions.push(() => {
      navAvatar.removeEventListener("click", toggleDropdown);
      document.removeEventListener("click", closeDropdown);
    });
  }

  if (navLogout) {
    const handleNavLogout = async () => {
      const state = getState();
      switchUser(null);
      await auth0Logout();
      showToast("Signed out");
      navigate("home");
    };
    navLogout.addEventListener("click", handleNavLogout);
    cleanupFunctions.push(() => navLogout.removeEventListener("click", handleNavLogout));
  }

  // Route-specific event handlers
  switch (route) {
    case "tracker":
      bindTrackerEvents(cleanupFunctions);
      break;
    case "development":
      bindDevelopmentEvents(cleanupFunctions);
      break;
    case "planner":
      bindPlannerEvents(cleanupFunctions);
      break;
    case "auth":
      bindAuthEvents(cleanupFunctions);
      break;
    case "insights":
      bindInsightsEvents(cleanupFunctions);
      break;
    case "profile":
      bindProfileEvents(cleanupFunctions);
      break;
    case "home":
      break;
  }

  // Return cleanup function that removes all listeners
  return () => {
    cleanupFunctions.forEach((fn) => fn());
  };
}

function bindTrackerEvents(cleanupFunctions) {
  const sportSelect = document.querySelector("#sport-select");
  const sessionForm = document.querySelector("#session-form");
  const exportCsv = document.querySelector("#export-csv");
  const calPrev = document.querySelector("#cal-prev");
  const calNext = document.querySelector("#cal-next");

  // Calendar month navigation
  if (calPrev) {
    const handlePrev = () => {
      changeMonth("prev");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };
    calPrev.addEventListener("click", handlePrev);
    cleanupFunctions.push(() => calPrev.removeEventListener("click", handlePrev));
  }

  if (calNext) {
    const handleNext = () => {
      changeMonth("next");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };
    calNext.addEventListener("click", handleNext);
    cleanupFunctions.push(() => calNext.removeEventListener("click", handleNext));
  }

  // Sport selector
  if (sportSelect) {
    const handleSportChange = () => {
      const state = getState();
      setState({ ...state, selectedSport: sportSelect.value });
      window.dispatchEvent(new Event("sport-changed"));
    };

    sportSelect.addEventListener("change", handleSportChange);
    cleanupFunctions.push(() => sportSelect.removeEventListener("change", handleSportChange));
  }

  // Session form submission
  if (sessionForm) {
    const handleSubmit = (e) => {
      e.preventDefault();

      // Clear previous errors
      clearFormErrors(sessionForm);

      // Validate form
      const inputs = sessionForm.querySelectorAll("[data-validate]");
      let isValid = true;
      inputs.forEach((input) => {
        const rules = input.dataset.validate?.split(",").map((r) => r.trim()) || [];
        if (rules.length > 0 && !validateField(input, rules)) {
          isValid = false;
        }
      });

      if (!isValid) {
        showToast("Please fix validation errors");
        return;
      }

      const formData = new FormData(sessionForm);
      const state = getState();
      
      const session = {
        id: Date.now().toString(),
        date: new Date().toISOString(),
        sport: state.selectedSport,
        distance: parseFloat(formData.get("distance")) || 0,
        sprints: parseFloat(formData.get("sprints")) || 0,
        speed: parseFloat(formData.get("speed")) || 0,
        highSpeed: parseFloat(formData.get("highSpeed")) || 0,
        load: 0,
        duration: parseFloat(formData.get("duration")) || 0,
        heartAvg: parseFloat(formData.get("heartAvg")) || 0,
        heartMax: parseFloat(formData.get("heartMax")) || 0,
        accelerations: parseFloat(formData.get("accelerations")) || 0,
        decelerations: parseFloat(formData.get("decelerations")) || 0,
        notes: formData.get("notes") || "",
      };
      session.load = computeLoad(session);

      const sessions = state.sessions || [];
      sessions.push(session);
      setState({ ...state, sessions });

      sessionForm.reset();
      showToast("Session saved successfully");
    };

    sessionForm.addEventListener("submit", handleSubmit);
    cleanupFunctions.push(() => sessionForm.removeEventListener("submit", handleSubmit));
  }

  // CSV export
  if (exportCsv) {
    const handleExport = () => {
      const state = getState();
      const sessions = state.sessions.filter((s) => s.sport === state.selectedSport);

      if (sessions.length === 0) {
        showToast("No sessions to export");
        return;
      }

      const headers = [
        "Date",
        "Sport",
        "Distance (km)",
        "Sprints",
        "Top Speed",
        "High Speed Distance",
        "Load",
        "Duration (min)",
        "HR Avg",
        "HR Max",
        "Accelerations",
        "Decelerations",
        "Notes",
      ];

      const rows = sessions.map((s) => [
        new Date(s.date).toLocaleDateString(),
        s.sport,
        s.distance,
        s.sprints,
        s.speed,
        s.highSpeed,
        s.load,
        s.duration,
        s.heartAvg,
        s.heartMax,
        s.accelerations,
        s.decelerations,
        `"${s.notes}"`,
      ]);

      const csv = [headers, ...rows].map((row) => row.join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `tracker-${state.selectedSport}-${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showToast("Export downloaded");
    };

    exportCsv.addEventListener("click", handleExport);
    cleanupFunctions.push(() => exportCsv.removeEventListener("click", handleExport));
  }
}

function bindDevelopmentEvents(cleanupFunctions) {
  const areaForm = document.querySelector("#area-form");
  const drillActions = document.querySelectorAll("[data-drill-action]");

  // Area selection form
  if (areaForm) {
    const handleAreaSubmit = (e) => {
      e.preventDefault();
      const formData = new FormData(areaForm);
      const selectedAreas = formData.getAll("area");

      if (selectedAreas.length === 0) {
        showToast("Select at least one focus area");
        return;
      }

      // Store selected areas for filtering (future enhancement)
      showToast(`Showing drills for: ${selectedAreas.join(", ")}`);
    };

    areaForm.addEventListener("submit", handleAreaSubmit);
    cleanupFunctions.push(() => areaForm.removeEventListener("submit", handleAreaSubmit));
  }

  // Drill completion tracking
  drillActions.forEach((button) => {
    const handleDrillAction = () => {
      const drillId = button.dataset.drillId;
      const state = getState();
      const completed = state.drills.completed || [];

      if (completed.includes(drillId)) {
        return; // Already marked complete
      }

      const newCompleted = [...completed, drillId];
      setState({
        ...state,
        drills: { ...state.drills, completed: newCompleted },
      });

      button.classList.add("is-complete");
      button.setAttribute("aria-pressed", "true");
      button.textContent = "Completed ✓";
      button.disabled = true;

      showToast("Drill marked as completed!");
    };

    button.addEventListener("click", handleDrillAction);
    cleanupFunctions.push(() => button.removeEventListener("click", handleDrillAction));
  });
}

function bindPlannerEvents(cleanupFunctions) {
  const weekTabs = document.querySelectorAll(".week-tabs .tab");
  const dayCells = document.querySelectorAll(".day-cell");
  const savePlanButton = document.querySelector("#save-plan");

  // Week tab switching
  weekTabs.forEach((tab) => {
    const handleTabClick = () => {
      weekTabs.forEach((t) => {
        t.classList.remove("is-active");
        t.setAttribute("aria-selected", "false");
      });
      tab.classList.add("is-active");
      tab.setAttribute("aria-selected", "true");

      // Load/display sessions for selected week
      const week = tab.dataset.week;
      showToast(`Viewing week ${week}`);
    };

    tab.addEventListener("click", handleTabClick);
    cleanupFunctions.push(() => tab.removeEventListener("click", handleTabClick));
  });

  // Day cell interaction
  dayCells.forEach((cell) => {
    const handleDayClick = () => {
      cell.classList.toggle("has-session");
      showToast(`Updated ${cell.dataset.day}`);
    };

    cell.addEventListener("click", handleDayClick);
    cleanupFunctions.push(() => cell.removeEventListener("click", handleDayClick));
  });

  // Save plan
  if (savePlanButton) {
    const handleSavePlan = () => {
      const state = getState();
      const plan = {
        id: Date.now().toString(),
        week: 1,
        sessions: [],
        createdAt: new Date().toISOString(),
      };

      const plans = state.plans || [];
      plans.push(plan);
      setState({ ...state, plans });

      showToast("Plan saved successfully");
      savePlanButton.disabled = true;
    };

    savePlanButton.addEventListener("click", handleSavePlan);
    cleanupFunctions.push(() => savePlanButton.removeEventListener("click", handleSavePlan));
  }
}

function bindAuthEvents(cleanupFunctions) {
  const googleLoginBtn = document.querySelector("#google-login");
  const logoutBtn = document.querySelector("#logout-button");
  const authTabs = document.querySelectorAll(".auth-tab");
  const loginPanel = document.querySelector("#login-panel");
  const signupPanel = document.querySelector("#signup-panel");
  const loginForm = loginPanel?.querySelector("#auth-form");
  const signupForm = signupPanel?.querySelector("#auth-form");

  // Google login button
  if (googleLoginBtn) {
    const handleGoogleLogin = () => {
      loginWithRedirect({ connection: "google" });
    };
    googleLoginBtn.addEventListener("click", handleGoogleLogin);
    cleanupFunctions.push(() => googleLoginBtn.removeEventListener("click", handleGoogleLogin));
  }

  // Logout button
  if (logoutBtn) {
    const handleLogout = async () => {
      switchUser(null);
      await auth0Logout();
      showToast("Signed out");
      navigate("auth");
    };
    logoutBtn.addEventListener("click", handleLogout);
    cleanupFunctions.push(() => logoutBtn.removeEventListener("click", handleLogout));
  }

  // Tab switching — toggles between login-panel and signup-panel
  if (authTabs.length > 0) {
    authTabs.forEach((tab) => {
      const handleTabClick = () => {
        authTabs.forEach((t) => {
          t.classList.remove("is-active");
          t.setAttribute("aria-selected", "false");
        });
        tab.classList.add("is-active");
        tab.setAttribute("aria-selected", "true");

        const mode = tab.dataset.authMode;
        if (loginPanel) loginPanel.hidden = mode !== "login";
        if (signupPanel) signupPanel.hidden = mode !== "signup";
      };
      tab.addEventListener("click", handleTabClick);
      cleanupFunctions.push(() => tab.removeEventListener("click", handleTabClick));
    });
  }

  // ── Login form (email/password → Auth0 Universal Login) ────
  if (loginForm) {
    const handleSubmit = async (e) => {
      e.preventDefault();
      clearFormErrors(loginForm);

      const inputs = loginForm.querySelectorAll("[data-validate]");
      let isValid = true;
      inputs.forEach((input) => {
        const rules = input.dataset.validate?.split(",").map((r) => r.trim()) || [];
        if (rules.length > 0 && !validateField(input, rules)) isValid = false;
      });
      if (!isValid) return;

      const msg = loginForm.querySelector("#auth-message");
      if (isConfigured()) {
        loginWithRedirect();
      } else {
        // Local fallback
        const formData = new FormData(loginForm);
        const email = formData.get("email");
        const password = formData.get("password");
        const accounts = JSON.parse(localStorage.getItem("optimicse-accounts") || "{}");

        if (!accounts[email] || accounts[email].password !== password) {
          if (msg) { msg.textContent = "Email or password not recognized"; msg.className = "form-message error"; }
          return;
        }
        const account = accounts[email];
        switchUser({ email, role: account.role || "player", name: account.name || "" });
        if (msg) { msg.textContent = "Welcome back!"; msg.className = "form-message success"; }
        setTimeout(() => navigate("profile"), 800);
      }
    };
    loginForm.addEventListener("submit", handleSubmit);
    cleanupFunctions.push(() => loginForm.removeEventListener("submit", handleSubmit));
  }

  // ── Signup form (creates Auth0 account, then redirects) ────
  if (signupForm) {
    const handleSubmit = async (e) => {
      e.preventDefault();
      clearFormErrors(signupForm);

      const inputs = signupForm.querySelectorAll("[data-validate]");
      let isValid = true;
      inputs.forEach((input) => {
        const rules = input.dataset.validate?.split(",").map((r) => r.trim()) || [];
        if (rules.length > 0 && !validateField(input, rules)) isValid = false;
      });
      if (!isValid) return;

      const formData = new FormData(signupForm);
      const email = formData.get("email");
      const password = formData.get("password");
      const msg = signupForm.querySelector("#auth-message");
      const submitBtn = signupForm.querySelector(".auth-submit");
      if (submitBtn) submitBtn.disabled = true;

      try {
        if (isConfigured()) {
          if (msg) { msg.textContent = "Creating your account\u2026"; msg.className = "form-message info"; }

          await signupWithCredentials(email, password);

          saveUserMeta({
            name: formData.get("name") || "",
            sport: formData.get("sports") || "",
            role: formData.get("role") || "player",
          });

          if (msg) { msg.textContent = "Account created! Redirecting to login\u2026"; msg.className = "form-message success"; }
          loginWithRedirect();
        } else {
          // Local fallback
          const accounts = JSON.parse(localStorage.getItem("optimicse-accounts") || "{}");
          if (accounts[email]) {
            if (msg) { msg.textContent = "An account with this email already exists"; msg.className = "form-message error"; }
            return;
          }
          const role = formData.get("role") || "player";
          accounts[email] = { password, role, name: formData.get("name") || "", sports: formData.get("sports") || "", createdAt: new Date().toISOString() };
          localStorage.setItem("optimicse-accounts", JSON.stringify(accounts));
          switchUser({ email, role, name: formData.get("name") || "" });
          if (msg) { msg.textContent = "Account created. Welcome!"; msg.className = "form-message success"; }
          setTimeout(() => navigate("profile"), 800);
        }
      } catch (err) {
        console.error("Signup error:", err);
        if (msg) { msg.textContent = err.message || "Something went wrong"; msg.className = "form-message error"; }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    };
    signupForm.addEventListener("submit", handleSubmit);
    cleanupFunctions.push(() => signupForm.removeEventListener("submit", handleSubmit));
  }
}

function bindInsightsEvents(cleanupFunctions) {
  const logoutButton = document.querySelector("#logout-button");

  if (logoutButton) {
    const handleLogout = async () => {
      switchUser(null);
      await auth0Logout();
      showToast("Signed out");
      navigate("auth");
    };

    logoutButton.addEventListener("click", handleLogout);
    cleanupFunctions.push(() => logoutButton.removeEventListener("click", handleLogout));
  }
}

function bindProfileEvents(cleanupFunctions) {
  const profileForm = document.querySelector("#profile-form");
  const photoInput = document.querySelector("#photo-input");
  const photoPreview = document.querySelector("#profile-photo-preview");
  const removePhoto = document.querySelector("#remove-photo");
  const photoMessage = document.querySelector("#photo-message");
  const profileMessage = document.querySelector("#profile-message");
  const bioTextarea = document.querySelector("#pf-bio");

  // Photo upload
  if (photoInput) {
    const handlePhoto = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const validTypes = ["image/jpeg", "image/png", "image/webp"];
      if (!validTypes.includes(file.type)) {
        if (photoMessage) {
          photoMessage.textContent = "Please upload a JPG, PNG, or WebP image";
          photoMessage.className = "form-message error";
        }
        photoInput.value = "";
        return;
      }

      if (file.size > 5 * 1024 * 1024) {
        if (photoMessage) {
          photoMessage.textContent = "Image must be under 5 MB";
          photoMessage.className = "form-message error";
        }
        photoInput.value = "";
        return;
      }

      if (photoMessage) {
        photoMessage.textContent = "";
        photoMessage.className = "form-message";
      }

      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        const state = getState();
        const profile = { ...(state.profile || {}), photo: dataUrl };
        setState({ ...state, profile });

        if (photoPreview) {
          photoPreview.innerHTML = `<img src="${dataUrl}" alt="Profile photo">`;
        }

        // Add remove button if not present
        if (!removePhoto) {
          const wrap = photoPreview.closest(".profile-photo-section");
          if (wrap) {
            const btn = document.createElement("button");
            btn.className = "button button--ghost profile-remove-photo";
            btn.id = "remove-photo";
            btn.type = "button";
            btn.textContent = "Remove photo";
            wrap.appendChild(btn);
            btn.addEventListener("click", handleRemovePhoto);
          }
        }

        showToast("Photo updated");
      };
      reader.readAsDataURL(file);
    };

    photoInput.addEventListener("change", handlePhoto);
    cleanupFunctions.push(() => photoInput.removeEventListener("change", handlePhoto));
  }

  // Photo remove
  function handleRemovePhoto() {
    const state = getState();
    const profile = { ...(state.profile || {}), photo: "" };
    setState({ ...state, profile });

    if (photoPreview) {
      const initial = (profile.firstName || state.user?.name || state.user?.email || "?").charAt(0).toUpperCase();
      photoPreview.innerHTML = `<span class="profile-initial">${esc(initial)}</span>`;
    }

    const btn = document.querySelector("#remove-photo");
    if (btn) btn.remove();

    if (photoMessage) {
      photoMessage.textContent = "";
      photoMessage.className = "form-message";
    }

    showToast("Photo removed");
  }

  if (removePhoto) {
    removePhoto.addEventListener("click", handleRemovePhoto);
    cleanupFunctions.push(() => removePhoto.removeEventListener("click", handleRemovePhoto));
  }

  // Bio character count
  if (bioTextarea) {
    const hint = bioTextarea.parentElement.querySelector(".field-hint");
    const updateCount = () => {
      if (hint) hint.textContent = `${bioTextarea.value.length}/280`;
    };
    bioTextarea.addEventListener("input", updateCount);
    cleanupFunctions.push(() => bioTextarea.removeEventListener("input", updateCount));
  }

  // Profile form save
  if (profileForm) {
    const handleSave = (e) => {
      e.preventDefault();
      clearFormErrors(profileForm);

      const inputs = profileForm.querySelectorAll("[data-validate]");
      let isValid = true;
      inputs.forEach((input) => {
        const rules = input.dataset.validate?.split(",").map((r) => r.trim()) || [];
        if (rules.length > 0 && !validateField(input, rules)) {
          isValid = false;
        }
      });

      if (!isValid) {
        if (profileMessage) {
          profileMessage.textContent = "Please fix the errors above";
          profileMessage.className = "form-message error";
        }
        return;
      }

      const formData = new FormData(profileForm);
      const state = getState();

      const profile = {
        ...(state.profile || {}),
        firstName: formData.get("firstName") || "",
        lastName: formData.get("lastName") || "",
        dob: formData.get("dob") || "",
        sport: formData.get("sport") || state.selectedSport,
        position: formData.get("position") || "",
        height: formData.get("height") || "",
        heightUnit: formData.get("heightUnit") || "cm",
        weight: formData.get("weight") || "",
        weightUnit: formData.get("weightUnit") || "kg",
        dominant: formData.get("dominant") || "",
        organization: formData.get("organization") || "",
        sportsCoached: formData.get("sportsCoached") || "",
        bio: formData.get("bio") || "",
      };

      setState({ ...state, profile });

      if (profileMessage) {
        profileMessage.textContent = "Profile saved";
        profileMessage.className = "form-message success";
      }

      showToast("Profile saved");

      setTimeout(() => {
        if (profileMessage) {
          profileMessage.textContent = "";
          profileMessage.className = "form-message";
        }
      }, 3000);
    };

    profileForm.addEventListener("submit", handleSave);
    cleanupFunctions.push(() => profileForm.removeEventListener("submit", handleSave));
  }
}
