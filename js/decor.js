// Scenery you can drop into the tank.
// Each kind reuses the reef's own painters (rocks, corals, kelp) or draws a
// small sand-dweller, so anything you add sits in the same light as the rest.
// Positions are stored as a fraction of the window width plus an offset from
// the sand line, so decorations stay put when the window is resized.

import { PACK_SALT_DECOR } from "./packs/pack-salt.js";
import { PACK_FRESH_DECOR } from "./packs/pack-fresh.js";
import { PACK_MEGA_DECOR } from "./packs/pack-mega-decor.js";

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// A big tank needs room to be built in. The old ceiling of 24 filled the sand
// and left the back of the tank bare.
export const MAX_DECOR = 80;

// `ground` is how far above the sand line the piece sits by default, `scale`
// is the random size range and `hit` the rough grab radius in pixels.
export const DECOR = {
  rock: { label: "Live rock", ground: 4, scale: [0.7, 1.25], hit: 74 },
  branch: {
    label: "Branch coral",
    ground: 4,
    scale: [0.7, 1.15],
    hit: 30,
    colors: ["#ef94a8", "#e6a8e0", "#f0b48a", "#e88fa0", "#c9a2ef"],
  },
  fan: {
    label: "Sea fan",
    ground: 2,
    scale: [0.7, 1.05],
    hit: 34,
    colors: ["#b08ae0", "#8fb6e6", "#d9a0e8", "#8fd8d0"],
  },
  tubes: {
    label: "Tube coral",
    ground: 6,
    scale: [0.65, 1],
    hit: 26,
    colors: ["#eaa869", "#d98f7a", "#e8c479"],
  },
  kelp: { label: "Kelp", ground: 8, scale: [0.8, 1.35], hit: 22 },
  urchin: {
    label: "Sea urchin",
    ground: 5,
    scale: [0.8, 1.25],
    hit: 34,
    colors: ["#4a3468", "#5a2a3c", "#2b3644"],
  },
  starfish: {
    label: "Starfish",
    ground: 6,
    scale: [0.8, 1.2],
    hit: 30,
    colors: ["#e8895a", "#d96a6a", "#e0b25a", "#d98fb0"],
  },
  shell: {
    label: "Clam shell",
    ground: 5,
    scale: [0.8, 1.15],
    hit: 24,
    colors: ["#f0ddd0", "#e8cfc0", "#f3e6d8", "#e4c8c8"],
  },
};

// The two variety packs bring six pieces each. A pack entry names a painter the
// reef already has and its own palette, so a new piece is data, not new code.
const PACK_DECOR = { salt: [...PACK_SALT_DECOR, ...PACK_MEGA_DECOR], fresh: PACK_FRESH_DECOR };
for (const list of Object.values(PACK_DECOR)) {
  for (const piece of list) DECOR[piece.key] = { ...piece };
}

export const DECOR_ORDER = Object.keys(DECOR);

// Which scenery belongs in which water. A freshwater tank gets wood, eelgrass
// and limestone; the marine pieces stay on the reef.
export const DECOR_FOR = {
  salt: [...Object.keys(DECOR).filter((k) => !PACK_FRESH_DECOR.some((d) => d.key === k))],
  fresh: [
    "rock",
    "branch",
    "kelp",
    "tubes",
    "shell",
    // The three new pieces that also read as freshwater animals: a mussel,
    // a river sponge and a bryozoan.
    "giantclam",
    "vulcansponge",
    "goldtunicate",
    ...PACK_FRESH_DECOR.map((d) => d.key),
  ],
};

export const decorKindsFor = (eco) => DECOR_FOR[eco] || DECOR_ORDER;

const FRESH_LABELS = {
  rock: "Limestone rock",
  branch: "Driftwood",
  kelp: "Eelgrass",
  tubes: "Reed stems",
  shell: "Snail shell",
  giantclam: "Freshwater mussel",
  vulcansponge: "River sponge",
  goldtunicate: "Bryozoan cluster",
};

export const decorLabel = (kind, eco) =>
  (eco === "fresh" && FRESH_LABELS[kind]) || (DECOR[kind] ? DECOR[kind].label : kind);

// Rocks go behind, corals and kelp in the middle, small things in front.
const LAYER = { rock: 0, fan: 1, branch: 1, tubes: 1, kelp: 1, urchin: 2, starfish: 2, shell: 2 };

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const fallbackColor = (spec) => (spec.colors ? spec.colors[0] : "#5c5474");

// A piece keeps its id for as long as it is in the tank, so anything that
// lives on it (the clean-up crew) keeps its grip while it is dragged about.
let seq = 0;
export const decorId = () => `d${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function shade(hex, amount) {
  if (!hex || hex[0] !== "#") return hex || "#5c5474";
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const mix = (v) =>
    Math.max(0, Math.min(255, Math.round(amount > 0 ? v + (255 - v) * amount : v * (1 + amount))));
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

export function createDecor(kind, x = 0.5) {
  const key = DECOR[kind] ? kind : DECOR_ORDER[0];
  const spec = DECOR[key];
  const [lo, hi] = spec.scale;
  return {
    id: decorId(),
    kind: key,
    x: clamp(x, 0.02, 0.98),
    dy: spec.ground,
    scale: lo + Math.random() * (hi - lo),
    color: spec.colors ? pick(spec.colors) : fallbackColor(spec),
    tint: Math.random() < 0.5 ? 0 : 1,
    seed: 1 + Math.floor(Math.random() * 9000),
  };
}

// Keeps a newly added piece clear of whatever is already on the sand.
export function pickSpot(items) {
  let best = 0.5;
  let bestGap = -1;
  for (let i = 0; i < 16; i++) {
    const x = 0.06 + Math.random() * 0.88;
    let gap = 1;
    for (const item of items || []) gap = Math.min(gap, Math.abs(item.x - x));
    if (gap > 0.08) return x;
    if (gap > bestGap) {
      bestGap = gap;
      best = x;
    }
  }
  return best;
}

// Saves from before decorations existed, and saves that went stale, come back
// here: unknown kinds are dropped and anything odd is pulled into range.
export function normalizeDecor(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const entry of raw) {
    if (!entry || !DECOR[entry.kind]) continue;
    const spec = DECOR[entry.kind];
    const x = Number(entry.x);
    const dy = Number(entry.dy);
    const scale = Number(entry.scale);
    out.push({
      id: typeof entry.id === "string" && entry.id ? entry.id : decorId(),
      kind: entry.kind,
      x: clamp(Number.isFinite(x) ? x : 0.5, 0.02, 0.98),
      dy: clamp(Number.isFinite(dy) ? dy : spec.ground, -64, 26),
      scale: clamp(Number.isFinite(scale) ? scale : 1, 0.4, 1.8),
      color: typeof entry.color === "string" ? entry.color : fallbackColor(spec),
      tint: entry.tint === 1 ? 1 : 0,
      seed: Number.isFinite(Number(entry.seed)) ? Number(entry.seed) : 1 + Math.floor(Math.random() * 9000),
    });
    if (out.length >= MAX_DECOR) break;
  }
  return out;
}

export function decorAnchor(item, reef) {
  return { x: item.x * reef.w, y: reef.sandTop + item.dy, s: reef.s * item.scale };
}

export function drawDecor(ctx, items, reef, t) {
  if (!items || !items.length) return;
  const layerOf = (item) => LAYER[item.kind] ?? DECOR[item.kind]?.layer ?? 1;
  const order = items.slice().sort((a, b) => layerOf(a) - layerOf(b));
  for (const item of order) {
    const { x, y, s } = decorAnchor(item, reef);
    const phase = item.seed * 0.013;
    // A pack piece says which existing painter draws it; the base pieces are
    // named after their own painter.
    switch (DECOR[item.kind]?.painter || item.kind) {
      case "rock":
        reef.drawRock(ctx, {
          x,
          y: y + 12 * s,
          rx: 68 * s,
          ry: 34 * s,
          seed: item.seed,
          tint: item.tint,
        });
        break;
      case "branch":
        reef.drawBranchCoral(ctx, { x, y: y + 2, scale: 1.2 * s, phase, color: item.color }, t);
        break;
      case "fan":
        reef.drawFanCoral(ctx, { x, y: y + 2, scale: 0.95 * s, size: 1.2, phase, color: item.color }, t);
        break;
      case "tubes":
        reef.drawTubes(ctx, { x, y: y + 4, scale: 0.85 * s, phase, color: item.color }, t);
        break;
      case "kelp":
        reef.drawGrass(ctx, { x, y: y + 6, scale: 1.25 * s, phase: item.seed * 0.019 }, t);
        break;
      case "urchin":
        drawUrchin(ctx, x, y, s, item.color, t, item.seed);
        break;
      case "starfish":
        drawStarfish(ctx, x, y, s, item.color, item.seed, t);
        break;
      case "shell":
        drawShell(ctx, x, y, s, item.color, item.seed);
        break;
      case "sponge":
        drawSpongeCluster(ctx, x, y, s, item.color, t, item.seed);
        break;
      case "anemone":
        drawAnemoneCrown(ctx, x, y, s, item.color, t, item.seed);
        break;
      case "brain":
        drawBrainCoral(ctx, x, y, s, item.color, t, item.seed);
        break;
      case "mushroom":
        drawMushroomCoral(ctx, x, y, s, item.color, t, item.seed);
        break;
      case "whip":
        drawSeaWhip(ctx, x, y, s, item.color, t, item.seed);
        break;
      case "clam":
        drawOpenClam(ctx, x, y, s, item.color, t, item.seed);
        break;
      case "barnacle":
        drawBarnacles(ctx, x, y, s, item.color, t, item.seed);
        break;
      case "tunicate":
        drawTunicates(ctx, x, y, s, item.color, t, item.seed);
        break;
      case "feather":
        drawFeatherDuster(ctx, x, y, s, item.color, t, item.seed);
        break;
      case "zoanthid":
        drawZoanthids(ctx, x, y, s, item.color, t, item.seed);
        break;
      case "conch":
        drawConch(ctx, x, y, s, item.color, t, item.seed);
        break;
      case "cucumber":
        drawSeaCucumber(ctx, x, y, s, item.color, t, item.seed);
        break;
      default:
        break;
    }
  }
}

// Everything you can grab answers around its anchor, so dragging feels like
// picking the piece up off the sand.
export function hitTest(items, reef, x, y) {
  if (!items || !items.length) return null;
  let best = null;
  let bestD = 1;
  for (const item of items) {
    const spec = DECOR[item.kind] || DECOR.rock;
    const { x: ax, y: ay, s } = decorAnchor(item, reef);
    const r = spec.hit * s;
    const dx = (x - ax) / (r * 1.15);
    const dy = (y - (ay - r * 0.5)) / (r * 0.95);
    const d = dx * dx + dy * dy;
    if (d <= 1 && d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return best;
}

export function moveTo(item, reef, x, y) {
  item.x = clamp(x / Math.max(1, reef.w), 0.02, 0.98);
  item.dy = clamp(y - reef.sandTop, -64, 26);
}

function drawUrchin(ctx, x, y, s, color, t, seed) {
  // A sea urchin is spines on a slow-moving test. The spines are rigid rods
  // hinged at the test, so they swing a little at the base; between them the
  // tube feet reach out and feel the water, extending and pulling back.
  const r = 19 * s * (1 + 0.012 * Math.sin(t * 0.8 + seed));
  const cy = y - r * 0.55;

  ctx.beginPath();
  ctx.ellipse(x, y + 1, r * 1.35, r * 0.3, 0, 0, TAU);
  ctx.fillStyle = "rgba(18, 12, 24, 0.32)";
  ctx.fill();

  const N = 26;
  for (let i = 0; i < N; i++) {
    const a = Math.PI + (i / (N - 1)) * Math.PI;
    const sway = Math.sin(t * 1.05 + i * 0.6 + seed) * 0.05;
    const len = r * (1.85 + ((i * 7) % 5) * 0.1);
    // Bend the spine along its length instead of rotating it as a stick: the
    // hinge is at the test and the tip lags behind it.
    const midA = a + sway * 0.35;
    const tipA = a + sway;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6);
    ctx.quadraticCurveTo(
      x + Math.cos(midA) * len * 0.56,
      cy + Math.sin(midA) * len * 0.52,
      x + Math.cos(tipA) * len,
      cy + Math.sin(tipA) * len * 0.92
    );
    ctx.strokeStyle = "rgba(180, 168, 214, 0.62)";
    ctx.lineWidth = Math.max(1.2, 2 * s);
    ctx.lineCap = "round";
    ctx.stroke();
  }

  // Tube feet: translucent tendrils that reach between the spines, each on its
  // own extend-and-withdraw cycle.
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = Math.PI + ((i + 0.5) / 7) * Math.PI;
    const reach = 0.55 + 0.45 * Math.sin(t * 0.9 + i * 1.9 + seed);
    const tip = r * (1.35 + reach * 0.7);
    ctx.moveTo(x + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.5);
    ctx.quadraticCurveTo(
      x + Math.cos(a) * r * 0.95,
      cy + Math.sin(a) * r * 0.85,
      x + Math.cos(a + 0.12 * Math.sin(t * 1.2 + i)) * tip,
      cy + Math.sin(a + 0.12 * Math.sin(t * 1.2 + i)) * tip * 0.85
    );
  }
  ctx.strokeStyle = "rgba(226, 214, 246, 0.34)";
  ctx.lineWidth = Math.max(0.6, 0.9 * s);
  ctx.lineCap = "round";
  ctx.stroke();

  const g = ctx.createRadialGradient(x - r * 0.4, cy - r * 0.5, r * 0.1, x, cy, r * 1.2);
  g.addColorStop(0, shade(color, 0.34));
  g.addColorStop(0.55, color);
  g.addColorStop(1, shade(color, -0.45));
  ctx.beginPath();
  ctx.ellipse(x, cy, r, r * 0.86, 0, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();

  // The mouth, underneath at the centre of the test.
  ctx.beginPath();
  ctx.ellipse(x, cy + r * 0.52, r * 0.16, r * 0.09, 0, 0, TAU);
  ctx.fillStyle = "rgba(26, 18, 30, 0.45)";
  ctx.fill();
}

function drawStarfish(ctx, x, y, s, color, seed, t = 0) {
  const R = 27 * s;
  const rot = -Math.PI / 2 + (seed % 100) * 0.03;

  ctx.save();
  ctx.translate(x, y);

  ctx.beginPath();
  ctx.ellipse(0, 2 * s, R * 1.05, R * 0.4, 0, 0, TAU);
  ctx.fillStyle = "rgba(18, 12, 24, 0.28)";
  ctx.fill();

  // Arms flex very slowly and a little out of step: a starfish is not a
  // pressed flower. The motion is only a couple of percent, but it is the
  // difference between an animal on the sand and a sticker on the glass.
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const arm = Math.floor(i / 2);
    const flex = Math.sin(t * 0.4 + arm * 1.7 + seed) * 0.018;
    const a = rot + (i / 10) * TAU + flex;
    const rad = i % 2 ? R * 0.42 : R * (1 + Math.sin(t * 0.33 + arm) * 0.012);
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad * 0.45;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -R * 0.45, 0, R * 0.45);
  g.addColorStop(0, shade(color, 0.3));
  g.addColorStop(1, shade(color, -0.25));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "rgba(60, 30, 30, 0.3)";
  ctx.lineWidth = Math.max(1, 1.6 * s);
  ctx.stroke();

  // Tube feet in rows along each arm, reaching out and pulling back. A real
  // starfish walks on thousands of them; a dozen visible ones is enough to
  // read as movement at tank size.
  for (let i = 0; i < 5; i++) {
    const a = rot + (i / 5) * TAU + Math.sin(t * 0.4 + i * 1.7 + seed) * 0.018;
    for (let k = 1; k <= 3; k++) {
      const rad = (R * 0.86 * k) / 3.4;
      const reach = 0.6 + 0.4 * Math.sin(t * 1.1 + i * 1.3 + k * 2.1 + seed);
      const ft = Math.max(0.6, 1.15 * s * reach);
      ctx.beginPath();
      ctx.arc(
        Math.cos(a) * rad + Math.cos(a + Math.PI / 2) * ft,
        Math.sin(a) * rad * 0.45 + Math.sin(a + Math.PI / 2) * ft * 0.45,
        Math.max(0.5, 0.85 * s * reach),
        0,
        TAU
      );
      ctx.fillStyle = "rgba(255, 244, 228, 0.5)";
      ctx.fill();
    }
  }

  // The madreporite: the little sieve plate off-centre on the disc.
  ctx.beginPath();
  ctx.arc(R * 0.1, -R * 0.06, Math.max(0.8, 1.7 * s), 0, TAU);
  ctx.fillStyle = "rgba(255, 238, 210, 0.4)";
  ctx.fill();

  ctx.restore();
}

function drawShell(ctx, x, y, s, color, seed) {
  const w = 22 * s;
  const h = 14 * s;
  const tilt = ((seed % 40) - 20) * 0.008;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);

  ctx.beginPath();
  ctx.ellipse(0, 1.5 * s, w * 0.95, h * 0.34, 0, 0, TAU);
  ctx.fillStyle = "rgba(18, 12, 24, 0.26)";
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-w, -h * 0.2, -w * 0.85, -h);
  ctx.quadraticCurveTo(0, -h * 1.35, w * 0.85, -h);
  ctx.quadraticCurveTo(w, -h * 0.2, 0, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -h, 0, 0);
  g.addColorStop(0, shade(color, 0.28));
  g.addColorStop(1, shade(color, -0.18));
  ctx.fillStyle = g;
  ctx.fill();

  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.quadraticCurveTo(i * w * 0.22, -h * 0.7, i * w * 0.3, -h * 1.02);
    ctx.strokeStyle = "rgba(120, 84, 74, 0.24)";
    ctx.lineWidth = Math.max(0.7, 1.1 * s);
    ctx.stroke();
  }

  ctx.restore();
}
// ---- new pack painters ----------------------------------------------------
// Each painter is a small animal or colony drawn at the same scale as the
// reef's own scenery. `y` is the point where it meets the sand; every painter
// lays a soft contact shadow there first, so nothing floats above the floor.

function rng(seed) {
  let s = Math.abs(Math.floor(seed)) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function sandShadow(ctx, x, y, s, rx, ry, alpha = 0.26) {
  ctx.beginPath();
  ctx.ellipse(x, y + 2 * s, rx * s, ry * s, 0, 0, TAU);
  ctx.fillStyle = `rgba(20, 14, 10, ${alpha})`;
  ctx.fill();
}

function drawSpongeCluster(ctx, x, y, s, color, t, seed) {
  const rand = rng(seed);
  sandShadow(ctx, x, y, s, 40, 8);
  const n = 3 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const ox = (i - (n - 1) / 2) * 14 * s + (rand() - 0.5) * 5 * s;
    const h = (24 + rand() * 32) * s;
    const r = (5 + rand() * 4) * s;
    const sway = Math.sin(t * 0.55 + i * 1.7 + seed) * 1.5 * s;
    const topX = x + ox + sway;
    const topY = y - h;
    const g = ctx.createLinearGradient(x + ox, y, topX, topY);
    g.addColorStop(0, shade(color, -0.34));
    g.addColorStop(0.5, color);
    g.addColorStop(1, shade(color, 0.3));
    ctx.beginPath();
    ctx.moveTo(x + ox - r * 0.8, y + 2);
    ctx.bezierCurveTo(x + ox - r, y - h * 0.5, topX - r * 0.7, topY + r, topX - r * 0.58, topY);
    ctx.quadraticCurveTo(topX, topY - r * 0.55, topX + r * 0.58, topY);
    ctx.bezierCurveTo(topX + r * 0.7, topY + r, x + ox + r, y - h * 0.5, x + ox + r * 0.8, y + 2);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    // The vent: a dark throat ringed by a pale lip.
    ctx.beginPath();
    ctx.ellipse(topX, topY + r * 0.04, r * 0.56, r * 0.2, 0, 0, TAU);
    ctx.fillStyle = "rgba(26, 12, 10, 0.72)";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(topX, topY - r * 0.02, r * 0.64, r * 0.24, 0, Math.PI, TAU);
    ctx.strokeStyle = shade(color, 0.42);
    ctx.lineWidth = Math.max(0.6, 1.1 * s);
    ctx.stroke();

    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.arc(x + ox - r * 0.5 + rand() * r, y - rand() * h, Math.max(0.4, (0.6 + rand() * 1.1) * s), 0, TAU);
      ctx.fillStyle = "rgba(30, 12, 10, 0.18)";
      ctx.fill();
    }
  }
}

function drawAnemoneCrown(ctx, x, y, s, color, t, seed) {
  const rand = rng(seed);
  sandShadow(ctx, x, y, s, 26, 6, 0.3);
  const columnH = 20 * s;
  const topY = y - columnH;
  const col = ctx.createLinearGradient(x - 14 * s, y, x + 14 * s, topY);
  col.addColorStop(0, shade(color, -0.35));
  col.addColorStop(0.45, shade(color, -0.08));
  col.addColorStop(1, shade(color, 0.28));
  ctx.beginPath();
  ctx.moveTo(x - 13 * s, y + 2);
  ctx.bezierCurveTo(x - 15 * s, y - columnH * 0.5, x - 12 * s, topY + 4 * s, x - 9 * s, topY);
  ctx.lineTo(x + 9 * s, topY);
  ctx.bezierCurveTo(x + 12 * s, topY + 4 * s, x + 15 * s, y - columnH * 0.5, x + 13 * s, y + 2);
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.fill();

  // The crown: a fan of tentacles, back row first so the front row overlaps.
  for (const pass of [0, 1]) {
    const count = pass ? 14 : 12;
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * 0.94 + (i / (count - 1)) * Math.PI * 0.88;
      const wob = Math.sin(t * 0.9 + i * 1.4 + seed + pass * 2) * 0.16;
      const len = (18 + rand() * 12) * s * (pass ? 1 : 0.88);
      const bx = x + Math.cos(a) * 5 * s;
      const by = topY + Math.sin(a) * 3 * s;
      const tipX = bx + Math.cos(a + wob) * len;
      const tipY = by + Math.sin(a + wob) * len * 0.95;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(
        bx + Math.cos(a + wob * 0.4) * len * 0.55,
        by + Math.sin(a + wob * 0.4) * len * 0.55,
        tipX,
        tipY
      );
      ctx.strokeStyle = pass ? shade(color, 0.18) : shade(color, -0.2);
      ctx.lineWidth = Math.max(1, (pass ? 2.4 : 2) * s);
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(tipX, tipY, Math.max(0.5, 1.15 * s), 0, TAU);
      ctx.fillStyle = shade(color, 0.55);
      ctx.fill();
    }
  }

  // Oral disc and mouth.
  ctx.beginPath();
  ctx.ellipse(x, topY + 1 * s, 8 * s, 3.4 * s, 0, 0, TAU);
  ctx.fillStyle = shade(color, 0.26);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, topY + 1.5 * s, 2.4 * s, 1.3 * s, 0, 0, TAU);
  ctx.fillStyle = "rgba(60, 22, 30, 0.6)";
  ctx.fill();
}

function drawBrainCoral(ctx, x, y, s, color, t, seed) {
  const rand = rng(seed);
  sandShadow(ctx, x, y, s, 46, 10, 0.3);
  const rx = 42 * s;
  const ry = (25 + Math.sin(t * 0.35 + seed) * 0.6) * s;
  const g = ctx.createLinearGradient(x - rx * 0.4, y - ry, x + rx * 0.5, y);
  g.addColorStop(0, shade(color, 0.34));
  g.addColorStop(0.55, color);
  g.addColorStop(1, shade(color, -0.4));
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, Math.PI, TAU);
  ctx.lineTo(x + rx, y + 2);
  ctx.lineTo(x - rx, y + 2);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();

  ctx.save();
  ctx.clip();
  // Meandering valleys: rows of slow waves, with a thin lit ridge beside each.
  for (let row = 0; row < 6; row++) {
    const yy = y - ry * 0.86 + row * ry * 0.24;
    const amp = (2 + rand() * 3) * s;
    const ph = rand() * TAU;
    ctx.beginPath();
    for (let k = 0; k <= 24; k++) {
      const xx = x - rx + (k / 24) * rx * 2;
      const py = yy + Math.sin(k * 0.55 + ph + row) * amp;
      if (k === 0) ctx.moveTo(xx, py);
      else ctx.lineTo(xx, py);
    }
    ctx.strokeStyle = `rgba(48, 34, 18, ${0.22 + row * 0.012})`;
    ctx.lineWidth = Math.max(1, 1.9 * s);
    ctx.stroke();
    ctx.beginPath();
    for (let k = 0; k <= 24; k++) {
      const xx = x - rx + (k / 24) * rx * 2;
      const py = yy + Math.sin(k * 0.55 + ph + row) * amp - 1.4 * s;
      if (k === 0) ctx.moveTo(xx, py);
      else ctx.lineTo(xx, py);
    }
    ctx.strokeStyle = "rgba(246, 238, 206, 0.16)";
    ctx.lineWidth = Math.max(0.5, 0.8 * s);
    ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const a = rand() * TAU;
    const d = Math.sqrt(rand());
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * rx * d, y - Math.abs(Math.sin(a)) * ry * d, Math.max(0.4, 0.7 * s), 0, TAU);
    ctx.fillStyle = "rgba(255, 246, 214, 0.16)";
    ctx.fill();
  }
  ctx.restore();
}

function drawMushroomCoral(ctx, x, y, s, color, t, seed) {
  const rand = rng(seed);
  sandShadow(ctx, x, y, s, 28, 6, 0.28);
  const stalkH = 12 * s;
  ctx.beginPath();
  ctx.moveTo(x - 5 * s, y + 1);
  ctx.quadraticCurveTo(x - 4 * s, y - stalkH, x - 3 * s, y - stalkH);
  ctx.lineTo(x + 3 * s, y - stalkH);
  ctx.quadraticCurveTo(x + 4 * s, y - stalkH, x + 5 * s, y + 1);
  ctx.closePath();
  ctx.fillStyle = shade(color, -0.25);
  ctx.fill();

  const breathe = 1 + Math.sin(t * 0.6 + seed) * 0.02;
  const R = 26 * s * breathe;
  const cy = y - stalkH - 2 * s;
  const pt = (a, r) => [x + Math.cos(a) * r, cy + Math.sin(a) * r * 0.46];
  ctx.beginPath();
  const N = 30;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * TAU;
    const r = R * (0.94 + 0.06 * Math.sin(i * 2.7 + seed));
    const [px, py] = pt(a, r);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const g = ctx.createRadialGradient(x - R * 0.2, cy - 2 * s, R * 0.1, x, cy, R);
  g.addColorStop(0, shade(color, 0.4));
  g.addColorStop(0.6, color);
  g.addColorStop(1, shade(color, -0.22));
  ctx.fillStyle = g;
  ctx.fill();

  ctx.save();
  ctx.clip();
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU + rand() * 0.08;
    ctx.beginPath();
    ctx.moveTo(x, cy);
    ctx.lineTo(x + Math.cos(a) * R, cy + Math.sin(a) * R * 0.46);
    ctx.strokeStyle = i % 2 ? "rgba(255, 250, 230, 0.18)" : "rgba(60, 30, 24, 0.16)";
    ctx.lineWidth = Math.max(0.5, 1.1 * s);
    ctx.stroke();
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.3;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * R * 0.6, cy + Math.sin(a) * R * 0.28, Math.max(0.5, 1.4 * s), 0, TAU);
    ctx.fillStyle = "rgba(255, 250, 232, 0.28)";
    ctx.fill();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(x, cy, R, R * 0.46, 0, Math.PI, TAU);
  ctx.strokeStyle = "rgba(255, 250, 232, 0.24)";
  ctx.lineWidth = Math.max(0.5, 1 * s);
  ctx.stroke();
}

function drawSeaWhip(ctx, x, y, s, color, t, seed) {
  const rand = rng(seed);
  sandShadow(ctx, x, y, s, 20, 5, 0.24);
  const H = (62 + rand() * 34) * s;
  const nodes = 9;
  const pts = [];
  for (let k = 0; k <= nodes; k++) {
    const p = k / nodes;
    pts.push([x + Math.sin(t * 0.4 + p * 2.4 + seed) * (3 + p * 5) * s, y - p * H]);
  }
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k <= nodes; k++) {
    const mx = (pts[k - 1][0] + pts[k][0]) / 2;
    const my = (pts[k - 1][1] + pts[k][1]) / 2;
    ctx.quadraticCurveTo(pts[k - 1][0], pts[k - 1][1], mx, my);
  }
  ctx.strokeStyle = shade(color, -0.3);
  ctx.lineWidth = Math.max(2, 4.4 * s);
  ctx.lineCap = "round";
  ctx.stroke();

  // Side branches, thinning towards the tip.
  for (let k = 2; k <= nodes; k++) {
    const side = k % 2 ? 1 : -1;
    const [px, py] = pts[k];
    const len = (14 + rand() * 12) * (1 - k / (nodes + 2)) * s;
    const sway = Math.sin(t * 0.6 + k + seed) * 0.14 * side;
    const tipX = px + side * len * 1.1;
    const tipY = py - len * (0.46 + sway);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + side * len * 0.62, py - len * 0.12, tipX, tipY);
    ctx.strokeStyle = k > 6 ? shade(color, 0.16) : color;
    ctx.lineWidth = Math.max(0.7, (2.6 - k * 0.14) * s);
    ctx.stroke();
    for (let p = 0; p < 4; p++) {
      const f = 0.26 + p * 0.2;
      ctx.beginPath();
      ctx.arc(px + side * len * f * 1.1, py - len * (0.15 + p * 0.08), Math.max(0.4, 0.9 * s), 0, TAU);
      ctx.fillStyle = shade(color, 0.42);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(tipX, tipY, Math.max(0.5, 1.15 * s), 0, TAU);
    ctx.fillStyle = shade(color, 0.55);
    ctx.fill();
  }
  for (let k = 1; k < nodes; k++) {
    ctx.beginPath();
    ctx.arc(pts[k][0], pts[k][1] - 1.5 * s, Math.max(0.4, 0.9 * s), 0, TAU);
    ctx.fillStyle = "rgba(255, 246, 220, 0.36)";
    ctx.fill();
  }
}

function drawOpenClam(ctx, x, y, s, color, t, seed) {
  sandShadow(ctx, x, y, s, 34, 7, 0.3);
  const gape = 0.36 + Math.sin(t * 0.55 + seed) * 0.04;

  // Lower valve, resting in the sand.
  const low = ctx.createLinearGradient(x, y - 12 * s, x, y + 2 * s);
  low.addColorStop(0, shade(color, 0.28));
  low.addColorStop(1, shade(color, -0.28));
  ctx.beginPath();
  ctx.moveTo(x - 30 * s, y + 1);
  ctx.bezierCurveTo(x - 26 * s, y - 14 * s, x - 8 * s, y - 18 * s, x, y - 15 * s);
  ctx.bezierCurveTo(x + 10 * s, y - 18 * s, x + 27 * s, y - 12 * s, x + 30 * s, y + 1);
  ctx.closePath();
  ctx.fillStyle = low;
  ctx.fill();
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * 5 * s, y - 1);
    ctx.quadraticCurveTo(x + i * 6.2 * s, y - 11 * s, x + i * 5.6 * s, y - 15 * s);
    ctx.strokeStyle = "rgba(255, 248, 232, 0.14)";
    ctx.lineWidth = Math.max(0.5, 1 * s);
    ctx.stroke();
  }

  // Mantle: the coloured flesh between the valves, rippled at its edge.
  const mantle = ctx.createLinearGradient(x - 24 * s, y - 14 * s, x + 24 * s, y - 10 * s);
  mantle.addColorStop(0, shade(color, 0.32));
  mantle.addColorStop(0.5, shade(color, 0.62));
  mantle.addColorStop(1, shade(color, 0.2));
  ctx.beginPath();
  ctx.moveTo(x - 25 * s, y - 9 * s);
  for (let k = 0; k <= 12; k++) {
    const px = x - 25 * s + (k / 12) * 50 * s;
    const py = y - 11 * s - Math.sin(k * 1.3 + t * 0.8 + seed) * 1.4 * s;
    ctx.lineTo(px, py);
  }
  ctx.lineTo(x + 25 * s, y - 8 * s);
  ctx.lineTo(x - 25 * s, y - 8 * s);
  ctx.closePath();
  ctx.fillStyle = mantle;
  ctx.fill();

  // Upper valve, hinged at the back and propped open.
  ctx.save();
  ctx.translate(x - 2 * s, y - 10 * s);
  ctx.rotate(-gape);
  const up = ctx.createLinearGradient(0, -12 * s, 0, 2 * s);
  up.addColorStop(0, shade(color, 0.4));
  up.addColorStop(1, shade(color, -0.1));
  ctx.beginPath();
  ctx.ellipse(0, 0, 29 * s, 10 * s, 0, 0, TAU);
  ctx.fillStyle = up;
  ctx.fill();
  ctx.strokeStyle = shade(color, -0.4);
  ctx.lineWidth = Math.max(0.6, 1.2 * s);
  ctx.stroke();
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.ellipse(i * 3 * s, 1 * s, 6 * s, 8 * s, 0, Math.PI * 1.05, Math.PI * 1.9);
    ctx.strokeStyle = "rgba(255, 248, 234, 0.16)";
    ctx.stroke();
  }
  ctx.restore();

  // Short inhalant siphon.
  ctx.beginPath();
  ctx.moveTo(x + 26 * s, y - 12 * s);
  ctx.quadraticCurveTo(x + 35 * s, y - 15 * s, x + 36 * s, y - 19 * s);
  ctx.lineWidth = Math.max(2, 5 * s);
  ctx.strokeStyle = shade(color, 0.12);
  ctx.lineCap = "round";
  ctx.stroke();
}

function drawBarnacles(ctx, x, y, s, color, t, seed) {
  const rand = rng(seed);
  sandShadow(ctx, x, y, s, 30, 7, 0.26);
  const n = 6 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const ox = (rand() - 0.5) * 42 * s;
    const r = (4.5 + rand() * 4) * s;
    const h = (9 + rand() * 8) * s;
    const top = y - h;
    const g = ctx.createLinearGradient(x + ox - r, y, x + ox + r, top);
    g.addColorStop(0, shade(color, -0.3));
    g.addColorStop(0.6, color);
    g.addColorStop(1, shade(color, 0.25));
    ctx.beginPath();
    ctx.moveTo(x + ox - r, y + 1);
    ctx.quadraticCurveTo(x + ox - r * 0.9, top + h * 0.2, x + ox - r * 0.55, top);
    ctx.lineTo(x + ox + r * 0.55, top);
    ctx.quadraticCurveTo(x + ox + r * 0.9, top + h * 0.2, x + ox + r, y + 1);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(x + ox, top + 1, r * 0.56, r * 0.2, 0, 0, TAU);
    ctx.fillStyle = "rgba(30, 24, 20, 0.7)";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + ox, top, r * 0.62, r * 0.24, 0, Math.PI, TAU);
    ctx.strokeStyle = shade(color, 0.5);
    ctx.lineWidth = Math.max(0.5, 0.9 * s);
    ctx.stroke();
    for (let p = -1; p <= 1; p++) {
      ctx.beginPath();
      ctx.moveTo(x + ox + p * r * 0.34, y - 1);
      ctx.lineTo(x + ox + p * r * 0.26, top + r * 0.14);
      ctx.strokeStyle = "rgba(60, 46, 36, 0.22)";
      ctx.lineWidth = Math.max(0.4, 0.7 * s);
      ctx.stroke();
    }

    // Cirri: the feathery feet that comb the water.
    for (let k = 0; k < 4; k++) {
      const a = -Math.PI * 0.5 + (k - 1.5) * 0.34 + Math.sin(t * 1.9 + i + k + seed) * 0.14;
      const len = (5 + rand() * 4) * s;
      ctx.beginPath();
      ctx.moveTo(x + ox, top);
      ctx.quadraticCurveTo(
        x + ox + Math.cos(a) * len * 0.6,
        top + Math.sin(a) * len * 0.7,
        x + ox + Math.cos(a + 0.2) * len,
        top + Math.sin(a + 0.2) * len
      );
      ctx.strokeStyle = "rgba(255, 246, 228, 0.55)";
      ctx.lineWidth = Math.max(0.4, 0.7 * s);
      ctx.lineCap = "round";
      ctx.stroke();
    }
  }
}

function drawTunicates(ctx, x, y, s, color, t, seed) {
  const rand = rng(seed);
  sandShadow(ctx, x, y, s, 28, 6, 0.24);
  const n = 4 + Math.floor(rand() * 2);
  for (let i = 0; i < n; i++) {
    const ox = (i - (n - 1) / 2) * 10 * s + (rand() - 0.5) * 3 * s;
    const h = (14 + rand() * 16) * s;
    const r = (5 + rand() * 3.5) * s;
    const pulse = 1 + Math.sin(t * 0.8 + i * 1.5 + seed) * 0.035;
    const topY = y - h;
    const g = ctx.createRadialGradient(x + ox - r * 0.3, topY - r * 0.3, 0, x + ox, topY, r * 1.6);
    g.addColorStop(0, shade(color, 0.5));
    g.addColorStop(0.55, color);
    g.addColorStop(1, shade(color, -0.3));
    ctx.beginPath();
    ctx.moveTo(x + ox - r * 0.4, y + 1);
    ctx.bezierCurveTo(x + ox - r * 0.5, topY + h * 0.4, x + ox - r * pulse, topY + r * 0.7, x + ox - r * 0.8 * pulse, topY);
    ctx.quadraticCurveTo(x + ox, topY - r * 0.8, x + ox + r * 0.8 * pulse, topY);
    ctx.bezierCurveTo(x + ox + r * pulse, topY + r * 0.7, x + ox + r * 0.5, topY + h * 0.4, x + ox + r * 0.4, y + 1);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 252, 240, 0.28)";
    ctx.lineWidth = Math.max(0.5, 0.9 * s);
    ctx.stroke();

    // The two siphons: a pale ring and a dark throat.
    ctx.beginPath();
    ctx.ellipse(x + ox - r * 0.22, topY + 1, r * 0.3, r * 0.14, -0.3, 0, TAU);
    ctx.fillStyle = shade(color, 0.55);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + ox + r * 0.28, topY + 1.5, r * 0.24, r * 0.12, 0.3, 0, TAU);
    ctx.fillStyle = "rgba(20, 30, 30, 0.5)";
    ctx.fill();
  }
}

function drawFeatherDuster(ctx, x, y, s, color, t, seed) {
  const rand = rng(seed);
  sandShadow(ctx, x, y, s, 22, 5, 0.24);
  const H = (26 + rand() * 10) * s;
  const topY = y - H;
  const sway = Math.sin(t * 0.7 + seed) * 2 * s;

  // Tube.
  const tube = ctx.createLinearGradient(x - 4 * s, y, x + 4 * s, topY);
  tube.addColorStop(0, "rgba(120, 96, 74, 0.95)");
  tube.addColorStop(1, "rgba(190, 164, 132, 0.95)");
  ctx.beginPath();
  ctx.moveTo(x - 4 * s, y + 1);
  ctx.quadraticCurveTo(x - 4.5 * s, y - H * 0.5, x + sway * 0.4 - 2.6 * s, topY);
  ctx.lineTo(x + sway * 0.4 + 2.6 * s, topY);
  ctx.quadraticCurveTo(x + 4.5 * s, y - H * 0.5, x + 4 * s, y + 1);
  ctx.closePath();
  ctx.fillStyle = tube;
  ctx.fill();
  for (let i = 1; i < 4; i++) {
    const yy = y - (i / 4) * H;
    ctx.beginPath();
    ctx.moveTo(x - 3.6 * s, yy);
    ctx.lineTo(x + 3.6 * s, yy - 0.6 * s);
    ctx.strokeStyle = "rgba(70, 50, 36, 0.28)";
    ctx.lineWidth = Math.max(0.5, 0.8 * s);
    ctx.stroke();
  }

  // Crown: radioles in a fan, each with a row of barbs.
  const cxp = x + sway * 0.4;
  for (let i = 0; i < 18; i++) {
    const a = -Math.PI * 0.92 + (i / 17) * Math.PI * 0.84;
    const wob = Math.sin(t * 1.2 + i * 0.7 + seed) * 0.09;
    const len = (16 + rand() * 9) * s;
    const tipX = cxp + Math.cos(a + wob) * len;
    const tipY = topY + Math.sin(a + wob) * len * 0.9;
    ctx.beginPath();
    ctx.moveTo(cxp, topY);
    ctx.quadraticCurveTo(
      cxp + Math.cos(a) * len * 0.5,
      topY + Math.sin(a) * len * 0.62,
      tipX,
      tipY
    );
    ctx.strokeStyle = i % 2 ? shade(color, 0.3) : shade(color, -0.12);
    ctx.lineWidth = Math.max(0.6, 1.4 * s);
    ctx.lineCap = "round";
    ctx.stroke();
    for (let k = 1; k <= 3; k++) {
      const f = k / 4;
      const bx = cxp + Math.cos(a) * len * f;
      const by = topY + Math.sin(a) * len * f * 0.9;
      const barb = 2.4 * s * (1 - f * 0.4);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a + 1.15) * barb, by + Math.sin(a + 1.15) * barb);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a - 1.15) * barb, by + Math.sin(a - 1.15) * barb);
      ctx.strokeStyle = shade(color, 0.45);
      ctx.lineWidth = Math.max(0.4, 0.7 * s);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(tipX, tipY, Math.max(0.4, 0.8 * s), 0, TAU);
    ctx.fillStyle = shade(color, 0.6);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cxp, topY, Math.max(1, 2.2 * s), 0, TAU);
  ctx.fillStyle = shade(color, -0.35);
  ctx.fill();
}

function drawZoanthids(ctx, x, y, s, color, t, seed) {
  const rand = rng(seed);
  sandShadow(ctx, x, y, s, 32, 7, 0.26);
  const n = 12 + Math.floor(rand() * 6);
  const spots = [];
  for (let i = 0; i < n; i++) {
    const a = rand() * TAU;
    const d = Math.sqrt(rand()) * 26 * s;
    spots.push([x + Math.cos(a) * d, y - 3 * s + Math.sin(a) * d * 0.3, 3.4 + rand() * 2.2]);
  }
  spots.sort((a, b) => a[1] - b[1]);
  for (let i = 0; i < spots.length; i++) {
    const [px, py, r0] = spots[i];
    const r = r0 * s;
    const open = 0.7 + 0.3 * Math.sin(t * 0.8 + i * 1.7 + seed);
    const g = ctx.createRadialGradient(px - r * 0.3, py - r * 0.4, 0, px, py, r * 1.2);
    g.addColorStop(0, shade(color, 0.42));
    g.addColorStop(0.7, color);
    g.addColorStop(1, shade(color, -0.28));
    ctx.beginPath();
    ctx.ellipse(px, py, r, r * 0.62, 0, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU + i;
      const len = r * (1.2 + open * 0.35);
      ctx.beginPath();
      ctx.moveTo(px, py - r * 0.1);
      ctx.lineTo(px + Math.cos(a) * len, py - r * 0.1 + Math.sin(a) * len * 0.6);
      ctx.strokeStyle = k % 2 ? shade(color, 0.34) : shade(color, 0.08);
      ctx.lineWidth = Math.max(0.4, 0.9 * s);
      ctx.lineCap = "round";
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(px, py - r * 0.1, Math.max(0.4, r * 0.22), 0, TAU);
    ctx.fillStyle = "rgba(255, 244, 214, 0.5)";
    ctx.fill();
  }
}

function drawConch(ctx, x, y, s, color, t, seed) {
  sandShadow(ctx, x, y, s, 30, 7, 0.3);
  ctx.save();
  ctx.translate(x, y - 4 * s);
  ctx.rotate(-0.08 + Math.sin(t * 0.4 + seed) * 0.01);

  // Spire: three shrinking whorls up and back from the body.
  const sx = -12 * s;
  for (let i = 0; i < 3; i++) {
    const rr = (8 - i * 2) * s;
    const yy = -10 * s - i * 5 * s;
    ctx.beginPath();
    ctx.ellipse(sx - i * 2 * s, yy, rr, rr * 0.82, -0.2, 0, TAU);
    ctx.fillStyle = shade(color, -0.05);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(sx - i * 2 * s, yy, rr * 0.55, rr * 0.46, -0.2, Math.PI, TAU);
    ctx.strokeStyle = "rgba(255, 248, 230, 0.22)";
    ctx.lineWidth = Math.max(0.5, 0.8 * s);
    ctx.stroke();
  }

  // Body whorl.
  const body = ctx.createLinearGradient(-22 * s, -22 * s, 20 * s, 2 * s);
  body.addColorStop(0, shade(color, 0.34));
  body.addColorStop(0.5, color);
  body.addColorStop(1, shade(color, -0.32));
  ctx.beginPath();
  ctx.moveTo(-18 * s, -10 * s);
  ctx.bezierCurveTo(-24 * s, -4 * s, -20 * s, 2 * s, -8 * s, 2 * s);
  ctx.bezierCurveTo(6 * s, 2 * s, 20 * s, -3 * s, 21 * s, -12 * s);
  ctx.bezierCurveTo(22 * s, -20 * s, 8 * s, -24 * s, -4 * s, -22 * s);
  ctx.bezierCurveTo(-12 * s, -21 * s, -16 * s, -16 * s, -18 * s, -10 * s);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();

  // Aperture: a pink throat inside a pale lip.
  ctx.beginPath();
  ctx.moveTo(18 * s, -14 * s);
  ctx.bezierCurveTo(9 * s, -18 * s, 3 * s, -10 * s, 5 * s, -3 * s);
  ctx.bezierCurveTo(7 * s, 2 * s, 15 * s, 0, 20 * s, -5 * s);
  ctx.closePath();
  ctx.fillStyle = "rgba(236, 188, 176, 0.92)";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(17 * s, -13 * s);
  ctx.bezierCurveTo(11 * s, -15 * s, 8 * s, -9 * s, 9 * s, -4 * s);
  ctx.bezierCurveTo(11 * s, 0, 16 * s, -2 * s, 18 * s, -6 * s);
  ctx.closePath();
  ctx.fillStyle = "rgba(120, 48, 50, 0.6)";
  ctx.fill();

  // Spiral ridges along the whorl.
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(-2 * s, -11 * s, (18 - i * 2.6) * s, (12 - i * 1.9) * s, -0.18, Math.PI * 1.02, Math.PI * 1.72);
    ctx.strokeStyle = "rgba(255, 248, 230, 0.18)";
    ctx.lineWidth = Math.max(0.5, 0.9 * s);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSeaCucumber(ctx, x, y, s, color, t, seed) {
  const rand = rng(seed);
  sandShadow(ctx, x, y, s, 33, 6, 0.26);
  const wig = Math.sin(t * 0.5 + seed) * 1.6 * s;
  const g = ctx.createLinearGradient(x, y - 14 * s, x, y + 2 * s);
  g.addColorStop(0, shade(color, 0.3));
  g.addColorStop(0.55, color);
  g.addColorStop(1, shade(color, -0.36));
  ctx.beginPath();
  ctx.moveTo(x - 30 * s, y - 3 * s);
  ctx.bezierCurveTo(x - 22 * s, y - 16 * s, x - 6 * s, y - 17 * s + wig, x + 4 * s, y - 12 * s);
  ctx.bezierCurveTo(x + 14 * s, y - 16 * s, x + 26 * s, y - 13 * s, x + 31 * s, y - 5 * s);
  ctx.bezierCurveTo(x + 33 * s, y - 1 * s, x + 26 * s, y + 1 * s, x + 20 * s, y - 1 * s);
  ctx.bezierCurveTo(x + 8 * s, y - 4 * s, x - 10 * s, y - 2 * s, x - 20 * s, y + 1 * s);
  ctx.bezierCurveTo(x - 27 * s, y + 3 * s, x - 32 * s, y + 1 * s, x - 30 * s, y - 3 * s);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();

  // Soft papillae, and the feeding tentacles at the mouth end.
  for (let i = 0; i < 12; i++) {
    const px = x - 22 * s + rand() * 48 * s;
    const py = y - 8 * s - rand() * 6 * s;
    const r = (1.2 + rand() * 2.2) * s;
    ctx.beginPath();
    ctx.moveTo(px - r * 0.7, py + r);
    ctx.quadraticCurveTo(px, py - r * 1.6, px + r * 0.7, py + r);
    ctx.closePath();
    ctx.fillStyle = shade(color, 0.2 + rand() * 0.2);
    ctx.fill();
  }
  const mouthX = x + 30 * s;
  const mouthY = y - 5 * s;
  for (let i = 0; i < 6; i++) {
    const a = -0.8 + (i / 5) * 1.6 + Math.sin(t * 0.9 + i + seed) * 0.1;
    ctx.beginPath();
    ctx.moveTo(mouthX, mouthY);
    ctx.quadraticCurveTo(
      mouthX + Math.cos(a) * 5 * s,
      mouthY + Math.sin(a) * 4 * s,
      mouthX + Math.cos(a + 0.2) * 8 * s,
      mouthY + Math.sin(a + 0.2) * 7 * s
    );
    ctx.strokeStyle = "rgba(250, 236, 200, 0.5)";
    ctx.lineWidth = Math.max(0.5, 0.9 * s);
    ctx.lineCap = "round";
    ctx.stroke();
  }
}
