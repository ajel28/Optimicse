import { getState, setState, SPORTS } from "../state.js";
import { button, esc, emptyState, formatDate, sumBy, parseDateLocal } from "../utils.js";
import { icon, segmented } from "../ui.js";
import { layout } from "../router.js";
import { computeLoad, loadTier } from "../load.js";
import { findToday, soreRegions, SORENESS_REGIONS } from "../wellness.js";

function wellnessMap() {
  const map = new Map();
  (getState().wellness || []).forEach((w) => map.set(w.date, w));
  return map;
}

function sessionDay(session) {
  const d = session.date;
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  return parseDateLocal(d).toLocaleDateString("en-CA");
}

export function todayStr() {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

function sessionsForSport() {
  const state = getState();
  const sport = state.selectedSport || SPORTS[0];
  return state.sessions.filter((item) => item.sport === sport);
}

function toYMD(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getCalendarDays(sessions, month, year) {
  const firstDay = new Date(year, month, 1);
  const startDate = new Date(firstDay);
  startDate.setDate(startDate.getDate() - firstDay.getDay());

  const sessionsMap = {};
  sessions.forEach((session) => {
    const date = sessionDay(session);
    if (!sessionsMap[date]) sessionsMap[date] = [];
    sessionsMap[date].push(session);
  });

  const days = [];
  for (let i = 0; i < 42; i++) {
    const date = new Date(startDate);
    date.setDate(date.getDate() + i);
    const dateStr = toYMD(date);
    days.push({
      date: dateStr,
      display: date.getDate(),
      isCurrentMonth: date.getMonth() === month,
      isToday: dateStr === todayStr(),
      sessions: sessionsMap[dateStr] || [],
    });
  }
  return days;
}

function weekDaysFor(anchorStr, sessions) {
  const sessionsMap = {};
  sessions.forEach((session) => {
    const date = sessionDay(session);
    if (!sessionsMap[date]) sessionsMap[date] = [];
    sessionsMap[date].push(session);
  });

  const anchor = new Date(`${anchorStr}T00:00:00`);
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() - ((anchor.getDay() + 6) % 7));

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const dateStr = toYMD(d);
    days.push({
      date: dateStr,
      display: d.getDate(),
      dayName: dayNames[d.getDay()],
      isToday: dateStr === todayStr(),
      sessions: sessionsMap[dateStr] || [],
    });
  }
  return days;
}

function currentView() {
  const state = getState();
  const isMobile = window.matchMedia("(max-width: 640px)").matches;
  return state.calendarView || (isMobile ? "week" : "month");
}

function monthLabel(month, year) {
  return new Date(year, month).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function weekLabel(anchorStr) {
  const a = new Date(`${anchorStr}T00:00:00`);
  const mon = new Date(a);
  mon.setDate(a.getDate() - ((a.getDay() + 6) % 7));
  return `Week of ${mon.toLocaleDateString("en-US", { month: "long", day: "numeric" })}`;
}

function sessionCardHtml(s) {
  const load = computeLoad(s);
  const tier = loadTier(load);
  return `
    <div class="cal-session-card">
      <span class="cal-session-load">${esc(load)}</span>
      <span class="cal-session-tier">${esc(tier)}</span>
    </div>`;
}

// ── Visibility controls ─────────────────────────────────────────────

// Segmented "Just me / Me + Team" toggle. Rendered inside the log form
// when the player is on a team; absent otherwise.
export function visibilityToggleHtml(state) {
 const onTeam=Boolean(state.team?.id);const value=onTeam&&state.defaultVisibility==='shared'?'shared':'private';
 return `<div class="session-sharing">${segmented('visibility',[{value:'private',label:'Just my tracker'},...(onTeam?[{value:'shared',label:'My tracker + coach'}]:[])],value)}<p class="field-hint" id="sharing-consequence">${value==='shared'?'This session will also be visible to your current coach.':onTeam?'Only you will see this session.':'Only you will see this session. Join a team in Profile to share with a coach.'}</p></div>`;
}

// Small badge shown on history items when the session is shared.
export function visibilityBadgeHtml(session) {
  if (session.visibility !== "shared") return "";
  return `<span class="history-visibility" title="Shared with my team">Team</span>`;
}

export function assignedForDate(date){const output=[];for(const plan of getState().teamPlans||[]){if(!plan.startDate)continue;for(const [week,items]of Object.entries(plan.sessions||{})){for(const item of items){const day=typeof item==='string'?item:item.day;const index=['mon','tue','wed','thu','fri','sat','sun'].indexOf(day);if(index<0)continue;const d=parseDateLocal(plan.startDate);d.setDate(d.getDate()+(Number(week)-1)*7+index);if(toYMD(d)===date)output.push({title:plan.title||'Team plan',intensity:typeof item==='string'?'moderate':item.intensity});}}}return output;}
function assignedPills(date){return assignedForDate(date).map(item=>`<span class="tracker-planned-pill" title="${esc(item.title)}">${icon('calendar')}${esc(item.intensity)} · planned</span>`).join('');}

function buildDayCell(day) {
  const well = wellnessMap().get(day.date);
  return `
    <div class="cal-cell ${!day.isCurrentMonth ? "other-month" : ""} ${day.isToday ? "is-today" : ""} ${day.sessions.length > 0 ? "has-sessions" : ""} ${well ? "has-wellness" : ""}" data-date="${day.date}" tabindex="0" role="button" aria-label="${day.date}, ${day.sessions.length} logged sessions" aria-haspopup="dialog">
      <div class="cal-cell-head">
        <span class="cal-date ${day.isToday ? "today-dot" : ""}">${day.display}</span>
        ${well ? `<span class="wellness-dot" title="Checked in"></span>` : ""}
        ${day.sessions.length > 0 ? `<span class="cal-count">${day.sessions.length}</span>` : ""}
      </div>
      <div class="cal-sessions">
        ${assignedPills(day.date)}
        ${day.sessions.slice(0, 3).map(sessionCardHtml).join("")}
        ${day.sessions.length > 3 ? `<div class="cal-more">+${day.sessions.length - 3} more</div>` : ""}
      </div>
    </div>`;
}

function buildWeekCell(day) {
  const well = wellnessMap().get(day.date);
  return `
    <div class="cal-cell cal-cell--week ${day.isToday ? "is-today" : ""} ${day.sessions.length > 0 ? "has-sessions" : ""} ${well ? "has-wellness" : ""}" data-date="${day.date}" tabindex="0" role="button" aria-label="${day.date}, ${day.sessions.length} logged sessions" aria-haspopup="dialog">
      <div class="week-cell-left">
        <span class="week-cell-name">${day.dayName}</span>
        <span class="cal-date ${day.isToday ? "today-dot" : ""}">${day.display}</span>
        ${well ? `<span class="wellness-dot" title="Checked in"></span>` : ""}
        ${day.sessions.length > 0 ? `<span class="cal-count">${day.sessions.length}</span>` : ""}
      </div>
      <div class="cal-sessions">
        ${assignedPills(day.date)}
        ${day.sessions.slice(0, 3).map(sessionCardHtml).join("")}
        ${day.sessions.length > 3 ? `<div class="cal-more">+${day.sessions.length - 3} more</div>` : ""}
      </div>
    </div>`;
}

function historyItemHtml(item) {
  const itemLoad = computeLoad(item);
  const itemTier = loadTier(itemLoad);
  return `
    <details class="history-item">
      <summary class="history-summary">
        <div class="history-left">
          <span class="history-date">${formatDate(item.date)}</span>
          <span class="history-sport badge">${esc(item.sport)}</span>
          ${visibilityBadgeHtml(item)}
        </div>
        <div class="history-right">
          <span class="history-load-badge">${esc(itemLoad)} <small>${esc(itemTier)}</small></span>
          <span class="history-metric"><strong>${esc(item.distance)}</strong> km</span>
          ${item.duration ? `<span class="history-metric"><strong>${esc(item.duration)}</strong> min</span>` : ""}
          ${item.speed ? `<span class="history-metric"><strong>${esc(item.speed)}</strong> km/h</span>` : ""}
        </div>
      </summary>
      <div class="history-body">
        <div class="history-detail-grid">
          <div class="history-detail"><span>Load score</span><strong>${esc(itemLoad)}</strong></div>
          <div class="history-detail"><span>Tier</span><strong>${esc(itemTier)}</strong></div>
          <div class="history-detail"><span>Sprints</span><strong>${esc(item.sprints)}</strong></div>
          <div class="history-detail"><span>HR avg/max</span><strong>${esc(item.heartAvg)} / ${esc(item.heartMax)}</strong></div>
          <div class="history-detail"><span>Accel/Decel</span><strong>${esc(item.accelerations)} / ${esc(item.decelerations)}</strong></div>
          <div class="history-detail"><span>High-speed</span><strong>${esc(item.highSpeed)} m</strong></div>
        </div>
        ${item.notes ? `<p class="history-notes">${esc(item.notes)}</p>` : ""}
      </div>
    </details>`;
}

function statsForMonth(sessions, month, year) {
  const monthSessions = sessions.filter((s) => {
    const d = parseDateLocal(s.date);
    return d.getMonth() === month && d.getFullYear() === year;
  });
  const totalLoad = monthSessions.reduce((sum, s) => sum + computeLoad(s), 0);
  return {
    monthSessions,
    totalLoad,
    avgLoad: monthSessions.length ? Math.round(totalLoad / monthSessions.length) : "--",
  };
}

export function getCalendarState() {
  const state = getState();
  const now = new Date();
  return {
    month: state.calendarMonth ?? now.getMonth(),
    year: state.calendarYear ?? now.getFullYear(),
  };
}

export function changeMonth(direction) {
  const state = getState();
  const now = new Date();

  // Week view scrolls 7 days at a time
  if (currentView() === "week") {
    const anchor = state.calendarAnchor || todayStr();
    const a = new Date(`${anchor}T00:00:00`);
    a.setDate(a.getDate() + (direction === "prev" ? -7 : 7));
    setState({ ...state, calendarAnchor: toYMD(a) });
    return;
  }

  let month = state.calendarMonth ?? now.getMonth();
  let year = state.calendarYear ?? now.getFullYear();

  if (direction === "prev") {
    month--;
    if (month < 0) { month = 11; year--; }
  } else {
    month++;
    if (month > 11) { month = 0; year++; }
  }

  setState({ ...state, calendarMonth: month, calendarYear: year });
}

export function setCalendarView(view) {
  const state = getState();
  setState({ ...state, calendarView: view });
}

// ── Live updates (no full re-render) ───────────────────────────────

export function refreshTrackerDay(dateStr) {
 const cell=document.querySelector(`.cal-cell[data-date="${dateStr}"]`);if(!cell)return false;
 const state=getState();let day;
 if(currentView()==='week')day=weekDaysFor(state.calendarAnchor||todayStr(),sessionsForSport()).find(d=>d.date===dateStr);
 else{const cal=getCalendarState();day=getCalendarDays(sessionsForSport(),cal.month,cal.year).find(d=>d.date===dateStr);}
 if(!day)return false;
 const template=document.createElement('template');template.innerHTML=currentView()==='week'?buildWeekCell(day):buildDayCell(day);const replacement=template.content.firstElementChild;replacement.classList.add('pulse');const hadFocus=cell===document.activeElement;cell.replaceWith(replacement);if(hadFocus)replacement.focus({preventScroll:true});setTimeout(()=>replacement.classList.remove('pulse'),1000);return true;
}

export function refreshTrackerStats() {
 const el=document.getElementById('weekly-summary');if(el)el.innerHTML=weeklySummaryHtml(sessionsForSport());
}

function weeklySummaryHtml(sessions){
 const days=weekDaysFor(todayStr(),sessions);const thisWeek=days.flatMap(d=>d.sessions);const minutes=thisWeek.reduce((n,s)=>n+Number(s.duration||0),0);const load=thisWeek.reduce((n,s)=>n+computeLoad(s),0);
 const previous=weekDaysFor(toYMD(new Date(parseDateLocal(todayStr()).getTime()-7*86400000)),sessions).flatMap(d=>d.sessions).reduce((n,s)=>n+computeLoad(s),0);const trend=previous?Math.round((load-previous)/previous*100):null;
 const dates=new Set(sessions.map(sessionDay));let streak=0;const cursor=parseDateLocal(todayStr());if(!dates.has(toYMD(cursor)))cursor.setDate(cursor.getDate()-1);while(dates.has(toYMD(cursor))){streak++;cursor.setDate(cursor.getDate()-1);}
 const loads=days.map(d=>d.sessions.reduce((n,s)=>n+computeLoad(s),0));const max=Math.max(...loads,1);const line=loads.map((v,i)=>`${i===0?'M':'L'}${i*16},${30-v/max*26}`).join(' ');
 const spark=`<svg class="mini-spark" viewBox="0 0 96 32" aria-hidden="true"><path d="${line}"/></svg>`;
 return [['Weekly load',load.toLocaleString(),'Your logged work'],['Sessions',String(thisWeek.length),`${minutes} minutes this week`],['Streak',String(streak),`day${streak===1?'':'s'} with training`],['Load trend',trend===null?'—':`${trend>0?'+':''}${trend}%`,trend===null?'Log a previous week to compare':'Compared with last week']].map(([label,value,hint])=>`<article class="stat-card"><span>${label}</span><strong class="stat-value">${value}</strong>${spark}<small>${hint}</small></article>`).join('');
}

export function prependHistoryItem(session) {
  const list = document.querySelector(".history-list");
  if (!list) {
    // History was previously empty — rebuild the section
    const panel = document.querySelector(".history-panel");
    if (panel) {
      const sessions = sessionsForSport();
      panel.innerHTML = `<div class="panel-heading">
          <h2>Session history</h2>
        </div>
        <div class="history-list">${sessions.slice().reverse().map(historyItemHtml).join("")}</div>`;
    }
    return;
  }
  list.insertAdjacentHTML("afterbegin", historyItemHtml(session));
}

// ── This-week strip ────────────────────────────────────

function weeklyStripHtml(sessions) {
  const days = weekDaysFor(todayStr(), sessions);
  return days
    .map((d) => {
      const loadSum = Math.round(d.sessions.reduce((sum, s) => sum + computeLoad(s), 0));
      const well = wellnessMap().get(d.date);
      return `
        <div class="week-strip-day${d.isToday ? " is-today" : ""}${d.sessions.length ? " has-sessions" : ""}" data-date="${d.date}">
          <small>${d.dayName}</small>
          <strong>${d.display}</strong>
          ${d.sessions.length ? `<span class="ws-load" title="Load this day">${esc(loadSum)}</span>` : well ? `<span class="wellness-dot" title="Checked in"></span>` : `<span class="ws-empty">&nbsp;</span>`}
        </div>`;
    })
    .join("");
}

export function refreshWeeklyStrip() {
  const el = document.querySelector("#week-strip");
  if (!el) return false;
  el.innerHTML = weeklyStripHtml(sessionsForSport());
  const minutes=weekDaysFor(todayStr(),sessionsForSport()).flatMap(d=>d.sessions).reduce((n,s)=>n+Number(s.duration||0),0);
  const progress=document.getElementById("weekly-goal-progress");if(progress){progress.value=Math.min(minutes,Number(progress.max));const text=progress.parentElement.querySelector("span");if(text)text.textContent=`${minutes} minutes logged`;}
  return true;
}

// ── Daily wellness check-in card ─────────────────────────────────

function sleepPickerHtml(value) {
  return [1, 2, 3, 4, 5]
    .map(
      (n) =>
        `<button type="button" class="sleep-btn${value === n ? " is-selected" : ""}" data-sleep="${n}" aria-pressed="${value === n}" role="radio" aria-checked="${value === n}" tabindex="${value===n||(!value&&n===1)?0:-1}">${n}</button>`
    )
    .join("");
}

function sorenessGridHtml(value) {
  return SORENESS_REGIONS.map((r) => {
    const level = value?.[r.id] || 0;
    const labels = ["OK", "Mild", "Sore", "Very sore"];
    return `<button type="button" class="sore-chip${level ? ` level-${level}` : ""}" data-region="${r.id}" data-level="${level}" aria-pressed="${level > 0}"><span>${esc(r.label)}</span><small>${labels[level]}</small></button>`;
  }).join("");
}

function wellnessCardHtml() {
  const rec = findToday();
  const editing = !rec || window.__optimicseWellnessEdit === true;
  if (window.__optimicseWellnessEdit === true) window.__optimicseWellnessEdit = false;

  if (!editing) {
    const sore = soreRegions(rec);
    return `<section class="panel wellness-panel">
      <div class="panel-heading">
        <div><span class="eyebrow">Daily check-in</span><h2>Checked in</h2></div>
        <span class="badge">Today</span>
      </div>
      <div class="wellness-chips">
        <span class="wellness-chip"><strong>${rec.sleep}</strong>/5 sleep</span>
        <span class="wellness-chip"><strong>${rec.energy}</strong>/10 energy</span>
        <span class="wellness-chip"><strong>${rec.readiness}</strong>/10 readiness</span>
      </div>
      ${sore.length ? `<p class="wellness-sore">Flagged: <strong>${esc(sore.join(", "))}</strong></p>` : `<p class="wellness-fresh">No soreness flagged</p>`}
      <button class="button button--ghost" id="wellness-edit" type="button">Update check-in</button>
    </section>`;
  }

  const prev = editing && rec ? rec : null;
  return `<section class="panel wellness-panel">
    <div class="panel-heading">
      <div><span class="eyebrow">Daily check-in</span><h2>${prev ? "Update your check-in" : "How ready are you?"}</h2></div>
    </div>
    <form id="wellness-form" class="wellness-form" novalidate>
      <span class="field-label">Sleep last night</span>
      <div class="sleep-select" id="w-sleep" role="radiogroup" aria-label="Sleep last night">
        ${sleepPickerHtml(prev ? prev.sleep : 0)}
      </div>
      <label class="field-label" for="w-energy">Energy <output id="w-energy-out">${prev ? prev.energy : 5}</output>/10</label>
      <input class="wellness-range" id="w-energy" type="range" min="1" max="10" value="${prev ? prev.energy : 5}">
      <label class="field-label" for="w-readiness">Readiness <output id="w-readiness-out">${prev ? prev.readiness : 5}</output>/10</label>
      <input class="wellness-range" id="w-readiness" type="range" min="1" max="10" value="${prev ? prev.readiness : 5}">
      <span class="field-label">Soreness &mdash; tap any area</span>
      <div class="soreness-grid">${sorenessGridHtml(prev ? prev.soreness : null)}</div>
      <button class="button button--primary form-submit" id="wellness-submit" type="submit">Save check-in <span>&rarr;</span></button>
      <div class="form-message" id="wellness-message" role="status"></div>
    </form>
  </section>`;
}

export function pbBannerHtml(broke) {
  return `<div class="pb-banner" role="status">
    <strong>New personal best!</strong>
    <span>${broke.map((b) => `${esc(b.label)} ${esc(b.value)}${b.unit ? " " + esc(b.unit) : ""}`).join(" &middot; ")}</span>
  </div>`;
}

export function renderTracker() {
 const state=getState();if(state.user?.role==='coach')return layout('Team workspace','Coach',`<section class="panel"><h2>Your team is over here.</h2><p>Manage players and plan the week from your team workspace.</p>${button('Open team','team')}</section>`);
 const sport=state.selectedSport||SPORTS[0];const sessions=sessionsForSport();const cal=getCalendarState();const view=currentView();const days=view==='week'?weekDaysFor(state.calendarAnchor||todayStr(),sessions):getCalendarDays(sessions,cal.month,cal.year);
 const minutes=weekDaysFor(todayStr(),sessions).flatMap(d=>d.sessions).reduce((n,s)=>n+Number(s.duration||0),0);const goal=state.trainingGoalMinutes||180;
 return layout('Your training, in view.','Tracker',`
 <div class="tracker-top"><div class="sport-chips" aria-label="Choose sport">${SPORTS.map(name=>`<button class="ui-chip" type="button" data-sport="${esc(name)}" aria-pressed="${name===sport}">${esc(name)}</button>`).join('')}</div><label class="sr-only" for="sport-select">Sport</label><select id="sport-select" hidden>${SPORTS.map(name=>`<option ${name===sport?'selected':''}>${esc(name)}</option>`).join('')}</select><button class="button button--ghost" id="export-csv" type="button">${icon('upload')}Export history</button></div>
 <section class="weekly-summary" id="weekly-summary" aria-label="This week's training">${weeklySummaryHtml(sessions)}</section>
 <div class="tracker-layout"><div class="tracker-main"><div class="section-tabs" role="tablist" aria-label="Tracker views"><button class="tab-btn is-current" type="button" role="tab" aria-selected="true" aria-controls="calendar-panel" data-tab-group="cal" data-tab-target="calendar-panel">Calendar</button><button class="tab-btn" type="button" role="tab" aria-selected="false" aria-controls="history-panel" tabindex="-1" data-tab-group="cal" data-tab-target="history-panel">History</button></div><section class="panel calendar-panel" id="calendar-panel" data-tab-panel="cal" role="tabpanel"><div class="calendar-nav"><button class="icon-button" id="cal-prev" type="button" aria-label="Previous ${view}">${icon('arrow')}</button><div class="calendar-nav-center"><h2 class="calendar-title">${view==='week'?weekLabel(state.calendarAnchor||todayStr()):monthLabel(cal.month,cal.year)}</h2><div class="view-toggle" aria-label="Calendar view"><button class="view-toggle-btn ${view==='week'?'is-active':''}" data-cal-view="week" aria-pressed="${view==='week'}" type="button">Week</button><button class="view-toggle-btn ${view==='month'?'is-active':''}" data-cal-view="month" aria-pressed="${view==='month'}" type="button">Month</button></div></div><button class="icon-button" id="cal-next" type="button" aria-label="Next ${view}">${icon('arrow')}</button></div><div class="calendar-grid"><div class="calendar-header" ${view==='week'?'hidden':''}>${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>`<div class="cal-day-name">${d}</div>`).join('')}</div><div class="calendar-body ${view==='week'?'is-week':''}">${days.map(view==='week'?buildWeekCell:buildDayCell).join('')}</div></div>${!sessions.length?'<p class="calendar-empty">Your first session will appear here. Start with the form alongside.</p>':''}</section><section class="panel history-panel" id="history-panel" data-tab-panel="cal" role="tabpanel" hidden><div class="panel-heading"><h2>Session history</h2></div>${sessions.length?`<div class="history-list">${sessions.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(historyItemHtml).join('')}</div>`:emptyState('Your history starts here','Log a session to keep the work in view.','<button class="button button--secondary" type="button" data-focus-session>Add a session</button>')}</section><section class="panel weekly-target"><div class="section-title">${icon('calendar')}<h2>A little structure for the week</h2></div><p>Set a time target for your own planning. It is not a prescribed training volume.</p><label class="field-label" for="weekly-goal">Weekly minutes <output id="weekly-goal-output">${goal}</output></label><input id="weekly-goal" type="range" min="30" max="1200" step="30" value="${goal}"><div class="goal-meter"><progress id="weekly-goal-progress" max="${goal}" value="${Math.min(minutes,goal)}" aria-label="Logged minutes toward your weekly target"></progress><span>${minutes} minutes logged</span></div><div class="week-strip" id="week-strip">${weeklyStripHtml(sessions)}</div></section>${wellnessCardHtml()}</div><aside class="tracker-sidebar"><section class="panel log-panel" id="log-panel"><div class="panel-heading"><div><span class="eyebrow">One session at a time</span><h2>Log the work</h2></div><span class="badge">${esc(sport)}</span></div>
          <form id="session-form" class="data-form" novalidate>
            ${visibilityToggleHtml(state)}
            <div class="form-row">
              <div class="form-field">
                <label class="field-label" for="f-date">Date</label>
                <input class="field-input" id="f-date" name="date" type="date" value="${todayStr()}" max="${todayStr()}" data-validate="required,date">
              </div>
              <div class="form-field">
                <label class="field-label" for="f-distance">Distance</label>
                <div class="field-unit-wrap">
                  <input class="field-input" id="f-distance" name="distance" type="number" min="0" step="0.1" placeholder="0" data-validate="required,positive">
                  <span class="field-unit">km</span>
                </div>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label class="field-label" for="f-duration">Duration</label>
                <div class="field-unit-wrap">
                  <input class="field-input" id="f-duration" name="duration" type="number" min="1" max="720" step="1" placeholder="45" data-validate="required,number,positive">
                  <span class="field-unit">min</span>
                </div>
              </div>
              <div class="form-field">
                <label class="field-label" for="f-speed">Top speed</label>
                <div class="field-unit-wrap">
                  <input class="field-input" id="f-speed" name="speed" type="number" min="0" step="0.1" placeholder="0" data-validate="number,positive">
                  <span class="field-unit">km/h</span>
                </div>
              </div>
            </div>
            <details class="adv-metrics" id="adv-metrics">
              <summary>Advanced metrics <span class="adv-count" id="adv-count">0 filled</span></summary>
              <div class="adv-metrics-body">
                <div class="form-row">
                  <div class="form-field">
                    <label class="field-label" for="f-sprints">Sprints</label>
                    <div class="field-unit-wrap">
                      <input class="field-input" id="f-sprints" name="sprints" type="number" min="0" step="1" placeholder="0" data-validate="number,positive">
                      <span class="field-unit">reps</span>
                    </div>
                  </div>
                  <div class="form-field">
                    <label class="field-label" for="f-highspeed">High-speed dist</label>
                    <div class="field-unit-wrap">
                      <input class="field-input" id="f-highspeed" name="highSpeed" type="number" min="0" step="1" placeholder="0" data-validate="number,positive">
                      <span class="field-unit">m</span>
                    </div>
                  </div>
                </div>
                <div class="form-row">
                  <div class="form-field">
                    <label class="field-label" for="f-heartavg">HR avg</label>
                    <div class="field-unit-wrap">
                      <input class="field-input" id="f-heartavg" name="heartAvg" type="number" min="0" step="1" placeholder="0" data-validate="number,positive">
                      <span class="field-unit">bpm</span>
                    </div>
                  </div>
                  <div class="form-field">
                    <label class="field-label" for="f-heartmax">HR max</label>
                    <div class="field-unit-wrap">
                      <input class="field-input" id="f-heartmax" name="heartMax" type="number" min="0" step="1" placeholder="0" data-validate="number,positive">
                      <span class="field-unit">bpm</span>
                    </div>
                  </div>
                </div>
                <div class="form-row">
                  <div class="form-field">
                    <label class="field-label" for="f-accel">Accel / Decel</label>
                    <div class="field-unit-wrap">
                      <input class="field-input" id="f-accel" name="accelerations" type="number" min="0" step="1" placeholder="0" data-validate="number,positive">
                      <span class="field-unit">reps</span>
                    </div>
                  </div>
                  <div class="form-field">
                    <label class="field-label" for="f-decel">Decelerations</label>
                    <div class="field-unit-wrap">
                      <input class="field-input" id="f-decel" name="decelerations" type="number" min="0" step="1" placeholder="0" data-validate="number,positive">
                      <span class="field-unit">reps</span>
                    </div>
                  </div>
                </div>
              </div>
            </details>
            <div class="form-field">
              <label class="field-label" for="f-notes">Notes</label>
              <textarea class="field-input field-textarea" id="f-notes" name="notes" rows="2" placeholder="Recovery session, away game..."></textarea>
            </div>
            <button class="button button--primary form-submit" id="session-submit" type="submit">Save session ${icon("check")}</button>
            <div class="form-message" id="session-message" role="status"></div>
          </form>
 </section></aside></div>`);
}
