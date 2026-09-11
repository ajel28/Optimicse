/**
 * Event Management Module
 * Handles binding and cleanup of route-specific event listeners
 * to prevent memory leaks and duplicate listener issues
 */

import { navigate, showToast } from "./router.js";
import { getState, setState, switchUser, SPORTS, DRILLS } from "./state.js";
import { debounce, esc, parseDateLocal } from "./utils.js";
import { validateField, validateForm, clearFormErrors } from "./validation.js";
import { changeMonth, refreshTrackerDay, refreshTrackerStats, prependHistoryItem, refreshWeeklyStrip, todayStr, setCalendarView, pbBannerHtml } from "./renderers/tracker.js";
import { renderHeightInputs, cmToFtIn, ftInToCm } from "./renderers/profile.js";
import { saveToday } from "./wellness.js";
import { newPBs } from "./alerts.js";
import { refreshAiInsights } from "./renderers/insights.js";
import { planForWeek, activeWeek, hydrateRosterTiles, rosterTileHtml, playerDetailHtml } from "./renderers/planner.js";
import { calState, currentCalWeek, addPlannedSession, movePlannedSession, refreshCoachCalPanel } from "./renderers/coachCalendar.js";
import { isNative, pickPhoto } from "./native.js";
import { computeLoad } from "./load.js";
import { toggle as toggleTheme } from "./theme.js";
import { checkUsername, USERNAME_RE, normalizeUsername } from "./usernames.js";
import {
  loginWithRedirect,
  logout as auth0Logout,
  isConfigured,
  syncUser,
  signupWithCredentials,
  saveUserMeta,
} from "./auth0.js";

/**
 * Bind a username input to live availability checking.
 * Shows a hint under the field; exposes `isTaken()` for submit gates.
 */
function bindUsernameAvailability(input, statusEl, exclude = "") {
  if (!input) return { isTaken: () => false };
  let knownTaken = false;

  const update = async () => {
    const value = input.value.trim();
    if (!value) {
      knownTaken = false;
      if (statusEl) { statusEl.textContent = ""; statusEl.className = "field-hint"; }
      return;
    }
    if (!USERNAME_RE.test(value)) {
      knownTaken = false;
      if (statusEl) { statusEl.textContent = "3\u201320 letters, numbers, . _ -"; statusEl.className = "field-hint"; }
      return;
    }
    if (statusEl) { statusEl.textContent = "Checking\u2026"; statusEl.className = "field-hint"; }
    const result = await checkUsername(value, exclude);
    if (result && result.valid) {
      knownTaken = !result.available;
      if (statusEl) {
        statusEl.textContent = result.available ? "\u2713 available" : "That username is taken";
        statusEl.className = result.available ? "field-hint is-ok" : "field-hint is-error";
      }
    }
  };

  const debounced = debounce(update, 400);
  const onInput = () => debounced();
  const onBlur = () => { debounced.cancel ? debounced.cancel() : null; update(); };
  input.addEventListener("input", onInput);
  input.addEventListener("blur", onBlur);
  return {
    isTaken: () => knownTaken,
    destroy: () => {
      input.removeEventListener("input", onInput);
      input.removeEventListener("blur", onBlur);
    },
  };
}

/**
 * Require a signed-in user before allowing data to be saved.
 * Returns true when the user may proceed, otherwise navigates to
 * the auth page, shows a toast, and returns false.
 */
function requireAuth() {
  const state = getState();
  if (state.user) return true;
  navigate("auth");
  showToast("Sign in to save your data");
  return false;
}

function setFieldInputError(input, message) {
  if (!input) return;
  input.setAttribute("aria-invalid", "true");
  let errorDisplay =
    input.nextElementSibling && input.nextElementSibling.classList.contains("input-error")
      ? input.nextElementSibling
      : null;
  if (!errorDisplay) {
    errorDisplay = document.createElement("div");
    errorDisplay.className = "input-error";
    input.parentNode.insertBefore(errorDisplay, input.nextSibling);
  }
  errorDisplay.textContent = message;
}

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

  // Global light/dark theme toggle
  const themeToggle = document.querySelector("#theme-toggle");
  if (themeToggle) {
    const onClickTheme = () => toggleTheme();
    themeToggle.addEventListener("click", onClickTheme);
    cleanupFunctions.push(() => {
      themeToggle.removeEventListener("click", onClickTheme);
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

    const handleDropdownKey = (e) => {
      if (e.key === "Escape" && !navDropdown.hidden) {
        navDropdown.hidden = true;
        navAvatar.setAttribute("aria-expanded", "false");
        navAvatar.focus();
      }
    };
    navAvatar.addEventListener("click", toggleDropdown);
    document.addEventListener("click", closeDropdown);
    navDropdown.addEventListener("click", (e) => e.stopPropagation());
    navAvatar.addEventListener("keydown", handleDropdownKey);

    cleanupFunctions.push(() => {
      navAvatar.removeEventListener("click", toggleDropdown);
      document.removeEventListener("click", closeDropdown);
      navAvatar.removeEventListener("keydown", handleDropdownKey);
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
    case "team":
      bindTeamEvents(cleanupFunctions);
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

  // Session visibility toggle (Just me / Me + Team)
  const visBtns = document.querySelectorAll(".visibility-toggle .vis-btn");
  if (visBtns.length) {
    const handleVis = () => {
      const apply = (value) => {
        const state = getState();
        const next = value === "shared" ? "shared" : "private";
        setState({ ...state, defaultVisibility: next });
        visBtns.forEach((b) => {
          const on = b.dataset.vis === next;
          b.classList.toggle("is-selected", on);
          b.setAttribute("aria-pressed", String(on));
        });
      };
      const handler = (e) => {
        const btn = e.target.closest(".vis-btn");
        if (!btn) return;
        if (!requireAuth()) return;
        const value = btn.dataset.vis;
        apply(value);
        showToast(value === "shared" ? "Sessions will be shared with your team" : "Sessions stay private");
      };
      visBtns.forEach((btn) => btn.addEventListener("click", handler));
      cleanupFunctions.push(() => visBtns.forEach((btn) => btn.removeEventListener("click", handler)));
    };
    handleVis();
  }

  function sessionsForPB() {
    const s = getState();
    return (s.sessions || []).filter((item) => item.sport === s.selectedSport);
  }

  // Daily wellness check-in
  const wellnessForm = document.querySelector("#wellness-form");
  if (wellnessForm) {
    const sleepBtns = wellnessForm.querySelectorAll(".sleep-btn");
    const soreChips = wellnessForm.querySelectorAll(".sore-chip");
    const energy = wellnessForm.querySelector("#w-energy");
    const readiness = wellnessForm.querySelector("#w-readiness");
    const msg = wellnessForm.querySelector("#wellness-message");

    sleepBtns.forEach((btn) => {
      const handleSleep = () => {
        sleepBtns.forEach((b) => { b.classList.remove("is-selected"); b.setAttribute("aria-pressed", "false"); });
        btn.classList.add("is-selected");
        btn.setAttribute("aria-pressed", "true");
      };
      btn.addEventListener("click", handleSleep);
      cleanupFunctions.push(() => btn.removeEventListener("click", handleSleep));
    });

    soreChips.forEach((chip) => {
      const handleSore = () => {
        const labels = ["OK", "Mild", "Sore", "Very sore"];
        const level = (Number(chip.dataset.level) + 1) % 4;
        chip.dataset.level = level;
        chip.className = `sore-chip${level ? ` level-${level}` : ""}`;
        chip.setAttribute("aria-pressed", String(level > 0));
        const small = chip.querySelector("small");
        if (small) small.textContent = labels[level];
      };
      chip.addEventListener("click", handleSore);
      cleanupFunctions.push(() => chip.removeEventListener("click", handleSore));
    });

    const syncOutput = (input, outId) => {
      const out = wellnessForm.querySelector(outId);
      if (out) out.textContent = input.value;
    };
    if (energy) {
      const handleEnergy = () => syncOutput(energy, "#w-energy-out");
      energy.addEventListener("input", handleEnergy);
      cleanupFunctions.push(() => energy.removeEventListener("input", handleEnergy));
    }
    if (readiness) {
      const handleReadiness = () => syncOutput(readiness, "#w-readiness-out");
      readiness.addEventListener("input", handleReadiness);
      cleanupFunctions.push(() => readiness.removeEventListener("input", handleReadiness));
    }

    const handleWellnessSubmit = (e) => {
      e.preventDefault();
      if (!requireAuth()) return;
      const sleepBtn = wellnessForm.querySelector(".sleep-btn[aria-pressed='true']");
      if (!sleepBtn) {
        if (msg) { msg.textContent = "Pick your sleep rating to continue"; msg.className = "form-message error"; }
        return;
      }
      const soreness = {};
      soreChips.forEach((c) => { soreness[c.dataset.region] = Number(c.dataset.level) || 0; });
      saveToday({ sleep: sleepBtn.dataset.sleep, energy: energy?.value, readiness: readiness?.value, soreness });
      if (msg) { msg.textContent = ""; msg.className = "form-message"; }
      showToast("Check-in saved");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };
    wellnessForm.addEventListener("submit", handleWellnessSubmit);
    cleanupFunctions.push(() => wellnessForm.removeEventListener("submit", handleWellnessSubmit));
  }

  const wellnessEdit = document.querySelector("#wellness-edit");
  if (wellnessEdit) {
    const handleEdit = () => {
      window.__optimicseWellnessEdit = true;
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };
    wellnessEdit.addEventListener("click", handleEdit);
    cleanupFunctions.push(() => wellnessEdit.removeEventListener("click", handleEdit));
  }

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
      if (!requireAuth()) {
        sportSelect.value = getState().selectedSport || SPORTS[0];
        return;
      }
      const state = getState();
      setState({ ...state, selectedSport: sportSelect.value });
      window.dispatchEvent(new Event("sport-changed"));
    };

    sportSelect.addEventListener("change", handleSportChange);
    cleanupFunctions.push(() => sportSelect.removeEventListener("change", handleSportChange));
  }

  // Calendar week/month view toggle
  const viewButtons = document.querySelectorAll(".view-toggle-btn");
  viewButtons.forEach((btn) => {
    const handleView = () => {
      setCalendarView(btn.dataset.calView);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };
    btn.addEventListener("click", handleView);
    cleanupFunctions.push(() => btn.removeEventListener("click", handleView));
  });

  // Session form submission
  if (sessionForm) {
    let saving = false;
    const handleSubmit = (e) => {
      e.preventDefault();
      if (saving) return;
      saving = true;

      if (!requireAuth()) {
        saving = false;
        return;
      }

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
        saving = false;
        showToast("Please fix validation errors");
        return;
      }

      const formData = new FormData(sessionForm);
      const state = getState();
      const previousSessions = sessionsForPB();
      
      const session = {
        id: Date.now().toString(),
        date: formData.get("date") || todayStr(),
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
        visibility: state.defaultVisibility || "private",
      };
      session.load = computeLoad(session);

      const sessions = state.sessions || [];
      sessions.push(session);
      setState({ ...state, sessions });

      sessionForm.reset();
      // Default the date field back to today so it's never empty
      const dateField = document.querySelector("#f-date");
      if (dateField) dateField.value = todayStr();

      // Live update: affected day cell + stats + history, no reload
      refreshTrackerDay(session.date);
      refreshTrackerStats();
      prependHistoryItem(session);
      refreshWeeklyStrip();

      // Celebrate any personal records this session just broke
      const broke = newPBs(session, previousSessions);
      if (broke.length) {
        const list = document.querySelector(".history-list");
        if (list) list.insertAdjacentHTML("afterbegin", pbBannerHtml(broke));
        showToast("New personal best!");
      } else {
        showToast("Session saved successfully");
      }
      saving = false;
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
        parseDateLocal(s.date).toLocaleDateString(),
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

  // Tabbed sections (Calendar/History, Log session/This week)
  const tabBtns = document.querySelectorAll(".tab-btn[data-tab-group]");
  tabBtns.forEach((btn) => {
    const handleTab = () => {
      const group = btn.dataset.tabGroup;
      tabBtns.forEach((b) => {
        if (b.dataset.tabGroup === group) b.classList.remove("is-current");
      });
      document.querySelectorAll(`[data-tab-panel="${group}"]`).forEach((p) => { p.hidden = true; });
      const panel = document.querySelector(`#${btn.dataset.tabTarget}`);
      if (panel) panel.hidden = false;
      btn.classList.add("is-current");
    };
    btn.addEventListener("click", handleTab);
    cleanupFunctions.push(() => btn.removeEventListener("click", handleTab));
  });

  // Advanced metrics: live "n filled" counter
  const advDetails = document.querySelector("#adv-metrics");
  if (advDetails) {
    const countFilled = () => {
      const filled = sessionForm
        ? [...sessionForm.querySelectorAll("#adv-metrics input[type='number']")].filter((i) => Number(i.value) > 0).length
        : 0;
      const out = advDetails.querySelector("#adv-count");
      if (out) out.textContent = `${filled} filled`;
    };
    const advInputs = advDetails.querySelectorAll("input[type='number']");
    advInputs.forEach((i) => {
      const handleAdvInput = () => {
        countFilled();
        advDetails.open = true;
      };
      i.addEventListener("input", handleAdvInput);
      cleanupFunctions.push(() => i.removeEventListener("input", handleAdvInput));
    });
    countFilled();
  }
}

function bindDevelopmentEvents(cleanupFunctions) {
  const filterBar = document.querySelector("#filter-bar");
  const clearButton = document.querySelector("#filter-clear");
  const drillActions = document.querySelectorAll("[data-drill-action]");
  const shuffleButton = document.querySelector("#dev-shuffle");
  bindNutritionEvents(cleanupFunctions);

  // Activity selector → switch the Development lab between modes
  const modeTabs = document.querySelectorAll("[data-dev-mode]");
  modeTabs.forEach((tab) => {
    const handleModeClick = () => {
      const state = getState();
      if (tab.dataset.devMode === state.devMode) return;
      if (!requireAuth()) return;
      setState({
        ...state,
        devMode: tab.dataset.devMode,
        drills: { ...state.drills, focus: [], levels: [] },
      });
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };
    tab.addEventListener("click", handleModeClick);
    cleanupFunctions.push(() => tab.removeEventListener("click", handleModeClick));
  });

  // Premade filter chips → toggle skill/level filters, then the coach re-picks
  if (filterBar) {
    const handleFilterClick = (e) => {
      if (e.target.closest("#filter-clear")) return;
      const chip = e.target.closest("[data-filter]");
      if (!chip) return;
      if (!requireAuth()) return;
      const group = chip.dataset.filter; // "skill" | "level"
      const value = chip.dataset.value;
      const state = getState();
      const key = group === "skill" ? "focus" : "levels";
      const list = [...(state.drills[key] || [])];
      const idx = list.indexOf(value);
      if (idx >= 0) list.splice(idx, 1);
      else list.push(value);

      setState({
        ...state,
        drills: { ...state.drills, [key]: list },
      });
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };

    filterBar.addEventListener("click", handleFilterClick);
    cleanupFunctions.push(() => filterBar.removeEventListener("click", handleFilterClick));
  }

  // Clear filters → back to the whole library
  if (clearButton) {
    const handleClear = () => {
      if (!requireAuth()) return;
      const state = getState();
      setState({
        ...state,
        drills: { ...state.drills, focus: [], levels: [] },
      });
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };

    clearButton.addEventListener("click", handleClear);
    cleanupFunctions.push(() => clearButton.removeEventListener("click", handleClear));
  }

  // Shuffle the AI pick (same selection, different couple of videos)
  if (shuffleButton) {
    const handleShuffle = () => {
      if (!requireAuth()) return;
      const state = getState();
      const seed = Number(state.drills.shuffleSeed || 0);
      setState({
        ...getState(),
        drills: { ...state.drills, shuffleSeed: (seed + 1) % 100000 },
      });
      showToast("You got a fresh pick");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };

    shuffleButton.addEventListener("click", handleShuffle);
    cleanupFunctions.push(() => shuffleButton.removeEventListener("click", handleShuffle));
  }

  // Drill completion tracking
  drillActions.forEach((button) => {
    const handleDrillAction = () => {
      if (!requireAuth()) return;
      const drillId = button.dataset.drillId;
      const state = getState();
      const completed = state.drills.completed || [];

      if (completed.includes(drillId)) {
        return; // Already marked complete
      }

      const isSuggested = button.closest("[data-suggested]") !== null;
      const newCompleted = [...completed, drillId];
      setState({
        ...state,
        drills: { ...state.drills, completed: newCompleted },
      });

      showToast("Drill marked as completed!");

      // Completing an AI pick frees the coach to surface a fresh video
      if (isSuggested) {
        window.dispatchEvent(new HashChangeEvent("hashchange"));
        return;
      }

      button.classList.add("is-complete");
      button.setAttribute("aria-pressed", "true");
      button.textContent = "Completed ✓";
      button.disabled = true;

      // Live-update the completion counters in the section bar
      const countHeading = document.querySelector(".section-bar h2");
      const countBadge = document.querySelector(".drill-library .badge");
      if (countHeading) countHeading.textContent = `${newCompleted.length} completed`;
      if (countBadge) countBadge.textContent = `${newCompleted.length} / ${DRILLS.length} complete`;
    };

    button.addEventListener("click", handleDrillAction);
    cleanupFunctions.push(() => button.removeEventListener("click", handleDrillAction));
  });
}

function bindNutritionEvents(cleanupFunctions) {
  // Save daily macro targets
  const saveTargets = document.querySelector("#nm-save-targets");
  if (saveTargets) {
    const handleSaveTargets = () => {
      if (!requireAuth()) return;
      const state = getState();
      const meals = state.meals || { targets: {}, meals: [] };
      setState({
        ...state,
        meals: {
          ...meals,
          targets: {
            calories: Number(document.querySelector("#nm-cal")?.value) || 0,
            protein: Number(document.querySelector("#nm-protein")?.value) || 0,
            carbs: Number(document.querySelector("#nm-carbs")?.value) || 0,
            fat: Number(document.querySelector("#nm-fat")?.value) || 0,
          },
        },
      });
      showToast("Nutrition targets saved");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };
    saveTargets.addEventListener("click", handleSaveTargets);
    cleanupFunctions.push(() => saveTargets.removeEventListener("click", handleSaveTargets));
  }

  // Add a food item to a meal slot
  const addForms = document.querySelectorAll(".meal-add");
  addForms.forEach((form) => {
    const handleAdd = (e) => {
      e.preventDefault();
      if (!requireAuth()) return;
      const slot = form.dataset.slot;
      const state = getState();
      const meals = state.meals || { targets: {}, meals: [] };
      const slots = meals.meals && meals.meals.length ? meals.meals.map((s) => ({ ...s, items: [...(s.items || [])] })) : [];
      const target = slots.find((s) => s.slot === slot);
      const fd = new FormData(form);
      const name = (fd.get("name") || "").trim();
      if (!name) return;
      const item = {
        name,
        calories: Number(fd.get("calories")) || 0,
        protein: Number(fd.get("protein")) || 0,
        carbs: Number(fd.get("carbs")) || 0,
        fat: Number(fd.get("fat")) || 0,
      };
      if (target) target.items.push(item);
      else slots.push({ slot, items: [item] });

      setState({ ...state, meals: { ...meals, meals: slots } });
      form.reset();
      showToast(`${item.name} added to ${slot}`);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };
    form.addEventListener("submit", handleAdd);
    cleanupFunctions.push(() => form.removeEventListener("submit", handleAdd));
  });

  // Remove a food item from a meal slot
  const removeButtons = document.querySelectorAll(".meal-remove");
  removeButtons.forEach((btn) => {
    const handleRemove = () => {
      if (!requireAuth()) return;
      const slot = btn.dataset.removeSlot;
      const index = Number(btn.dataset.removeIndex);
      const state = getState();
      const meals = state.meals || { targets: {}, meals: [] };
      const slots = meals.meals.map((s) => ({ ...s, items: [...(s.items || [])] }));
      const target = slots.find((s) => s.slot === slot);
      if (!target) return;
      target.items.splice(index, 1);
      setState({ ...state, meals: { ...meals, meals: slots } });
      showToast("Item removed");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };
    btn.addEventListener("click", handleRemove);
    cleanupFunctions.push(() => btn.removeEventListener("click", handleRemove));
  });
}

function bindPlannerEvents(cleanupFunctions) {
  const weekTabs = document.querySelectorAll(".week-tabs .tab");
  const dayCells = document.querySelectorAll(".day-cell");
  const savePlanButton = document.querySelector("#save-plan");

  // Roster tiles: hydrate skeletons on load, click-through + refresh
  if (document.querySelector("#roster-tiles")) {
    hydrateRosterTiles().then(() => {
      refreshCoachCalPanel(planForWeek(activeWeek()));
    }).catch(() => {
      const panel = document.querySelector("#coach-cal-panel");
      if (panel) panel.classList.remove("coach-cal-loading");
    });

    const refreshBtn = document.querySelector("#roster-refresh");
    if (refreshBtn) {
      const handleRefresh = () => {
        refreshBtn.disabled = true;
        hydrateRosterTiles().finally(() => { refreshBtn.disabled = false; });
      };
      refreshBtn.addEventListener("click", handleRefresh);
      cleanupFunctions.push(() => refreshBtn.removeEventListener("click", handleRefresh));
    }

    const handleTileClick = (e) => {
      const tile = e.target.closest(".roster-tile");
      if (!tile) return;
      const state = getState();
      const member = (state.roster || []).find((m) => m.sub === tile.dataset.playerSub);
      if (!member) return;
      const playerSessions = (state.sharedSessions || []).filter((s) => s.playerSub === member.sub);
      const detail = document.querySelector("#player-detail");
      if (detail) {
        detail.innerHTML = playerDetailHtml(member, playerSessions);
        detail.hidden = false;
      }
    };
    document.querySelector("#roster-tiles")?.addEventListener("click", handleTileClick);
    cleanupFunctions.push(() => document.querySelector("#roster-tiles")?.removeEventListener("click", handleTileClick));

    const handleDetailClose = (e) => {
      if (e.target.closest("#player-detail-close")) {
        const detail = document.querySelector("#player-detail");
        if (detail) detail.hidden = true;
      }
    };
    document.querySelector("#player-detail")?.addEventListener("click", handleDetailClose);
    cleanupFunctions.push(() => document.querySelector("#player-detail")?.removeEventListener("click", handleDetailClose));
  }

  // Coach planning calendar: week nav, scope, add, drag-and-drop
  const calPanel = document.querySelector("#coach-cal-panel");
  if (calPanel) {
    const rerenderPlanner = () => {
      const appEl = document.querySelector("#app");
      const y = appEl ? appEl.scrollTop : 0;
      window.dispatchEvent(new HashChangeEvent("hashchange"));
      requestAnimationFrame(() => { if (appEl) appEl.scrollTop = y; });
    };

    let dragDay = null;
    const persistPlan = (plan) => {
      setState({ ...getState(), plans: upsertPlan(plan) });
    };

    const handleCalClick = (e) => {
      // Week navigation
      const nav = e.target.closest("[data-cal-nav]");
      if (nav) {
        if (!requireAuth()) return;
        const plan = planForWeek(activeWeek());
        const next = Math.max(1, Math.min(4, currentCalWeek(plan) + Number(nav.dataset.calNav)));
        plan.activeWeek = next;
        plan.updatedAt = new Date().toISOString();
        persistPlan(plan);
        showToast(`Viewing week ${next}`);
        rerenderPlanner();
        return;
      }
      // Add a planned session to an empty cell
      const add = e.target.closest(".coach-cal-add");
      if (add) {
        if (!requireAuth()) return;
        const plan = planForWeek(activeWeek());
        const res = addPlannedSession(plan, add.dataset.day, "moderate");
        if (res) {
          plan.updatedAt = new Date().toISOString();
          persistPlan(plan);
          showToast("Session planned");
          rerenderPlanner();
        }
        return;
      }
      // Scope toggle
      const scope = e.target.closest(".cc-scope-btn");
      if (scope) {
        calState.scope = scope.dataset.scope;
        calState.player = "";
        rerenderPlanner();
        return;
      }
      // Dragging a plan card clears its drop state
      if (e.target.closest(".coach-cal-card")) {
        calPanel.querySelectorAll(".coach-cal-slot.is-over").forEach((s) => s.classList.remove("is-over"));
      }
    };
    calPanel.addEventListener("click", handleCalClick);

    const handleCalChange = (e) => {
      if (e.target && e.target.id === "coach-cal-player") {
        calState.player = e.target.value;
        rerenderPlanner();
      }
    };
    calPanel.addEventListener("change", handleCalChange);

    const handleDragStart = (e) => {
      const card = e.target.closest(".coach-cal-card");
      if (!card) return;
      dragDay = card.dataset.day;
      e.dataTransfer.setData("text/plain", dragDay);
      e.dataTransfer.effectAllowed = "move";
      card.classList.add("is-dragging");
    };
    calPanel.addEventListener("dragstart", handleDragStart);

    const handleDragOver = (e) => {
      const slot = e.target.closest(".coach-cal-slot");
      if (!slot || !dragDay) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      slot.classList.add("is-over");
    };
    calPanel.addEventListener("dragover", handleDragOver);

    const handleDragLeave = (e) => {
      const slot = e.target.closest(".coach-cal-slot");
      if (slot) slot.classList.remove("is-over");
    };
    calPanel.addEventListener("dragleave", handleDragLeave);

    const handleDrop = (e) => {
      calPanel.querySelectorAll(".coach-cal-slot.is-over").forEach((s) => s.classList.remove("is-over"));
      const slot = e.target.closest(".coach-cal-slot");
      if (!slot || !dragDay) return;
      e.preventDefault();
      if (slot.dataset.day === dragDay) return;
      if (!requireAuth()) return;
      const plan = planForWeek(activeWeek());
      const res = movePlannedSession(plan, dragDay, slot.dataset.day);
      if (res && !res.conflict) {
        plan.updatedAt = new Date().toISOString();
        persistPlan(plan);
        showToast("Session moved");
        rerenderPlanner();
      } else if (res && res.conflict) {
        showToast("That day already has a planned session");
      }
    };
    calPanel.addEventListener("drop", handleDrop);

    const handleDragEnd = (e) => {
      const card = e.target.closest(".coach-cal-card");
      if (card) card.classList.remove("is-dragging");
      dragDay = null;
    };
    calPanel.addEventListener("dragend", handleDragEnd);

    cleanupFunctions.push(() => {
      calPanel.removeEventListener("click", handleCalClick);
      calPanel.removeEventListener("change", handleCalChange);
      calPanel.removeEventListener("dragstart", handleDragStart);
      calPanel.removeEventListener("dragover", handleDragOver);
      calPanel.removeEventListener("dragleave", handleDragLeave);
      calPanel.removeEventListener("drop", handleDrop);
      calPanel.removeEventListener("dragend", handleDragEnd);
    });
  }

  // Week tab switching → persist active week, re-render that week
  weekTabs.forEach((tab) => {
    const handleTabClick = () => {
      if (!requireAuth()) return;
      const plan = planForWeek(Number(tab.dataset.plannerWeek));
      plan.activeWeek = Number(tab.dataset.plannerWeek);
      setState({ ...getState(), plans: upsertPlan(plan) });
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    };

    tab.addEventListener("click", handleTabClick);
    cleanupFunctions.push(() => tab.removeEventListener("click", handleTabClick));
  });

  // Day cell toggling → cycle intensity, persist to the active week's plan
  dayCells.forEach((cell) => {
    const handleDayClick = () => {
      if (!requireAuth()) return;
      const plan = planForWeek(activeWeek());
      const week = plan.activeWeek;
      const items = (plan.sessions[week] || []).map((item) =>
        typeof item === "string" ? { day: item, intensity: "moderate" } : { day: item.day, intensity: item.intensity || "moderate" }
      );
      const day = cell.dataset.day;
      const idx = items.findIndex((i) => i.day === day);
      const CYCLE = ["moderate", "light", "hard"];
      const LABEL = { light: "Light", moderate: "Moderate", hard: "Hard" };

      let nextState;
      if (idx < 0) nextState = [...items, { day, intensity: "moderate" }];
      else {
        const current = items[idx];
        const nextIdx = CYCLE.indexOf(current.intensity) + 1;
        if (nextIdx >= CYCLE.length) nextState = items.filter((i) => i.day !== day);
        else nextState = [...items.slice(0, idx), { ...current, intensity: CYCLE[nextIdx] }, ...items.slice(idx + 1)];
      }

      plan.sessions[week] = nextState;
      plan.updatedAt = new Date().toISOString();
      setState({ ...getState(), plans: upsertPlan(plan) });

      const active = nextState.find((i) => i.day === day);
      cell.classList.toggle("has-session", Boolean(active));
      cell.setAttribute("aria-pressed", String(Boolean(active)));
      cell.dataset.intensity = active ? active.intensity : "";
      cell.querySelector("strong").innerHTML = active ? "&#10003;" : "+";
      const small = cell.querySelector("small");
      if (small) small.textContent = active ? `${LABEL[active.intensity]} planned` : "Add session";

      const status = document.querySelector("#plan-status");
      if (status) {
        const count = nextState.length;
        status.textContent = `${count} day${count === 1 ? "" : "s"} planned this week`;
      }
      if (active) {
        cell.classList.remove("is-popping");
        void cell.offsetWidth;
        cell.classList.add("is-popping");
        setTimeout(() => cell.classList.remove("is-popping"), 300);
      }
      showToast(active ? `${day} planned ${LABEL[active.intensity].toLowerCase()}` : `${day} removed from plan`);
    };

    cell.addEventListener("click", handleDayClick);
    cleanupFunctions.push(() => cell.removeEventListener("click", handleDayClick));
  });

  // Save program → commits / confirms the persisted block
  if (savePlanButton) {
    const handleSavePlan = () => {
      if (!requireAuth()) return;
      const state = getState();
      const plan = planForWeek(activeWeek());
      plan.updatedAt = new Date().toISOString();
      setState({ ...state, plans: upsertPlan(plan) });
      showToast("Program saved");
    };

    savePlanButton.addEventListener("click", handleSavePlan);
    cleanupFunctions.push(() => savePlanButton.removeEventListener("click", handleSavePlan));
  }
}

function upsertPlan(plan) {
  const state = getState();
  const plans = state.plans || [];
  const idx = plans.findIndex((p) => p.id === plan.id);
  if (idx >= 0) {
    const next = plans.slice();
    next[idx] = plan;
    return next;
  }
  return [...plans, plan];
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
        switchUser({ email, role: account.role || "player", name: account.name || "", username: account.username || "", sport: account.sports || "" });
        if (msg) { msg.textContent = "Welcome back!"; msg.className = "form-message success"; }
        setTimeout(() => navigate("profile"), 800);
      }
    };
    loginForm.addEventListener("submit", handleSubmit);
    cleanupFunctions.push(() => loginForm.removeEventListener("submit", handleSubmit));
  }

  // ── Signup form (creates Auth0 account, then redirects) ────
  if (signupForm) {
    const usernameInput = signupForm.querySelector("#auth-username");
    const usernameStatus = signupForm.querySelector("#auth-username-status");
    const availability = bindUsernameAvailability(usernameInput, usernameStatus);

    const handleSubmit = async (e) => {
      e.preventDefault();
      clearFormErrors(signupForm);

      const username = normalizeUsername(usernameInput?.value || "");
      if (username && availability.isTaken()) {
        setFieldInputError(usernameInput, "That username is already taken");
        const msg = signupForm.querySelector("#auth-message");
        if (msg) {
          msg.textContent = "Pick a username that isn't taken.";
          msg.className = "form-message error";
        }
        return;
      }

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
            username,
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
          accounts[email] = { password, role, name: formData.get("name") || "", username, sports: formData.get("sports") || "", createdAt: new Date().toISOString() };
          localStorage.setItem("optimicse-accounts", JSON.stringify(accounts));
          switchUser({ email, role, name: formData.get("name") || "", username, sport: formData.get("sports") || "" });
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
    cleanupFunctions.push(() => availability.destroy());
  }
}

function bindInsightsEvents(cleanupFunctions) {
  const logoutButton = document.querySelector("#logout-button");
  const regenerateBtn = document.querySelector("#ai-regenerate");

  if (regenerateBtn) {
    const handleRegenerate = () => {
      regenerateBtn.disabled = true;
      refreshAiInsights();
      setTimeout(() => { regenerateBtn.disabled = false; }, 1200);
    };
    regenerateBtn.addEventListener("click", handleRegenerate);
    cleanupFunctions.push(() => regenerateBtn.removeEventListener("click", handleRegenerate));
  }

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
  const state0 = getState();
  const usernameInput = profileForm?.querySelector("#pf-username");
  const usernameStatus = profileForm?.querySelector("#pf-username-status");
  const usernameAvailability = usernameInput
    ? bindUsernameAvailability(usernameInput, usernameStatus, state0?.user?.username || state0?.profile?.username || "")
    : { isTaken: () => false, destroy: () => {} };
  cleanupFunctions.push(() => usernameAvailability.destroy());

  // Photo upload
  const applyPhotoDataUrl = (dataUrl) => {
    const state = getState();
    if (!state.user) {
      navigate("auth");
      showToast("Sign in to save your profile");
      return;
    }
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
      reader.onload = () => applyPhotoDataUrl(reader.result);
      reader.readAsDataURL(file);
    };

    photoInput.addEventListener("change", handlePhoto);
    cleanupFunctions.push(() => photoInput.removeEventListener("change", handlePhoto));

    // Native shell: tapping the overlay drives the camera / gallery
    if (isNative()) {
      const overlay = document.querySelector("#photo-overlay");
      const handleNativeTap = async (e) => {
        e.preventDefault();
        const result = await pickPhoto();
        if (!result || !result.dataUrl) return;
        const estimatedBytes = Math.round(result.dataUrl.length * 0.75);
        if (estimatedBytes > 5 * 1024 * 1024) {
          if (photoMessage) {
            photoMessage.textContent = "Image must be under 5 MB";
            photoMessage.className = "form-message error";
          }
          return;
        }
        if (photoMessage) {
          photoMessage.textContent = "";
          photoMessage.className = "form-message";
        }
        applyPhotoDataUrl(result.dataUrl);
      };
      if (overlay) {
        overlay.addEventListener("click", handleNativeTap);
        cleanupFunctions.push(() => overlay.removeEventListener("click", handleNativeTap));
      }
    }
  }

  // Photo remove
  function handleRemovePhoto() {
    if (!requireAuth()) return;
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

  // Height unit toggle → convert between cm and ft/in in place
  const heightUnitToggle = document.querySelector("#pf-height-unit-toggle");
  if (heightUnitToggle) {
    const handleHeightUnit = (e) => {
      if (!e.target.matches("input[name='heightUnit']")) return;
      const targetUnit = e.target.value;
      const state = getState();
      const profile = { ...(state.profile || {}), heightUnit: targetUnit };
      const container = document.querySelector("#pf-height-inputs");
      if (!container) return;

      // Read current value so switching units never loses it
      const heightCmInput = container.querySelector("#pf-height");
      if (targetUnit === "cm") {
        const ft = container.querySelector("#pf-height-ft")?.value;
        const inch = container.querySelector("#pf-height-in")?.value;
        profile.height = heightCmInput ? heightCmInput.value : ftInToCm(ft, inch);
      } else {
        profile.height = heightCmInput ? heightCmInput.value : profile.height;
      }

      const prevHeightUnit = getState().profile?.heightUnit || "cm";
      if (prevHeightUnit !== targetUnit) {
        if (!requireAuth()) {
          container.innerHTML = renderHeightInputs();
          return;
        }
        setState({ ...getState(), profile });
      }

      container.innerHTML = renderHeightInputs();

      if (targetUnit === "cm") {
        const cmInput = container.querySelector("#pf-height");
        if (cmInput) cmInput.focus();
      }
    };
    heightUnitToggle.addEventListener("change", handleHeightUnit);
    cleanupFunctions.push(() => heightUnitToggle.removeEventListener("change", handleHeightUnit));
  }

  // Inches overflow: typing 12+ rolls into the feet field
  const heightInInput = document.querySelector("#pf-height-in");
  if (heightInInput) {
    const handleRoll = () => {
      const ftField = document.querySelector("#pf-height-ft");
      if (!ftField) return;
      let inches = parseInt(heightInInput.value, 10) || 0;
      let feet = parseInt(ftField.value, 10) || 0;
      if (inches >= 12) {
        feet += Math.floor(inches / 12);
        inches = inches % 12;
        ftField.value = feet;
        heightInInput.value = inches;
      }
      if (inches < 0) heightInInput.value = 0;
      if (feet > 8) ftField.value = 8;
    };
    heightInInput.addEventListener("input", handleRoll);
    cleanupFunctions.push(() => heightInInput.removeEventListener("input", handleRoll));
  }

  // Profile form save
  if (profileForm) {
    const handleSave = (e) => {
      e.preventDefault();
      if (!requireAuth()) return;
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

      const proposedUsername = normalizeUsername(formData.get("username"));
      const ownUsername = normalizeUsername(state.user?.username || state.profile?.username || "");
      if (proposedUsername && proposedUsername !== ownUsername && usernameAvailability.isTaken()) {
        if (profileMessage) {
          profileMessage.textContent = "That username is taken";
          profileMessage.className = "form-message error";
        }
        return;
      }

      const heightUnit = formData.get("heightUnit") || "cm";
      const height =
        heightUnit === "cm"
          ? formData.get("height") || ""
          : ftInToCm(formData.get("heightFt"), formData.get("heightIn"));

      const username = normalizeUsername(formData.get("username"));

      const profile = {
        ...(state.profile || {}),
        username,
        firstName: formData.get("firstName") || "",
        lastName: formData.get("lastName") || "",
        dob: formData.get("dob") || "",
        sport: formData.get("sport") || state.selectedSport,
        position: formData.get("position") || "",
        height,
        heightUnit,
        weight: formData.get("weight") || "",
        weightUnit: formData.get("weightUnit") || "kg",
        dominant: formData.get("dominant") || "",
        organization: formData.get("organization") || "",
        sportsCoached: formData.get("sportsCoached") || "",
        bio: formData.get("bio") || "",
      };

      setState({ ...state, profile, user: { ...(state.user || {}), username } });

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

  // Team: join from the profile
  const profileJoinForm = document.querySelector("#profile-join-form");
  const profileTeamMessage = document.querySelector("#profile-team-message");
  if (profileJoinForm) {
    const joinCodeInput = profileJoinForm.querySelector("#profile-join-code");
    setupJoinCodeInput(joinCodeInput, cleanupFunctions);

    const handleProfileJoin = async (e) => {
      e.preventDefault();
      if (!requireAuth()) return;
      const code = joinCodeInput.value.trim();
      if (!validateJoinCode(code)) {
        if (profileTeamMessage) {
          profileTeamMessage.textContent = "Codes are 6 letters or numbers";
          profileTeamMessage.className = "form-message error";
        }
        return;
      }
      const btn = profileJoinForm.querySelector("#profile-join-btn");
      if (btn) btn.disabled = true;
      try {
        const { joinTeam } = await import("./team.js");
        await joinTeam(getState(), code);
        if (profileTeamMessage) {
          profileTeamMessage.textContent = "";
          profileTeamMessage.className = "form-message";
        }
        showToast("You joined the team");
        navigate("team");
      } catch (err) {
        if (profileTeamMessage) {
          profileTeamMessage.textContent = err.message || "Couldn't join team";
          profileTeamMessage.className = "form-message error";
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    };
    profileJoinForm.addEventListener("submit", handleProfileJoin);
    cleanupFunctions.push(() => profileJoinForm.removeEventListener("submit", handleProfileJoin));
  }

  // Team: leave from the profile
  const profileLeaveBtn = document.querySelector("#profile-leave-team");
  if (profileLeaveBtn) {
    const handleProfileLeave = async () => {
      if (!requireAuth()) return;
      if (!confirm("Leave this team? Your sessions stay yours, but you'll stop sharing them.")) return;
      profileLeaveBtn.disabled = true;
      try {
        const { leaveTeam } = await import("./team.js");
        await leaveTeam(getState());
        showToast("You left the team");
        navigate("team");
      } catch (err) {
        if (profileTeamMessage) {
          profileTeamMessage.textContent = err.message || "Couldn't leave team";
          profileTeamMessage.className = "form-message error";
        }
        profileLeaveBtn.disabled = false;
      }
    };
    profileLeaveBtn.addEventListener("click", handleProfileLeave);
    cleanupFunctions.push(() => profileLeaveBtn.removeEventListener("click", handleProfileLeave));
  }
}

// ── Team management events ─────────────────────────────────────────

// Uppercase + strip anything that isn't A-Z/0-9 as a code is typed.
function setupJoinCodeInput(input, cleanupFunctions) {
  if (!input) return;
  const handleInput = () => {
    input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  };
  input.addEventListener("input", handleInput);
  cleanupFunctions.push(() => input.removeEventListener("input", handleInput));
}

function bindTeamEvents(cleanupFunctions) {
  // ── Copy join code to clipboard ──
  const copyBtn = document.querySelector("#team-code-copy");
  if (copyBtn) {
    const handleCopy = async () => {
      const codeEl = document.querySelector("#team-code");
      const code = codeEl?.dataset.code || "";
      try {
        await navigator.clipboard.writeText(code);
        showToast("Code copied to clipboard");
      } catch (e) {
        showToast("Couldn't copy — select it manually");
      }
    };
    copyBtn.addEventListener("click", handleCopy);
    cleanupFunctions.push(() => copyBtn.removeEventListener("click", handleCopy));
  }

  // ── Regenerate join code ──
  const regenBtn = document.querySelector("#team-regenerate");
  if (regenBtn) {
    const handleRegen = async () => {
      if (!requireAuth()) return;
      regenBtn.disabled = true;
      try {
        const { getState } = await import("./state.js");
        const { regenerateJoinCode } = await import("./team.js");
        const code = await regenerateJoinCode(getState());
        const codeEl = document.querySelector("#team-code");
        if (codeEl) {
          codeEl.dataset.code = code;
          const strong = codeEl.querySelector("strong");
          if (strong) strong.textContent = code;
        }
        showToast("New code generated");
      } catch (err) {
        showToast(err.message || "Couldn't regenerate code");
      } finally {
        regenBtn.disabled = false;
      }
    };
    regenBtn.addEventListener("click", handleRegen);
    cleanupFunctions.push(() => regenBtn.removeEventListener("click", handleRegen));
  }

  // ── Remove a player from the roster ──
  document.querySelectorAll(".roster-remove").forEach((btn) => {
    const handleRemove = async () => {
      if (!requireAuth()) return;
      const row = btn.closest(".roster-row");
      const sub = row?.dataset.playerSub;
      if (!sub) return;
      btn.disabled = true;
      try {
        const { getState } = await import("./state.js");
        const { removePlayer } = await import("./team.js");
        await removePlayer(getState(), sub);
        row.classList.add("is-removing");
        setTimeout(() => row.remove(), 350);
        showToast("Player removed from roster");
      } catch (err) {
        btn.disabled = false;
        showToast(err.message || "Couldn't remove player");
      }
    };
    btn.addEventListener("click", handleRemove);
    cleanupFunctions.push(() => btn.removeEventListener("click", handleRemove));
  });

  // ── Leave team (player) ──
  const leaveBtn = document.querySelector("#team-leave");
  if (leaveBtn) {
    const handleLeave = async () => {
      if (!requireAuth()) return;
      if (!confirm("Leave this team? You'll need the code again to rejoin.")) return;
      leaveBtn.disabled = true;
      try {
        const { getState } = await import("./state.js");
        const { leaveTeam } = await import("./team.js");
        await leaveTeam(getState());
        showToast("You left the team");
        navigate("team");
      } catch (err) {
        leaveBtn.disabled = false;
        showToast(err.message || "Couldn't leave team");
      }
    };
    leaveBtn.addEventListener("click", handleLeave);
    cleanupFunctions.push(() => leaveBtn.removeEventListener("click", handleLeave));
  }

  // ── Create team form (coach) ──
  const createForm = document.querySelector("#create-team-form");
  if (createForm) {
    const handleColorPick = (e) => {
      const swatch = e.target.closest(".team-color-option");
      if (!swatch) return;
      createForm.querySelectorAll(".team-color-option").forEach((s) => s.classList.remove("is-selected"));
      swatch.classList.add("is-selected");
      const hidden = createForm.querySelector("#team-color-value");
      if (hidden) hidden.value = swatch.dataset.color;
    };
    createForm.addEventListener("click", handleColorPick);
    cleanupFunctions.push(() => createForm.removeEventListener("click", handleColorPick));

    const handleSubmit = async (e) => {
      e.preventDefault();
      if (!requireAuth()) return;
      if (!validateForm(createForm)) {
        showToast("Please fix validation errors");
        return;
      }
      const formData = new FormData(createForm);
      const submitBtn = createForm.querySelector(".form-submit");
      const msg = createForm.querySelector("#team-form-message");
      submitBtn.disabled = true;
      if (msg) { msg.textContent = "Creating your team\u2026"; msg.className = "form-message info"; }
      try {
        const { getState } = await import("./state.js");
        const { createTeam } = await import("./team.js");
        await createTeam(getState(), {
          name: formData.get("name"),
          sport: formData.get("sport") || "Soccer",
          accentColor: formData.get("color") || "#a855f7",
        });
        navigate("team");
        showToast("Team created — share your join code");
      } catch (err) {
        if (msg) { msg.textContent = err.message || "Something went wrong"; msg.className = "form-message error"; }
      } finally {
        submitBtn.disabled = false;
      }
    };
    createForm.addEventListener("submit", handleSubmit);
    cleanupFunctions.push(() => createForm.removeEventListener("submit", handleSubmit));
  }

  // ── Join team form (player) ──
  const joinForm = document.querySelector("#join-team-form");
  if (joinForm) {
    const codeInput = joinForm.querySelector("#team-code-input");
    setupJoinCodeInput(codeInput, cleanupFunctions);

    const handleSubmit = async (e) => {
      e.preventDefault();
      if (!requireAuth()) return;
      if (!validateForm(joinForm)) {
        showToast("Please fix validation errors");
        return;
      }
      const msg = joinForm.querySelector("#team-form-message");
      const submitBtn = joinForm.querySelector(".form-submit");
      submitBtn.disabled = true;
      if (msg) { msg.textContent = "Joining team\u2026"; msg.className = "form-message info"; }
      try {
        const { getState } = await import("./state.js");
        const { joinTeam } = await import("./team.js");
        const team = await joinTeam(getState(), codeInput.value.trim());
        navigate("team");
        showToast(`Joined ${team.name || "the team"}`);
      } catch (err) {
        if (msg) { msg.textContent = err.message || "Couldn't join team"; msg.className = "form-message error"; }
      } finally {
        submitBtn.disabled = false;
      }
    };
    joinForm.addEventListener("submit", handleSubmit);
    cleanupFunctions.push(() => joinForm.removeEventListener("submit", handleSubmit));
  }
}
