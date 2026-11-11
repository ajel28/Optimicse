/**
 * State & persistence layer.
 *
 * ── localStorage schema ───────────────────────────────────────────
 *
 * Global (not role/user-specific):
 *   optimicse_global            { user: {...} }   current Auth0 user
 *
 * Per-user — key = `optimicse_<name>_<base64(sub|email)>` ("=" stripped):
 *   optimicse_profile_*         { firstName, heightUnit, ... } profile
 *   optimicse_sessions_*        [ { id, date, sport, distance, duration,
 *                                   speed, sprints, highSpeed, heartAvg,
 *                                   heartMax, accelerations, decelerations,
 *                                   load, notes } ]
 *                              date is a local `YYYY-MM-DD` string; `load`
 *                              is the computed 0–10 000 score.
 *   optimicse_plans_*           [ { id, type:"block", title, activeWeek,
 *                                   sessions: {1:[{day,intensity},..],
 *                                               2:[],3:[],4:[]},
 *                                   createdAt, updatedAt } ]  coach block;
 *                                   intensity is light|moderate|hard and
 *                                   legacy "mon" strings read as moderate.
 *   optimicse_drills_*          { saved: [drillId], completed: [drillId] }
 *   optimicse_wellness_*        [ { date, sleep:1-5, energy:1-10,
 *                                   readiness:1-10,
 *                                   soreness:{hamstring,groin,quadriceps,
 *                                             knee,ankle,lowerback:0-3} } ]
 *                              one record per local `YYYY-MM-DD` (upsert).
 *   optimicse_sport_*           selected sport label (e.g. "Soccer")
 *   optimicse_calMonth_* / _calYear_*   tracker calendar view state
 *
 * Anon users use an `anon` id bucket; their data is in-memory only
 * and is not persisted (saveUserData() skips when state.user is null).
 *
 * Profile meta keyed by Auth0 sub; everything else by sub||email, so
 * two users can never read each other's keys (see userKey()).
 *
 * Remote mirror: same shape is pushed to /api/state (see sync.js).
 * New users start empty — no sample/demo sessions are ever created.
 */

const SPORTS = [
  "Soccer",
  "Basketball",
  "Football",
  "Track",
  "Swimming",
  "Tennis",
];

// Premade filter taxonomy for the soccer drill library.
// Edit these categories freely — the Development tab builds its filter
// chips straight from this object.
const SOCCER_FILTERS = {
  "Core technique": [
    "First touch",
    "Dribbling",
    "Passing",
    "Receiving",
    "Shooting",
    "Crossing",
  ],
  "Position craft": ["Combination play", "Pressing", "1v1 duels", "Goalkeeping"],
  Fitness: ["Speed & agility", "Strength & power", "Endurance"],
  Recovery: ["Recovery", "Mobility"],
};

const DRILL_LEVELS = ["Foundation", "Intermediate", "Advanced", "Recovery"];

// Activity selector on the Development tab. Each mode renders its own
// filter taxonomy + library (soccer, basketball, strength & conditioning).
const DEVMODES = ["Soccer", "Basketball", "Strength & Conditioning", "Nutrition"];

// Basketball drill taxonomy — the Development tab builds filter chips
// straight from this object (same shape as SOCCER_FILTERS).
const BASKETBALL_FILTERS = {
  "Ball handling": ["Dribbling", "Crossover", "Handles"],
  Shooting: ["Catch & shoot", "Off the dribble", "Free throws"],
  Playmaking: ["Passing", "Court vision", "Pick & roll"],
  Defense: ["On-ball", "Closeouts", "Rebounding"],
  "Athleticism": ["Speed & agility", "Vertical", "Conditioning"],
};

// Strength & conditioning taxonomy (sport-agnostic).
const STRENGTH_FILTERS = {
  Focus: ["Strength", "Power", "Endurance", "Speed & agility", "Mobility", "Recovery", "Core"],
};

// Small curated library. Completion IDs from older libraries remain in account history.
// Sources are primary publishers; session duration is shown only where the source gives it.
const DRILLS=[{
 id:'fifa-technical-circuit-1',title:'Technical activation: passing circuit',areas:['Passing','Receiving','First touch','Combination play'],level:'Intermediate',description:'A FIFA circuit for passing, receiving and coordinated movement with five to seven players.',source:'https://www.fifatrainingcentre.com/en/practice/technical-activation/technical-activation-circuit-1.php',publisher:'FIFA Training Centre',duration:'2–4 min per drill',durationKind:'Practice duration; varies by group size',video:'',verified:true
}];
const BASKETBALL_DRILLS=[{
 id:'jr-nba-shooting-fundamentals',title:'Fundamentals of shooting',areas:['Catch & shoot','Free throws'],level:'Foundation',description:'A shooting fundamentals demonstration from Jr. NBA.',source:'https://www.youtube.com/watch?v=t7ciq_x4138',publisher:'Jr. NBA',video:'https://www.youtube.com/embed/t7ciq_x4138',duration:'Length shown in player',verified:true
}];
const STRENGTH_DRILLS=[{
 id:'nhs-strength-flex-videos',title:'Strength and flexibility: exercise videos',areas:['Strength','Mobility','Recovery'],level:'Foundation',description:'NHS demonstrations of warm-up, posture, squats and simple flexibility exercises. Read the source safety guidance before trying them.',source:'https://www.nhs.uk/live-well/exercise/strength-and-flex-exercise-plan-how-to-videos/',publisher:'NHS',video:'',duration:'Choose a video on the source page',verified:true
}];

const defaultState = {
  user: null,
  profile: null,
  sessions: [],
  plans: [],
  drills: { saved: [], completed: [] },
  wellness: [],
  selectedSport: SPORTS[0],
  devMode: DEVMODES[0],
  meals: {
    targets: { calories: 2500, protein: 150, carbs: 300, fat: 60 },
    meals: [
      { slot: "Breakfast", items: [] },
      { slot: "Lunch", items: [] },
      { slot: "Dinner", items: [] },
      { slot: "Snacks", items: [] },
    ],
  },
  calendarView: null,
  calendarAnchor: null,
  trainingGoalMinutes: 180,
  settings: { optoEnabled: true },
  calendarMonth: null,
  calendarYear: null,
  teamPlans: [],
  team: null,
  roster: [],
  defaultVisibility: "private",
  sharedSessions: [],
};

let state = { ...defaultState };

function userKey(suffix) {
  const id = state.user?.sub || state.user?.email || "anon";
  return `optimicse_${suffix}_${btoa(id).replace(/=/g, "")}`;
}

function safeGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    console.error(`Failed to load ${key}:`, e);
    return fallback;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error(`Failed to persist ${key}:`, e);
  }
}

function asStringArray(value) {
  return Array.isArray(value) ? value.filter((v) => typeof v === "string") : [];
}

function nonNegInt(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

function normalizeMeals(value) {
  const fallback = JSON.parse(JSON.stringify(defaultState.meals));
  if (!value || typeof value !== "object") return fallback;
  const targets = value.targets || {};
  return {
    targets: {
      calories: nonNegInt(targets.calories),
      protein: nonNegInt(targets.protein),
      carbs: nonNegInt(targets.carbs),
      fat: nonNegInt(targets.fat),
    },
    meals: Array.isArray(value.meals)
      ? value.meals
          .filter((s) => s && typeof s === "object")
          .map((s) => ({
            slot: String(s.slot || ""),
            items: Array.isArray(s.items)
              ? s.items
                  .filter((i) => i && typeof i === "object")
                  .map((i) => ({
                    name: String(i.name || ""),
                    calories: nonNegInt(i.calories),
                    protein: nonNegInt(i.protein),
                    carbs: nonNegInt(i.carbs),
                    fat: nonNegInt(i.fat),
                  }))
              : [],
          }))
      : fallback.meals,
  };
}

function normalizeDrills(value) {
  if (!value || typeof value !== "object") {
    return { saved: [], completed: [], focus: [], levels: [], shuffleSeed: 0 };
  }
  return {
    saved: asStringArray(value.saved),
    completed: asStringArray(value.completed),
    focus: asStringArray(value.focus),
    customAreas: asStringArray(value.customAreas),
    levels: asStringArray(value.levels),
    shuffleSeed: nonNegInt(value.shuffleSeed),
  };
}

function normalizeTeam(value) {
  if (!value || typeof value !== "object") return null;
  return {
    id: String(value.id || ""),
    name: String(value.name || ""),
    sport: String(value.sport || ""),
    accentColor: String(value.accentColor || ""),
    joinCode: String(value.joinCode || ""),
    coachSub: String(value.coachSub || ""),
    createdAt: String(value.createdAt || ""),
    updatedAt: String(value.updatedAt || ""),
  };
}

function normalizeRoster(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((r) => r && typeof r === "object")
    .map((r) => ({
      sub: String(r.sub || ""),
      username: String(r.username || ""),
      firstName: String(r.firstName || ""),
      lastName: String(r.lastName || ""),
      photo: String(r.photo || ""),
      position: String(r.position || ""),
      joinedAt: String(r.joinedAt || ""),
    }));
}

function loadState() {
  try {
    const global = safeGet("optimicse_global", {});
    state = {
      ...defaultState,
      ...global,
      user: global.user || null,
      profile: null,
      sessions: [],
      plans: [],
      drills: { saved: [], completed: [] },
      wellness: [],
    };

    if (state.user) {
      loadUserData();
    }
  } catch (e) {
    console.error("Failed to load state:", e);
    state = { ...defaultState };
  }
  return state;
}

function loadUserData() {
  if (!state.user) return;

  state.profile = safeGet(userKey("profile"), null);
  const rawSessions = safeGet(userKey("sessions"), []);
  const rawPlans = safeGet(userKey("plans"), []);
  const rawWellness = safeGet(userKey("wellness"), []);

  state.sessions = Array.isArray(rawSessions) ? rawSessions : [];
  state.plans = Array.isArray(rawPlans) ? rawPlans : [];
  state.drills = normalizeDrills(safeGet(userKey("drills"), {}));
  state.wellness = Array.isArray(rawWellness) ? rawWellness : [];
  state.meals = normalizeMeals(safeGet(userKey("meals"), null));
  state.selectedSport = safeGet(userKey("sport"), SPORTS[0]);
  state.devMode = safeGet(userKey("devMode"), DEVMODES[0]);
  state.calendarMonth = safeGet(userKey("calMonth"), null);
  state.calendarYear = safeGet(userKey("calYear"), null);
  state.calendarView = safeGet(userKey("calView"), null);
  state.calendarAnchor = safeGet(userKey("calAnchor"), null);
  state.trainingGoalMinutes = safeGet(userKey("trainingGoalMinutes"), 180);
  state.settings = safeGet(userKey("settings"), { optoEnabled: true });
  state.team = normalizeTeam(safeGet(userKey("team"), null));
  state.roster = normalizeRoster(safeGet(userKey("roster"), []));
  state.defaultVisibility = safeGet(userKey("defVisibility"), "private");
  state.sharedSessions = safeGet(userKey("sharedSessions"), []);

  // One-time migration: the old sampleData module seeded demo sessions
  // (ids s1..s15) for new users. Purge them so every user only keeps
  // sessions they actually recorded.
  if (state.sessions.some((s) => /^s\d+$/.test(s.id))) {
    state.sessions = state.sessions.filter((s) => !/^s\d+$/.test(s.id));
    saveUserData();
  }
}

function saveUserData(sync = true) {
  if (!state.user) return;

  safeSet(userKey("profile"), state.profile);
  safeSet(userKey("sessions"), state.sessions);
  safeSet(userKey("plans"), state.plans);
  safeSet(userKey("drills"), state.drills);
  safeSet(userKey("wellness"), state.wellness);
  safeSet(userKey("meals"), state.meals);
  safeSet(userKey("sport"), state.selectedSport);
  safeSet(userKey("devMode"), state.devMode);
  safeSet(userKey("calMonth"), state.calendarMonth);
  safeSet(userKey("calYear"), state.calendarYear);
  safeSet(userKey("calView"), state.calendarView);
  safeSet(userKey("calAnchor"), state.calendarAnchor);
  safeSet(userKey("trainingGoalMinutes"), state.trainingGoalMinutes);
  safeSet(userKey("settings"), state.settings);
  safeSet(userKey("team"), state.team);
  safeSet(userKey("roster"), state.roster);
  safeSet(userKey("defVisibility"), state.defaultVisibility);
  safeSet(userKey("sharedSessions"), state.sharedSessions);

  // Mirror to the sync server (cross-device). Loaded lazily to keep
  // the module graph acyclic. Non-blocking; localStorage is the
  // offline fallback if the server is unreachable.
  if(sync)import("./sync.js").then(({ pushCurrentState }) => pushCurrentState()).catch(()=>{});
}

function getState() {
  return state;
}

function setState(newState, { sync = true } = {}) {
  state = { ...state, ...newState };
  safeSet("optimicse_global", {
    user: state.user,
  });
  if (state.user) {
    saveUserData(sync);
  }
}

function resetState() {
  if (state.user) {
    saveUserData();
  }
  state = { ...defaultState };
}

function switchUser(newUser) {
  if (state.user) {
    saveUserData();
  }
  state = {
    ...defaultState,
    user: newUser,
    profile: null,
    sessions: [],
    plans: [],
    drills: { saved: [], completed: [] },
    wellness: [],
    team: null,
    roster: [],
    defaultVisibility: "private",
    sharedSessions: [],
  };
  if (newUser) {
    loadUserData();
  }
  safeSet("optimicse_global", { user: newUser });
}

export {
  SPORTS,
  DRILLS,
  BASKETBALL_DRILLS,
  STRENGTH_DRILLS,
  DRILL_LEVELS,
  SOCCER_FILTERS,
  BASKETBALL_FILTERS,
  STRENGTH_FILTERS,
  DEVMODES,
  defaultState,
  loadState,
  loadUserData,
  saveUserData,
  getState,
  setState,
  resetState,
  switchUser,
  userKey,
};
