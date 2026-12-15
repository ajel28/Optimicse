/**
 * Event Management Module
 * Handles binding and cleanup of route-specific event listeners
 * to prevent memory leaks and duplicate listener issues
 */

import { setAccountDropdown } from "./navigationMotion.js";
import { icon, openDialog, bindUI, confirmDialog } from "./ui.js";
import { request } from "./api.js";
import { cropPhoto } from "./photoCrop.js";
import { navigate, showToast } from "./router.js";
import { getState, setState, switchUser, SPORTS, DRILLS } from "./state.js";
import { debounce, esc, parseDateLocal } from "./utils.js";
import { validateField, validateForm, clearFormErrors } from "./validation.js";
import { changeMonth, refreshTrackerDay, refreshTrackerStats, prependHistoryItem, refreshWeeklyStrip, todayStr, setCalendarView, pbBannerHtml } from "./renderers/tracker.js";
import { heightFromFields } from "./height.js";
import { renderHeightInputs } from "./renderers/profile.js";
import { saveToday } from "./wellness.js";
import { newPBs } from "./alerts.js";
import { refreshAiInsights } from "./renderers/insights.js";
import { planForWeek, activeWeek, hydrateRosterTiles, rosterTileHtml, playerDetailHtml } from "./renderers/planner.js";
import { calState, currentCalWeek, addPlannedSession, movePlannedSession, refreshCoachCalPanel, removePlannedSession, changePlannedIntensity, copyPreviousWeek } from "./renderers/coachCalendar.js";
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
  cleanupFunctions.push(bindUI(document.getElementById("app")));

  // Global menu toggle for mobile
  const menuButton = document.querySelector("#menu-button");
  const mainNav = document.querySelector("#main-nav");
  
  if (menuButton && mainNav) {
    const toggleMenu = () => {
      mainNav.classList.toggle("is-open");
      menuButton.setAttribute("aria-expanded", String(mainNav.classList.contains("is-open")));
    };

    const handleNavClick = (e) => {
      if (e.target.closest("a")) {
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
      setAccountDropdown(navDropdown, navAvatar, navAvatar.getAttribute("aria-expanded") !== "true");
    };

    const closeDropdown = () => {
      setAccountDropdown(navDropdown, navAvatar, false);
    };

    const handleDropdownKey = (e) => {
      if (e.key === "Escape" && navAvatar.getAttribute("aria-expanded") === "true") {
        setAccountDropdown(navDropdown, navAvatar, false);
        navAvatar.focus();
      }
    };
    navAvatar.addEventListener("click", toggleDropdown);
    document.addEventListener("click", closeDropdown);
    const handleDropdownClick = (e) => { if (!e.target.closest("a")) e.stopPropagation(); };
    navDropdown.addEventListener("click", handleDropdownClick);
    document.addEventListener("keydown", handleDropdownKey);

    cleanupFunctions.push(() => {
      navAvatar.removeEventListener("click", toggleDropdown);
      navDropdown.removeEventListener("click", handleDropdownClick);
      document.removeEventListener("click", closeDropdown);
      document.removeEventListener("keydown", handleDropdownKey);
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
  const root=document.getElementById('app');
  const extraClick=event=>{const sport=event.target.closest('[data-sport]');if(sport){const select=document.getElementById('sport-select');select.value=sport.dataset.sport;select.dispatchEvent(new Event('change',{bubbles:true}));}if(event.target.closest('[data-focus-session]'))document.getElementById('f-date')?.focus();const cell=event.target.closest('.cal-cell');if(cell){const sessions=(getState().sessions||[]).filter(s=>String(s.date).slice(0,10)===cell.dataset.date&&s.sport===getState().selectedSport);openDialog({title:new Date(cell.dataset.date+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}),content:sessions.length?sessions.map(s=>`<article class="day-detail"><strong>${esc(s.duration)} minutes · ${esc(s.distance)} km</strong><p>${esc(s.notes||'Training session')}</p><span class="badge">${s.visibility==='shared'?'Shared with coach':'Private session'}</span></article>`).join(''):'<p>No sessions logged for this day.</p>'});}};
  const extraKey=event=>{if(event.target.matches('.cal-cell')&&['Enter',' '].includes(event.key)){event.preventDefault();event.target.click();}if(event.target.matches('.sleep-btn')&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const buttons=[...document.querySelectorAll('.sleep-btn')];const index=buttons.indexOf(event.target);const next=event.key==='Home'?0:event.key==='End'?4:(index+(event.key==='ArrowRight'?1:-1)+5)%5;buttons[next].click();buttons[next].focus();}};
  const extraChange=event=>{if(event.target.name==='visibility'){const shared=event.target.value==='shared';setState({defaultVisibility:shared?'shared':'private'});document.getElementById('sharing-consequence').textContent=shared?'This session will also be visible to your current coach.':'Only you will see this session.';}};
  const goal=document.getElementById('weekly-goal');const updateGoal=()=>{document.getElementById('weekly-goal-output').textContent=goal.value;document.getElementById('weekly-goal-progress').max=goal.value;setState({trainingGoalMinutes:Number(goal.value)});refreshWeeklyStrip();};goal?.addEventListener('input',updateGoal);
  root.addEventListener('click',extraClick);root.addEventListener('keydown',extraKey);root.addEventListener('change',extraChange);cleanupFunctions.push(()=>{root.removeEventListener('click',extraClick);root.removeEventListener('keydown',extraKey);root.removeEventListener('change',extraChange);goal?.removeEventListener('input',updateGoal);});

  const sportSelect = document.querySelector("#sport-select");
  const sessionForm = document.querySelector("#session-form");
  const exportCsv = document.querySelector("#export-csv");
  const calPrev = document.querySelector("#cal-prev");
  const calNext = document.querySelector("#cal-next");
  const draft=getState().sessionDraft;if(draft?.duration){const input=document.getElementById('f-duration');if(input&&!input.value)input.value=draft.duration;setState({sessionDraft:null},{sync:false});}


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
        sleepBtns.forEach((b) => { b.classList.remove("is-selected"); b.setAttribute("aria-pressed", "false"); b.setAttribute("aria-checked","false"); b.tabIndex=-1; });
        btn.classList.add("is-selected");
        btn.setAttribute("aria-pressed", "true");
        btn.setAttribute("aria-checked","true");btn.tabIndex=0;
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
      window.dispatchEvent(new HashChangeEvent("hashchange"));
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
        visibility: state.team?.id && formData.get("visibility")==="shared" ? "shared" : "private",
      };
      session.load = computeLoad(session);

      const sessions = [...(state.sessions || []),session];
      setState({ ...state, sessions });

      window.dispatchEvent(new CustomEvent("optimicse-training-changed"));
      sessionForm.reset();
      sessionForm.querySelectorAll('input[name="visibility"]').forEach(input=>{input.checked=input.value===session.visibility;input.defaultChecked=input.checked;});
      const sharing=document.getElementById('sharing-consequence');if(sharing)sharing.textContent=session.visibility==='shared'?'This session will also be visible to your current coach.':'Only you will see this session.';
      if(getState().defaultVisibility!==session.visibility)setState({defaultVisibility:session.visibility});
      // Default the date field back to today so it's never empty
      const dateField = document.querySelector("#f-date");
      if (dateField) dateField.value = todayStr();

      // Live update: affected day cell + stats + history, no reload
      refreshTrackerDay(session.date);
      refreshTrackerStats();
      prependHistoryItem(session);
      refreshWeeklyStrip();
      document.querySelector(".calendar-empty")?.remove();
      const message=document.getElementById("session-message");if(message)message.textContent=session.visibility==="shared"?"Saved to your tracker and shared with your coach.":"Saved privately to your tracker.";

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
        s.notes || "",
      ]);

      const csv = [headers, ...rows].map(row=>row.map(value=>{let text=String(value??"");if(/^[=+@-]/.test(text))text="\'"+text;return `"${text.replaceAll('"','""')}"`;}).join(",")).join("\n");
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
        if (b.dataset.tabGroup === group) {b.classList.remove("is-current");b.setAttribute("aria-selected","false");b.tabIndex=-1;}
      });
      document.querySelectorAll(`[data-tab-panel="${group}"]`).forEach((p) => { p.hidden = true; });
      const panel = document.querySelector(`#${btn.dataset.tabTarget}`);
      if (panel) panel.hidden = false;
      btn.classList.add("is-current");btn.setAttribute("aria-selected","true");btn.tabIndex=0;
    };
    const key=event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const peers=[...tabBtns].filter(b=>b.dataset.tabGroup===btn.dataset.tabGroup);const index=peers.indexOf(btn);const next=event.key==='Home'?0:event.key==='End'?peers.length-1:(index+(event.key==='ArrowRight'?1:-1)+peers.length)%peers.length;peers[next].click();peers[next].focus();}};
    btn.addEventListener('keydown',key);btn.addEventListener("click", handleTab);
    cleanupFunctions.push(() => {btn.removeEventListener("click", handleTab);btn.removeEventListener('keydown',key);});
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
 const app=document.getElementById('app');
 const extra=event=>{const play=event.target.closest('[data-play-video]');if(play){const source=play.dataset.playVideo;if(!/^https:\/\/www\.youtube\.com\/embed\/[A-Za-z0-9_-]+$/.test(source)){showToast('This video is unavailable. Try another drill.');return;}const dialog=openDialog({title:play.dataset.videoTitle,content:`<div class="video-loading skeleton" role="status" aria-label="Loading drill video"></div><iframe class="drill-modal-video" title="${esc(play.dataset.videoTitle)}" src="${esc(source)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe><p class="field-hint">Video from the original publisher. If embedded playback is unavailable, open the original source below.</p><a class="text-link" href="${esc(source.replace('/embed/','/watch?v='))}" target="_blank" rel="noopener noreferrer">Open original video ${icon('arrow')}</a>`});const frame=dialog.querySelector('iframe');frame.addEventListener('load',()=>dialog.querySelector('.video-loading')?.remove(),{once:true});setTimeout(()=>dialog.isConnected&&dialog.querySelector('.video-loading')?.remove(),10000);}if(event.target.closest('[data-show-library]'))document.getElementById('drill-library')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});};app.addEventListener('click',extra);cleanupFunctions.push(()=>app.removeEventListener('click',extra));
 const custom=document.getElementById('custom-focus-form');if(custom){const add=event=>{event.preventDefault();if(!requireAuth())return;const input=custom.querySelector('input');const area=input.value.trim();if(!area)return;const state=getState();setState({drills:{...state.drills,customAreas:[...new Set([...(state.drills.customAreas||[]),area])],focus:[...new Set([...(state.drills.focus||[]),area])]}});window.dispatchEvent(new HashChangeEvent('hashchange'));};custom.addEventListener('submit',add);cleanupFunctions.push(()=>custom.removeEventListener('submit',add));}
 const imageError=event=>{if(event.target.matches('[data-video-thumb]')){event.target.hidden=true;}};app.addEventListener('error',imageError,true);cleanupFunctions.push(()=>app.removeEventListener('error',imageError,true));
 const keys=event=>{const target=event.target.closest('[data-dev-mode]');if(!target||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const tabs=[...document.querySelectorAll('[data-dev-mode]')];const i=tabs.indexOf(target);const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(i+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next].click();requestAnimationFrame(()=>document.querySelectorAll('[data-dev-mode]')[next]?.focus());};app.addEventListener('keydown',keys);cleanupFunctions.push(()=>app.removeEventListener('keydown',keys));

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
 if(getState().user?.role!=='coach')return;
 const app=document.getElementById('app');let disposed=false;let pending=0;let queue=Promise.resolve();let dragged=null;
 const status=message=>{const el=document.getElementById('plan-save-status');if(el){el.textContent=message;el.dataset.pending=String(pending>0);}};
 const refresh=()=>refreshCoachCalPanel(planForWeek(activeWeek()));
 const hydrate=async()=>{try{await hydrateRosterTiles();if(!disposed)refresh();}catch(error){if(!disposed){const el=document.getElementById('roster-status');if(el)el.textContent=error.message;}}};hydrate();
 const save=plan=>{plan.updatedAt=new Date().toISOString();setState({plans:upsertPlan(plan)},{sync:false});refresh();const snapshot=structuredClone(plan);pending++;status('Saving the team plan…');queue=queue.catch(()=>{}).then(async()=>{try{const {saveTeamPlan}=await import('./team.js');await saveTeamPlan(snapshot);pending--;if(!disposed)status(pending?'Saving the team plan…':'Plan shared with the right players.');}catch(error){pending--;if(!disposed){status(error.message+' Your draft is still here.');const el=document.getElementById('plan-save-status');if(el)el.insertAdjacentHTML('beforeend','<button class="button button--secondary button--sm" type="button" id="retry-plan-save">Retry save</button>');showToast('The plan has not synced. Your draft is still here.');}}});};
 const click=async event=>{
  const tile=event.target.closest('.roster-tile');if(tile){const state=getState(),member=state.roster.find(m=>m.sub===tile.dataset.playerSub);if(member)openDialog({title:member.firstName||member.username||'Shared training',kind:'drawer',content:playerDetailHtml(member,state.sharedSessions.filter(s=>s.playerSub===member.sub))});return;}
  if(event.target.closest('#roster-refresh')){const button=event.target.closest('button');button.disabled=true;await hydrate();if(button.isConnected)button.disabled=false;return;}
  const scope=event.target.closest('[data-scope]');if(scope){calState.scope=scope.dataset.scope;calState.player='';refresh();return;}
  const nav=event.target.closest('[data-cal-nav]');const week=event.target.closest('[data-planner-week]');if(nav||week){const plan=planForWeek(activeWeek());plan.activeWeek=week?Number(week.dataset.plannerWeek):Math.max(1,Math.min(4,plan.activeWeek+Number(nav.dataset.calNav)));setState({plans:upsertPlan(plan)},{sync:false});refresh();return;}
  const add=event.target.closest('.coach-cal-add');if(add){const plan=planForWeek(activeWeek());if(addPlannedSession(plan,add.dataset.day))save(plan);return;}
  const remove=event.target.closest('[data-plan-remove]');if(remove){const plan=planForWeek(activeWeek());removePlannedSession(plan,remove.dataset.planRemove);save(plan);return;}
  if(event.target.closest('#copy-previous-week')){if(calState.scope==='player'&&!calState.player){showToast('Choose a player first.');return;}if(!await confirmDialog({title:'Copy the previous week?',message:'This replaces this week’s planned sessions for the current audience only.',confirmLabel:'Copy week'}))return;const plan=planForWeek(activeWeek());copyPreviousWeek(plan);save(plan);}
  if(event.target.closest('#retry-plan-save'))save(planForWeek(activeWeek()));
 };
 const change=event=>{if(event.target.id==='coach-cal-player'){calState.player=event.target.value;refresh();}if(event.target.dataset.planIntensity){const plan=planForWeek(activeWeek());changePlannedIntensity(plan,event.target.dataset.planIntensity,event.target.value);save(plan);}if(event.target.id==='plan-start-date'){const plan=planForWeek(activeWeek());if(!event.target.value)return;const date=parseDateLocal(event.target.value);date.setDate(date.getDate()-(date.getDay()+6)%7);plan.startDate=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;save(plan);}if(event.target.dataset.planMove){const plan=planForWeek(activeWeek());const moved=movePlannedSession(plan,event.target.dataset.planMove,event.target.value);if(moved?.conflict)showToast('That audience already has a session on this day.');else if(moved)save(plan);}};
 const dragstart=event=>{const card=event.target.closest('.coach-cal-card');if(card){dragged=card.dataset.day;event.dataTransfer.setData('text/plain',dragged);event.dataTransfer.effectAllowed='move';card.classList.add('is-dragging');}};
 const dragover=event=>{const slot=event.target.closest('.coach-cal-slot');if(slot&&dragged){event.preventDefault();event.dataTransfer.dropEffect='move';slot.classList.add('is-over');}};
 const drop=event=>{const slot=event.target.closest('.coach-cal-slot');app.querySelectorAll('.is-over').forEach(el=>el.classList.remove('is-over'));if(slot&&dragged){event.preventDefault();const plan=planForWeek(activeWeek());const moved=movePlannedSession(plan,dragged,slot.dataset.day);if(moved?.conflict)showToast('That audience already has a session on this day.');else if(moved)save(plan);}dragged=null;};
 const dragend=()=>{dragged=null;app.querySelectorAll('.is-dragging,.is-over').forEach(el=>el.classList.remove('is-dragging','is-over'));};
 const key=event=>{const target=event.target.closest('[data-planner-week]');if(target&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const current=Number(target.dataset.plannerWeek);const next=event.key==='Home'?1:event.key==='End'?4:Math.max(1,Math.min(4,current+(event.key==='ArrowRight'?1:-1)));document.querySelector(`[data-planner-week="${next}"]`)?.click();document.querySelector(`[data-planner-week="${next}"]`)?.focus();}};
 for(const [name,handler] of [['click',click],['change',change],['dragstart',dragstart],['dragover',dragover],['drop',drop],['dragend',dragend],['keydown',key]]){app.addEventListener(name,handler);cleanupFunctions.push(()=>app.removeEventListener(name,handler));}cleanupFunctions.push(()=>{disposed=true;});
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
  const login=document.querySelector('#secure-login');
  const tabs=[...document.querySelectorAll('[data-auth-mode]')];
  const showTab=(tab)=>{tabs.forEach(t=>{const on=t===tab;t.classList.toggle('is-active',on);t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1;document.getElementById(t.getAttribute('aria-controls')).hidden=!on;});};
  tabs.forEach((tab,i)=>{const click=()=>showTab(tab);const key=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;showTab(tabs[next]);tabs[next].focus();}};tab.addEventListener('click',click);tab.addEventListener('keydown',key);cleanupFunctions.push(()=>{tab.removeEventListener('click',click);tab.removeEventListener('keydown',key);});});
  if(login){const handler=async()=>{login.disabled=true;const message=document.querySelector('#login-message');try{await loginWithRedirect();}catch(error){login.disabled=false;message.textContent='Couldn’t open secure sign-in. Please try again.';}};login.addEventListener('click',handler);cleanupFunctions.push(()=>login.removeEventListener('click',handler));}
  document.querySelectorAll('[data-password-toggle]').forEach(button=>{const handler=()=>{const input=document.getElementById(button.dataset.passwordToggle);const show=input.type==='password';input.type=show?'text':'password';button.setAttribute('aria-pressed',String(show));button.setAttribute('aria-label',show?'Hide password':'Show password');};button.addEventListener('click',handler);cleanupFunctions.push(()=>button.removeEventListener('click',handler));});
  const logout=document.querySelector('#logout-button');if(logout){const handler=()=>auth0Logout();logout.addEventListener('click',handler);cleanupFunctions.push(()=>logout.removeEventListener('click',handler));}
  const form=document.querySelector('#signup-form');if(!form)return;
  const availability=bindUsernameAvailability(form.querySelector('#auth-username'),form.querySelector('#auth-username-status'));cleanupFunctions.push(()=>availability.destroy());
  const handle=async e=>{e.preventDefault();if(!validateForm(form))return;if(availability.isTaken()){setFieldInputError(form.querySelector('#auth-username'),'That username is already in use.');return;}const data=new FormData(form);const button=form.querySelector('[type="submit"]');const message=form.querySelector('#signup-message');button.disabled=true;button.setAttribute('aria-busy','true');message.textContent='Creating your account…';try{await signupWithCredentials(data.get('email'),data.get('password'));saveUserMeta({name:data.get('name'),username:normalizeUsername(data.get('username')),role:data.get('role')||'player'});message.textContent='Account created. Opening secure sign-in…';await loginWithRedirect({authorizationParams:{login_hint:data.get('email')}});}catch(error){message.textContent=error.message||'Couldn’t create your account. Please try again.';message.className='form-message error';}finally{button.disabled=false;button.removeAttribute('aria-busy');}};
  form.addEventListener('submit',handle);cleanupFunctions.push(()=>form.removeEventListener('submit',handle));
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
  let pendingPhoto=state0.profile?.photo||'';let photoDirty=false;let heightDraft={...(state0.profile||{})};
  let baseline=profileForm?JSON.stringify([...new FormData(profileForm)]):'';
  const dirty=()=>{const bar=document.getElementById('profile-save-bar');if(bar)bar.hidden=!(photoDirty||JSON.stringify([...new FormData(profileForm)])!==baseline);};
  profileForm?.addEventListener('input',dirty);profileForm?.addEventListener('change',dirty);cleanupFunctions.push(()=>{profileForm?.removeEventListener('input',dirty);profileForm?.removeEventListener('change',dirty);});
  const overlay=document.getElementById('photo-overlay');if(overlay&&!isNative()){const click=()=>photoInput?.click();overlay.addEventListener('click',click);cleanupFunctions.push(()=>overlay.removeEventListener('click',click));}
  const weightToggle=document.getElementById('pf-weight-unit-toggle');let weightUnit=state0.profile?.weightUnit||'kg';
  const weightChange=event=>{if(event.target.name!=='weightUnit')return;const input=document.getElementById('pf-weight');const next=event.target.value;if(input?.value&&next!==weightUnit){const value=Number(input.value);input.value=(next==='lb'?value*2.2046226218:value/2.2046226218).toFixed(1);}weightUnit=next;dirty();};weightToggle?.addEventListener('change',weightChange);cleanupFunctions.push(()=>weightToggle?.removeEventListener('change',weightChange));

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
    pendingPhoto=dataUrl;photoDirty=true;dirty();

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

    showToast("Photo ready. Save changes to keep it.");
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
      reader.onload = async () => {try{const cropped=await cropPhoto(reader.result);if(cropped)applyPhotoDataUrl(cropped);}catch{if(photoMessage){photoMessage.textContent="That image could not be opened. Try a different photo.";photoMessage.className="form-message error";}}};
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
        const cropped=await cropPhoto(result.dataUrl);if(cropped)applyPhotoDataUrl(cropped);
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
    pendingPhoto="";photoDirty=true;dirty();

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

    showToast("Photo removed from preview. Save changes to keep it.");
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

  // Unit changes operate on an unsaved draft, preserving the physical value.
  const heightUnitToggle=document.getElementById('pf-height-unit-toggle');
  function readHeight(unit) {
    const fields = profileForm.elements;
    return heightFromFields(unit, fields.height?.value ?? '', fields.heightFt?.value ?? '',
      fields.heightIn?.value ?? '', heightDraft.height);
  }
  function heightChange(event) {
    if (event.target.name !== 'heightUnit') return;
    const oldUnit = heightDraft.heightUnit || 'ft';
    try {
      heightDraft.height = readHeight(oldUnit);
      heightDraft.heightUnit = event.target.value;
      document.getElementById('pf-height-inputs').innerHTML = renderHeightInputs(heightDraft);
      profileMessage.textContent = '';
      dirty();
    } catch (error) {
      profileForm.elements.heightUnit.value = oldUnit;
      profileMessage.textContent = error.message;
      profileMessage.className = 'form-message error';
    }
  }
  heightUnitToggle?.addEventListener('change', heightChange);
  cleanupFunctions.push(() => heightUnitToggle?.removeEventListener('change', heightChange));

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

      const heightUnit = formData.get("heightUnit") || "ft";
      let height;
      try {
        height = readHeight(heightUnit);
        heightDraft.height = height;
      } catch (error) {
        profileMessage.textContent = error.message;
        profileMessage.className = 'form-message error';
        return;
      }

      const username = normalizeUsername(formData.get("username"));

      const profile = {
        ...(state.profile || {}),
        username,
        photo: pendingPhoto,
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

      baseline=JSON.stringify([...new FormData(profileForm)]);photoDirty=false;dirty();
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
    let lookupVersion=0;const status=document.getElementById('profile-code-status');
    const lookup=debounce(async()=>{const code=joinCodeInput.value;const version=++lookupVersion;if(code.length!==6){if(status)status.textContent='Use the six-character code from your coach.';return;}if(status)status.textContent='Checking team…';try{const result=await request(`/api/teams/lookup?code=${encodeURIComponent(code)}`);if(version===lookupVersion&&status){status.textContent=`Ready to join ${result.team?.name||'your team'}.`;status.className='field-hint is-ok';}}catch(error){if(version===lookupVersion&&status){status.textContent=error.message;status.className='field-hint is-error';}}},400);joinCodeInput.addEventListener('input',lookup);cleanupFunctions.push(()=>{lookupVersion++;joinCodeInput.removeEventListener('input',lookup);});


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
      if (!await confirmDialog({title:"Leave this team?",message:"Your coach keeps sessions already shared with this team. Future sessions won’t be shared with this team after you leave.",confirmLabel:"Leave team",danger:true})) return;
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
 const app=document.getElementById('app');let disposed=false;
 import('./renderers/team.js').then(({hydrateTeamPage})=>hydrateTeamPage()).catch(error=>{const status=document.getElementById('team-status');if(status&&!disposed)status.textContent=error.message;});
 const refresh=()=>window.dispatchEvent(new HashChangeEvent('hashchange'));
 const click=async event=>{const button=event.target.closest('button');if(!button)return;try{
  if(button.matches('[data-copy-team-id]')){await navigator.clipboard.writeText(getState().team?.id||'');showToast('Team ID copied.');}
  if(button.matches('[data-copy-code],#team-code-copy')){await navigator.clipboard.writeText(getState().team?.joinCode||'');showToast('Join code copied.');}
  if(button.id==='team-regenerate'){if(!await confirmDialog({title:'Generate a new code?',message:'The old code will stop working. Current members will stay on your team.',confirmLabel:'Generate code'}))return;button.disabled=true;const {regenerateJoinCode}=await import('./team.js');await regenerateJoinCode(getState());refresh();showToast('New join code is ready.');}
  if(button.dataset.removePlayer){if(!await confirmDialog({title:`Remove ${button.dataset.playerName}?`,message:'They will leave your roster. Their own training history stays with them.',confirmLabel:'Remove player',danger:true}))return;button.disabled=true;const {removePlayer}=await import('./team.js');await removePlayer(getState(),button.dataset.removePlayer);refresh();showToast('Player removed from the team.');}
  if(button.id==='team-leave'){if(!await confirmDialog({title:'Leave this team?',message:'Your coach keeps sessions already shared with this team. Future sessions won’t be shared with this team after you leave.',confirmLabel:'Leave team',danger:true}))return;button.disabled=true;const {leaveTeam}=await import('./team.js');await leaveTeam(getState());refresh();showToast('You left the team.');}
 }catch(error){showToast(error.message||'Couldn’t update the team. Please try again.');}finally{if(button.isConnected)button.disabled=false;}};
 const submit=async event=>{const form=event.target;if(!form.matches('#create-team-form,#join-team-form'))return;event.preventDefault();if(!requireAuth()||!validateForm(form))return;const button=form.querySelector('[type="submit"]');const message=form.querySelector('#team-form-message');const data=new FormData(form);button.disabled=true;message.textContent=form.id==='create-team-form'?'Creating your team…':'Joining your team…';try{const team=await import('./team.js');if(form.id==='create-team-form')await team.createTeam(getState(),{name:data.get('name'),sport:data.get('sport')});else await team.joinTeam(getState(),data.get('code'));refresh();showToast(form.id==='create-team-form'?'Team created. Share your code to invite players.':'You joined the team.');}catch(error){message.textContent=error.message;message.className='form-message error';}finally{if(button.isConnected)button.disabled=false;}};
 let version=0;const lookup=debounce(async input=>{const current=++version;const status=document.getElementById('team-code-hint');if(!status)return;if(input.value.length!==6){status.textContent='Use the six-character code from your coach.';return;}status.textContent='Checking team…';try{const response=await request(`/api/teams/lookup?code=${encodeURIComponent(input.value)}`);if(current===version&&status.isConnected)status.textContent=`Ready to join ${response.team.name}.`;}catch(error){if(current===version&&status.isConnected)status.textContent=error.message;}},400);
 const input=event=>{if(event.target.id==='team-code-input'){event.target.value=event.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);lookup(event.target);}};
 for(const[name,handler]of[['click',click],['submit',submit],['input',input]]){app.addEventListener(name,handler);cleanupFunctions.push(()=>app.removeEventListener(name,handler));}cleanupFunctions.push(()=>{disposed=true;version++;});
}
