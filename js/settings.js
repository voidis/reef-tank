// Environment presets and the saved tank settings for the desktop app.
// Everything the settings panel can change lives here, so the rest of the app
// only has to read `settings` and re-render.
//
// Two ecosystems share one settings object: a saltwater reef and a Florida
// freshwater tank. Each has its own presets, species, crew and starting
// scenery, so switching water type is one assignment plus a rebuild.
import { SPECIES, catalogueFor, stockOrderFor } from "./species.js";
import { normalizeDecor } from "./decor.js";
import { normalizeCrew } from "./critters.js";
import { defaultCare, normalizeCare } from "./care.js";

const KEY = "reef.tank.settings.v1";

export const ECOSYSTEMS = {
  salt: { label: "Saltwater reef", blurb: "Coral, live rock and reef fish." },
  fresh: { label: "Freshwater", blurb: "A Florida spring run: sunfish, bass and cypress wood." },
};

export const ECO_ORDER = Object.keys(ECOSYSTEMS);

export const PRESETS_BY_ECO = {
  salt: {
    reef: {
      label: "Reef",
      water: { color: "#0d4a5e", strength: 0.28, blend: "multiply" },
      haze: { color: "#9fe8f5", strength: 0.05, blend: "screen" },
      shafts: true,
    },
    lagoon: {
      label: "Lagoon",
      water: { color: "#2ab6c7", strength: 0.14, blend: "multiply" },
      haze: { color: "#fff0c8", strength: 0.18, blend: "screen" },
      shafts: true,
    },
    deep: {
      label: "Deep reef",
      water: { color: "#03202f", strength: 0.64, blend: "multiply" },
      haze: { color: "#2f7fa8", strength: 0.05, blend: "screen" },
      shafts: false,
    },
    moonlight: {
      label: "Moonlight",
      water: { color: "#061630", strength: 0.72, blend: "multiply" },
      haze: { color: "#3d6cc4", strength: 0.16, blend: "screen" },
      shafts: false,
    },
    sunset: {
      label: "Sunset",
      water: { color: "#3a1c3f", strength: 0.4, blend: "multiply" },
      haze: { color: "#ff9a5c", strength: 0.22, blend: "screen" },
      shafts: true,
    },
  },

  // Florida fresh water: a clear limestone spring, a tea-stained creek under
  // cypresses, the same creek at dusk, and a dark pond at night.
  fresh: {
    spring: {
      label: "Spring run",
      theme: "spring",
      water: { color: "#8ed3c2", strength: 0.14, blend: "multiply" },
      haze: { color: "#dffbEE", strength: 0.08, blend: "screen" },
      shafts: true,
    },
    tannin: {
      label: "Tannin creek",
      theme: "tannin",
      water: { color: "#9a6231", strength: 0.34, blend: "multiply" },
      haze: { color: "#f0c48a", strength: 0.12, blend: "screen" },
      shafts: true,
    },
    cypress: {
      label: "Cypress dusk",
      theme: "tannin",
      water: { color: "#5d3a26", strength: 0.48, blend: "multiply" },
      haze: { color: "#ff9e6a", strength: 0.2, blend: "screen" },
      shafts: true,
    },
    night: {
      label: "Night pond",
      theme: "spring",
      water: { color: "#082230", strength: 0.7, blend: "multiply" },
      haze: { color: "#6fa8c8", strength: 0.1, blend: "screen" },
      shafts: false,
    },
  },
};

// Kept for older callers that just want the saltwater presets.
export const PRESETS = PRESETS_BY_ECO.salt;

export const presetsFor = (eco) => PRESETS_BY_ECO[eco] || PRESETS_BY_ECO.salt;

const SALT_STOCK = {
  clown: 2,
  chromis: 14,
  // One real piscivore, so the bait school has a reason to run.
  lionfish: 1,
  anthias: 0,
  tang: 0,
  bluetang: 0,
  cardinal: 0,
  gramma: 0,
};

// A Florida home tank: a few sunfish and one bass, plus the newer arrivals a
// keeper mixes in — flagfish, killifish, sailfin mollies, a warmouth, a
// redbreast, madtoms, and the two showy invasives. The rest are a panel pick
// away, so every species still has a row.
const FRESH_STOCK = {
  bluegill: 4,
  shiner: 8,
  largemouth: 1,
  redear: 0,
  spotted: 0,
  mosquitofish: 0,
  gar: 0,
  bowfin: 0,
  channelcat: 0,
  oscar: 0,
  pleco: 0,
  flagfish: 4,
  leastkillifish: 6,
  molly: 3,
  bluefin: 4,
  warmouth: 1,
  redbreast: 1,
  madtom: 2,
  mayan: 1,
  peacockbass: 1,
};

export function defaultsFor(eco) {
  const fresh = eco === "fresh";
  return {
    ecosystem: fresh ? "fresh" : "salt",
    preset: fresh ? "spring" : "reef",
    fish: {
      stock: { ...(fresh ? FRESH_STOCK : SALT_STOCK) },
      // One panel row per entry; a row can be swapped to any other species.
      slots: stockOrderFor(fresh ? "fresh" : "salt").slice(),
      size: 1,
      speed: 1,
    },
    effects: { shafts: true, bubbles: true, snow: !fresh, grass: true, shadows: true },
    water: { current: fresh ? 0.22 : 0 },
    // Loose scenery you can add, drag along the sand and remove again.
    decor: fresh
      ? [
          { kind: "branch", x: 0.52, dy: 6, scale: 1.05, color: "#7b6448", tint: 1, seed: 4021 },
          { kind: "kelp", x: 0.26, dy: 8, scale: 1.1, color: "#4f7a3a", tint: 0, seed: 811 },
          { kind: "rock", x: 0.72, dy: 4, scale: 0.95, color: "#b9b1a0", tint: 0, seed: 517 },
        ]
      : [
          { kind: "starfish", x: 0.545, dy: 8, scale: 1.05, color: "#e8895a", tint: 0, seed: 421 },
          { kind: "urchin", x: 0.665, dy: 6, scale: 1.05, color: "#4a3468", tint: 0, seed: 733 },
          { kind: "shell", x: 0.305, dy: 10, scale: 1, color: "#e8cfc0", tint: 0, seed: 129 },
        ],
    // The clean-up crew: they live in the tank, not in a list. Hermit crabs are
    // marine; a freshwater tank gets ghost shrimp instead.
    crew: fresh ? { hermit: 0, shrimp: 2 } : { hermit: 1, shrimp: 1 },
    // Hunger, water quality, mood and the fish's current wishes.
    care: defaultCare(),
  };
}

export const DEFAULTS = defaultsFor("salt");

const copy = (value) => JSON.parse(JSON.stringify(value));

// Keeps the panel rows stable across saves: saved rows first, then anything
// already swimming, then that water's default rows so the panel never runs
// short. Rows from the other ecosystem are dropped rather than carried over.
export function normalizeSlots(raw, stock, eco = "salt") {
  const slots = [];
  const allowed = new Set(catalogueFor(eco));
  const push = (key) => {
    if (SPECIES[key] && allowed.has(key) && !slots.includes(key)) slots.push(key);
  };

  if (Array.isArray(raw)) raw.forEach(push);
  for (const key of catalogueFor(eco)) if ((Number(stock[key]) || 0) > 0) push(key);
  for (const key of stockOrderFor(eco)) push(key);

  return slots;
}

export function loadSettings() {
  let saved = null;
  try {
    const raw = localStorage.getItem(KEY);
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    saved = null;
  }

  const eco = saved && saved.ecosystem === "fresh" ? "fresh" : "salt";
  const base = copy(defaultsFor(eco));
  if (!saved) return base;

  try {
    const fish = saved.fish || {};
    const stock = { ...base.fish.stock };
    // Saved counts win, including species the defaults don't start with: the
    // catalogue is far larger than the starter rows, so a tank stocked with
    // anything else has to survive the restart too.
    if (fish.stock) {
      const allowed = new Set(catalogueFor(eco));
      for (const [key, count] of Object.entries(fish.stock)) {
        if (allowed.has(key) && typeof count === "number" && Number.isFinite(count)) {
          stock[key] = count;
        }
      }
    }

    // Saves from before the species picker only tracked two flat counts.
    if (!fish.stock) {
      if (typeof fish.clowns === "number" && "clown" in stock) stock.clown = fish.clowns;
      if (typeof fish.chromis === "number" && "chromis" in stock) stock.chromis = fish.chromis;
    }

    const preset = presetsFor(eco)[saved.preset] ? saved.preset : base.preset;

    return {
      ...base,
      ...saved,
      ecosystem: eco,
      preset,
      fish: {
        stock,
        slots: normalizeSlots(fish.slots, stock, eco),
        size: typeof fish.size === "number" ? fish.size : base.fish.size,
        speed: typeof fish.speed === "number" ? fish.speed : base.fish.speed,
      },
      effects: { ...base.effects, ...(saved.effects || {}) },
      water: { ...base.water, ...(saved.water || {}) },
      decor: normalizeDecor(saved.decor === undefined ? base.decor : saved.decor),
      crew: normalizeCrew(saved.crew === undefined ? base.crew : saved.crew),
      care: normalizeCare(saved.care === undefined ? base.care : saved.care),
    };
  } catch {
    return base;
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable (private mode, odd profiles); the tank just
    // runs with the settings for this session.
  }
}

export function applyPreset(settings, key) {
  const preset = presetsFor(settings.ecosystem)[key];
  if (!preset) return settings;
  settings.preset = key;
  settings.effects.shafts = preset.shafts;
  return settings;
}

export const envOf = (settings) => {
  const presets = presetsFor(settings.ecosystem);
  return presets[settings.preset] || presets[Object.keys(presets)[0]];
};
