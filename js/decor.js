// Scenery you can drop into the tank.
// Each kind reuses the reef's own painters (rocks, corals, kelp) or draws a
// small sand-dweller, so anything you add sits in the same light as the rest.
// Positions are stored as a fraction of the window width plus an offset from
// the sand line, so decorations stay put when the window is resized.

import { PACK_SALT_DECOR } from "./packs/pack-salt.js";
import { PACK_FRESH_DECOR } from "./packs/pack-fresh.js";

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// A big tank needs room to be built in. The old ceiling of 24 filled the sand
// and left the back of the tank bare.
export const MAX_DECOR = 56;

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
const PACK_DECOR = { salt: PACK_SALT_DECOR, fresh: PACK_FRESH_DECOR };
for (const list of Object.values(PACK_DECOR)) {
  for (const piece of list) DECOR[piece.key] = { ...piece };
}

export const DECOR_ORDER = Object.keys(DECOR);

// Which scenery belongs in which water. A freshwater tank gets wood, eelgrass
// and limestone; the marine pieces stay on the reef.
export const DECOR_FOR = {
  salt: [...Object.keys(DECOR).filter((k) => !PACK_FRESH_DECOR.some((d) => d.key === k))],
  fresh: ["rock", "branch", "kelp", "tubes", "shell", ...PACK_FRESH_DECOR.map((d) => d.key)],
};

export const decorKindsFor = (eco) => DECOR_FOR[eco] || DECOR_ORDER;

const FRESH_LABELS = {
  rock: "Limestone rock",
  branch: "Driftwood",
  kelp: "Eelgrass",
  tubes: "Reed stems",
  shell: "Snail shell",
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
