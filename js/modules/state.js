const SPORTS = [
  "Soccer",
  "Basketball",
  "Football",
  "Track",
  "Swimming",
  "Tennis",
];

const DRILLS = [
  {
    id: "acceleration",
    title: "First-step acceleration",
    areas: ["Acceleration", "Top-end speed"],
    level: "Foundation",
    description:
      "Build a sharper first three steps with controlled sprint mechanics.",
    video: "https://www.youtube.com/embed/2tM1LFFxeKg",
  },
  {
    id: "cod",
    title: "Change of direction",
    areas: ["Change of direction", "Single-leg stability"],
    level: "Intermediate",
    description: "Own the plant, lower your center, and redirect with intent.",
    video: "https://www.youtube.com/embed/ocJq7WvYp3M",
  },
  {
    id: "power",
    title: "Explosive power series",
    areas: ["Explosiveness", "Strength"],
    level: "Intermediate",
    description: "A short power block for stronger, more confident take-offs.",
    video: "https://www.youtube.com/embed/2e6X4iJbYqY",
  },
  {
    id: "mobility",
    title: "Reset mobility flow",
    areas: ["Recovery", "Mobility"],
    level: "Recovery",
    description: "Downshift after a hard session and keep useful range of motion.",
    video: "https://www.youtube.com/embed/4BOTvaRaDjI",
  },
  {
    id: "endurance",
    title: "Repeat-effort engine",
    areas: ["Endurance"],
    level: "Progressive",
    description:
      "Train the ability to repeat quality efforts without losing form.",
    video: "https://www.youtube.com/embed/2L2lnxIcNmo",
  },
  {
    id: "shooting",
    title: "Technical repetition set",
    areas: ["Technical", "Shooting"],
    level: "Skill",
    description:
      "Turn a technical weakness into a reliable action under pressure.",
    video: "https://www.youtube.com/embed/7Zg1F0v0u0M",
  },
];

const AREA_GROUPS = {
  "Speed & agility": [
    "Acceleration",
    "Top-end speed",
    "Change of direction",
  ],
  "Strength & power": ["Explosiveness", "Strength", "Single-leg stability"],
  Technical: ["Technical", "Shooting", "Passing", "Ball handling"],
  Conditioning: ["Endurance"],
  Recovery: ["Recovery", "Mobility"],
};

const defaultState = {
  user: null,
  profile: null,
  sessions: [],
  plans: [],
  drills: { saved: [], completed: [] },
  selectedSport: SPORTS[0],
  calendarMonth: null,
  calendarYear: null,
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
  state.sessions = safeGet(userKey("sessions"), []);
  state.plans = safeGet(userKey("plans"), []);
  state.drills = safeGet(userKey("drills"), { saved: [], completed: [] });
  state.selectedSport = safeGet(userKey("sport"), SPORTS[0]);
  state.calendarMonth = safeGet(userKey("calMonth"), null);
  state.calendarYear = safeGet(userKey("calYear"), null);

  // Seed sample data for new users (only if still empty when it
  // resolves — a remote sync may have loaded real data in the meantime)
  if (state.sessions.length === 0) {
    import("./sampleData.js").then(({ SAMPLE_SESSIONS }) => {
      if (state.sessions.length === 0) {
        state.sessions = [...SAMPLE_SESSIONS];
        saveUserData();
      }
    });
  }
}

function saveUserData() {
  if (!state.user) return;

  safeSet(userKey("profile"), state.profile);
  safeSet(userKey("sessions"), state.sessions);
  safeSet(userKey("plans"), state.plans);
  safeSet(userKey("drills"), state.drills);
  safeSet(userKey("sport"), state.selectedSport);
  safeSet(userKey("calMonth"), state.calendarMonth);
  safeSet(userKey("calYear"), state.calendarYear);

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
  };
  if (newUser) {
    loadUserData();
  }
  safeSet("optimicse_global", { user: newUser });
}

export {
  SPORTS,
  DRILLS,
  AREA_GROUPS,
  defaultState,
  loadState,
  loadUserData,
  saveUserData,
  getState,
  setState,
  resetState,
  switchUser,
};
