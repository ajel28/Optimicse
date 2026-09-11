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

// Soccer drill library — every entry is a drill the coach records on
// video. `video` URLs are placeholders until the recorded drills land.
const DRILLS = [
  {
    id: "acceleration",
    title: "First-step acceleration",
    areas: ["Speed & agility"],
    level: "Foundation",
    description:
      "Build a sharper first three steps with controlled sprint mechanics.",
    video: "https://www.youtube.com/embed/2tM1LFFxeKg",
  },
  {
    id: "cod",
    title: "Change of direction",
    areas: ["Speed & agility"],
    level: "Intermediate",
    description:
      "Own the plant, lower your center, and redirect with intent.",
    video: "https://www.youtube.com/embed/ocJq7WvYp3M",
  },
  {
    id: "power",
    title: "Explosive power series",
    areas: ["Strength & power"],
    level: "Intermediate",
    description:
      "A short power block for stronger, more confident take-offs.",
    video: "https://www.youtube.com/embed/2e6X4iJbYqY",
  },
  {
    id: "mobility",
    title: "Reset mobility flow",
    areas: ["Recovery", "Mobility"],
    level: "Recovery",
    description:
      "Downshift after a hard session and keep useful range of motion.",
    video: "https://www.youtube.com/embed/4BOTvaRaDjI",
  },
  {
    id: "endurance",
    title: "Repeat-effort engine",
    areas: ["Endurance"],
    level: "Intermediate",
    description:
      "Train the ability to repeat quality efforts without losing form.",
    video: "https://www.youtube.com/embed/2L2lnxIcNmo",
  },
  {
    id: "shooting",
    title: "Technical repetition set",
    areas: ["Shooting"],
    level: "Foundation",
    description:
      "Turn a technical weakness into a reliable action under pressure.",
    video: "https://www.youtube.com/embed/7Zg1F0v0u0M",
  },
  {
    id: "wall-pass",
    title: "Wall pass 1-2s",
    areas: ["Passing", "Combination play"],
    level: "Foundation",
    description:
      "Give-and-go rhythm: play the ball, move off, receive in space.",
    video: "https://www.youtube.com/embed/7Zg1F0v0u0M",
  },
  {
    id: "rondo",
    title: "Keep-ball rondo",
    areas: ["Receiving", "Combination play", "First touch"],
    level: "Intermediate",
    description:
      "Numbers-up possession that sharpens scanning and first touch.",
    video: "https://www.youtube.com/embed/2L2lnxIcNmo",
  },
  {
    id: "pressing",
    title: "Pressing trigger",
    areas: ["Pressing", "1v1 duels"],
    level: "Advanced",
    description:
      "Shift, squeeze, and win it back in the first three seconds.",
    video: "https://www.youtube.com/embed/ocJq7WvYp3M",
  },
  {
    id: "gk-hands",
    title: "Keeper handling base",
    areas: ["Goalkeeping"],
    level: "Foundation",
    description:
      "Reliable catching shape and quick redistribution off the deck.",
    video: "https://www.youtube.com/embed/4BOTvaRaDjI",
  },
];

// Basketball drill library — template placed until the coach records
// their own sessions. `video` URLs are placeholders.
const BASKETBALL_DRILLS = [
  {
    id: "bb-ballhandling",
    title: "Two-ball stationary dribble",
    areas: ["Dribbling", "Handles"],
    level: "Foundation",
    description:
      "Build ambidextrous feel with two balls moving at the same rhythm.",
    video: "https://www.youtube.com/embed/2tM1LFFxeKg",
  },
  {
    id: "bb-crossover",
    title: "Crossover & retreat series",
    areas: ["Crossover", "Handles", "Speed & agility"],
    level: "Intermediate",
    description:
      "Snap the crossover then retreat to create space against pressure.",
    video: "https://www.youtube.com/embed/ocJq7WvYp3M",
  },
  {
    id: "bb-catchshoot",
    title: "Catch & shoot game-speed reps",
    areas: ["Catch & shoot"],
    level: "Foundation",
    description:
      "Tight footwork into a quick, repeatable release off the catch.",
    video: "https://www.youtube.com/embed/2e6X4iJbYqY",
  },
  {
    id: "bb-offdribble",
    title: "Pull-up off the dribble",
    areas: ["Off the dribble"],
    level: "Intermediate",
    description:
      "Stop on a dime and rise into a balanced pull-up jumper.",
    video: "https://www.youtube.com/embed/4BOTvaRaDjI",
  },
  {
    id: "bb-pickroll",
    title: "Pick & roll reads",
    areas: ["Pick & roll", "Court vision", "Passing"],
    level: "Advanced",
    description:
      "Read the defense off the screen and punish every drop coverage.",
    video: "https://www.youtube.com/embed/2L2lnxIcNmo",
  },
  {
    id: "bb-onball",
    title: "On-ball stance & slides",
    areas: ["On-ball", "Closeouts", "Speed & agility"],
    level: "Foundation",
    description:
      "Stay low, stay connected, and take away the first dribble.",
    video: "https://www.youtube.com/embed/7Zg1F0v0u0M",
  },
  {
    id: "bb-vertical",
    title: "Vertical approach block",
    areas: ["Vertical", "Conditioning"],
    level: "Intermediate",
    description:
      "A short vertical-leap block for better at-the-rim explosion.",
    video: "https://www.youtube.com/embed/2L2lnxIcNmo",
  },
  {
    id: "bb-free-throw",
    title: "Free-throw rhythm circuit",
    areas: ["Free throws"],
    level: "Foundation",
    description:
      "Build a repeatable pre-shot routine under fatigue.",
    video: "https://www.youtube.com/embed/4BOTvaRaDjI",
  },
  {
    id: "bb-rebound",
    title: "Box-out & rebound coverage",
    areas: ["Rebounding"],
    level: "Intermediate",
    description:
      "Find contact early, seal the box-out, and finish the possession.",
    video: "https://www.youtube.com/embed/ocJq7WvYp3M",
  },
  {
    id: "bb-closeout",
    title: "Closeout & contest series",
    areas: ["Closeouts", "On-ball"],
    level: "Advanced",
    description:
      "Attack the ball in the air, sink the hips on arrival, and contest.",
    video: "https://www.youtube.com/embed/2tM1LFFxeKg",
  },
];

// Strength & conditioning library — sport-agnostic movement session
// template. `video` URLs are placeholders.
const STRENGTH_DRILLS = [
  {
    id: "sc-athletic",
    title: "Athletic stance & hip hinge",
    areas: ["Strength", "Power"],
    level: "Foundation",
    description:
      "Own the hinge — the base of every clean, powerful movement.",
    video: "https://www.youtube.com/embed/2tM1LFFxeKg",
  },
  {
    id: "sc-core",
    title: "Anti-rotation core block",
    areas: ["Core"],
    level: "Intermediate",
    description:
      "Brace and resist rotation to keep the trunk stable under load.",
    video: "https://www.youtube.com/embed/2e6X4iJbYqY",
  },
  {
    id: "sc-sprint",
    title: "Sprint mechanics clinic",
    areas: ["Speed & agility", "Endurance"],
    level: "Intermediate",
    description:
      "Clean up shin angle, arm drive, and ground contact on the fly.",
    video: "https://www.youtube.com/embed/ocJq7WvYp3M",
  },
  {
    id: "sc-mobility",
    title: "Pre-training mobility flow",
    areas: ["Mobility", "Recovery"],
    level: "Recovery",
    description:
      "Open the hips, ankles, and t-spine before you load anything.",
    video: "https://www.youtube.com/embed/4BOTvaRaDjI",
  },
  {
    id: "sc-recovery",
    title: "Post-session reset & recovery",
    areas: ["Recovery", "Mobility"],
    level: "Recovery",
    description:
      "Downshift the nervous system and keep useful range of motion.",
    video: "https://www.youtube.com/embed/2L2lnxIcNmo",
  },
  {
    id: "sc-power",
    title: "Explosive power circuit",
    areas: ["Power", "Strength"],
    level: "Advanced",
    description:
      "Short, high-quality efforts for more potent first steps.",
    video: "https://www.youtube.com/embed/7Zg1F0v0u0M",
  },
  {
    id: "sc-endurance",
    title: "Repeat-effort conditioning",
    areas: ["Endurance", "Conditioning"],
    level: "Intermediate",
    description:
      "Repeat quality efforts without letting your form slip.",
    video: "https://www.youtube.com/embed/2L2lnxIcNmo",
  },
  {
    id: "sc-core2",
    title: "Side plank anti-lateral series",
    areas: ["Core", "Strength"],
    level: "Foundation",
    description:
      "Build lateral stability that carries into every cut and jump.",
    video: "https://www.youtube.com/embed/4BOTvaRaDjI",
  },
];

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
  calendarMonth: null,
  calendarYear: null,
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
    accentColor: String(value.accentColor || "#3b82f6"),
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

function saveUserData() {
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
  safeSet(userKey("team"), state.team);
  safeSet(userKey("roster"), state.roster);
  safeSet(userKey("defVisibility"), state.defaultVisibility);
  safeSet(userKey("sharedSessions"), state.sharedSessions);

  // Mirror to the sync server (cross-device). Loaded lazily to keep
  // the module graph acyclic. Non-blocking; localStorage is the
  // offline fallback if the server is unreachable.
  import("./sync.js").then(({ pushCurrentState }) => pushCurrentState());
}

function getState() {
  return state;
}

function setState(newState) {
  state = { ...state, ...newState };
  safeSet("optimicse_global", {
    user: state.user,
  });
  if (state.user) {
    saveUserData();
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
