// How the tank is doing: how hungry the fish are, how clear the water is, how
// happy they look, and the short list of things they want from you.
//
// This file is deliberately free of canvas and DOM: main.js ticks it, the panel
// reads it, and it can be reasoned about (and tested) on its own. Everything it
// needs to know about the tank arrives in `ctx`, so the rules live in one place
// instead of being scattered through the simulation.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const num = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

// Fish fed a couple of times an hour feel like a tank someone looks after; at
// this pace a pinch every six or seven minutes keeps everyone comfortable.
export const HUNGER_RATE = 0.00075; // hunger per second; full to starving in ~22 min
export const FEED_RELIEF = 0.5; // one pinch takes hunger down by this much
export const OVERFEED_STEP = 0.16; // fouling added when food lands on a full tank
export const CLEAR_RATE = 0.011; // how fast the water clears, per second
export const MAX_WISHES = 3;
export const WISH_PAUSE = 40; // seconds between one request and the next
export const DECOR_WANT_MIN = 3;
export const DECOR_WANT_MAX = 6;

// What they ask for. `feed` and `decor` need you to do something; water only
// needs time, which is the point of it.
export const WISHES = {
  feed: {
    label: "Feed the fish",
    detail: "They are hanging near the surface, waiting for a pinch.",
  },
  decor: {
    label: "Something new to swim around",
    detail: "They have picked this tank clean and want another piece of scenery.",
  },
  water: {
    label: "Let the water clear",
    detail: "Too much food is sitting on the sand. Give it a moment.",
  },
};

export function defaultCare() {
  return {
    hunger: 0.16,
    mood: 82,
    overfeed: 0,
    wishes: [],
    justFed: 0,
    sinceWish: 0,
    fedCount: 0,
    savedAt: 0,
  };
}

// How much scenery this many fish want. It is a ceiling, not a treadmill: once
// the tank holds that many they stop asking for more.
export function wantedDecor(fishCount) {
  const n = Math.max(0, Math.round(num(fishCount, 0)));
  return clamp(DECOR_WANT_MIN + Math.floor(Math.max(0, n - 6) / 8), DECOR_WANT_MIN, DECOR_WANT_MAX);
}

export function normalizeCare(raw) {
  const care = defaultCare();
  if (!raw || typeof raw !== "object") return care;

  care.hunger = clamp(num(raw.hunger, care.hunger), 0, 1);
  care.mood = clamp(num(raw.mood, care.mood), 0, 100);
  care.overfeed = clamp(num(raw.overfeed, care.overfeed), 0, 1);
  care.justFed = clamp(num(raw.justFed, 0), 0, 6);
  care.sinceWish = clamp(num(raw.sinceWish, WISH_PAUSE), 0, 1e6);
  care.fedCount = Math.max(0, Math.round(num(raw.fedCount, 0)));
  care.savedAt = Math.max(0, num(raw.savedAt, 0));

  const wishes = [];
  if (Array.isArray(raw.wishes)) {
    for (const wish of raw.wishes) {
      if (!wish || !WISHES[wish.kind]) continue;
      if (wishes.some((w) => w.kind === wish.kind)) continue;
      wishes.push({ kind: wish.kind, need: Math.max(0, Math.round(num(wish.need, 0))) });
      if (wishes.length >= MAX_WISHES) break;
    }
  }
  care.wishes = wishes;
  return care;
}

export function hungerLabel(hunger) {
  const full = 1 - clamp(hunger, 0, 1);
  if (full > 0.8) return "Full";
  if (full > 0.55) return "Fed";
  if (full > 0.3) return "Peckish";
  if (full > 0.12) return "Hungry";
  return "Starving";
}

export function moodLabel(mood) {
  if (mood >= 85) return "Thriving";
  if (mood >= 70) return "Happy";
  if (mood >= 50) return "Settled";
  if (mood >= 30) return "Restless";
  return "Unhappy";
}

// Everything the panel needs, in one object, so the words and the bars cannot
// disagree. `fed` is how full the fish are (a full bar is a fed tank).
export function careReadout(care, ctx = {}) {
  const hunger = clamp(num(care.hunger, 0), 0, 1);
  const mood = clamp(num(care.mood, 0), 0, 100);
  const tasks = [];

  for (const wish of care.wishes || []) {
    const spec = WISHES[wish.kind];
    if (!spec) continue;
    let detail = spec.detail;
    if (wish.kind === "decor" && wish.need) {
      const have = Math.max(0, Math.round(num(ctx.decorCount, 0)));
      detail = `${spec.detail} ${have} of ${wish.need} in place.`;
    }
    tasks.push({ kind: wish.kind, label: spec.label, detail });
  }

  return {
    fed: 1 - hunger,
    hunger,
    hungerLabel: hungerLabel(hunger),
    mood,
    moodLabel: moodLabel(mood),
    tone: mood >= 70 ? "ok" : mood >= 40 ? "mid" : "low",
    cloudy: care.overfeed > 0.18,
    tasks,
  };
}

const has = (care, kind) => care.wishes.some((w) => w.kind === kind);
const drop = (care, kind) => {
  care.wishes = care.wishes.filter((w) => w.kind !== kind);
};

// One pinch of food. A hungry tank is relieved; a tank that was not hungry has
// the food sink and start to foul the water, exactly as a real one would.
export function noteFeed(care, amount = 1) {
  const pinches = Math.max(1, Math.round(num(amount, 1)));
  for (let i = 0; i < pinches; i++) {
    if (care.hunger > 0.2) {
      care.hunger = clamp(care.hunger - FEED_RELIEF, 0, 1);
    } else {
      care.overfeed = clamp(care.overfeed + OVERFEED_STEP, 0, 1);
      care.hunger = clamp(care.hunger - FEED_RELIEF * 0.3, 0, 1);
    }
  }
  care.justFed = 4;
  care.fedCount += pinches;
  drop(care, "feed");
}

// Adding scenery answers the request for something new to swim around.
export function noteDecor(care, decorCount) {
  const wish = care.wishes.find((w) => w.kind === "decor");
  if (wish && decorCount >= wish.need) drop(care, "decor");
}

function completeWishes(care) {
  for (const wish of care.wishes.slice()) {
    if (wish.kind === "feed" && care.justFed > 0) drop(care, "feed");
    else if (wish.kind === "water" && care.overfeed < 0.12) drop(care, "water");
  }
}

function offerWish(care, ctx) {
  if (care.wishes.length >= MAX_WISHES) return;
  if (care.sinceWish < WISH_PAUSE) return;

  const decorCount = Math.max(0, Math.round(num(ctx.decorCount, 0)));
  const want = wantedDecor(ctx.fishCount);

  if (!has(care, "water") && care.overfeed > 0.28) {
    care.wishes.push({ kind: "water", need: 0 });
  } else if (!has(care, "feed") && care.hunger > 0.45) {
    care.wishes.push({ kind: "feed", need: 0 });
  } else if (!has(care, "decor") && decorCount < want) {
    care.wishes.push({ kind: "decor", need: want });
  } else {
    return;
  }
  care.sinceWish = 0;
}

// Mood is not a second number to balance: it is how the tank reacts to hunger,
// water and the requests you have not got to yet.
function moodTarget(care) {
  const hungerStress = clamp((care.hunger - 0.3) / 0.7, 0, 1) * 62;
  const waterStress = care.overfeed * 42;
  const wishStress = care.wishes.length * 5;
  return clamp(100 - hungerStress - waterStress - wishStress, 0, 100);
}

// dt in seconds; ctx is { fishCount, decorCount }. Called every frame, so it
// stays cheap and allocates only when a wish appears.
export function tick(care, dt, ctx = {}) {
  const step = clamp(num(dt, 0), 0, 1);
  care.hunger = clamp(care.hunger + HUNGER_RATE * step, 0, 1);
  care.overfeed = Math.max(0, care.overfeed - CLEAR_RATE * step);
  care.justFed = Math.max(0, care.justFed - step);
  care.sinceWish += step;

  completeWishes(care);
  offerWish(care, ctx);
  care.mood += (moodTarget(care) - care.mood) * Math.min(1, step * 0.09);
}

// A tank that sat closed overnight comes back hungrier, not frozen at the
// moment it was saved. No wishes are invented for the time away.
export function catchUp(care, seconds) {
  const away = clamp(num(seconds, 0), 0, 60 * 60 * 12);
  if (away <= 0) return care;
  care.hunger = clamp(care.hunger + HUNGER_RATE * away, 0, 1);
  care.overfeed = Math.max(0, care.overfeed - CLEAR_RATE * away);
  care.sinceWish += away;
  care.justFed = 0;
  return care;
}
