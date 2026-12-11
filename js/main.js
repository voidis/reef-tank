import { SceneReef } from "./scene-reef.js";
import { FreshReef } from "./scene-fresh.js";
import { RealFish } from "./fish-render.js";
import { PREY, PreyFish, preyFor } from "./prey.js";
import { envOf, loadSettings, saveSettings } from "./settings.js";
import { SPECIES, catalogueFor } from "./species.js";
import { mountUI } from "./ui.js";
import { hitTest, moveTo } from "./decor.js";
import { paintTank } from "./paint.js";
import { renderStill, stillBytes } from "./still.js";
import { CRITTERS, CRITTER_ORDER, buildPerches, createCritter } from "./critters.js";
import { createMicrofauna, updateMicrofauna } from "./microfauna.js";
import { catchUp, noteDecor, noteFeed, tick as tickCare } from "./care.js";

const TAU = Math.PI * 2;
const canvas = document.getElementById("tank");
const ctx = canvas.getContext("2d", { alpha: false });
const hint = document.getElementById("hint");

const TAP_MS = 220; // a press released sooner than this counts as a tap (feed)
const TAP_SLOP = 10; // ...if it also stayed within this many pixels
const MAX_PELLETS = 90; // ceiling so repeated tapping cannot flood the tank

const settings = loadSettings();

// Fresh water gets its own scene painter; the reef keeps the coral one. The
// theme follows the preset, so a tannin creek stays tea-coloured.
function makeScene() {
  if (settings.ecosystem === "fresh") {
    const scene = new FreshReef();
    const preset = envOf(settings);
    if (preset && preset.theme) scene.setTheme(preset.theme);
    return scene;
  }
  return new SceneReef();
}

let reef = makeScene();
const catalogue = () => catalogueFor(settings.ecosystem);

// Switching water type swaps the scene, the fish, the scenery and the crew.
function rebuildScene() {
  reef = makeScene();
  state.w = 0;
  state.h = 0;
  state.dpr = 0;
  state.fish.length = 0;
  state.prey.length = 0;
  state.microfauna.length = 0;
  resize();
  populate();
  syncCrew();
  applyEffects();
  rebuildPerches();
  state.lure = null;
}
const state = {
  w: 0,
  h: 0,
  dpr: 0,
  detail: 1,
  t: 0,
  interacted: false,
  fish: [],
  // Baitfish are separate from the keeper's stock: they are food, not a
  // species count, and cannot be selected away in the panel.
  prey: [],
  preyRespawnIn: PREY.salt.respawn,
  critters: [],
  // Tiny sand life. Not stock and not saved: the same seeded population is
  // rebuilt from the scene, so it cannot be bought or counted as fish.
  microfauna: [],
  perches: [],
  pellets: [],
  crumbs: [],
  rings: [],
  pointers: new Map(),
  scare: [],
  drag: null,
  settings,
  care: settings.care,
  lure: null,
  // One drifting anchor per shoaling species, so the fish of one species stay
  // together and different species keep to different stretches of the tank.
  shoals: {},
  saveIn: 0,
  uiIn: 0,
  exporting: false,
};
window.__tank = state;

// Hunger and mood keep changing while the tank runs, so the tank saves itself
// now and then rather than only when you touch the panel.
function persist() {
  settings.care.savedAt = Date.now();
  saveSettings(settings);
}

function markInteracted() {
  if (state.interacted) return;
  state.interacted = true;
  hint.classList.add("is-hidden");
}

const sizeScaleFor = (w) => Math.max(0.6, Math.min(1, w / 900));

// Bubbles, marine snow, plants and the light shafts are rebuilt from the
// settings every time the window or the panel changes, so switching them off
// leaves nothing drifting in the cached background.
function applyEffects() {
  const { w, h } = state;

  reef.bubbles.length = 0;
  if (settings.effects.bubbles) {
    for (let i = 0; i < 16; i++) {
      reef.bubbles.push({
        x: w * (0.05 + Math.random() * 0.9),
        y: reef.sandTop - Math.random() * h * 0.5,
        r: 1 + Math.random() * 2.4,
        sp: 24 + Math.random() * 42,
        ph: Math.random() * TAU,
        wob: 8 + Math.random() * 18,
        delay: Math.random() * 4,
      });
    }
  }

  reef.snow.length = 0;
  if (settings.effects.snow) {
    for (let i = 0; i < 80; i++) {
      reef.snow.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.5 + Math.random() * 1.3,
        sp: 3 + Math.random() * 9,
        ph: Math.random() * TAU,
        drift: -5 + Math.random() * 12,
      });
    }
  }

  if (!settings.effects.grass) reef.grass = [];

  if (settings.effects.shafts) {
    if (!reef.shaftLayers) reef.buildShafts();
  } else {
    reef.shaftLayers = null;
  }
}

// The canvas does not have to be exactly one pixel per CSS pixel: it has to
// have enough pixels behind the line work. Below this budget every seam, fin
// ray and scale edge is thinner than a pixel, and a small window or a panel
// that scales the page up turns the whole tank soft. Above the budget the
// display's own ratio takes over, so a big window is not drawn twice.
const MIN_PIXELS = 3.2e6;
const MAX_PIXELS = 12e6;
const MAX_SCALE = 2.5;

function renderScale(w, h) {
  const display = window.devicePixelRatio || 1;
  const area = Math.max(1, w * h);
  const fit = Math.sqrt(MIN_PIXELS / area);
  const cap = Math.min(MAX_SCALE, Math.sqrt(MAX_PIXELS / area));
  return Math.max(1, Math.min(Math.max(display, fit), cap));
}

// Dragging the window to a screen with a different pixel ratio changes
// devicePixelRatio without a resize event. Watch the media query for it, so the
// backing store follows the window to the new display.
let ratioWatch = null;
function onRatioChange() {
  ratioWatch = null;
  resize();
}
function watchRatio() {
  if (!window.matchMedia) return;
  if (ratioWatch) ratioWatch.removeEventListener("change", onRatioChange);
  ratioWatch = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
  ratioWatch.addEventListener("change", onRatioChange);
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = renderScale(w, h);
  watchRatio();
  if (w === state.w && h === state.h && dpr === state.dpr) return;

  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const oldW = state.w || w;
  const oldH = state.h || h;
  state.w = w;
  state.h = h;
  state.dpr = dpr;
  // How finely the fish paint their own detail (fin rays, scale rows, pores).
  // It follows the pixels, not the window, so a supersampled small canvas gets
  // the fine passes and a 1× large one does not pay for them.
  state.detail = Math.min(2, dpr);

  reef.layout(w, h, dpr);
  // The population is seeded and its positions are fractions of the tank, so
  // it only has to be built once; a resize moves it with the sand.
  if (!state.microfauna.length) state.microfauna = createMicrofauna(reef, w);
  applyEffects();
  rebuildPerches();

  const sizeScale = sizeScaleFor(w) * settings.fish.size;
  for (const f of state.fish) {
    f.x = (f.x / oldW) * w;
    f.y = (f.y / oldH) * h;
    f.length = f.baseLength * sizeScale;
  }
  for (const p of state.prey) {
    p.x = (p.x / oldW) * w;
    p.y = (p.y / oldH) * h;
    p.length = p.baseLength * sizeScale * (p.preyScale || 1);
    p.setSpeed(settings.fish.speed);
  }

  // The crew walks on the sand, which just moved, so they start walking again
  // from their new spot instead of hanging in mid water.
  for (const c of state.critters) c.reset(reef, oldW, w);
}

function countOf(key) {
  return Math.max(0, Math.min(SPECIES[key].max, Math.round(settings.fish.stock[key] || 0)));
}

// One species at a time, so a swap or a stepper only rebuilds the fish whose
// species actually changed and every other fish keeps swimming where it is.
function spawnSpecies(key, count, sizeScale) {
  const { w, h } = state;
  const home = reef.anemone;
  const species = SPECIES[key];

  for (let i = 0; i < count; i++) {
    let x;
    let y;
    let z;

    if (species.behavior === "clown") {
      const pair = Math.floor(i / 2);
      const side = i % 2 === 0 ? -1 : 1;
      x = home.x + side * home.sx * (1.9 + pair * 0.9);
      y = home.y - home.sx * (1.5 + pair * 0.55) + (Math.random() - 0.5) * 24;
      z = 0.86 + Math.random() * 0.12;
    } else if (species.behavior === "school") {
      const a = (i / Math.max(1, count)) * TAU * 1.9;
      const r = 60 + Math.random() * 210;
      x = Math.min(w - 80, Math.max(80, w * 0.55 + Math.cos(a) * r));
      y = Math.max(70, h * 0.34 + Math.sin(a) * r * 0.7);
      z = 0.35 + Math.random() * 0.65;
    } else {
      x = 90 + Math.random() * Math.max(1, w - 180);
      y = 80 + Math.random() * Math.max(1, reef.sandTop - 160);
      z = 0.45 + Math.random() * 0.55;
    }

    state.fish.push(new RealFish(key, x, y, z, sizeScale, settings.fish));
  }
}

function populate() {
  const sizeScale = sizeScaleFor(state.w) * settings.fish.size;
  state.fish.length = 0;
  for (const key of catalogue()) {
    const count = countOf(key);
    if (count) spawnSpecies(key, count, sizeScale);
  }
  rebuildShoals();
  resetPrey();
}

// A stable number per species name, 0..1, so a shoal's home is the same on
// every rebuild instead of jumping when the tank restocks.
function seedOf(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

function rebuildShoals() {
  state.shoals = {};
  const keys = [];
  for (const f of state.fish) {
    if (f.kind === "chromis" && !state.shoals[f.species] && !keys.includes(f.species)) {
      keys.push(f.species);
    }
  }
  // The species share the tank in a grid instead of drawing a spot each, so
  // two shoals cannot land on top of one another.
  const cols = Math.max(1, Math.ceil(Math.sqrt(keys.length)));
  const rows = Math.max(1, Math.ceil(keys.length / cols));
  keys.forEach((key, i) => {
    const h = seedOf(key);
    const col = i % cols;
    const row = Math.floor(i / cols);
    state.shoals[key] = {
      fx: 0.14 + ((col + 0.5) / cols) * 0.72 + (h - 0.5) * 0.06,
      fy: 0.2 + ((row + 0.5) / rows) * 0.34 + (((h * 7.31) % 1) - 0.5) * 0.05,
      phase: h * TAU,
      swayX: 0.04 + ((h * 3.7) % 1) * 0.04,
      swayY: 0.02 + ((h * 5.3) % 1) * 0.03,
    };
  });
}

// The anchors for this frame. They only sway: a shoal's patch of the tank is
// fixed, so the fish keep a home without swimming to one moving point.
function schoolsNow(t) {
  const out = {};
  for (const key in state.shoals) {
    const s = state.shoals[key];
    out[key] = {
      x: state.w * (s.fx + Math.sin(t * 0.06 + s.phase) * s.swayX),
      y: state.h * (s.fy + Math.cos(t * 0.045 + s.phase * 1.3) * s.swayY),
    };
  }
  return out;
}

// Baitfish spawn away from any piscivore already in the tank, so a new school
// does not appear inside a lionfish's mouth. They are deliberately not saved:
// a fresh session starts with a full school again.
function spawnPrey() {
  const cfg = preyFor(settings.ecosystem);
  const sizeScale = sizeScaleFor(state.w) * settings.fish.size * cfg.scale;
  const predators = state.fish.filter((f) => f.predator);
  let x = 80;
  let y = 100;
  for (let tries = 0; tries < 12; tries++) {
    x = 70 + Math.random() * Math.max(1, state.w - 140);
    y = 90 + Math.random() * Math.max(1, reef.sandTop - 180);
    if (predators.every((p) => Math.hypot(p.x - x, p.y - y) > 130)) break;
  }
  const z = 0.58 + Math.random() * 0.3;
  const prey = new PreyFish(cfg.key, x, y, z, sizeScale, settings.fish);
  prey.preyScale = cfg.scale;
  state.prey.push(prey);
}

function resetPrey() {
  const cfg = preyFor(settings.ecosystem);
  state.prey.length = 0;
  for (let i = 0; i < cfg.target; i++) spawnPrey();
  state.preyRespawnIn = cfg.respawn;
}

function preyEaten(prey) {
  crumbBurst(prey);
  state.rings.push({ x: prey.x, y: prey.y, age: 0 });
  // A replacement arrives about a minute after the first fish is taken, not
  // instantly: the school has to stay worth watching.
  const cfg = preyFor(settings.ecosystem);
  state.preyRespawnIn = Math.min(state.preyRespawnIn, cfg.respawn);
}

function restock(keys) {
  const sizeScale = sizeScaleFor(state.w) * settings.fish.size;
  const list = (keys && keys.length ? keys : catalogue()).filter((key) => SPECIES[key]);
  const dropped = new Set(list);

  state.fish = state.fish.filter((fish) => !dropped.has(fish.species));
  for (const key of list) {
    const count = countOf(key);
    if (count) spawnSpecies(key, count, sizeScale);
  }
  rebuildShoals();
}

// Everything the crew can stand on: the reef's own rocks and corals plus the
// pieces in the settings, so dragging a rock carries anyone perched on it.
function rebuildPerches() {
  state.perches = buildPerches(reef, settings.decor);
}

// Same idea for the clean-up crew: only the kinds whose count changed are
// added or removed, so the others keep walking where they are.
function crewCountOf(kind) {
  return Math.max(0, Math.min(CRITTERS[kind].max, Math.round(settings.crew[kind] || 0)));
}

function syncCrew(kinds) {
  const list = (kinds && kinds.length ? kinds : CRITTER_ORDER).filter((kind) => CRITTERS[kind]);
  for (const kind of list) {
    const want = crewCountOf(kind);
    const have = state.critters.filter((c) => c.kind === kind);
    if (have.length > want) {
      const drop = new Set(have.slice(0, have.length - want));
      state.critters = state.critters.filter((c) => !drop.has(c));
    } else {
      for (let i = have.length; i < want; i++) {
        const critter = createCritter(kind);
        critter.land(reef, state.w);
        state.critters.push(critter);
      }
    }
  }
}

// Size and speed are applied in place so nudging a slider never moves a fish.
function tune() {
  const sizeScale = sizeScaleFor(state.w) * settings.fish.size;
  for (const f of state.fish) {
    f.length = f.baseLength * sizeScale;
    f.setSpeed(settings.fish.speed);
  }
  for (const p of state.prey) {
    p.length = p.baseLength * sizeScale * (p.preyScale || 1);
    p.setSpeed(settings.fish.speed);
  }
}

function feedAt(x, y) {
  const room = MAX_PELLETS - state.pellets.length;
  if (room < 1) return;
  const count = Math.min(room, 5 + Math.floor(Math.random() * 4));
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU;
    const r = Math.random() * 30;
    state.pellets.push({
      x: x + Math.cos(a) * r,
      y: y + Math.sin(a) * r * 0.7,
      vx: (Math.random() - 0.5) * 24,
      vy: 6 + Math.random() * 14,
      age: 0,
      ph: Math.random() * TAU,
      resting: false,
      eaten: false,
    });
  }
  state.rings.push({ x, y, age: 0 });

  // The pinch is a signal as well as a handful of pellets: the clean-up crew
  // drop whatever they are doing and run for it, and the hunger meter moves.
  state.lure = { id: (state.lure ? state.lure.id + 1 : 1), x, y };
  // One tap is one feeding, however many pellets it scatters: counting each
  // pellet would empty the hunger meter and foul the water in a single click.
  noteFeed(settings.care, 1);

  for (const f of state.fish) f.panic *= 0.45;
  markInteracted();
}

function crumbBurst(pellet) {
  for (let i = 0; i < 4; i++) {
    const a = Math.random() * TAU;
    state.crumbs.push({
      x: pellet.x,
      y: pellet.y,
      vx: Math.cos(a) * (16 + Math.random() * 30),
      vy: Math.sin(a) * 20 - 12,
      life: 0,
      max: 0.45 + Math.random() * 0.45,
    });
  }
}

function updatePellets(dt) {
  const sand = reef.sandTop;
  for (let i = state.pellets.length - 1; i >= 0; i--) {
    const p = state.pellets[i];
    p.age += dt;
    if (p.eaten) {
      state.pellets.splice(i, 1);
      continue;
    }
    if (!p.resting) {
      p.vy = Math.min(74, p.vy + 120 * dt);
      p.x += (p.vx + Math.sin(p.age * 3 + p.ph) * 11) * dt;
      p.y += p.vy * dt;
      if (p.y > sand + 8 + (p.ph - Math.PI) * 3) {
        p.resting = true;
        p.vx = 0;
      }
    }
    if (p.age > 24) state.pellets.splice(i, 1);
  }
}

function updateCrumbs(dt) {
  for (let i = state.crumbs.length - 1; i >= 0; i--) {
    const c = state.crumbs[i];
    c.life += dt;
    c.vy += 40 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    if (c.life > c.max) state.crumbs.splice(i, 1);
  }
}

function update(dt, now) {
  state.t += dt;
  state.care = settings.care;
  tickCare(settings.care, dt, {
    fishCount: state.fish.length,
    decorCount: settings.decor.length,
  });

  state.scare.length = 0;
  for (const p of state.pointers.values()) {
    const held = now - p.t0 >= TAP_MS;
    const dragged = Math.hypot(p.x - p.x0, p.y - p.y0) > TAP_SLOP;
    if (held || dragged) state.scare.push({ x: p.x, y: p.y });
  }

  const t = state.t;
  const world = {
    w: state.w,
    sandTop: reef.sandTop,
    fish: state.fish,
    prey: state.prey,
    pellets: state.pellets,
    scare: state.scare,
    home: reef.anemone,
    schools: schoolsNow(t),
    school: {
      x: state.w * (0.52 + Math.sin(t * 0.07) * 0.22 + Math.sin(t * 0.031 + 2) * 0.07),
      y: state.h * (0.36 + Math.sin(t * 0.052 + 1.4) * 0.13),
    },
    onEat: crumbBurst,
    onPreyEaten: preyEaten,
    hunger: settings.care.hunger,
  };

  const drift = settings.water.current * 55;
  for (const f of state.fish) {
    f.update(dt, world);
    if (drift) f.x += drift * dt * (0.4 + f.z * 0.6);
  }

  // The bait school turns as a group and runs from the nearest predator. It
  // uses the same body, gill and fin painters as every other fish.
  const predators = state.fish.filter((f) => f.predator);
  let px = 0;
  let py = 0;
  let pn = 0;
  for (const p of state.prey) {
    if (p.eaten) continue;
    px += p.x;
    py += p.y;
    pn++;
  }
  const preyWorld = {
    w: state.w,
    sandTop: reef.sandTop,
    predators,
    prey: state.prey,
    school: {
      x: pn ? px / pn + Math.sin(t * 0.23) * 26 : state.w * 0.5,
      y: pn ? py / pn + Math.cos(t * 0.19) * 18 : state.h * 0.45,
    },
  };
  for (const p of state.prey) {
    if (!p.eaten) p.update(dt, preyWorld);
  }
  state.prey = state.prey.filter((p) => !p.eaten);

  // The bait school returns about a minute after it is thinned: fill every
  // missing place at once, not one fish per minute, so a hungry predator cannot
  // leave the tank empty for several minutes.
  const preyCfg = preyFor(settings.ecosystem);
  if (state.prey.length < preyCfg.target) {
    state.preyRespawnIn -= dt;
    if (state.preyRespawnIn <= 0) {
      const missing = preyCfg.target - state.prey.length;
      for (let i = 0; i < missing; i++) spawnPrey();
      state.preyRespawnIn = preyCfg.respawn;
    }
  } else {
    state.preyRespawnIn = preyCfg.respawn;
  }

  updatePellets(dt);
  updateCrumbs(dt);

  const critterWorld = {
    reef,
    perches: state.perches,
    pellets: state.pellets,
    lure: state.lure,
    w: state.w,
  };
  for (const c of state.critters) c.update(dt, critterWorld);
  updateMicrofauna(state.microfauna, dt, { w: state.w, sandTop: reef.sandTop, t: state.t });

  for (let i = state.rings.length - 1; i >= 0; i--) {
    state.rings[i].age += dt;
    if (state.rings[i].age > 0.55) state.rings.splice(i, 1);
  }

  reef.update(dt);
}

// The plain snapshot of the tank that the live loop and a still export both
// paint from; they only differ in the surface they are painted on.
function frameView() {
  return {
    reef,
    fish: state.fish,
    prey: state.prey,
    critters: state.critters,
    microfauna: state.microfauna,
    decor: settings.decor,
    effects: settings.effects,
    care: state.care,
    pellets: state.pellets,
    crumbs: state.crumbs,
    rings: state.rings,
    scare: state.scare,
    t: state.t,
    w: state.w,
    h: state.h,
    env: envOf(settings),
  };
}

function render() {
  state.fish.sort((a, b) => a.z - b.z);
  // New fish are built at detail 1; the tank's render scale is what decides how
  // much fine work they carry.
  for (const f of state.fish) f.detail = state.detail;
  for (const p of state.prey) p.detail = state.detail;
  paintTank(ctx, frameView());
}

// A genuine 8K still, not an upscaled screenshot: the same frame is repainted
// at 7680 px with the scenery rebuilt and denser scale work, then handed to
// the desktop bridge, which owns the save dialog and the write.
async function saveStill() {
  if (!state.w || !state.h) return { ok: false, message: "no tank yet" };
  if (state.exporting) return { ok: false, message: "already saving" };
  state.exporting = true;
  try {
    // Painting 37 megapixels blocks the loop for about a second, so let the
    // panel's "painting 8K…" label actually reach the screen first.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const still = renderStill(frameView());
    let bytes;
    try {
      bytes = await stillBytes(still);
    } finally {
      // 37 megapixels of canvas is ~150 MB of GPU memory, and the dialog can
      // sit open for as long as the reader likes: keep the PNG, drop the
      // canvas — and drop it here too when encoding throws.
      still.canvas.width = 0;
      still.canvas.height = 0;
    }
    const name = `reef-tank-${still.width}x${still.height}.png`;
    let saved;
    if (window.reef && window.reef.saveStill) {
      saved = await window.reef.saveStill(bytes, name);
    } else {
      // Plain-browser fallback; the desktop app always has the bridge.
      const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      saved = { ok: true };
    }
    if (!saved || !saved.ok) {
      return {
        ok: false,
        width: still.width,
        height: still.height,
        message: (saved && saved.message) || "not saved",
      };
    }
    return { ok: true, width: still.width, height: still.height, path: saved.path };
  } catch (error) {
    console.error("still export failed", error);
    return { ok: false, message: "export failed" };
  } finally {
    state.exporting = false;
  }
}

state.saveStill = saveStill;

let last = 0;
function frame(now) {
  if (!last) last = now;
  const dt = Math.min(0.034, Math.max(0.001, (now - last) / 1000));
  last = now;
  update(dt, now);
  render();

  // Both of these run on their own clock, so the tank does not save or repaint
  // the panel on every frame.
  state.saveIn += dt;
  if (state.saveIn >= 20) {
    state.saveIn = 0;
    persist();
  }
  state.uiIn += dt;
  if (state.uiIn >= 0.5) {
    state.uiIn = 0;
    ui.refreshCare();
  }

  requestAnimationFrame(frame);
}

function localPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

canvas.addEventListener("pointerdown", (e) => {
  const p = localPoint(e);

  // A decoration under the pointer takes the gesture, so you can pick one up
  // and drop it somewhere else instead of feeding or stirring.
  const grabbed = hitTest(settings.decor, reef, p.x, p.y);
  if (grabbed) {
    state.drag = {
      item: grabbed,
      dx: p.x - grabbed.x * state.w,
      dy: p.y - (reef.sandTop + grabbed.dy),
    };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Capture can be refused for synthetic pointers; the window listeners
      // still end the drag, so this is not fatal.
    }
    canvas.style.cursor = "grabbing";
    if (e.cancelable) e.preventDefault();
    markInteracted();
    return;
  }

  state.pointers.set(e.pointerId, { x: p.x, y: p.y, x0: p.x, y0: p.y, t0: performance.now() });
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    // Capture can be refused for synthetic or already-released pointers; the
    // window listeners below still end the press, so this is not fatal.
  }
  if (e.cancelable) e.preventDefault();
  markInteracted();
});

canvas.addEventListener("pointermove", (e) => {
  const pt = localPoint(e);
  if (state.drag) {
    moveTo(state.drag.item, reef, pt.x - state.drag.dx, pt.y - state.drag.dy);
    return;
  }

  const p = state.pointers.get(e.pointerId);
  if (p) {
    p.x = pt.x;
    p.y = pt.y;
    return;
  }

  canvas.style.cursor = hitTest(settings.decor, reef, pt.x, pt.y) ? "grab" : "crosshair";
});

function releasePointer(e, canFeed) {
  // Dropping a decoration is saved, and never counts as a tap to feed.
  if (state.drag) {
    state.drag = null;
    canvas.style.cursor = "crosshair";
    rebuildPerches();
    persist();
    return;
  }

  const p = state.pointers.get(e.pointerId);
  if (!p) return;
  state.pointers.delete(e.pointerId);
  if (!canFeed) return;

  const pt = localPoint(e);
  const moved = Math.hypot(pt.x - p.x0, pt.y - p.y0);
  if (performance.now() - p.t0 < TAP_MS && moved < TAP_SLOP) {
    feedAt(
      Math.min(state.w - 18, Math.max(18, pt.x)),
      Math.min(reef.sandTop - 18, Math.max(18, pt.y))
    );
  }
}

window.addEventListener("pointerup", (e) => releasePointer(e, true));
window.addEventListener("pointercancel", (e) => releasePointer(e, false));
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
window.addEventListener("blur", () => {
  state.pointers.clear();
  state.drag = null;
  canvas.style.cursor = "crosshair";
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  state.pointers.clear();
  persist();
});

let resizeQueued = false;
window.addEventListener("resize", () => {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    resize();
  });
});

const ui = mountUI(settings, (kind, detail) => {
  if (kind === "still") return saveStill();
  if (kind === "populate") restock(detail && detail.species);
  else if (kind === "tune") tune();
  else if (kind === "env") {
    if (reef.setTheme) reef.setTheme((envOf(settings).theme || "spring"));
    applyEffects();
  }
  else if (kind === "crew") syncCrew(detail && detail.kinds);
  else if (kind === "decor") {
    rebuildPerches();
    noteDecor(settings.care, settings.decor.length, state.fish.length);
  } else if (kind === "feed") {
    // The panel's Feed button drops a pinch in the middle of the water.
    feedAt(state.w * 0.5, state.h * 0.32);
  } else if (kind === "all") {
    rebuildScene();
  }
  persist();
});

resize();
populate();
syncCrew();

// Hours can pass between sessions, so the first tick is applied over the gap.
catchUp(
  settings.care,
  (Date.now() - (settings.care.savedAt || Date.now())) / 1000,
  { fishCount: state.fish.length, decorCount: settings.decor.length }
);
persist();

requestAnimationFrame(frame);
