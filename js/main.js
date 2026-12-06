import { Fish } from "./fish.js";
import { Reef } from "./reef.js";

const TAU = Math.PI * 2;
const canvas = document.getElementById("tank");
const ctx = canvas.getContext("2d", { alpha: false });
const hint = document.getElementById("hint");

const TAP_MS = 220; // a press released sooner than this counts as a tap (feed)
const TAP_SLOP = 10; // ...if it also stayed within this many pixels
const MAX_PELLETS = 90; // ceiling so repeated tapping cannot flood the tank
const SCARE_RADIUS = 158;

const reef = new Reef();
const state = {
  w: 0,
  h: 0,
  dpr: 0,
  t: 0,
  interacted: false,
  fish: [],
  pellets: [],
  crumbs: [],
  rings: [],
  pointers: new Map(),
  scare: [],
};

function markInteracted() {
  if (state.interacted) return;
  state.interacted = true;
  hint.classList.add("is-hidden");
}

const sizeScaleFor = (w) => Math.max(0.6, Math.min(1, w / 900));

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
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

  reef.layout(w, h);

  const sizeScale = sizeScaleFor(w);
  for (const f of state.fish) {
    f.x = (f.x / oldW) * w;
    f.y = (f.y / oldH) * h;
    f.length = f.baseLength * sizeScale;
  }
}

function populate() {
  const { w, h } = state;
  const home = reef.anemone;
  // Keep fish proportionate to the tank on narrow screens, where a full-size
  // clownfish would dominate the frame.
  const sizeScale = sizeScaleFor(w);

  state.fish.push(new Fish("clown", home.x - home.sx * 1.9, home.y - home.sx * 1.5, 0.95, sizeScale));
  state.fish.push(new Fish("clown", home.x + home.sx * 1.9, home.y - home.sx * 1.0, 0.9, sizeScale));

  const count = w < 640 ? 9 : 14;
  const cx = w * 0.55;
  const cy = h * 0.34;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU * 1.9;
    const r = 60 + Math.random() * 210;
    state.fish.push(
      new Fish(
        "chromis",
        Math.min(w - 80, Math.max(80, cx + Math.cos(a) * r)),
        Math.max(70, cy + Math.sin(a) * r * 0.7),
        0.35 + Math.random() * 0.65,
        sizeScale
      )
    );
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
    pellets: state.pellets,
    scare: state.scare,
    home: reef.anemone,
    school: {
      x: state.w * (0.52 + Math.sin(t * 0.07) * 0.22 + Math.sin(t * 0.031 + 2) * 0.07),
      y: state.h * (0.36 + Math.sin(t * 0.052 + 1.4) * 0.13),
    },
    onEat: crumbBurst,
  };

  for (const f of state.fish) f.update(dt, world);

  updatePellets(dt);
  updateCrumbs(dt);

  for (let i = state.rings.length - 1; i >= 0; i--) {
    state.rings[i].age += dt;
    if (state.rings[i].age > 0.55) state.rings.splice(i, 1);
  }

  reef.update(dt);
}

function drawPellets() {
  for (const p of state.pellets) {
    const fade = p.age > 18 ? Math.max(0, 1 - (p.age - 18) / 6) : 1;
    const alpha = (p.resting ? 0.6 : 1) * fade;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, TAU);
    ctx.fillStyle = `rgba(255, 186, 112, ${0.16 * alpha})`;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.1, 0, TAU);
    ctx.fillStyle = `rgba(247, 191, 121, ${alpha})`;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(p.x - 0.8, p.y - 0.9, 1.2, 0, TAU);
    ctx.fillStyle = `rgba(255, 244, 222, ${0.8 * alpha})`;
    ctx.fill();
  }
}

function drawCrumbs() {
  for (const c of state.crumbs) {
    const a = 1 - c.life / c.max;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 1.6 * a + 0.4, 0, TAU);
    ctx.fillStyle = `rgba(250, 210, 160, ${0.7 * a})`;
    ctx.fill();
  }
}

function drawRings() {
  for (const r of state.rings) {
    const k = r.age / 0.55;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 8 + k * 92, 0, TAU);
    ctx.strokeStyle = `rgba(255, 214, 168, ${0.4 * (1 - k)})`;
    ctx.lineWidth = 2.4 * (1 - k) + 0.4;
    ctx.stroke();
  }
}

function drawScare() {
  for (const s of state.scare) {
    const R = SCARE_RADIUS;
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, R);
    g.addColorStop(0, "rgba(176, 238, 255, 0.11)");
    g.addColorStop(0.65, "rgba(176, 238, 255, 0.045)");
    g.addColorStop(1, "rgba(176, 238, 255, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.x, s.y, R, 0, TAU);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(s.x, s.y, R * 0.72, 0, TAU);
    ctx.strokeStyle = "rgba(196, 244, 255, 0.1)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

function render() {
  reef.drawBackground(ctx, state.t);

  drawPellets();

  state.fish.sort((a, b) => a.z - b.z);
  for (const f of state.fish) f.draw(ctx);

  drawCrumbs();
  drawScare();
  drawRings();

  reef.drawFront(ctx, state.t);
}

let last = 0;
function frame(now) {
  if (!last) last = now;
  const dt = Math.min(0.034, Math.max(0.001, (now - last) / 1000));
  last = now;
  update(dt, now);
  render();
  requestAnimationFrame(frame);
}

function localPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

canvas.addEventListener("pointerdown", (e) => {
  const p = localPoint(e);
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
  const p = state.pointers.get(e.pointerId);
  if (!p) return;
  const pt = localPoint(e);
  p.x = pt.x;
  p.y = pt.y;
});

// Releases are handled on window: if the finger lifts outside the canvas (or
// capture was refused), the press still ends instead of pinning a scare field
// in the tank for the rest of the session.
function releasePointer(e, canFeed) {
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
window.addEventListener("blur", () => state.pointers.clear());

document.addEventListener("visibilitychange", () => {
  if (document.hidden) state.pointers.clear();
});

// Resizing rebuilds the cached background and light layers, so coalesce bursts
// (mobile URL-bar scrolling fires resize continuously) into one rAF.
let resizeQueued = false;
window.addEventListener("resize", () => {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    resize();
  });
});

resize();
populate();
requestAnimationFrame(frame);
