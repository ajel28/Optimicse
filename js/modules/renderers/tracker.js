import { getState, setState, SPORTS } from "../state.js";
import { button, esc, emptyState, formatDate, sumBy, classNames } from "../utils.js";
import { layout } from "../router.js";
import { computeLoad, loadTier } from "../load.js";

function getCalendarDays(sessions, month, year) {
  const firstDay = new Date(year, month, 1);
  const startDate = new Date(firstDay);
  startDate.setDate(startDate.getDate() - firstDay.getDay());

  const sessionsMap = {};
  sessions.forEach((session) => {
    const date = new Date(session.date).toLocaleDateString("en-CA");
    if (!sessionsMap[date]) sessionsMap[date] = [];
    sessionsMap[date].push(session);
  });

  const days = [];
  for (let i = 0; i < 42; i++) {
    const date = new Date(startDate);
    date.setDate(date.getDate() + i);
    const dateStr = date.toLocaleDateString("en-CA");
    days.push({
      date: dateStr,
      display: date.getDate(),
      isCurrentMonth: date.getMonth() === month,
      isToday: dateStr === new Date().toLocaleDateString("en-CA"),
      sessions: sessionsMap[dateStr] || [],
    });
  }
  return days;
}

function monthLabel(month, year) {
  return new Date(year, month).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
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

export function renderTracker() {
  const state = getState();
  const sport = state.selectedSport || SPORTS[0];
  const sessions = state.sessions.filter((item) => item.sport === sport);

  const now = new Date();
  const calMonth = state.calendarMonth ?? now.getMonth();
  const calYear = state.calendarYear ?? now.getFullYear();

  const calendarDays = getCalendarDays(sessions, calMonth, calYear);

  const monthSessions = sessions.filter((s) => {
    const d = new Date(s.date);
    return d.getMonth() === calMonth && d.getFullYear() === calYear;
  });

  const totalLoad = monthSessions.reduce((sum, s) => sum + computeLoad(s), 0);
  const avgLoad = monthSessions.length ? Math.round(totalLoad / monthSessions.length) : "--";

  return layout(
    "Session tracker",
    "01 / Player workspace",
    `<div class="toolbar">
      <label class="label">Sport</label>
      <select id="sport-select">
        ${SPORTS.map(
          (s) => `<option ${s === sport ? "selected" : ""}>${esc(s)}</option>`
        ).join("")}
      </select>
      <button class="button button--secondary" id="export-csv" type="button">Export history &darr;</button>
    </div>

    <div class="tracker-layout">
      <section class="panel calendar-panel">
        <div class="calendar-nav">
          <button class="icon-button" id="cal-prev" type="button" aria-label="Previous month">&larr;</button>
          <h2 class="calendar-title">${monthLabel(calMonth, calYear)}</h2>
          <button class="icon-button" id="cal-next" type="button" aria-label="Next month">&rarr;</button>
        </div>
        <div class="calendar-grid">
          <div class="calendar-header">
            <div class="cal-day-name">Sun</div>
            <div class="cal-day-name">Mon</div>
            <div class="cal-day-name">Tue</div>
            <div class="cal-day-name">Wed</div>
            <div class="cal-day-name">Thu</div>
            <div class="cal-day-name">Fri</div>
            <div class="cal-day-name">Sat</div>
          </div>
          <div class="calendar-body">
            ${calendarDays
              .map(
                (day) => `
              <div class="cal-cell ${!day.isCurrentMonth ? "other-month" : ""} ${day.isToday ? "is-today" : ""} ${day.sessions.length > 0 ? "has-sessions" : ""}" data-date="${day.date}">
                <div class="cal-cell-head">
                  <span class="cal-date ${day.isToday ? "today-dot" : ""}">${day.display}</span>
                  ${day.sessions.length > 0 ? `<span class="cal-count">${day.sessions.length}</span>` : ""}
                </div>
                <div class="cal-sessions">
                  ${day.sessions
                    .slice(0, 3)
                    .map(
                      (s) => {
                        const load = computeLoad(s);
                        const tier = loadTier(load);
                        return `
                    <div class="cal-session-card">
                      <span class="cal-session-load">${esc(load)}</span>
                      <span class="cal-session-tier">${esc(tier)}</span>
                    </div>`;
                      }
                    )
                    .join("")}
                  ${day.sessions.length > 3 ? `<div class="cal-more">+${day.sessions.length - 3} more</div>` : ""}
                </div>
              </div>`
              )
              .join("")}
          </div>
        </div>
      </section>

      <div class="tracker-sidebar">
        <section class="panel log-panel">
          <div class="panel-heading">
            <div>
              <span class="eyebrow">Log your performance</span>
              <h2>New session</h2>
            </div>
            <span class="badge">${esc(sport)}</span>
          </div>
          <form id="session-form" class="data-form" novalidate>
            <div class="form-row">
              <div class="form-field">
                <label class="field-label" for="f-date">Date</label>
                <input class="field-input" id="f-date" name="date" type="date" data-validate="required">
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
                  <input class="field-input" id="f-duration" name="duration" type="number" min="0" step="1" placeholder="0" data-validate="number,positive">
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
            <div class="form-field">
              <label class="field-label" for="f-notes">Notes</label>
              <textarea class="field-input field-textarea" id="f-notes" name="notes" rows="2" placeholder="Recovery session, away game..."></textarea>
            </div>
            <button class="button button--primary form-submit" id="session-submit" type="submit">Save session <span>&rarr;</span></button>
            <div class="form-message" id="session-message" role="status"></div>
          </form>
        </section>

        <section class="panel stats-panel">
          <span class="eyebrow">This month</span>
          <div class="stats-grid">
            <div class="stat-card">
              <div class="stat-value">${monthSessions.length}<small>sessions</small></div>
            </div>
            <div class="stat-card">
              <div class="stat-value">${sumBy(monthSessions, "distance").toFixed(1)}<small>km total</small></div>
            </div>
            <div class="stat-card">
              <div class="stat-value">${totalLoad.toLocaleString()}<small>total load</small></div>
            </div>
            <div class="stat-card">
              <div class="stat-value">${avgLoad}<small>avg load</small></div>
            </div>
          </div>
        </section>
      </div>
    </div>

    <section class="panel history-panel">
      <div class="panel-heading">
        <h2>Session history</h2>
      </div>
      ${
        sessions.length
          ? `<div class="history-list">${sessions
              .slice()
              .reverse()
              .map(
                (item) => {
                  const itemLoad = computeLoad(item);
                  const itemTier = loadTier(itemLoad);
                  return `
            <details class="history-item">
              <summary class="history-summary">
                <div class="history-left">
                  <span class="history-date">${formatDate(item.date)}</span>
                  <span class="history-sport badge">${esc(item.sport)}</span>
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
              )
              .join("")}</div>`
          : emptyState(
              "No sessions yet",
              "Log your first session to start building your history.",
              button("Add session", "tracker")
            )
      }
    </section>`
  );
}
