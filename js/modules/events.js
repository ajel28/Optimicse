/**
 * Event Management Module
 * Handles binding and cleanup of route-specific event listeners
 * to prevent memory leaks and duplicate listener issues
 */

import { navigate, showToast } from "./router.js";
import { getState, setState, SPORTS } from "./state.js";
import { debounce } from "./utils.js";
import { validateField, validateForm, clearFormErrors } from "./validation.js";
import { changeMonth } from "./renderers/tracker.js";
import { computeLoad } from "./load.js";
import {
  loginWithRedirect,
  logout as auth0Logout,
  isConfigured,
  syncUser,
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
    case "home":
      // Home page has minimal interactivity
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
  const auth0LoginBtn = document.querySelector("#auth0-login");
  const logoutBtn = document.querySelector("#logout-button");
  const authTabs = document.querySelectorAll(".auth-tab");
  const authForm = document.querySelector("#auth-form");
  const signupFields = document.querySelector("#signup-fields");
  const authMessage = document.querySelector("#auth-message");
  const authSubmitText = document.querySelector("#auth-submit-text");

  // Auth0 login button
  if (auth0LoginBtn) {
    const handleAuth0Login = () => {
      loginWithRedirect();
    };
    auth0LoginBtn.addEventListener("click", handleAuth0Login);
    cleanupFunctions.push(() => auth0LoginBtn.removeEventListener("click", handleAuth0Login));
  }

  // Logout button
  if (logoutBtn) {
    const handleLogout = async () => {
      await auth0Logout();
      showToast("Signed out");
      navigate("auth");
    };
    logoutBtn.addEventListener("click", handleLogout);
    cleanupFunctions.push(() => logoutBtn.removeEventListener("click", handleLogout));
  }

  // Tab switching (login / signup)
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
        if (authSubmitText) {
          authSubmitText.textContent = mode === "signup" ? "Create account" : "Log in";
        }
        if (signupFields) {
          signupFields.hidden = mode !== "signup";
        }
        if (authMessage) {
          authMessage.textContent = "";
          authMessage.className = "form-message";
        }
      };
      tab.addEventListener("click", handleTabClick);
      cleanupFunctions.push(() => tab.removeEventListener("click", handleTabClick));
    });
  }

  // Email/password form (fallback when Auth0 is not configured)
  if (authForm) {
    const handleSubmit = (e) => {
      e.preventDefault();

      // If Auth0 is configured, redirect there instead
      if (isConfigured()) {
        loginWithRedirect();
        return;
      }

      clearFormErrors(authForm);

      const inputs = authForm.querySelectorAll("[data-validate]");
      let isValid = true;
      inputs.forEach((input) => {
        const rules = input.dataset.validate?.split(",").map((r) => r.trim()) || [];
        if (rules.length > 0 && !validateField(input, rules)) {
          isValid = false;
        }
      });

      if (!isValid) {
        if (authMessage) {
          authMessage.textContent = "Please fix the errors above";
          authMessage.className = "form-message error";
        }
        return;
      }

      const mode = document.querySelector(".auth-tab.is-active")?.dataset.authMode || "login";
      const formData = new FormData(authForm);
      const email = formData.get("email");
      const password = formData.get("password");

      const accounts = JSON.parse(localStorage.getItem("optimicse-accounts") || "{}");

      if (mode === "signup") {
        if (accounts[email]) {
          if (authMessage) {
            authMessage.textContent = "An account with this email already exists";
            authMessage.className = "form-message error";
          }
          return;
        }

        const role = formData.get("role") || "player";
        accounts[email] = {
          password,
          role,
          name: formData.get("name") || "",
          sports: formData.get("sports") || "",
          createdAt: new Date().toISOString(),
        };
        localStorage.setItem("optimicse-accounts", JSON.stringify(accounts));

        const state = getState();
        setState({
          ...state,
          user: { email, role, name: formData.get("name") || "" },
        });

        if (authMessage) {
          authMessage.textContent = "Account created. Welcome!";
          authMessage.className = "form-message success";
        }
        setTimeout(() => navigate("insights"), 800);
      } else {
        if (!accounts[email] || accounts[email].password !== password) {
          if (authMessage) {
            authMessage.textContent = "Email or password not recognized";
            authMessage.className = "form-message error";
          }
          return;
        }

        const account = accounts[email];
        const state = getState();
        setState({
          ...state,
          user: {
            email,
            role: account.role || "player",
            name: account.name || "",
          },
        });

        if (authMessage) {
          authMessage.textContent = "Welcome back!";
          authMessage.className = "form-message success";
        }
        setTimeout(() => navigate("insights"), 800);
      }

      authForm.reset();
    };

    authForm.addEventListener("submit", handleSubmit);
    cleanupFunctions.push(() => authForm.removeEventListener("submit", handleSubmit));
  }
}

function bindInsightsEvents(cleanupFunctions) {
  const logoutButton = document.querySelector("#logout-button");

  if (logoutButton) {
    const handleLogout = async () => {
      await auth0Logout();
      showToast("Signed out");
      navigate("auth");
    };

    logoutButton.addEventListener("click", handleLogout);
    cleanupFunctions.push(() => logoutButton.removeEventListener("click", handleLogout));
  }
}
