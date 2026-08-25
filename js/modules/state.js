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
  sessions: [],
  plans: [],
  drills: { saved: [], completed: [] },
  selectedSport: SPORTS[0],
};

let state = { ...defaultState };

/**
 * Initialize state from localStorage with safe defaults
 * Validates stored arrays and falls back to defaults if corrupted
 */
function loadState() {
  try {
    const stored = JSON.parse(
      localStorage.getItem("optimicse-state") || "{}"
    );
    state = {
      ...defaultState,
      ...stored,
      sessions: Array.isArray(stored.sessions) ? stored.sessions : [],
      plans: Array.isArray(stored.plans) ? stored.plans : [],
      drills: {
        ...defaultState.drills,
        ...(stored.drills || {}),
        saved: Array.isArray(stored.drills?.saved)
          ? stored.drills.saved
          : [],
        completed: Array.isArray(stored.drills?.completed)
          ? stored.drills.completed
          : [],
      },
    };
  } catch (e) {
    console.error("Failed to load state from localStorage:", e);
    state = {
      ...defaultState,
      drills: { saved: [], completed: [] },
    };
  }
  return state;
}

function persist() {
  try {
    localStorage.setItem("optimicse-state", JSON.stringify(state));
  } catch (e) {
    console.error("Failed to persist state:", e);
  }
}

function getState() {
  return state;
}

function setState(newState) {
  state = { ...state, ...newState };
  persist();
}

function resetState() {
  state = { ...defaultState };
  persist();
}

export {
  SPORTS,
  DRILLS,
  AREA_GROUPS,
  defaultState,
  loadState,
  persist,
  getState,
  setState,
  resetState,
};