// A lifelike fish: a body with real volume, overlapping scales, a lateral
// line, a fin set with rays and translucent edges, an operculum, and a head
// with a proper eye and jaw. Steering, schooling and eating are inherited from
// the synced core (js/core/fish.js); this file only adds looks and reads the
// species style from js/species.js.
import { Fish } from "./fish.js";
import { SPECIES } from "./species.js";
import { isPredator } from "./predator.js";
import { traitsFor } from "./personality.js";

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const cc = (ctx, x, y, r, fill) => {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.2, r), 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
};

// `aspect` in a species is the body's depth relative to its length. It is used
// here as a half-depth, so a butterflyfish is a deep disc and a chromis is a
// slim dart, which is how they actually look.
const DEPTH = 0.48;

// ---- light ---------------------------------------------------------------
// One lamp above one tank, and the water between it and the glass. Every tone
// any part of a fish takes comes from here: a fin, a gill plate and an eye
// differ in how much of a pass they take, never in what colour it is. Six
// near-identical dark blues used to be scattered through this file, which is
// how a fin's shadow ends up a different blue from the body's.
const LIGHT = {
  lamp: [255, 252, 240], // the surface strip above the tank: the key
  shade: [6, 22, 32], // where a body turns away from it
  cool: [8, 26, 34], // the same shade seen through a little water
  back: [214, 250, 255], // backlight off the surface, along a dorsal edge
  bounce: [206, 244, 244], // light thrown back off the sand, on the belly
  sand: [255, 210, 176], // ... and its warm end
  flesh: [255, 178, 138], // light that passes through a thin flank
  white: [255, 255, 255],
};
const lit = (tone, a) => `rgba(${LIGHT[tone][0]}, ${LIGHT[tone][1]}, ${LIGHT[tone][2]}, ${a})`;

// A straight pass across a band of a fish: nearly every shading in this file is
// one of these, from the terminator to the water haze on a far fish, so the
// builder lives here instead of in each of them.
const grad = (ctx, x0, y0, x1, y1, stops) => {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [at, tone, a] of stops) g.addColorStop(at, lit(tone, a));
  return g;
};
const vgrad = (ctx, y0, y1, stops) => grad(ctx, 0, y0, 0, y1, stops);

// A radial pass: light falling off from a centre. The two circles can sit apart
// — the body's form shading is centred on the lit shoulder but reaches out to
// the whole body — so both centres are given.
const radial = (ctx, x0, y0, r0, x1, y1, r1, stops) => {
  const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
  for (const [at, tone, a] of stops) g.addColorStop(at, lit(tone, a));
  return g;
};

// A soft round patch that fades to nothing at its rim: cheek light, a socket
// shadow, the shadow a fin casts, the pigment mottling of skin.
const glow = (ctx, x, y, r0, r, stops) => radial(ctx, x, y, r0, x, y, r, stops);

// The two vertical markings in the tank, as numbers: a clown's pale band and a
// heniochus' dark bar. Everything else about them is shared code.
const STRIPE = {
  bands: {
    reach: 1.28,
    wrap: 0.3,
    lean: 0.05,
    shells: [
      [1, 0.5],
      [0.94, 0.8],
      [0.86, 1],
    ],
  },
  bars: {
    reach: 1.28,
    wrap: 0.22,
    lean: 0.05,
    shells: [
      [1, 0.55],
      [0.86, 1],
    ],
  },
};

// How a species moves, not just what it looks like. These are deliberately
// broad: a tang rows with its pectorals and keeps its body stiff, a wrasse
// drives with its tail, a clownfish hovers and flicks, a lionfish hangs in the
// water and fans. The renderer already knows the shape; this tells the same
// fins and tail how hard to work.
const MOTION = {
  hover: { tail: 0.45, flex: 0.55, finRate: 1.65, finAmp: 1.8, gill: 1.2 },
  cruise: { tail: 1, flex: 1, finRate: 1, finAmp: 1, gill: 1 },
  dart: { tail: 1.15, flex: 1.25, finRate: 0.85, finAmp: 0.9, gill: 1.15 },
  glide: { tail: 0.5, flex: 0.5, finRate: 1.15, finAmp: 1.55, gill: 0.9 },
  ambush: { tail: 0.3, flex: 0.25, finRate: 0.65, finAmp: 1.5, gill: 0.75 },
};

// Species that hold station rather than cruise. The rest fall out of their
// shape and behaviour: deep-bodied solo fish are gliders, school fish are
// tail-driven darters, and ray-finned or beaked hunters are ambushers.
const HOVER_KEYS = new Set([
  "cardinal",
  "pajama",
  "flamecardinal",
  "orangelined",
  "gramma",
  "royalgramma",
  "goby",
  "firefish",
  "mandarin",
  "orchid",
  "blenny",
]);

const END_YAW = 0.55;

// How wide the body is across, relative to its depth. This is the same girth
// the end-on face uses, so the two views cannot disagree about how broad a
// species is.
function girthOf(look) {
  return look.boxy ? 0.94 : clamp((look.aspect || 0.35) * 1.05, 0.34, 0.56);
}

// The point where a turning profile is already as wide as its face. A narrow
// blade (gar) can turn almost square before that happens; a boxfish is broad
// much earlier. A single threshold made the face teleport out of a thin edge
// for the broad fish and shrink for the narrow ones.
function endSwitchFor(look) {
  // A lionfish's spread pectoral rays make a wide face before the body itself
  // is square; a bannerfish's tall fins do the same. Those two groups switch
  // earlier. The rest meet their face at about nine tenths of the pass, when
  // the projected body is as wide as the face (plus its modest pectorals).
  if (look.rayFin) return 0.66;
  if (look.banner || (look.aspect || 0) >= 0.58) return 0.72;
  return 0.88;
}

function resolveMotion(key, species) {
  const look = species.look || {};
  if (HOVER_KEYS.has(key) || species.behavior === "clown") return "hover";
  if (look.rayFin || look.beak || (look.longDorsal && look.longAnal)) return "ambush";
  if (look.boxy || look.horns || look.banner || (look.aspect || 0) >= 0.46) return "glide";
  if (species.behavior === "school" || (species.tailRate || 0) >= 9.5 || look.tail === "crescent") return "dart";
  return "cruise";
}

export class RealFish extends Fish {
  constructor(key, x, y, z = 0.7, scale = 1, cfg = { speed: 1 }) {
    const species = SPECIES[key] || SPECIES.chromis;
    // The core only knows "clown" and "chromis"; anything else is a neutral
    // wanderer, so solo species are passed as chromis and then relabelled.
    const coreKind =
      species.behavior === "clown" || species.behavior === "territory"
        ? species.behavior
        : "chromis";
    // The species' own character goes to the core, which uses it for pace,
    // turn rate, station in the water, how shy it is and how hard it feeds.
    super(coreKind, x, y, z, scale, species.traits || traitsFor(key, species));

    this.species = key;
    this.look = species.look;
    // Optional silhouette numbers a species may carry. Every default below
    // reproduces the old body exactly, so a fish without a `shape` is painted
    // as it always was.
    const shape = species.shape || {};
    const num = (v, lo, hi, fallback) => (Number.isFinite(v) ? clamp(v, lo, hi) : fallback);
    this.shape = {
      bodyCurve: num(shape.bodyCurve, 0, 1, 0.5), // 0.5 is today's back
      eye: num(shape.eye, 0.7, 1.4, 1), // 1 is today's eye
      peduncle: num(shape.peduncle, 0.5, 1.2, 1), // 1 is today's wrist
      jaw: num(shape.jaw, -1, 1, 0), // -1 down, 0 level, 1 up
      // A form is a whole silhouette, not a nudge: an eel, a pipefish, a
      // seahorse and a boxfish are not the shared body with different numbers.
      form: shape.form || null,
      // Where the eye sits, as a fraction of body depth below the mid-line.
      // 0 is the shared fish's eye; a seahorse carries its own much higher, in
      // the head rather than out on the throat, and a long upright form needs
      // to move the eye back along the body as well.
      eyeY: num(shape.eyeY, -0.4, 1.3, 0), // × body length, added to the depth
      eyeX: num(shape.eyeX, -0.6, 0.6, 0), // × body length, along the body
      mouthY: num(shape.mouthY, -0.8, 0.3, 0), // × body length, at the snout
    };
    this.kind = species.behavior === "solo" ? "solo" : coreKind;
    // The shoal this fish belongs to. main.js keeps a drifting anchor per
    // shoaling species, so two shoals no longer share one point of the tank.
    this.shoal = key;

    const style = MOTION[resolveMotion(key, species)] || MOTION.cruise;
    this.tailAmp = style.tail;
    this.bodyFlex = style.flex;
    this.finRate = style.finRate;
    this.finAmp = style.finAmp;
    this.gillRate = style.gill;
    // Use the species' own tail beat instead of the three generic core rates.
    this.sp.tail = species.tailRate || this.sp.tail;

    this.baseLength = species.length * (0.88 + Math.random() * 0.22);
    this.length = this.baseLength * scale;
    this.baseCruise = species.cruise;
    this.baseAgility = species.agility;
    this.setSpeed(cfg.speed);

    this.bank = 0;
    this.turn = 0;
    // Out-of-plane heading: +1 is a run at the glass, -1 a run back over the
    // reef. A tank is a box, not a window, and a fish that only ever crossed
    // the glass left to right could never show its face or its tail.
    this.endOn = 0;
    this.endView = null;
    this.endSwitch = endSwitchFor(species.look || {});
    // A fish on a depth pass is rarely square to the glass: it keeps a little
    // sideways way on, so one flank comes round and the snout points a few
    // degrees left or right. `endYaw` is that angle, signed towards the snout.
    this.endYaw = 0;
    this.zTarget = z;
    this.zTimer = 4 + Math.random() * 7;
    // A short vertical run now and then, so a fish really does swim up and
    // down rather than only drifting a few degrees off level.
    this.climbIn = 12 + Math.random() * 16;
    this.climbLeft = 0;
    this.climbDir = -1;
    this._beak = !!species.look.beak;
    this.lastAngle = this.angle;
    // Live measures the animation runs on: how hard the fish is swimming, how
    // fast its gill cover is pumping, and how close the last pellet came. They
    // are read by the painters so a tail beats harder at speed, a cheek works
    // without the fish moving, and the mouth opens for food.
    this.swim = 0.4;
    this.gill = Math.random() * TAU;
    this.finPhase = Math.random() * TAU;
    this.feedPulse = 0;
    // Piscivores only. `hunting` is read by the frame painter, `huntCooldown`
    // keeps one fish from clearing the whole bait school in a few seconds.
    this.predator = isPredator(key);
    this.hunting = false;
    this.huntTarget = null;
    this.huntCooldown = 0;
    // 1 on screen; raised while painting a high-resolution still so the scale
    // work gets denser instead of merely bigger.
    this.detail = 1;
    // Set by the frame painter from the tank it belongs to: the colour a thin
    // fin edge lets through, and the colour distance washes a fish toward.
    this.waterEdge = "rgba(20, 104, 126, 0.45)";
    this.haze = "18, 94, 116";
  }

  setSpeed(factor = 1) {
    this.sp.cruise = this.baseCruise * factor;
    this.sp.agility = this.baseAgility * (0.7 + factor * 0.3);
  }

  update(dt, world) {
    super.update(dt, world);
    this.hunt(dt, world);

    let turn = this.angle - this.lastAngle;
    while (turn > Math.PI) turn -= TAU;
    while (turn < -Math.PI) turn += TAU;
    this.lastAngle = this.angle;

    const rate = clamp(turn / Math.max(dt, 0.001), -6, 6);
    this.turn += (rate - this.turn) * Math.min(1, dt * 6);
    this.bank = clamp(this.turn * 0.045, -0.3, 0.3);

    const vmag = Math.hypot(this.vx, this.vy);
    this.swim = clamp(vmag / Math.max(1, this.sp.cruise), 0, 1.8);
    this.tickAnim(dt);

    // Food close enough to smell: the jaw works and the fish leans in. The
    // core already eats inside half a body length; this starts the mouth first.
    let nearFood = 0;
    for (const p of world.pellets || []) {
      if (p.eaten) continue;
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      const reach = this.length * 1.15;
      if (d < reach) nearFood = Math.max(nearFood, 1 - d / reach);
    }
    // A hunting fish opens its jaw before the bite, not after it. The visible
    // gape is the same jaw the feeder uses, so the two actions stay coherent.
    if (this.predator) {
      for (const p of world.prey || []) {
        if (p.eaten) continue;
        const d = Math.hypot(p.x - this.x, p.y - this.y);
        const reach = this.length * 1.6;
        if (d < reach) nearFood = Math.max(nearFood, 1 - d / reach);
      }
    }
    this.feedPulse += (nearFood - this.feedPulse) * Math.min(1, dt * (nearFood > 0.05 ? 8 : 2));

    // Depth passes. Every few seconds a fish picks a new distance from the
    // glass: sometimes right up against it, sometimes back over the reef.
    // Moving in depth is what makes the body point at the camera, and that is
    // the only time the front and rear views are the truthful ones.
    this.zTimer -= dt;
    if (this.zTimer <= 0) {
      this.zTimer = 4 + Math.random() * 8;
      const r = Math.random();
      this.zTarget = r < 0.24 ? 0.955 : r < 0.44 ? 0.46 : 0.62 + Math.random() * 0.26;
    }
    this.z += (this.zTarget - this.z) * Math.min(1, dt * 1.15);

    // How much of the body axis points at the glass, signed. It is the distance
    // still to run, not the speed: the fish turns towards the new depth as it
    // starts the pass and comes back to the profile as it arrives.
    const want = clamp((this.zTarget - this.z) * 7, -1, 1);
    this.endOn += (want - this.endOn) * Math.min(1, dt * 5);
    // Only change silhouette once the fish is almost square to the glass. At
    // 0.5 the side view still has two thirds of its length, and swapping it for
    // a front face there reads as a teleport, not a turn.
    // Begin the face before the width-matched switch, so the painter has time
    // to cross-fade the last profile frames into the first face frames instead
    // of cutting a new set of eyes and gill plates on in one frame.
    if (this.endOn > this.endSwitch - 0.04) this.endView = "front";
    else if (this.endOn < -(this.endSwitch - 0.04)) this.endView = "back";
    else if (Math.abs(this.endOn) < this.endSwitch - 0.08) this.endView = null;

    // The angle off the glass during a pass. A fish moving right while coming
    // at the camera shows its left flank; one that has just swung round keeps
    // the yaw of the turn for a moment. The state decays whenever the fish is
    // not in an end-on view, so the profile is never skewed by it.
    const lateral = vmag > 1 ? this.vx / vmag : 0;
    const yawWant = clamp(lateral * 0.5 + this.turn * 0.055, -END_YAW, END_YAW);
    const yawTarget = this.endView ? yawWant : 0;
    this.endYaw += (yawTarget - this.endYaw) * Math.min(1, dt * 3.4);

    // Vertical runs. The core steers mostly across the tank, so without this a
    // fish only ever tilts; a short climb or dive gives the up and down views
    // the same reality the depth passes give the front and back ones.
    this.climbIn -= dt;
    if (this.climbIn <= 0) {
      this.climbIn = 12 + Math.random() * 18;
      this.climbLeft = 0.55 + Math.random() * 0.6;
      this.climbDir = Math.random() < 0.5 ? -1 : 1;
      if (this.y < 70 + this.length * 0.5) this.climbDir = 1;
      else if (this.y > world.sandTop - 60 - this.length * 0.5) this.climbDir = -1;
    }
    if (this.climbLeft > 0 && !this.hunting) {
      this.climbLeft -= dt;
      const up = this.sp.cruise * 0.92;
      this.vy += (this.climbDir * up - this.vy) * Math.min(1, dt * 5);
      this.vx += (0 - this.vx) * Math.min(1, dt * 3);
    }

    // The odd forms reach further from their centre than the shared body, so
    // the core's edge margin (three tenths of a length) can let a snout, a
    // curled tail or an upright head be cut off by the glass. These clearances
    // are measured from the drawn silhouette, in body lengths.
    const form = this.shape.form;
    if (form) {
      const L = this.length;
      // The margin is measured in body lengths, then multiplied by the largest
      // draw scale (z=1: 0.72 + 0.52). The old margins were body-space only, so
      // the 1.24x draw pushed a snout, coronet or tail through the glass.
      const ZOOM = 1.24;
      let mx = 0.35 * L;
      let top = 0.35 * L;
      let bottom = 0.35 * L;
      if (form === "seahorse") {
        mx = 0.78 * L;
        top = 0.78 * L;
        bottom = 0.68 * L;
      } else if (form === "pipefish") {
        mx = 0.66 * L;
        top = 0.66 * L;
        bottom = 0.66 * L;
      } else if (form === "eel") {
        mx = 0.58 * L;
        top = 0.58 * L;
        bottom = 0.58 * L;
      } else if (form === "boxfish") {
        mx = 0.56 * L;
        top = 0.56 * L;
        bottom = 0.56 * L;
      }
      mx *= ZOOM;
      top *= ZOOM;
      bottom *= ZOOM;
      this.x = clamp(this.x, mx, Math.max(mx, world.w - mx));
      this.y = clamp(this.y, top, Math.max(top, world.sandTop - bottom));

      // A garden eel lives in a burrow: it keeps its lower body near the sand
      // and sways upright, instead of crossing the tank like a worm.
      if (form === "eel") {
        const base = world.sandTop - L * 0.6;
        this.y += (base - this.y) * Math.min(1, dt * 0.8);
        this.vy *= 0.45;
        this.climbLeft = 0;
      }
    }
  }

  // The angle the profile is painted at. Most fish turn their whole body to
  // their heading. A seahorse hangs upright and a garden eel stands in its
  // burrow, so their heading only leans them a little; rolling them over with
  // the heading is what made an upright fish swim on its side.
  profileAngle() {
    const form = this.shape.form;
    if (form === "seahorse") return clamp(Math.sin(this.angle) * 0.32, -0.32, 0.32);
    if (form === "eel") return -Math.PI / 2 + clamp(Math.sin(this.angle) * 0.18, -0.18, 0.18);
    return this.angle;
  }

  // A piscivore closes on the nearest baitfish with a burst, aims its snout at
  // it and bites when the mouths meet. Prey are separate from stock, so this
  // can never turn the keeper's chosen fish into dinner. The core has already
  // moved the fish this frame; the new velocity applies from the next frame,
  // which is also what gives the lunge its short wind-up.
  hunt(dt, world) {
    this.huntCooldown = Math.max(0, this.huntCooldown - dt);
    this.hunting = false;
    this.huntTarget = null;
    if (!this.predator || this.huntCooldown > 0 || this.panic > 0.5) return;

    const prey = world.prey || [];
    let target = null;
    let best = Infinity;
    const range = 140 + this.length * 4.5;
    for (const p of prey) {
      if (p.eaten) continue;
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      if (d < range && d < best) {
        best = d;
        target = p;
      }
    }
    if (!target) return;

    this.hunting = true;
    this.huntTarget = target;
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const d = Math.hypot(dx, dy) || 0.001;
    // Ambush hunters (lionfish, gars) have a much faster strike than their
    // cruise. Cruisers such as bass get a smaller burst. This is the same
    // profile that already drives their fins and body flex.
    const burst = this.sp.cruise * (this.tailAmp <= 0.45 ? 5.2 : 3.2);
    const k = Math.min(1, dt * 5);
    this.vx += ((dx / d) * burst - this.vx) * k;
    this.vy += ((dy / d) * burst - this.vy) * k;

    const want = Math.atan2(dy, dx);
    let diff = want - this.angle;
    while (diff > Math.PI) diff -= TAU;
    while (diff < -Math.PI) diff += TAU;
    this.angle += diff * Math.min(1, dt * 9);

    // The core has already moved at cruise and will clamp the velocity at the
    // start of the next frame. A strike must advance this frame, or the burst
    // is cancelled before it can move the fish.
    const bite = this.length * 0.48 + target.length * 0.55;
    const step = Math.min(d, burst * dt);
    this.x = clamp(this.x + (dx / d) * step, this.length * 0.3, Math.max(this.length * 0.3, world.w - this.length * 0.3));
    this.y = clamp(
      this.y + (dy / d) * step,
      this.length * 0.22,
      Math.max(this.length * 0.22, world.sandTop - this.length * 0.18)
    );

    const after = Math.hypot(target.x - this.x, target.y - this.y);
    if (after < bite) {
      target.eaten = true;
      this.huntCooldown = 14 + Math.random() * 8;
      this.feedPulse = 1;
      this.hunting = false;
      if (world.onPreyEaten) world.onPreyEaten(target);
    }
  }

  // Separate clocks for the gill cover and the pectorals. A cycle test can
  // advance these without moving the fish, and steering never has to know how
  // fast a species breathes or rows.
  tickAnim(dt) {
    this.gill += dt * (1.05 + this.swim * 1.5) * this.gillRate;
    this.finPhase += dt * (5.2 + (1 - Math.min(1, this.swim)) * 4.6) * this.finRate;
  }

  // Drawn under every fish, in screen space, so schools get a loose shadow
  // pattern on the sand instead of each fish carrying its own blob around.
  drawShadow(ctx, sandTop) {
    const drop = Math.max(0, sandTop - this.y);
    const near = 1 - Math.min(1, drop / (sandTop * 0.85));
    const alpha = (0.05 + near * 0.16) * (0.45 + this.z * 0.55);
    if (alpha < 0.012) return;
    // A fish pointing at the glass blocks a rounder patch of sand than one
    // crossing it, so the shadow follows the body it belongs to.
    const end = Math.abs(this.endOn || 0);
    const rx = this.length * (0.28 + near * 0.34) * (1 - end * 0.3);
    const ry = rx * 0.26 * (1 + end * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#02141c";
    ctx.beginPath();
    ctx.ellipse(this.x + this.length * 0.1, sandTop + 9, rx, ry, 0, 0, TAU);
    ctx.fill();
    // A tighter, darker core inside the soft pool: the fish is close enough to
    // the floor for the light to be blocked sharply right under it.
    ctx.globalAlpha = alpha * 0.7;
    ctx.beginPath();
    ctx.ellipse(
      this.x + this.length * 0.06,
      sandTop + 8,
      rx * 0.5,
      rx * 0.15,
      0,
      0,
      TAU
    );
    ctx.fill();
    ctx.restore();
  }

  // ---- silhouette ---------------------------------------------------------
  // The fish faces +x. The snout is a fraction of the head, so a long-nosed
  // butterflyfish gets a beak rather than a spike on the front of its face.
  snoutOf(S, L) {
    return (S.snout || 0) * L * 0.16;
  }

  bodyPath(ctx, L, H, bend, snout = 0, boxy = false) {
    const tip = L * 0.5 + snout;
    ctx.beginPath();
    if (boxy) {
      // A boxfish is a rounded box behind a small pointed mouth: flat back,
      // flat belly, square shoulders, tiny wrist. Same call, new silhouette.
      ctx.moveTo(tip, H * 0.02);
      ctx.quadraticCurveTo(L * 0.44, -H * 0.52, L * 0.29, -H * 0.85);
      ctx.quadraticCurveTo(L * 0.11, -H * 1.04, -L * 0.13, -H * 0.98);
      ctx.quadraticCurveTo(-L * 0.28, -H * 0.9, -L * 0.315 + bend, -H * 0.58);
      ctx.lineTo(-L * 0.345 + bend, -H * 0.17);
      ctx.lineTo(-L * 0.345 + bend, H * 0.17);
      ctx.lineTo(-L * 0.315 + bend, H * 0.56);
      ctx.quadraticCurveTo(-L * 0.25, H * 0.94, -L * 0.04, H * 0.97);
      ctx.quadraticCurveTo(L * 0.22, H * 0.94, L * 0.36, H * 0.6);
      ctx.quadraticCurveTo(L * 0.46, H * 0.28, tip, H * 0.03);
      ctx.closePath();
      return;
    }
    if (this.shape.form === "seahorse") {
      // A seahorse is upright, not horizontal: the body stands on its curled
      // tail, the head is at the top, and the snout points forward and up. It
      // is drawn in body lengths rather than in half-depths, because the whole
      // point of the form is that it is taller than it is long.
      // KY squashes the vertical axis: an upright seahorse is tall, but at
      // tank size a 1.7-length tall profile dwarfs every fish beside it. At
      // 0.6 the body is about 1.1 lengths tall and reads correctly.
      const KY = 0.6;
      const y = (v) => v * KY * L;
      ctx.moveTo(L * 0.5, y(-0.56)); // snout tip, upper lip
      ctx.lineTo(L * 0.4, y(-0.68)); // snout base
      ctx.lineTo(L * 0.34, y(-0.84)); // forehead
      ctx.lineTo(L * 0.3, y(-0.97)); // coronet, point one
      ctx.lineTo(L * 0.255, y(-0.84));
      ctx.lineTo(L * 0.22, y(-0.99)); // coronet, point two
      ctx.lineTo(L * 0.165, y(-0.8)); // back of the skull
      ctx.quadraticCurveTo(L * 0.04, y(-0.62), L * 0.02, y(-0.42));
      // the neck: the one place a seahorse is genuinely thin
      ctx.quadraticCurveTo(-L * 0.01, y(-0.24), -L * 0.07, y(-0.1));
      // the chest and belly, down to the tail root
      ctx.bezierCurveTo(-L * 0.23, y(0.08), -L * 0.27, y(0.32), -L * 0.17, y(0.46));
      ctx.bezierCurveTo(-L * 0.07, y(0.57), L * 0.08, y(0.6), L * 0.16, y(0.7));
      // the prehensile tail: down, round, and forward into a curl
      ctx.bezierCurveTo(L * 0.27, y(0.84), L * 0.43, y(0.78), L * 0.41, y(0.62));
      ctx.bezierCurveTo(L * 0.39, y(0.5), L * 0.26, y(0.48), L * 0.21, y(0.57));
      ctx.bezierCurveTo(L * 0.17, y(0.64), L * 0.22, y(0.7), L * 0.27, y(0.65));
      // back up the inside of the curl and along the belly
      ctx.bezierCurveTo(L * 0.18, y(0.62), L * 0.13, y(0.52), L * 0.08, y(0.44));
      ctx.bezierCurveTo(-L * 0.01, y(0.3), -L * 0.05, y(0.16), L * 0.01, y(0.0));
      // the throat, then the underside of the snout
      ctx.bezierCurveTo(L * 0.04, y(-0.14), L * 0.12, y(-0.3), L * 0.16, y(-0.4));
      ctx.quadraticCurveTo(L * 0.32, y(-0.48), L * 0.38, y(-0.44));
      ctx.lineTo(L * 0.5, y(-0.48));
      ctx.closePath();
      return;
    }
    if (this.shape.form === "pipefish" || this.shape.form === "eel") {
      // A pipefish and a garden eel are the same idea: a long tube that tapers
      // to nothing. The pipefish ends in a tiny paddle tail, the eel in a
      // point, and both carry the eye right up at the snout.
      const paddle = this.shape.form === "pipefish";
      // A garden eel has a short, blunt head, not a needle. The path runs from
      // the upper lip around the rounded snout and back along the body, so the
      // eye and mouth have a head to sit in instead of a blade tip.
      if (!paddle) {
        ctx.moveTo(tip - L * 0.02, -H * 0.22);
        ctx.quadraticCurveTo(tip - L * 0.005, -H * 0.1, tip, 0);
        ctx.quadraticCurveTo(tip - L * 0.005, H * 0.1, tip - L * 0.02, H * 0.22);
        ctx.quadraticCurveTo(L * 0.48, H * 0.5, L * 0.45, H * 0.7);
        ctx.quadraticCurveTo(L * 0.42, H * 0.93, L * 0.34, H * 0.93);
        ctx.quadraticCurveTo(L * 0.26, H * 0.93, L * 0.2, H * 0.78);
        ctx.bezierCurveTo(L * 0.04, H * 0.72, -L * 0.14, H * 0.66, -L * 0.28 + bend * 0.3, H * 0.56);
        ctx.bezierCurveTo(-L * 0.37 + bend * 0.6, H * 0.48, -L * 0.45 + bend, H * 0.26, -L * 0.5 + bend, 0);
        ctx.bezierCurveTo(-L * 0.45 + bend, -H * 0.26, -L * 0.37 + bend * 0.6, -H * 0.48, -L * 0.28 + bend * 0.3, -H * 0.56);
        ctx.bezierCurveTo(-L * 0.14, -H * 0.66, L * 0.04, -H * 0.72, L * 0.2, -H * 0.78);
        ctx.quadraticCurveTo(L * 0.26, -H * 0.93, L * 0.34, -H * 0.93);
        ctx.quadraticCurveTo(L * 0.42, -H * 0.93, L * 0.45, -H * 0.7);
        ctx.quadraticCurveTo(L * 0.48, -H * 0.45, tip - L * 0.02, -H * 0.22);
        ctx.closePath();
        return;
      }
      ctx.moveTo(tip, 0);
      ctx.quadraticCurveTo(L * 0.48, -H * 0.45, L * 0.45, -H * 0.7);
      ctx.quadraticCurveTo(L * 0.42, -H * 0.93, L * 0.34, -H * 0.93);
      ctx.quadraticCurveTo(L * 0.26, -H * 0.93, L * 0.2, -H * 0.78);
      ctx.bezierCurveTo(L * 0.04, -H * 0.72, -L * 0.14, -H * 0.66, -L * 0.28 + bend * 0.3, -H * 0.56);
      // the small rounded tail a pipefish actually has; the eel's tail is the
      // pointed end of the path above
      ctx.bezierCurveTo(-L * 0.37 + bend * 0.5, -H * 0.5, -L * 0.45 + bend, -H * 0.62, -L * 0.51 + bend, -H * 0.42);
      ctx.quadraticCurveTo(-L * 0.58 + bend, 0, -L * 0.51 + bend, H * 0.42);
      ctx.bezierCurveTo(-L * 0.45 + bend, H * 0.62, -L * 0.37 + bend * 0.5, H * 0.5, -L * 0.28 + bend * 0.3, H * 0.56);
      ctx.bezierCurveTo(-L * 0.14, H * 0.66, L * 0.04, H * 0.72, L * 0.2, H * 0.78);
      ctx.quadraticCurveTo(L * 0.26, H * 0.93, L * 0.34, H * 0.93);
      ctx.quadraticCurveTo(L * 0.42, H * 0.93, L * 0.45, H * 0.7);
      ctx.quadraticCurveTo(L * 0.48, H * 0.45, tip, 0);
      ctx.closePath();
      return;
    }
    if (this.shape.form === "boxfish") {
      // A boxfish is a cube with a face: a flat back, a flat belly, a square
      // flank and a short peduncle, with a small snout on the front corner.
      ctx.moveTo(tip, H * 0.02);
      ctx.quadraticCurveTo(L * 0.43, -H * 0.3, L * 0.33, -H * 0.6);
      ctx.quadraticCurveTo(L * 0.27, -H * 0.98, L * 0.1, -H * 1.02);
      ctx.lineTo(-L * 0.16, -H * 1.0);
      ctx.quadraticCurveTo(-L * 0.26, -H * 0.98, -L * 0.29, -H * 0.62);
      ctx.lineTo(-L * 0.32, -H * 0.2);
      ctx.quadraticCurveTo(-L * 0.33, -H * 0.05, -L * 0.4, -H * 0.03);
      ctx.lineTo(-L * 0.4, H * 0.03);
      ctx.quadraticCurveTo(-L * 0.33, H * 0.05, -L * 0.32, H * 0.2);
      ctx.lineTo(-L * 0.29, H * 0.6);
      ctx.quadraticCurveTo(-L * 0.25, H * 0.98, -L * 0.1, H * 1.02);
      ctx.lineTo(L * 0.12, H * 1.0);
      ctx.quadraticCurveTo(L * 0.28, H * 0.96, L * 0.34, H * 0.6);
      ctx.quadraticCurveTo(L * 0.44, H * 0.28, tip, H * 0.02);
      ctx.closePath();
      return;
    }
    if (this._beak) {
      // A gar's skull ends blunt and the beak is drawn on its own, so the body
      // is a long tapered cylinder rather than a cone on the front of an egg.
      ctx.moveTo(L * 0.4, -H * 0.3);
      ctx.bezierCurveTo(L * 0.38, -H * 0.74, L * 0.2, -H * 1.0, L * 0.08, -H * 1.0);
      ctx.bezierCurveTo(-L * 0.12, -H * 1.0, -L * 0.3, -H * 0.8, -L * 0.38 + bend * 0.4, -H * 0.4);
      ctx.lineTo(-L * 0.4 + bend, -H * 0.14);
      ctx.lineTo(-L * 0.4 + bend, H * 0.14);
      ctx.lineTo(-L * 0.38 + bend * 0.4, H * 0.38);
      ctx.bezierCurveTo(-L * 0.3, H * 0.78, -L * 0.12, H * 0.98, L * 0.08, H * 0.97);
      ctx.bezierCurveTo(L * 0.2, H * 0.96, L * 0.38, H * 0.72, L * 0.4, H * 0.3);
      ctx.closePath();
      return;
    }
    // Silhouette knobs: an arched back lifts the mid-body, the wrist narrows
    // into the tail, and the jaw sets the height of the snout tip. At the
    // defaults (curve 0.5, peduncle 1, jaw 0) this is the old path exactly.
    const arch = 1 + (this.shape.bodyCurve - 0.5) * 0.3;
    const wrist = H * 0.15 * this.shape.peduncle;
    const jawY = this.shape.jaw * H * 0.18;
    ctx.moveTo(tip, jawY);
    // forehead and back
    ctx.bezierCurveTo(tip - L * 0.03, -H * 0.5 * arch + jawY * 0.7, L * 0.36, -H * 0.94 * arch, L * 0.12, -H * 0.99 * arch);
    ctx.bezierCurveTo(-L * 0.08, -H * 1.02 * arch, -L * 0.28, -H * 0.86 * arch, -L * 0.36 + bend * 0.4, -H * 0.42);
    // caudal peduncle: the narrow wrist the tail hangs from
    ctx.lineTo(-L * 0.38 + bend, -wrist);
    ctx.lineTo(-L * 0.38 + bend, wrist);
    ctx.lineTo(-L * 0.36 + bend * 0.4, H * 0.4);
    // belly, then the jaw back up to the snout
    ctx.bezierCurveTo(-L * 0.28, H * 0.84 * arch, -L * 0.09, H * 1.0 * arch, L * 0.1, H * 0.95 * arch);
    ctx.bezierCurveTo(L * 0.31, H * 0.89, tip - L * 0.04, H * 0.42 + jawY, tip, H * 0.05 + jawY);
    ctx.closePath();
  }

  // A gar's beak: two long jaws with a seam between them, a row of small teeth
  // and a dark tip. Drawn apart from the body so it can stay genuinely slim —
  // the old gar was the front of an egg stretched into a point, which is what a
  // gar is not.
  beak(ctx, L, H, S, snout) {
    const x0 = L * 0.39;
    const tip = L * 0.5 + snout;
    const len = tip - x0;
    const w0 = H * 0.34;
    const w1 = Math.max(H * 0.055, L * 0.006);

    const path = () => {
      ctx.beginPath();
      ctx.moveTo(x0, -w0);
      ctx.quadraticCurveTo(x0 + len * 0.42, -w0 * 0.7, tip, -w1 * 0.9);
      ctx.quadraticCurveTo(tip + L * 0.008, 0, tip, w1 * 0.9);
      ctx.quadraticCurveTo(x0 + len * 0.5, w0 * 0.35 + w1, x0, w0);
      ctx.closePath();
    };

    // Light from above: the top of the beak is dark green-brown, the underside
    // pale, and the edge between them is the jaw line, not a drawn outline.
    path();
    const g = ctx.createLinearGradient(0, -w0, 0, w0);
    g.addColorStop(0, S.beakTop || "rgba(48, 56, 32, 0.98)");
    g.addColorStop(0.5, S.beakMid || "rgba(84, 94, 54, 0.98)");
    g.addColorStop(0.82, S.beakLow || "rgba(150, 152, 106, 0.98)");
    g.addColorStop(1, S.beakPale || "rgba(216, 210, 168, 0.98)");
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    path();
    ctx.clip();
    // The seam of the closed mouth, running the length of the beak.
    ctx.beginPath();
    ctx.moveTo(x0 - L * 0.01, H * 0.02);
    ctx.quadraticCurveTo(x0 + len * 0.55, w1 * 0.4, tip - L * 0.006, w1 * 0.15);
    ctx.strokeStyle = lit("shade", 0.42);
    ctx.lineWidth = Math.max(0.4, L * 0.0035);
    ctx.stroke();

    // Teeth: a gar's beak is a cage of them. At tank size they are a pale
    // toothcomb; at 1:1 they are individual teeth along the seam.
    const teeth = Math.max(6, Math.min(16, Math.round(len / Math.max(1, L * 0.03))));
    // A gar opens the two jaws at the tip when it feeds or strikes. Keep the
    // closed seam for the resting fish, and put the dark cavity over it only
    // while the jaw is actually working.
    const gape = clamp(((this.feedPulse || 0) - 0.2) / 0.8, 0, 1);
    if (gape > 0.02) {
      ctx.beginPath();
      ctx.ellipse(
        tip - L * 0.008,
        w1 * 0.08,
        L * (0.008 + 0.026 * gape),
        w1 * (0.26 + 0.9 * gape),
        0,
        0,
        TAU
      );
      ctx.fillStyle = "rgba(24, 8, 6, 0.9)";
      ctx.fill();
    }

    ctx.fillStyle = "rgba(246, 244, 226, 0.86)";
    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const t = (i + 0.5) / teeth;
      const x = x0 + len * (0.06 + t * 0.88);
      const w = Math.max(0.5, L * 0.0045);
      const h = Math.max(0.8, L * 0.009) * (0.7 + 0.3 * Math.sin(i));
      ctx.moveTo(x - w, H * 0.01);
      ctx.lineTo(x, H * 0.01 - h);
      ctx.lineTo(x + w, H * 0.01);
    }
    ctx.fill();

    // The lit ridge along the top of the snout, and the dark tip.
    ctx.beginPath();
    ctx.moveTo(x0, -w0 * 0.92);
    ctx.quadraticCurveTo(x0 + len * 0.45, -w0 * 0.66, tip - L * 0.002, -w1 * 0.7);
    ctx.strokeStyle = lit("white", 0.16);
    ctx.lineWidth = Math.max(0.3, L * 0.0035);
    ctx.stroke();

    const dark = ctx.createLinearGradient(x0 + len * 0.8, 0, tip, 0);
    dark.addColorStop(0, "rgba(30, 36, 20, 0)");
    dark.addColorStop(1, "rgba(30, 36, 20, 0.34)");
    ctx.fillStyle = dark;
    ctx.fillRect(x0, -w0, len, w0 * 2);
    ctx.restore();
  }

  // ---- fins ---------------------------------------------------------------
  finFill(ctx, S, c0, c1, from, to, alpha = 0.92) {
    const g = ctx.createLinearGradient(0, from, 0, to);
    g.addColorStop(0, c1);
    g.addColorStop(1, c0);
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = g;
    ctx.fill();

    // A fin is thin: the membrane thins towards its margin until the water is
    // what you see, not the fin. Without this fade a fin reads as a solid flap
    // pasted behind the body, which is the giveaway of drawn fish.
    const fade = ctx.createLinearGradient(0, to, 0, from);
    fade.addColorStop(0, "rgba(0, 0, 0, 0)");
    fade.addColorStop(0.52, "rgba(0, 0, 0, 0)");
    fade.addColorStop(1, this.waterEdge);
    ctx.fillStyle = fade;
    ctx.fill();
    ctx.restore();
    if (S.finEdge) {
      ctx.strokeStyle = S.finEdge;
      ctx.lineWidth = Math.max(0.5, this.length * 0.007);
      ctx.globalAlpha *= 0.7;
      ctx.stroke();
      ctx.globalAlpha /= 0.7;
    }
  }

  // Rays inside a fin, clipped to the fin it belongs to so no line can escape
  // past the membrane.
  finRays(ctx, clip, baseX, baseY, tipX, tipY, count, alpha = 0.16, spread = 0) {
    ctx.save();
    clip();
    ctx.clip();
    // Each ray is a rod, so it casts a shadow into the web on one side and
    // catches the light on the other. A fin drawn with one bright line per ray
    // is a fan of wires; two strokes per ray is a membrane with ribs.
    ctx.strokeStyle = lit("shade", alpha * 0.5);
    ctx.lineWidth = Math.max(0.4, this.length * 0.004);
    // One path for the whole fin: a stroke call per ray is the expensive way
    // to draw a dozen hairlines.
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const bx = lerp(baseX, tipX, t);
      const tx = lerp(baseX, tipX, 0.5 + (t - 0.5) * 1.16);
      // `spread` fans the rays off one another at the far end. Without it a
      // tail whose base and tip share a y draws eleven collinear segments,
      // which is a dashed line down the middle of the fin.
      const by = baseY + (t - 0.5) * spread * 0.24;
      const ty = tipY + (t - 0.5) * spread;
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(lerp(bx, tx, 0.5), lerp(by, ty, 0.62), tx, ty);
    }
    ctx.stroke();

    ctx.translate(Math.max(0.25, this.length * 0.0022), 0);
    ctx.strokeStyle = lit("white", alpha * 0.72);
    ctx.lineWidth = Math.max(0.25, this.length * 0.0026);
    ctx.stroke();
    ctx.restore();
  }

  dorsal(ctx, L, H, bend, S) {
    // A gar carries its dorsal and anal fins far back, right over the tail: it
    // is one of the two things you can identify it by from across the tank.
    ctx.save();
    if (S.rearFins) ctx.translate(-L * 0.13, 0);
    const lift = clamp(S.finLift || 1, 0.7, 2);
    const rise = H * (0.5 + 0.62 * (lift - 1));
    // The dorsal trails the body wave. Using the body's own phase with a lag
    // keeps the fin on the same clock as the fish instead of adding a second,
    // incommensurate frequency.
    const sway = Math.sin(this.phase - 0.55) * H * 0.05;
    const root = -H * 0.86;

    const path = () => {
      ctx.beginPath();
      ctx.moveTo(L * 0.22, root);
      ctx.bezierCurveTo(
        L * 0.12,
        root - rise * 0.92,
        -L * 0.02,
        root - rise * 1.12 + sway,
        -L * 0.15,
        root - rise * 0.84
      );
      ctx.bezierCurveTo(
        -L * 0.19,
        root - rise * 0.62,
        -L * 0.21,
        root - rise * 0.24,
        -L * 0.225,
        root + H * 0.04
      );
      ctx.closePath();
    };

    // The fin shades the back it grows out of, so it sits on the fish instead of
    // looking pasted over it.
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(L * 0.01, root + H * 0.06, L * 0.235, H * 0.13, 0, Math.PI, TAU);
    ctx.fillStyle = lit("shade", 0.16);
    ctx.fill();
    ctx.restore();

    path();
    this.finFill(ctx, S, S.fin[1], S.fin[0], root - rise, root + H * 0.04, 0.92);
    this.finRays(ctx, path, L * 0.21, root, -L * 0.22, root - rise * 0.84, (S.spiny ? 12 : 10) + (this.detail > 2 ? 7 : 0));

    // A lit leading edge and a paler trailing membrane: the two things that
    // make a real fin read as thin rather than painted on.
    ctx.save();
    path();
    ctx.clip();
    const glow = ctx.createLinearGradient(0, root - rise, 0, root + H * 0.04);
    glow.addColorStop(0, lit("white", 0.2));
    glow.addColorStop(0.5, lit("white", 0.04));
    glow.addColorStop(1, lit("white", 0));
    ctx.fillStyle = glow;
    ctx.fillRect(-L * 0.4, root - rise * 1.3, L * 0.8, rise * 1.5);
    ctx.restore();

    // A spiny dorsal leads with hard, separate rays standing proud of the web.
    if (S.spiny) {
      ctx.save();
      path();
      ctx.clip();
      ctx.strokeStyle = S.finEdge || "rgba(20, 40, 50, 0.5)";
      ctx.lineWidth = Math.max(0.6, L * 0.007);
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const t = i / 7;
        const x = lerp(L * 0.21, -L * 0.02, t);
        ctx.moveTo(x, root);
        ctx.lineTo(x - L * 0.014, root - H * 0.04 - rise * (0.5 + 0.32 * Math.sin(t * Math.PI)));
      }
      ctx.stroke();
      ctx.restore();
    }

    // Tall sails (firefish, moorish idol, lionfish) trail a soft rear lobe.
    if (lift > 1.4) {
      ctx.beginPath();
      ctx.moveTo(-L * 0.18, root + H * 0.02);
      ctx.quadraticCurveTo(-L * 0.32, root - rise * 0.3 + sway, -L * 0.35, -H * 0.42);
      ctx.closePath();
      this.finFill(ctx, S, S.fin[0], S.fin[1], root - rise * 0.3, -H * 0.42, 0.5);
    }
    ctx.restore();
  }

  anal(ctx, L, H, S) {
    ctx.save();
    if (S.rearFins) ctx.translate(-L * 0.1, 0);
    const rise = H * (0.26 + 0.2 * (S.finLift || 1));
    // The anal fin trails behind the body and undulates a beat behind the
    // dorsal, the way a soft fin actually does. A rigid one reads as cardboard
    // the moment the fish moves.
    const sway = Math.sin(this.phase + 0.2) * H * 0.05 * (0.5 + Math.min(1, this.swim || 0.5) * 0.5);
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(-L * 0.02, H * 0.88);
      ctx.bezierCurveTo(
        -L * 0.1,
        H * 0.92 + rise,
        -L * 0.22 + sway * 0.4,
        H * 0.88 + rise * 0.9 + sway,
        -L * 0.28 + sway,
        H * 0.7 + sway * 0.4
      );
      ctx.bezierCurveTo(
        -L * 0.3 + sway * 0.4,
        H * 0.62 + sway * 0.3,
        -L * 0.3 + sway * 0.4,
        H * 0.54,
        -L * 0.28,
        H * 0.46
      );
      ctx.closePath();
    };

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(-L * 0.14, H * 0.78, L * 0.16, H * 0.1, 0, 0, TAU);
    ctx.fillStyle = lit("shade", 0.13);
    ctx.fill();
    ctx.restore();

    path();
    this.finFill(ctx, S, S.fin[0], S.fin[1], H * 0.9 + rise, H * 0.5, 0.86);
    this.finRays(ctx, path, -L * 0.05, H * 0.9, -L * 0.26, H * 0.88 + rise * 0.85, 7 + (this.detail > 2 ? 4 : 0), 0.14);
    ctx.restore();
  }

  tail(ctx, L, H, S) {
    // An eel, a pipefish and a seahorse have no caudal fin: their tail is the
    // end of the body, drawn by its own silhouette. A fan hung on the wrist
    // would be a fish tail on a fish that has none.
    if (S.tail === "none") return;
    // A tail beats wider as a fish puts on speed, and barely at all when it is
    // hanging in the water. The old fixed amplitude made a hovering fish look
    // like it was going somewhere.
    const drive = (0.14 + Math.min(1.2, this.swim || 0.5) * 0.1) * (this.tailAmp || 1);
    const swing = Math.sin(this.phase - 0.6) * drive;
    const reach = L * (S.tail === "fan" ? 0.24 : 0.27);

    ctx.save();
    ctx.translate(-L * 0.38, Math.sin(this.phase) * L * 0.012);
    ctx.rotate(swing);

    const path = () => {
      ctx.beginPath();
      ctx.moveTo(L * 0.06, -H * 0.15);
      if (S.tail === "fan") {
        ctx.bezierCurveTo(-reach * 0.45, -H * 0.5, -reach * 0.85, -H * 0.82, -reach, -H * 0.68);
        ctx.quadraticCurveTo(-reach * 1.04, 0, -reach, H * 0.68);
        ctx.bezierCurveTo(-reach * 0.85, H * 0.82, -reach * 0.45, H * 0.5, L * 0.06, H * 0.15);
      } else if (S.tail === "crescent") {
        ctx.quadraticCurveTo(-reach * 0.5, -H * 0.42, -reach, -H * 0.95);
        ctx.quadraticCurveTo(-reach * 0.55, 0, -reach, H * 0.95);
        ctx.quadraticCurveTo(-reach * 0.5, H * 0.42, L * 0.06, H * 0.15);
      } else {
        // fork: two lobes with a notch between them
        ctx.bezierCurveTo(-reach * 0.5, -H * 0.6, -reach * 0.92, -H * 0.85, -reach, -H * 0.7);
        ctx.quadraticCurveTo(-reach * 0.55, -H * 0.16, -reach * 0.62, 0);
        ctx.quadraticCurveTo(-reach * 0.55, H * 0.16, -reach, H * 0.7);
        ctx.bezierCurveTo(-reach * 0.92, H * 0.85, -reach * 0.5, H * 0.6, L * 0.06, H * 0.15);
      }
      ctx.closePath();
    };

    // The membrane is not one colour: it is thick and dark where the muscle of
    // the peduncle feeds it and thinner, paler and more translucent towards the
    // trailing edge. A radial gradient from the wrist does that in one pass, and
    // it is what stops a tail reading as a flat wedge of colour.
    path();
    const g = ctx.createRadialGradient(0, 0, reach * 0.12, 0, 0, reach * 1.18);
    g.addColorStop(0, S.tailColors[1]);
    g.addColorStop(0.34, S.tailColors[0]);
    g.addColorStop(0.78, S.tailColors[0]);
    g.addColorStop(1, S.tailColors[0]);
    ctx.fillStyle = g;
    ctx.fill();

    // Across it: the upper lobe is nearer the lamp than the lower one, so the
    // fan has a lit side and a shadowed side before anything is drawn on it.
    ctx.fillStyle = vgrad(ctx, -H * 0.85, H * 0.85, [
      [0, "lamp", 0.24],
      [0.45, "white", 0],
      [1, "shade", 0.26],
    ]);
    ctx.fill();

    ctx.save();
    path();
    ctx.clip();
    // The wrist: thick, dark, and creased where the muscle ends and the fin
    // begins. Without it the tail slides out of the body with no seam.
    ctx.fillStyle = grad(ctx, 0, 0, -reach * 0.42, 0, [
      [0, "cool", 0.34],
      [0.45, "cool", 0.12],
      [1, "cool", 0],
    ]);
    ctx.fillRect(-reach * 0.42, -H * 1.2, reach * 0.44, H * 2.4);
    // A lit crease just behind the wrist, where the fin folds back.
    ctx.fillStyle = grad(ctx, -reach * 0.1, 0, -reach * 0.26, 0, [
      [0, "lamp", 0.1],
      [1, "lamp", 0],
    ]);
    ctx.fillRect(-reach * 0.26, -H * 1.2, reach * 0.17, H * 2.4);
    // The membrane thins to water at its margin.
    ctx.fillStyle = grad(ctx, -reach * 0.62, 0, -reach * 1.06, 0, [
      [0, "white", 0],
      [1, "white", 0.06],
    ]);
    ctx.fillRect(-reach * 1.06, -H * 1.2, reach * 0.46, H * 2.4);
    ctx.restore();

    // The rays last, over every wash: they radiate from the wrist and run out to
    // the margin, and they are the structure of the fin. They are spaced by
    // angle, not across the tip — a caudal is a fan of levers hinged at the
    // peduncle, and rays laid out evenly along the trailing edge pile up in the
    // fork's notch, where there is no membrane, and disappear. That is why this
    // tail had a few scratches at its root and nothing beyond.
    const count = 11 + (this.detail > 2 ? 5 : 0);
    const span = Math.atan2(H * 0.8, reach * 0.92);
    const rayFan = (from, to, colour, width, n) => {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0 : i / (n - 1) - 0.5;
        const ang = t * span * 2;
        const r0 = reach * from;
        const r1 = reach * to;
        const mid = (r0 + r1) * 0.52;
        // The tail hangs to the left of its own wrist, so the fan is measured
        // in negative x: rays drawn towards +x land in the body and are clipped
        // away entirely, which is what kept this tail a bare wedge.
        ctx.moveTo(-Math.cos(ang) * r0, Math.sin(ang) * r0);
        ctx.quadraticCurveTo(
          -Math.cos(ang * 0.95) * mid,
          Math.sin(ang * 0.95) * mid,
          -Math.cos(ang * 0.9) * r1,
          Math.sin(ang * 0.9) * r1
        );
      }
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    ctx.save();
    path();
    ctx.clip();
    // Each ray is a rod: a shadow into the web, then the lit rod beside it.
    rayFan(0.06, 0.97, lit("shade", 0.1), Math.max(0.4, L * 0.0036), count);
    ctx.translate(0, Math.max(0.2, H * 0.006));
    rayFan(0.06, 0.97, lit("white", 0.09), Math.max(0.25, L * 0.0022), count);
    // The secondaries: shorter, between the long rays, stopping short of the
    // margin. They are what reads as a branched fin rather than a paper fan.
    rayFan(0.26, 0.84, lit("white", 0.06), Math.max(0.25, L * 0.0022), count - 1);
    ctx.restore();

    // Where the rays converge on the wrist they crowd into a dark star. A soft
    // warm wash over that end settles them back into the muscle they grow from.
    ctx.save();
    path();
    ctx.clip();
    ctx.fillStyle = grad(ctx, 0, 0, -reach * 0.46, 0, [
      [0, "lamp", 0.14],
      [0.6, "lamp", 0.05],
      [1, "lamp", 0],
    ]);
    ctx.fillRect(-reach * 0.48, -H * 1.2, reach * 0.5, H * 2.4);
    ctx.restore();

    // Light through the thinnest part of the fin: a rim hugging the trailing
    // edge, not an outline round the whole tail.
    ctx.save();
    path();
    ctx.clip();
    ctx.fillStyle = grad(ctx, -reach * 0.66, 0, -reach * 1.06, 0, [
      [0, "back", 0],
      [1, "back", 0.26],
    ]);
    ctx.fillRect(-reach * 1.06, -H * 1.2, reach * 0.42, H * 2.4);
    ctx.restore();

    if (S.tailEdge) {
      ctx.strokeStyle = S.tailEdge;
      ctx.lineWidth = Math.max(0.5, L * 0.007);
      ctx.stroke();
    }

    ctx.restore();
  }

  // The pectoral fin is the one appendage you see through. It grows from a
  // socket high on the flank, fans back and down, and thins to nothing at its
  // margin. Three cues make it read as attached rather than pasted on: the
  // crease at its root, the shadow it throws on the flank, and rays that all
  // converge on that one root point.
  pectoral(ctx, L, H, S, far = false) {
    // Pectorals row on their own clock, out of phase with the tail: a fish
    // steadying itself beats them in short sculls while the tail sweeps once.
    // In a turn the fin on the outside opens wider, which is what actually
    // steers a fish.
    const flutter = Math.sin((this.finPhase || this.phase * 1.35) + (far ? Math.PI * 0.7 : 0));
    const steer = clamp((this.turn || 0) * 0.045, -0.12, 0.12) * (far ? -1 : 1);
    const beat =
      flutter * (0.17 + (1 - Math.min(1, this.swim || 0.5)) * 0.12) * (this.finAmp || 1) + steer;
    // The socket sits just behind the gill cover, a third of the way down the
    // flank: the fin has to clear the plate edge or it reads as a second gill.
    const rootX = L * (far ? 0.2 : 0.235);
    const rootY = H * (far ? 0.32 : 0.28);
    const len = L * (far ? 0.11 : 0.14);
    const half = L * (far ? 0.03 : 0.04);
    const angle = (far ? 0.66 : 0.74) + beat;

    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.rotate(angle);

    // A fan, not an oval: narrow where it leaves the body, widest a third of
    // the way out, with three shallow lobes along the soft margin.
    const fan = () => {
      ctx.beginPath();
      ctx.moveTo(L * 0.012, -half * 0.2);
      ctx.bezierCurveTo(-len * 0.34, -half * 0.95, -len * 0.72, -half * 1.1, -len * 0.94, -half * 0.58);
      ctx.quadraticCurveTo(-len * 1.06, -half * 0.2, -len * 0.98, half * 0.1);
      ctx.quadraticCurveTo(-len * 1.04, half * 0.34, -len * 0.9, half * 0.52);
      ctx.quadraticCurveTo(-len * 0.7, half * 0.78, -len * 0.42, half * 0.62);
      ctx.bezierCurveTo(-len * 0.2, half * 0.5, -L * 0.005, half * 0.22, L * 0.012, -half * 0.2);
      ctx.closePath();
    };

    // The membrane is thin, so it is not one flat colour: dense and dark where
    // the muscle feeds it, its own colour through the middle, and water at the
    // margin. One flat fill at one alpha is exactly what makes a fin read as a
    // leaf of acetate laid over the fish.
    if (!far) {
      // A fin stands off the body, so the light it blocks lands behind and
      // below it. The shadow follows the fin's own silhouette, offset by a
      // couple of millimetres of water: a soft ellipse here is a grey smudge
      // lying across the flank, which is what made the fin look pasted on.
      ctx.save();
      ctx.translate(L * 0.012, half * 0.62);
      fan();
      const cast = ctx.createRadialGradient(L * 0.01, 0, len * 0.05, -len * 0.22, 0, len * 1.0);
      cast.addColorStop(0, lit("shade", 0.17));
      cast.addColorStop(0.55, lit("shade", 0.09));
      cast.addColorStop(1, lit("shade", 0));
      ctx.fillStyle = cast;
      ctx.fill();
      ctx.restore();
    }

    fan();
    const g = ctx.createRadialGradient(L * 0.01, 0, len * 0.06, -len * 0.22, 0, len * 1.08);
    g.addColorStop(0, S.fin[1]);
    g.addColorStop(0.3, S.fin[0]);
    g.addColorStop(0.74, S.fin[0]);
    g.addColorStop(1, S.fin[1]);
    const base = far ? 0.1 : 0.94;
    ctx.globalAlpha *= base;
    ctx.fillStyle = g;
    ctx.fill();
    ctx.globalAlpha /= base;

    if (!far) {
      // Rays, all converging on the socket, each one a rod: a shadow into the web
      // with a lit edge beside it. A fin drawn with one bright line per ray is a
      // fan of wires. They finish inside the membrane, so they need no clip.
      const rays = 7 + (this.detail > 2 ? 4 : 0);
      const ray = () => {
        ctx.beginPath();
        for (let i = 0; i < rays; i++) {
          const t = i / (rays - 1) - 0.5;
          ctx.moveTo(L * 0.008, t * half * 0.3);
          ctx.quadraticCurveTo(-len * 0.45, t * half * 1.1, -len * 0.86, t * half * 1.72);
        }
      };
      ray();
      ctx.strokeStyle = lit("shade", 0.11);
      ctx.lineWidth = Math.max(0.4, L * 0.004);
      ctx.stroke();
      ctx.translate(Math.max(0.2, L * 0.0018), 0);
      ray();
      ctx.strokeStyle = lit("white", 0.15);
      ctx.lineWidth = Math.max(0.25, L * 0.0026);
      ctx.stroke();
      ctx.translate(-Math.max(0.2, L * 0.0018), 0);

      // The leading ray is a spine, not a hairline: it is the edge the water
      // runs off, and it is what places the fin in space in front of the flank.
      ctx.beginPath();
      ctx.moveTo(L * 0.012, -half * 0.24);
      ctx.quadraticCurveTo(-len * 0.5, -half * 1.05, -len * 0.9, -half * 0.6);
      ctx.strokeStyle = lit("lamp", 0.22);
      ctx.lineWidth = Math.max(0.45, L * 0.0046);
      ctx.stroke();
    }

    // The membrane thins from a third of the way out, not from the tip: by the
    // margin the water is what you see, not the fin.
    fan();
    const thin = ctx.createLinearGradient(L * 0.01, 0, -len, 0);
    thin.addColorStop(0, "rgba(0, 0, 0, 0)");
    thin.addColorStop(0.32, "rgba(0, 0, 0, 0)");
    thin.addColorStop(0.74, this.waterEdge);
    thin.addColorStop(1, this.waterEdge);
    ctx.fillStyle = thin;
    ctx.fill();

    if (!far) {
      // The margin catches the light where it is thinnest: a short lit edge on
      // the upper half, not an outline round the whole fin. A closed stroke here
      // draws a leaf.
      ctx.beginPath();
      ctx.moveTo(-len * 0.94, -half * 0.58);
      ctx.quadraticCurveTo(-len * 1.06, -half * 0.2, -len * 0.98, half * 0.1);
      ctx.strokeStyle = lit("lamp", 0.18);
      ctx.lineWidth = Math.max(0.25, L * 0.0028);
      ctx.stroke();

      // The root: a dark crease that widens out of the body, then a lit lip
      // over it where the fin leaves the flank. A round dot here reads as a
      // puncture in the fish, which is what this used to be.
      const root = ctx.createLinearGradient(L * 0.02, 0, -L * 0.05, 0);
      root.addColorStop(0, lit("shade", 0.3));
      root.addColorStop(1, lit("shade", 0));
      ctx.fillStyle = root;
      ctx.beginPath();
      ctx.moveTo(L * 0.016, -half * 0.34);
      ctx.quadraticCurveTo(-L * 0.04, -half * 0.5, -L * 0.045, 0);
      ctx.quadraticCurveTo(-L * 0.04, half * 0.5, L * 0.016, half * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(L * 0.006, -half * 0.3);
      ctx.quadraticCurveTo(-half * 0.3, -half * 0.5, -half * 0.5, -half * 0.16);
      ctx.strokeStyle = lit("white", 0.2);
      ctx.lineWidth = Math.max(0.3, L * 0.0035);
      ctx.stroke();
    }
    ctx.restore();
  }

  pelvic(ctx, L, H, S) {
    ctx.save();
    // Pelvics paddle gently, a small movement but one that stops them looking
    // like two tabs painted under the chin.
    ctx.translate(0, Math.sin((this.finPhase || this.phase) + 0.7) * L * 0.006 * (this.finAmp || 1));
    ctx.beginPath();
    ctx.moveTo(L * 0.07, H * 0.72);
    ctx.quadraticCurveTo(L * 0.01, H * 1.02, -L * 0.05, H * 0.82);
    ctx.closePath();
    ctx.fillStyle = S.fin[0];
    ctx.globalAlpha *= 0.5;
    ctx.fill();
    ctx.restore();
  }

  // Eels, bowfins and knifefish don't have a discrete dorsal: the fin runs as a
  // low fringe most of the length of the body. `top` picks the back or belly.
  longFin(ctx, L, H, S, top) {
    const dir = top ? -1 : 1;
    const base = H * 0.8 * dir;
    const edge = H * (top ? 1.12 : 1.0) * dir;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(L * 0.06, base);
    ctx.bezierCurveTo(-L * 0.06, edge, -L * 0.24, edge, -L * 0.35, H * 0.6 * dir);
    ctx.bezierCurveTo(-L * 0.24, H * 0.88 * dir, -L * 0.1, H * 0.88 * dir, L * 0.06, base);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, base, 0, edge);
    g.addColorStop(0, S.fin[1]);
    g.addColorStop(1, S.fin[0]);
    ctx.fillStyle = g;
    ctx.globalAlpha *= 0.82;
    ctx.fill();
    ctx.globalAlpha /= 0.82;
    ctx.strokeStyle = S.finEdge || "rgba(20, 40, 50, 0.4)";
    ctx.lineWidth = Math.max(0.4, L * 0.005);
    ctx.stroke();
    ctx.restore();
  }

  // A small fleshy fin on the back, behind the dorsal: catfish and characins
  // have one and almost nothing else in the tank does.
  adipose(ctx, L, H, S) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-L * 0.235, -H * 0.84);
    ctx.quadraticCurveTo(-L * 0.27, -H * 1.02, -L * 0.33, -H * 0.8);
    ctx.closePath();
    ctx.fillStyle = S.fin[1];
    ctx.globalAlpha *= 0.7;
    ctx.fill();
    ctx.restore();
  }

  // The white scalpel spine just ahead of the tail on a surgeonfish.
  caudalSpine(ctx, L, H, S) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-L * 0.33, H * 0.05);
    ctx.lineTo(-L * 0.42, H * 0.14);
    ctx.lineTo(-L * 0.34, H * 0.16);
    ctx.closePath();
    ctx.fillStyle = S.caudalSpine;
    ctx.strokeStyle = "rgba(30, 30, 26, 0.35)";
    ctx.lineWidth = Math.max(0.35, L * 0.004);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // The longhorn cowfish's pair of horns: two tapered spikes over the eyes.
  // They are what makes a boxfish a boxfish at tank size, where its colour
  // alone would read as just another yellow fish.
  horns(ctx, L, H, S) {
    const stops = S.body || [];
    const skin = stops.length ? stops[Math.min(stops.length - 1, 2)][1] : S.fin[0];
    const dark = S.outline;
    const sway = Math.sin(this.phase * 0.8) * H * 0.045;
    // [root x, root y, angle, length, half-width at the root]
    const spikes = [
      [L * 0.235, -H * 0.86, -0.42, L * 0.26, L * 0.055],
      [L * 0.31, -H * 0.68, -0.12, L * 0.29, L * 0.062],
    ];
    ctx.save();
    for (const [x, y, angle, len, half] of spikes) {
      const dx = Math.cos(angle) * len;
      const dy = Math.sin(angle) * len;
      const tipX = x + dx;
      const tipY = y + dy + sway;
      // A horn is a cone, not a whisker: wide where it leaves the skull and a
      // point at the tip, which is what reads as a cowfish at tank size.
      ctx.beginPath();
      ctx.moveTo(x, y - half);
      ctx.quadraticCurveTo(x + dx * 0.6, y + dy * 0.6 - half * 0.3, tipX, tipY);
      ctx.quadraticCurveTo(x + dx * 0.46, y + dy * 0.46 + half * 0.62, x, y + half);
      ctx.closePath();
      // A horn is lit along its upper face and turns away underneath, so it is
      // a cone of shaded skin, not a flat spike.
      const shade = ctx.createLinearGradient(x, y - half, tipX, tipY);
      shade.addColorStop(0, skin);
      shade.addColorStop(0.55, skin);
      shade.addColorStop(1, "rgba(120, 92, 30, 0.55)");
      ctx.fillStyle = shade;
      ctx.fill();
      ctx.lineWidth = Math.max(0.4, L * 0.006);
      ctx.strokeStyle = dark;
      ctx.globalAlpha *= 0.7;
      ctx.stroke();
      ctx.globalAlpha /= 0.7;
      ctx.beginPath();
      ctx.arc(tipX, tipY, Math.max(0.9, L * 0.013), 0, TAU);
      ctx.fillStyle = dark;
      ctx.fill();
    }
    ctx.restore();
  }

  // The heniochus' banner: the first dorsal spine runs on well past the fin as
  // a white streamer, with a black saddle and a white flag at the tip.
  banner(ctx, L, H, S) {
    const sway = Math.sin(this.phase * 0.55) * L * 0.05;
    const p0 = [L * 0.12, -H * 0.78];
    const c1 = [L * 0.02, -H * 1.65];
    const c2 = [-L * 0.16, -H * 2.35];
    const p1 = [-L * 0.36 + sway, -H * 2.8];
    const at = (t) => {
      const mt = 1 - t;
      return [
        mt * mt * mt * p0[0] + 3 * mt * mt * t * c1[0] + 3 * mt * t * t * c2[0] + t * t * t * p1[0],
        mt * mt * mt * p0[1] + 3 * mt * mt * t * c1[1] + 3 * mt * t * t * c2[1] + t * t * t * p1[1],
      ];
    };
    const rootW = Math.max(1.6, L * 0.052);
    const tipW = Math.max(0.7, L * 0.012);

    const N = 18;
    const left = [];
    const right = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const a = at(Math.max(0, t - 0.01));
      const b = at(Math.min(1, t + 0.01));
      let nx = -(b[1] - a[1]);
      let ny = b[0] - a[0];
      const len = Math.hypot(nx, ny) || 1;
      nx /= len;
      ny /= len;
      // Wide at the fin, a belly in the middle, a point at the tip: the shape
      // of a banner, not a flagpole.
      const w = lerp(rootW, tipW, t) * (1 + 0.55 * Math.sin(t * Math.PI));
      const p = at(t);
      left.push([p[0] + nx * w, p[1] + ny * w]);
      right.push([p[0] - nx * w, p[1] - ny * w]);
    }
    const shape = () => {
      ctx.beginPath();
      ctx.moveTo(left[0][0], left[0][1]);
      for (let i = 1; i <= N; i++) ctx.lineTo(left[i][0], left[i][1]);
      for (let i = N; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
      ctx.closePath();
    };
    ctx.save();
    shape();
    ctx.fillStyle = "rgba(252, 250, 240, 0.94)";
    ctx.fill();
    ctx.strokeStyle = "rgba(20, 18, 20, 0.45)";
    ctx.lineWidth = Math.max(0.6, L * 0.008);
    ctx.stroke();

    // The black saddle, with the white tip left past it as the flag.
    const saddle = at(0.85);
    const after = at(0.93);
    ctx.clip();
    ctx.translate(saddle[0], saddle[1]);
    ctx.rotate(Math.atan2(after[1] - saddle[1], after[0] - saddle[0]));
    ctx.fillStyle = "rgba(16, 14, 16, 0.9)";
    ctx.fillRect(-L * 0.03, -L * 0.14, L * 0.055, L * 0.28);
    ctx.restore();
  }

  // A coloured patch and band at the wrist of the tail: the Achilles tang's
  // orange saddle and white scalpel band, drawn inside the body clip.
  peduncle(ctx, L, H, S) {
    // A pack record may give one colour; the wrist band then stays invisible.
    const patch = Array.isArray(S.tailPatch) && S.tailPatch.length === 2
      ? S.tailPatch
      : [S.tailPatch, "rgba(0, 0, 0, 0)"];
    const [fill, band] = patch;
    const px = -L * 0.225;
    const glow = ctx.createRadialGradient(
      px,
      H * 0.02,
      H * 0.03,
      px,
      H * 0.02,
      Math.max(H * 0.4, L * 0.2)
    );
    glow.addColorStop(0, fill);
    glow.addColorStop(0.5, fill);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(px, H * 0.02, L * 0.21, H * 0.72, 0, 0, TAU);
    ctx.fill();

    // The white wrist band, crossing the saddle the way the real spine does.
    ctx.beginPath();
    ctx.moveTo(-L * 0.345, -H * 0.46);
    ctx.quadraticCurveTo(-L * 0.25, 0, -L * 0.345, H * 0.46);
    ctx.strokeStyle = band;
    ctx.lineWidth = Math.max(0.9, L * 0.036);
    ctx.lineCap = "round";
    ctx.stroke();
  }

  // The lionfish's long, banded pectoral and dorsal rays: the one silhouette
  // in this tank that is unmistakable from across the room.
  rays(ctx, L, H, S) {
    ctx.save();
    ctx.translate(L * 0.1, -H * 0.1);
    for (let i = 0; i < 9; i++) {
      const a = -0.32 - i * 0.15;
      const len = L * (0.62 - Math.abs(i - 4) * 0.045);
      const tx = Math.cos(Math.PI + a) * len;
      const ty = Math.sin(Math.PI + a) * len * 0.55;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(tx * 0.55, ty * 0.75, tx, ty);
      ctx.strokeStyle = "rgba(252, 226, 200, 0.72)";
      ctx.lineWidth = Math.max(0.7, L * 0.017);
      ctx.lineCap = "round";
      ctx.stroke();
      // the dark band across each ray, and a fine tip past it
      ctx.beginPath();
      ctx.moveTo(tx * 0.58, ty * 0.58);
      ctx.lineTo(tx * 0.74, ty * 0.74);
      ctx.strokeStyle = "rgba(110, 40, 16, 0.7)";
      ctx.lineWidth = Math.max(0.6, L * 0.026);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tx * 0.86, ty * 0.86);
      ctx.lineTo(tx, ty);
      ctx.strokeStyle = lit("lamp", 0.8);
      ctx.lineWidth = Math.max(0.4, L * 0.009);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- body ---------------------------------------------------------------
  body(ctx, L, H, bend, S, snout) {
    this.bodyPath(ctx, L, H, bend, snout, S.boxy);
    const g =
      S.bodyAxis === "x"
        ? ctx.createLinearGradient(-L * 0.5, 0, L * 0.5, 0)
        : ctx.createLinearGradient(0, -H * 1.1, 0, H * 1.05);
    for (const [stop, color] of S.body) g.addColorStop(stop, color);
    ctx.fillStyle = g;
    ctx.fill();

    // The flank turns away towards the tail, so the colour loses a little of
    // the light along the rear third instead of running flat to the wrist.
    ctx.save();
    this.bodyPath(ctx, L, H, bend, snout, S.boxy);
    ctx.clip();
    ctx.fillStyle = grad(ctx, L * 0.1, 0, -L * 0.4, 0, [
      [0, "shade", 0],
      [1, "shade", 0.14],
    ]);
    ctx.fillRect(-L * 0.5, -H * 1.2, L * 0.7, H * 2.4);
    ctx.restore();
  }

  // Light from above: a lit back, a shadowed belly, and the round weight of the
  // body where it turns away at the flanks.
  // The body's light gradients depend only on the size of the body they light,
  // so they are built once per size instead of once per frame. At thirty fish
  // this was a handful of allocations per fish per frame, and the median frame
  // cost was set by that churn rather than by the pixels.
  bodyLighting(ctx, L, H) {
    const key = `${Math.round(L * 4)}|${Math.round(H * 4)}|${this.detail || 1}`;
    const c = this._bodyLight;
    if (c && c.key === key && c.ctx === ctx) return c;

    // Painted under the shoulder transform, so these coordinates are unit-space
    // and never change; only the transform around them does.
    const form = radial(ctx, -0.08, -0.1, 0.05, 0, 0, 1, [
      [0, "lamp", 0.2],
      [0.3, "lamp", 0.06],
      [0.55, "lamp", 0],
      [0.74, "shade", 0.08],
      [0.92, "shade", 0.2],
      [1, "shade", 0.32],
    ]);
    // The terminator, and the bounce off the sand under the belly.
    const under = vgrad(ctx, -H * 0.15, H * 1.02, [
      [0, "shade", 0],
      [0.5, "shade", 0.07],
      [1, "shade", 0.2],
    ]);
    const belly = vgrad(ctx, H * 0.3, H * 1.04, [
      [0, "bounce", 0],
      [0.6, "bounce", 0.035],
      [1, "sand", 0.09],
    ]);

    this._bodyLight = { key, ctx, form, under, belly };
    return this._bodyLight;
  }

  volume(ctx, L, H, bend, S, snout) {
    ctx.save();
    this.bodyPath(ctx, L, H, bend, snout, S.boxy);
    ctx.clip();

    // Form shading. One elliptical radial, centred on the lit shoulder: the
    // body is brightest where the lamp hits it and darkens around every edge
    // that turns away from the light. That wrap is what makes a shape read as a
    // rounded body instead of a cut-out, and a single vertical gradient can only
    // ever do half of it.
    ctx.save();
    ctx.translate(L * 0.02, -H * 0.42);
    ctx.scale(L * 0.62, H * 1.3);
    const light = this.bodyLighting(ctx, L, H);
    ctx.fillStyle = light.form;
    ctx.fillRect(-1.4, -1.4, 2.8, 2.8);
    ctx.restore();

    // The terminator. The radial above rounds the flanks, but on a shallow fish
    // its dark ring lands mostly outside the body, which leaves the belly as
    // bright as the back and the whole fish flat. These two vertical gradients
    // put a real light side and a real dark side inside the silhouette.
    ctx.fillStyle = light.under;
    ctx.fillRect(-L * 0.5, -H * 0.2, L * 1.1, H * 1.25);

    // Backlight. In a lit tank the surface is behind and above everything, so
    // the top edge of every fish catches a thin bright line where the body
    // turns away from the camera. That single highlight is what separates a
    // fish in water from a fish on a wall.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.beginPath();
    ctx.moveTo(L * 0.5 + snout, 0);
    ctx.bezierCurveTo(L * 0.47 + snout, -H * 0.5, L * 0.34, -H * 0.95, L * 0.1, -H);
    ctx.bezierCurveTo(-L * 0.1, -H * 1.02, -L * 0.26, -H * 0.84, -L * 0.33 + bend * 0.4, -H * 0.44);
    ctx.strokeStyle = lit("back", 0.22);
    ctx.lineWidth = Math.max(0.6, L * 0.011);
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();

    // Light thrown back off the sand under the belly, and a little of it passing
    // through the thin flank. One gradient, not three: at tank size they were
    // three full-body fills to add a twentieth of white.
    ctx.fillStyle = light.belly;
    ctx.fillRect(-L * 0.6, H * 0.3, L * 1.2, H * 0.78);

    // The tank reflected in the flank: a broad, flat sheen along the upper
    // side, the way a wet surface picks up the room rather than a pinpoint of
    // light. It is the cheapest thing in the file that makes a fish look wet.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = vgrad(ctx, -H * 1.02, -H * 0.12, [
      [0, "back", 0],
      [0.35, "back", 0.05],
      [1, "back", 0],
    ]);
    ctx.fillRect(-L * 0.5, -H * 1.04, L * 1.05, H * 0.96);
    ctx.restore();

    // A narrow specular streak along the upper flank.
    ctx.beginPath();
    ctx.moveTo(L * 0.3, -H * 0.5);
    ctx.bezierCurveTo(L * 0.1, -H * 0.8, -L * 0.14, -H * 0.74, -L * 0.3, -H * 0.44);
    ctx.strokeStyle = lit("white", 0.2);
    ctx.lineWidth = Math.max(0.8, H * 0.12);
    ctx.lineCap = "round";
    ctx.stroke();

    // Rim light along the back, turned into a shadow under the belly: the two
    // together are what give a flat silhouette its roundness.
    this.bodyPath(ctx, L, H, bend, snout, S.boxy);
    // A rim highlight follows the width of the body it sits on. On a gar the
    // flank is a slim cylinder, and the same line at full strength runs the
    // length of the back like a wire.
    const slim = clamp(H / (L * 0.34), 0.32, 1);
    ctx.strokeStyle = vgrad(ctx, -H * 1.1, H * 1.1, [
      [0, "white", 0.24 * slim],
      [0.42, "white", 0.04],
      [0.78, "cool", 0.05],
      [1, "cool", 0.18 * slim],
    ]);
    ctx.lineWidth = Math.max(0.6, L * 0.011);
    ctx.stroke();

    // Skin is never one flat tone. A few soft irregular patches of pigment, at
    // an alpha you cannot point at, are what stop a smooth gradient reading as
    // plastic. Seeded off the species, so a fish keeps its own mottling.
    const detail0 = this.detail || 1;
    const Ld0 = L * detail0;
    let seed = 0;
    for (let i = 0; i < this.species.length; i++) seed = (seed * 31 + this.species.charCodeAt(i)) % 9973;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < (L * (this.detail || 1) > 90 ? 4 : 0); i++) {
      const mx = (rnd() - 0.5) * L * 0.6;
      const my = (rnd() - 0.5) * H * 1.05;
      const mr = L * (0.09 + rnd() * 0.13);
      ctx.fillStyle = glow(ctx, mx, my, 0, mr, [
        [0, rnd() < 0.55 ? "shade" : "lamp", 0.05],
        [1, "shade", 0],
      ]);
      ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    }

    // Scales, embossed rather than sketched. Three things separate a scale field
    // that reads as skin from one that reads as wire mesh: it starts behind the
    // gill cover instead of running over the face, it thins towards the back and
    // the belly the way the light does, and its lit edges are weaker than its
    // shadowed ones. This one is banded top to bottom for that falloff, so the
    // whole flank is six strokes rather than one flat grid.
    // Skin, finer than the scales. A fish's pigment is not uniform — small dark
    // and pale cells sit under the surface — and at 1:1 a smooth gradient is
    // what reads as plastic. One path of device-sized dots, seeded off the
    // species so a fish keeps its own grain, and skipped at tank size.
    // Where the species has drawn a black bar, no grain and no lit scale edge
    // may fall on it: over black they are white stipple, and stipple reads as
    // dust on glass, not pigment.
    const darkSpan = this.dark;
    const paleSpan = this.pale;
    const onDark = (x) => {
      if (!darkSpan) return false;
      for (const [a, b] of darkSpan) if (x > a && x < b) return true;
      return false;
    };
    const onPaleSpan = (x) => {
      for (const [a, b] of paleSpan) if (x > a && x < b) return true;
      return false;
    };
    if (Ld0 > 110) {
      const n = Math.min(620, Math.round(Ld0 * 0.42));
      const r = Math.max(0.45, 1.05 / detail0);
      const dot = (colour, count, size) => {
        ctx.fillStyle = colour;
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const gx = (rnd() - 0.5) * L * 0.9;
          const gy = (rnd() - 0.5) * H * 1.72;
          const gr = r * size * (0.5 + rnd());
          // Grain is pigment cells showing through lit skin. On a black bar
          // there is nothing to see through, and on a white one the same dots
          // are dirt: both are skipped.
          if (onDark(gx)) continue;
          if (paleSpan && onPaleSpan(gx)) continue;
          ctx.moveTo(gx + gr, gy);
          ctx.arc(gx, gy, gr, 0, TAU);
        }
        ctx.fill();
      };
      dot(lit("shade", 0.05), n, 1);
      dot(lit("lamp", 0.055), Math.round(n * 0.6), 0.8);
    }

    const density = S.scale === undefined ? 1 : S.scale;
    // `detail` is how many device pixels this fish is being painted at. A still
    // export asks for more rows and columns, so a 60-pixel fish carries the
    // same scale density as a 180-pixel one.
    const detail = this.detail || 1;
    const Ld = L * detail;
    if (density > 0 && Ld > 24) {
      // Scales are sized in *device* pixels, not in body lengths: a fish 1800
      // device pixels long wants a fine field, not eighteen big scallops. The
      // species' scale size nudges that target; the caps keep an 8K export from
      // turning into a thousand-path mask.
      const x0 = -L * 0.31;
      const x1 = L * 0.3;
      // In CSS pixels: at tank size the scales are a fraction of the body; in a
      // still they are held to a fixed device size, so the 8K file gets texture
      // rather than a handful of big scallops.
      const target = clamp(
        Math.min(0.035 * L, 9 / detail) * Math.max(0.7, Math.min(1.8, density)),
        (L * detail < 120 ? L * 0.055 : 1.1),
        L * 0.06
      );
      const cols = Math.max(4, Math.min(64, Math.round((x1 - x0) / target)));
      const stepX = (x1 - x0) / cols;
      // Rows sit closer together than the columns are wide, so each row of
      // scales lies over the roots of the row above it — shingled, the way they
      // grow. Spaced evenly in both directions they read as knitted fabric.
      const rows = Math.max(4, Math.min(62, Math.round((H * 1.02) / (stepX * 0.6))));
      const rowH = (H * 1.02) / rows;
      const r = stepX * 0.62;
      const tone = 0.034 + 0.012 * Math.min(2, density);
      const bands = [
        [0, Math.ceil(rows * 0.3), 0.72],
        [Math.ceil(rows * 0.3), Math.ceil(rows * 0.72), 1],
        [Math.ceil(rows * 0.72), rows, 0.58],
      ];
      // Each band is a single path: every scale is a subpath, so a whole band
      // of the flank costs one stroke. The arcs are wide and shallow — a scale
      // is a flattened crescent, not a circle, and a row of circles reads as
      // bubbles at 8K.
      const pale = this.pale;
      const onPale = (x) => {
        if (!pale) return false;
        for (const [a, b] of pale) if (x > a && x < b) return true;
        return false;
      };
      const grid = (from, to, pass, paleOnly = false) => {
        ctx.beginPath();
        for (let row = from; row < to; row++) {
          const y = -H * 0.56 + row * rowH;
          const offset = (row % 2) * stepX * 0.5;
          for (let x = x0 + offset; x < x1; x += stepX) {
            // The shadow of a scale is its relief on coloured skin; on a pale
            // band the same stroke at full strength is a grey mesh laid over
            // white, so it is drawn there at a third of the strength instead.
            if (onPale(x) !== paleOnly) continue;
            // The shadow of a scale deepens black skin; the lit edge on top of
            // it is the stipple, so only the shadow pass runs inside a bar.
            if (pass === 1 && onDark(x)) continue;
            const bow = Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * rowH * 0.22;
            const wander = Math.sin(row * 2.3 + x * 0.7) * stepX * 0.13;
            const a0 = Math.PI * 1.06;
            const a1 = Math.PI * 1.94;
            const jitter = 0.92 + 0.12 * Math.sin(row * 1.7 + (pass ? 0.6 : 0));
            const sr = (pass === 0 ? r : r * 0.84) * jitter;
            const cy = (pass === 0 ? y : y - r * 0.26) - bow;
            const ry = sr * 0.6;
            const sx = x + wander;
            ctx.moveTo(sx + Math.cos(a0) * sr, cy + Math.sin(a0) * ry);
            ctx.ellipse(sx, cy, sr, ry, 0, a0, a1);
          }
        }
        ctx.stroke();
      };
      // The stroke colours depend only on the species' scale density, so they are
      // built once and kept: six template strings and six colour parses per fish
      // per frame is real allocation churn for a value that never changes.
      const tones =
        this._scaleTones && this._scaleTones.tone === tone
          ? this._scaleTones
          : (this._scaleTones = {
              tone,
              dark: bands.map(([, , a]) => lit("shade", tone * 1.4 * a)),
              light: bands.map(([, , a]) => lit("white", tone * 0.8 * a)),
              faint: bands.map(([, , a]) => lit("shade", tone * 0.55 * a)),
            });
      ctx.lineWidth = Math.max(0.28, L * 0.0028);
      for (let i = 0; i < bands.length; i++) {
        ctx.strokeStyle = tones.dark[i];
        grid(bands[i][0], bands[i][1], 0, false);
      }
      // The pale-band pass is for the export: at tank size the band is a few
      // pixels wide and the mesh it removes is invisible.
      if (this.pale && Ld > 64) {
        for (let i = 0; i < bands.length; i++) {
          ctx.strokeStyle = tones.faint[i];
          grid(bands[i][0], bands[i][1], 0, true);
        }
      }
      // The lit edge is a highlight, not structure: skip it on small fish,
      // where it costs a whole second pass and disappears at 1:1 anyway.
      if (Ld > 64) {
        ctx.lineWidth = Math.max(0.24, L * 0.0022);
        for (let i = 0; i < bands.length; i++) {
          ctx.strokeStyle = tones.light[i];
          grid(bands[i][0], bands[i][1], 1);
        }
        if (this.pale && Ld > 64) {
          for (let i = 0; i < bands.length; i++) {
            ctx.strokeStyle = tones.faint[i];
            grid(bands[i][0], bands[i][1], 1, true);
          }
        }
      }
      // A few scales catch the lamp and flash. One small point on the leading
      // edge of every other scale in the lit band: the only cue in the field
      // that says wet rather than embossed, and the one that reads at 1:1.
      if (Ld > 120) {
        ctx.fillStyle = lit("lamp", 0.11);
        ctx.beginPath();
        for (let row = bands[1][0]; row < bands[1][1]; row++) {
          const y = -H * 0.56 + row * rowH;
          const offset = (row % 2) * stepX * 0.5;
          for (let x = x0 + offset; x < x1; x += stepX * 2) {
            // A flash of lamp on a scale is a highlight: on a black bar it is a
            // pale dot in a regular lattice, which is the stipple exactly.
            if (onDark(x)) continue;
            const bow = Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * rowH * 0.22;
            const sr = r * 0.22;
            const sy = y - bow - r * 0.36;
            ctx.moveTo(x + stepX * 0.14 + sr, sy);
            ctx.arc(x + stepX * 0.14, sy, sr, 0, TAU);
          }
        }
        ctx.fill();
      }
    }

    // The fins stand behind the body, so the flank is a little darker right
    // where the dorsal and the anal fin leave it. Without this the fins read as
    // stuck on top of the fish rather than growing out from under it.
    // Clipped to the body: an unclipped rect of shade paints a grey band across
    // the water above the fish's back and cuts a straight line down its flank.
    ctx.save();
    this.bodyPath(ctx, L, H, bend, snout, S.boxy);
    ctx.clip();
    ctx.fillStyle = vgrad(ctx, -H * 1.1, -H * 0.62, [
      [0, "shade", 0.22],
      [1, "shade", 0],
    ]);
    ctx.fillRect(-L * 0.5, -H * 1.14, L, H * 0.56);
    ctx.fillStyle = vgrad(ctx, H * 1.02, H * 0.56, [
      [0, "shade", 0.18],
      [1, "shade", 0],
    ]);
    ctx.fillRect(-L * 0.5, H * 0.52, L, H * 0.55);
    ctx.restore();

    // Light passing *through* the body rather than off it: the thin lower flank
    // of a small fish glows warm just inside its own edge, which is the cue
    // that says flesh instead of paint.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = vgrad(ctx, H * 0.12, H * 0.92, [
      [0, "flesh", 0],
      [0.62, "flesh", 0.02],
      [1, "flesh", 0.045],
    ]);
    ctx.fillRect(-L * 0.36, H * 0.06, L * 0.86, H * 0.95);
    ctx.restore();

    ctx.restore();
  }

  // The gill cover. A fish's cheek is a plate lying over the flank, so what the
  // eye reads is three things: the rounded cheek it covers, the shadow the plate
  // throws back along its edge, and the lit rim of that edge. Drawn as a flat
  // grey wedge — which is what this used to be — it leaves a straight line
  // across the face at 1:1, the exact artefact that says "vector fish".
  operculum(ctx, L, H, bend, S, snout) {
    ctx.save();
    this.bodyPath(ctx, L, H, bend, snout, S.boxy);
    ctx.clip();

    // The opercular pump: the plate lifts off the gills and settles back on
    // every breath. A couple of tenths of a pixel at tank size, half a pixel at
    // 1:1 — enough that the cheek is working rather than painted on.
    const pump = Math.sin(this.gill || 0) * (0.006 + Math.min(1, this.swim || 0) * 0.003);

    // The plate edge: a comma from the nape behind the eye, sweeping back and
    // down to the throat. `k` slides the same curve along the body, so the
    // shadow, the edge and its highlight are one shape at three offsets.
    const edge = (k) => {
      const x = L * (k + pump);
      ctx.beginPath();
      ctx.moveTo(x + L * 0.32, -H * 0.56);
      ctx.bezierCurveTo(x + L * 0.295, -H * 0.24, x + L * 0.275, H * 0.1, x + L * 0.28, H * 0.4);
      ctx.quadraticCurveTo(x + L * 0.282, H * 0.54, x + L * 0.3, H * 0.6);
    };

    // How much of the cheek is lit. The plate bulges, so it is brightest a
    // little above its middle and darkens into the jaw and the throat. Small on
    // purpose: a cheek highlight that reaches the middle of the body stops
    // reading as a cheek.
    ctx.fillStyle = glow(ctx, L * 0.3, -H * 0.24, H * 0.01, L * 0.12, [
      [0, "lamp", 0.06],
      [0.6, "lamp", 0.02],
      [1, "shade", 0],
    ]);
    ctx.fillRect(L * 0.08, -H * 1.05, L * 0.46, H * 2.1);

    // The plate is the fish's own skin, not a grey panel laid over it. What
    // describes it is its edge, the light on its curve and the shadow it casts:
    // a translucent fill here turns every cheek a washed-out grey at 1:1. The
    // light is a soft patch with no boundary of its own — clipped to a polygon
    // it leaves a straight vertical step across the head, which is its own
    // artefact at 1:1.
    ctx.fillStyle = glow(ctx, L * 0.3, -H * 0.24, H * 0.01, L * 0.2, [
      [0, "lamp", 0.05],
      [0.6, "lamp", 0.016],
      [1, "shade", 0],
    ]);
    ctx.fillRect(-L * 0.4, -H * 1.2, L * 1.3, H * 2.4);

    // Both the shadow and the edge are gradient strokes: a gill cover meets the
    // nape and the throat, so its line has to fade out at both ends. A stroke of
    // one alpha stops dead at the top of the cheek, which is its own artefact.
    const fade = (a) => {
      const g = ctx.createLinearGradient(0, -H * 0.6, 0, H * 0.64);
      g.addColorStop(0, lit("cool", 0));
      g.addColorStop(0.22, lit("cool", a));
      g.addColorStop(0.78, lit("cool", a));
      g.addColorStop(1, lit("cool", 0));
      return g;
    };

    // The shadow the plate throws back over the flank: a soft band along the
    // edge, not a wash over the whole head. This is what seats the plate on the
    // body instead of in front of it.
    ctx.strokeStyle = lit("shade", 0.07);
    ctx.lineWidth = Math.max(0.7, L * 0.0095);
    // Butt caps: a round cap on a curve that starts inside the body leaves a
    // visible dot at the nape and another at the throat.
    ctx.lineCap = "butt";
    edge(-0.014);
    ctx.stroke();

    // The edge itself, then the lit rim just ahead of it.
    edge(0);
    ctx.strokeStyle = fade(0.3);
    ctx.lineWidth = Math.max(0.42, L * 0.0055);
    ctx.stroke();

    edge(0.007);
    const rimLit = vgrad(ctx, -H * 0.6, H * 0.64, [
      [0, "white", 0],
      [0.24, "white", 0.17],
      [0.7, "white", 0.13],
      [1, "white", 0],
    ]);
    ctx.strokeStyle = rimLit;
    ctx.lineWidth = Math.max(0.32, L * 0.004);
    ctx.stroke();

    // A short preopercle crease under the plate, the way a sunfish's cheek
    // folds into its throat.
    ctx.beginPath();
    ctx.moveTo(L * 0.3, H * 0.58);
    ctx.quadraticCurveTo(L * 0.24, H * 0.72, L * 0.12, H * 0.78);
    ctx.strokeStyle = lit("cool", 0.1);
    ctx.lineWidth = Math.max(0.35, L * 0.0042);
    ctx.stroke();

    // The gill slit itself, just inside the plate edge: a short dark opening
    // where the water leaves the body.
    ctx.beginPath();
    ctx.moveTo(L * 0.285, H * 0.24);
    ctx.quadraticCurveTo(L * 0.272, H * 0.36, L * 0.288, H * 0.46);
    ctx.strokeStyle = lit("shade", 0.22);
    ctx.lineWidth = Math.max(0.35, L * 0.004);
    ctx.stroke();

    // The branchiostegal folds: the gill membrane under the plate gathers into a
    // few short rays that run down to the throat. That is what a fish shows at
    // its jaw — rakers, which sit behind the cover, are never visible.
    if (L * (this.detail || 1) > 140) {
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const t = i / 2;
        ctx.moveTo(L * (0.285 - t * 0.012), H * (0.42 + t * 0.05));
        ctx.quadraticCurveTo(
          L * (0.26 - t * 0.02),
          H * (0.56 + t * 0.03),
          L * (0.2 - t * 0.03),
          H * (0.66 + t * 0.02)
        );
      }
      ctx.strokeStyle = lit("shade", 0.1);
      ctx.lineWidth = Math.max(0.3, L * 0.003);
      ctx.stroke();
    }

    // Pectoral shadow under the gill plate gives the flank its roundness.
    ctx.fillStyle = glow(ctx, L * 0.24, H * 0.16, 0, H * 0.62, [
      [0, "cool", 0.09],
      [1, "cool", 0],
    ]);
    ctx.fillRect(L * 0.02, -H, L * 0.38, H * 2);

    // Lateral line: faint, from behind the gill to the wrist of the tail.
    ctx.beginPath();
    ctx.moveTo(L * 0.18, -H * 0.18);
    ctx.bezierCurveTo(L * 0.02, -H * 0.3, -L * 0.16, -H * 0.26, -L * 0.32, -H * 0.08);
    ctx.strokeStyle = lit("white", 0.085);
    ctx.lineWidth = Math.max(0.3, L * 0.0026);
    ctx.stroke();

    // Pores along it: the lateral line is a row of sense organs, not a stripe.
    if (L > 22) {
      const n = this.detail > 1 ? 14 : 9;
      ctx.fillStyle = lit("white", 0.1);
      ctx.beginPath();
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const px = L * 0.18 - t * L * 0.5;
        const py = -H * 0.18 - Math.sin(t * Math.PI) * H * 0.09 + t * H * 0.1;
        ctx.moveTo(px + L * 0.0032, py);
        ctx.arc(px, py, Math.max(0.35, L * 0.0032), 0, TAU);
      }
      ctx.fill();
    }

    ctx.restore();
  }

  head(ctx, L, H, bend, S, snout) {
    // A beak carries the eye at the back of the skull, where the snout meets it:
    // the further the beak runs forward the less of the head the eye owns, and
    // on a gar it is the whole of the face.
    const ex =
      (this._beak ? L * 0.31 : L * 0.32 + snout * 0.3 - clamp(this.turn * 0.16, -0.7, 0.7) * L * 0.05) +
      this.shape.eyeX * L;
    const ey = -H * 0.3 - this.shape.eyeY * L;
    // A deep-bodied fish carries a smaller-looking eye than a slim one, the way
    // a butterflyfish does against a wrasse, and `shape.eye` lets a species
    // nudge its own. The size still bottoms out at a readable dot.
    const depthRatio = H / Math.max(1, L);
    const depthEye = clamp(1 - (depthRatio - 0.17) * 1.4, 0.8, 1.12);
    let eyeR = Math.max(1, L * (this._beak ? 0.034 : 0.042) * clamp(depthEye * this.shape.eye, 0.5, 1.6));
    // A pipefish and a garden eel have a head barely deeper than the shared
    // eye, so the shared size puts a bead on a wire. Cap it by the head depth.
    if (this.shape.form === "pipefish" || this.shape.form === "eel") {
      eyeR = Math.min(eyeR, Math.max(1.4, H * 0.34));
    }

    // A dark mask over the snout (raccoon butterfly, lemonpeel) or a stripe
    // through the eye (royal gramma) is drawn under the eye, clipped to the
    // head, so the eye itself stays crisp on top of it.
    if (S.faceMask || S.eyestripe) {
      ctx.save();
      this.bodyPath(ctx, L, H, bend, snout, S.boxy);
      ctx.clip();

      if (S.faceMask) {
        const mask = ctx.createRadialGradient(L * 0.38, -H * 0.1, H * 0.1, L * 0.38, -H * 0.1, L * 0.42);
        mask.addColorStop(0, S.faceMask);
        mask.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = mask;
        ctx.fillRect(L * 0.08, -H * 1.2, L * 0.5, H * 2.4);
      }

      if (S.eyestripe) {
        ctx.beginPath();
        ctx.moveTo(ex - eyeR * 1.8, -H * 1.1);
        ctx.lineTo(ex + eyeR * 0.6, -H * 1.1);
        ctx.lineTo(ex + eyeR * 0.2, H * 1.1);
        ctx.lineTo(ex - eyeR * 2.1, H * 1.1);
        ctx.closePath();
        ctx.fillStyle = "rgba(16, 12, 24, 0.5)";
        ctx.fill();
      }

      ctx.restore();
    }

    // The eye. A fish eye is a wet sphere set in the skull, nearly all iris: it
    // used to be a white ring with a black dot in it, which is the single most
    // cartoon thing a drawn fish can have. What replaces it: a socket shadow, a
    // sphere that goes dark at its rim, a thin iris round a large pupil, one
    // tight specular and one faint one.
    const socket = ctx.createRadialGradient(ex, ey, eyeR * 0.82, ex, ey, eyeR * 1.85);
    socket.addColorStop(0, lit("cool", 0));
    socket.addColorStop(0.55, lit("cool", 0.1));
    socket.addColorStop(1, lit("cool", 0));
    ctx.fillStyle = socket;
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR * 1.85, 0, TAU);
    ctx.fill();

    const ball = ctx.createRadialGradient(
      ex - eyeR * 0.26,
      ey - eyeR * 0.3,
      eyeR * 0.06,
      ex,
      ey,
      eyeR * 1.08
    );
    ball.addColorStop(0, "rgba(250, 254, 254, 0.92)");
    ball.addColorStop(0.34, "rgba(206, 234, 238, 0.72)");
    ball.addColorStop(0.78, "rgba(60, 86, 92, 0.85)");
    ball.addColorStop(1, "rgba(10, 22, 28, 0.95)");
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR * 1.08, 0, TAU);
    ctx.fillStyle = ball;
    ctx.fill();

    // Iris: a bright ring around a big dark pupil, not a pale disc with a dot on
    // it. The ring is where the eye carries its species colour; the pupil is
    // more than half the eye, which is what stops it reading as a cartoon.
    const iris = ctx.createRadialGradient(
      ex - eyeR * 0.1,
      ey - eyeR * 0.14,
      eyeR * 0.5,
      ex,
      ey,
      eyeR * 1.0
    );
    iris.addColorStop(0, "#04090c");
    iris.addColorStop(0.62, "#04090c");
    iris.addColorStop(0.72, S.eye || "rgba(206, 232, 236, 0.92)");
    iris.addColorStop(0.9, S.eye || "rgba(206, 232, 236, 0.92)");
    iris.addColorStop(1, "rgba(10, 26, 32, 0.94)");
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR * 0.99, 0, TAU);
    ctx.fillStyle = iris;
    ctx.fill();

    cc(ctx, ex, ey, eyeR * 0.6, "#03080b");

    // A thin crescent of light caught in the front of the iris, the way a lens
    // in water catches it.
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR * 0.82, Math.PI * 0.18, Math.PI * 0.42);
    ctx.strokeStyle = "rgba(236, 252, 255, 0.3)";
    ctx.lineWidth = Math.max(0.25, eyeR * 0.1);
    ctx.stroke();

    // Iris fibres, only in the ring between pupil and rim.
    if (L > 26) {
      ctx.save();
      ctx.strokeStyle = "rgba(240, 252, 255, 0.1)";
      ctx.lineWidth = Math.max(0.25, eyeR * 0.055);
      const spokes = 14;
      ctx.beginPath();
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * TAU + 0.26;
        ctx.moveTo(ex + Math.cos(a) * eyeR * 0.68, ey + Math.sin(a) * eyeR * 0.68);
        ctx.lineTo(ex + Math.cos(a) * eyeR * 0.92, ey + Math.sin(a) * eyeR * 0.92);
      }
      ctx.stroke();
      ctx.restore();
    }

    // A wet surface has one small, hard highlight and a much fainter bounce; the
    // two soften the whole eye and nothing else does.
    cc(ctx, ex - eyeR * 0.3, ey - eyeR * 0.34, eyeR * 0.2, lit("white", 0.96));
    cc(ctx, ex + eyeR * 0.34, ey + eyeR * 0.3, eyeR * 0.1, "rgba(226, 246, 250, 0.3)");

    // The upper lid: a dark crease where the skin folds over the top of the eye.
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR * 1.08, Math.PI * 1.04, Math.PI * 1.96);
    ctx.strokeStyle = lit("shade", 0.42);
    ctx.lineWidth = Math.max(0.35, eyeR * 0.14);
    ctx.stroke();

    // The cornea: a dome over the whole eye. As a broad, very faint flare over
    // the top third it is what makes an eye read as wet rather than as shiny.
    if (L > 20) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(ex, ey, eyeR * 1.02, 0, TAU);
      ctx.clip();
      ctx.fillStyle = glow(ctx, ex - eyeR * 0.2, ey - eyeR * 0.5, 0, eyeR * 1.35, [
        [0, "lamp", 0.17],
        [1, "lamp", 0],
      ]);
      ctx.fillRect(ex - eyeR, ey - eyeR, eyeR * 2, eyeR * 2);
      ctx.restore();
    }

    // A nostril: one small pit on the snout. Tiny, but without it a face
    // reads as a cartoon eye stuck on a shape.
    if (L > 24) {
      ctx.beginPath();
      ctx.ellipse(
        ex + L * 0.095,
        ey + H * 0.19,
        Math.max(0.4, L * 0.008),
        Math.max(0.3, L * 0.005),
        0.3,
        0,
        TAU
      );
      ctx.fillStyle = "rgba(12, 26, 32, 0.42)";
      ctx.fill();
    }

    // Breathing barely parts the jaws; a pellet in the water opens them wide.
    const breath = 0.5 + 0.5 * Math.sin(this.gill || this.phase);
    const open = 0.18 + breath * 0.22 + (this.feedPulse || 0) * 1.05;
    const mouthX = L * 0.5 + snout;
    // `shape.jaw` turns the mouth up (a surface feeder) or down (a grazer and
    // a bottom feeder); level is the old position.
    const mouthY = H * 0.06 + this.shape.jaw * H * 0.18 + this.shape.mouthY * L;

    // A gar's mouth is the seam of its beak, drawn with the beak. Two lips at
    // the tip of a needle would be the one thing that gives it away.
    if (this._beak) return;

    // A feeding or striking fish opens a real mouth, not just a longer crease.
    // The cavity is only visible when the jaw is working, so a resting fish
    // keeps a closed profile.
    const gape = clamp(((this.feedPulse || 0) - 0.18) / 0.82, 0, 1);
    if (gape > 0.02) {
      ctx.save();
      ctx.translate(mouthX - L * 0.02, mouthY + H * 0.075);
      ctx.rotate(-0.18);
      ctx.beginPath();
      ctx.ellipse(0, 0, L * (0.012 + 0.038 * gape), L * (0.006 + 0.022 * gape), 0, 0, TAU);
      ctx.fillStyle = "rgba(28, 9, 8, 0.88)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 218, 196, 0.2)";
      ctx.lineWidth = Math.max(0.3, L * 0.003);
      ctx.stroke();
      ctx.restore();
    }

    // Jaw line first, then the lips: a small beak, not a slash.
    ctx.beginPath();
    ctx.moveTo(mouthX, mouthY - L * 0.004);
    ctx.quadraticCurveTo(L * 0.44 + snout * 0.6, mouthY + L * 0.026 + open * L * 0.01, L * 0.4, mouthY + H * 0.26);
    ctx.strokeStyle = "rgba(30, 14, 8, 0.4)";
    ctx.lineWidth = Math.max(0.45, L * 0.009);
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(mouthX - L * 0.003, mouthY - L * 0.003);
    ctx.lineTo(mouthX - L * 0.04, mouthY + L * 0.003 + open * L * 0.008);
    ctx.strokeStyle = "rgba(255, 236, 224, 0.3)";
    ctx.lineWidth = Math.max(0.35, L * 0.007);
    ctx.stroke();

    if (snout > L * 0.01) {
      ctx.beginPath();
      ctx.arc(L * 0.42 + snout * 0.55, -H * 0.1, Math.max(0.3, L * 0.006), 0, TAU);
      ctx.fillStyle = "rgba(30, 20, 16, 0.36)";
      ctx.fill();
    }

    // Catfish barbels: sweep forward and down from the corner of the mouth.
    if (S.barbels) {
      const n = S.barbels;
      const bx = L * 0.46 + snout;
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0 : i / (n - 1);
        const y0 = H * (0.04 + t * 0.22);
        const len = L * (0.34 - t * 0.14);
        ctx.beginPath();
        ctx.moveTo(bx - L * 0.03, y0);
        ctx.quadraticCurveTo(bx + len * 0.62, y0 + len * 0.16, bx + len * 0.26, y0 + len * 0.66);
        ctx.strokeStyle = "rgba(44, 32, 22, 0.78)";
        ctx.lineWidth = Math.max(0.45, L * 0.0075);
        ctx.lineCap = "round";
        ctx.stroke();
      }
    }
  }

  // A vertical marking: a clown's pale band, a heniochus' dark bar. Both are
  // pigment in skin, and skin wraps a cylinder — so the marking is widest where
  // the flank faces you and narrows as the body turns away at the back and the
  // belly, and its centre drifts back over the shoulder. Straight vertical
  // edges are a strip of tape laid on a fish; these follow the wrap.
  //
  // The soft edge is nested shells of the same shape, not a horizontal
  // gradient: a gradient is pinned to x, so where the marking narrows at the
  // back and the belly the shape's own edge samples the pale end of the ramp
  // and the top of every bar goes grey. Geometry follows the wrap; a gradient
  // painted through it does not.
  stripe(ctx, L, H, cxr, wr, spec, paint) {
    const cx = cxr * L;
    const bw = wr * L;
    const N = 14;
    const yAt = (t) => t * H * spec.reach;
    const xAt = (side, t, k) => {
      const wrap = Math.sqrt(Math.max(0.04, 1 - spec.wrap * t * t));
      return cx + side * bw * wrap * k + spec.lean * bw * t * t;
    };
    const shape = (k) => {
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const t = -1 + (2 * i) / N;
        if (i === 0) ctx.moveTo(xAt(-1, t, k), yAt(t));
        else ctx.lineTo(xAt(-1, t, k), yAt(t));
      }
      for (let i = N; i >= 0; i--) {
        const t = -1 + (2 * i) / N;
        ctx.lineTo(xAt(1, t, k), yAt(t));
      }
      ctx.closePath();
    };
    const was = ctx.globalAlpha;
    // At tank size the outermost shell of a 40-pixel marking is sub-pixel; the
    // still keeps all three, the live view drops the one that never shows.
    const shells = L > 90 ? spec.shells : spec.shells.slice(-2);
    for (const [k, a] of shells) {
      shape(k);
      ctx.globalAlpha = was * a;
      ctx.fillStyle = paint(1);
      ctx.fill();
    }
    ctx.globalAlpha = was;
  }

  // ---- markings -----------------------------------------------------------
  markings(ctx, L, H, bend, S, snout) {
    if (!S.pattern || S.pattern === "none") return;

    ctx.save();
    this.bodyPath(ctx, L, H, bend, snout, S.boxy);
    ctx.clip();

    this.pale = null;
    this.dark = null;
    if (S.pattern === "bands" || S.pattern === "bars") {
      // A pale clown band and a black heniochus bar are the same pigment at
      // different widths, colours and edge softness, so they share one builder
      // and one path. As two blocks they drifted apart every time one was tuned
      // — one of them had picked up a flare towards the back that merged the
      // bars into a grey cloud.
      const spec = STRIPE[S.pattern];
      const paint =
        S.pattern === "bands"
          ? (a) => lit("lamp", a)
          : (a) => (a ? S.barColor || "rgba(16, 22, 28, 0.8)" : "rgba(0, 0, 0, 0)");
      const list = (S.pattern === "bands" ? S.bands : S.bars) || [];
      for (const [cxr, wr] of list) this.stripe(ctx, L, H, cxr, wr, spec, paint);
      // A dark bar is pigment in the skin, not a smoked panel: its species
      // colour carries its own alpha, so it is laid twice. Once, the body's
      // colour and the scale field read straight through it.
      if (S.pattern === "bars") {
        for (const [cxr, wr] of list) this.stripe(ctx, L, H, cxr, wr, spec, paint);
      }
      // Where the skin is pale the scale field has to change character: white
      // pigment sits under a translucent scale, so what the eye reads there is
      // the lit edge and not the shadow. Left alone, the shadow mesh greys a
      // clown's bar out until it looks like a frosted strip.
      this.pale = S.pattern === "bands" ? list.map(([cxr, wr]) => [cxr * L - wr * L * 0.92, cxr * L + wr * L * 0.92]) : null;
      // A dark bar is pigment too, and the skin passes have to know where it is:
      // a lit scale edge or a grain dot over black is stipple, and stipple is
      // what made the bars look like dusty glass instead of skin.
      this.dark = S.pattern === "bars" ? list.map(([cxr, wr]) => [cxr * L - wr * L * 0.9, cxr * L + wr * L * 0.9]) : null;
    } else if (S.pattern === "lines") {
      ctx.strokeStyle = S.barColor || "rgba(24, 12, 50, 0.72)";
      ctx.lineWidth = Math.max(0.45, L * 0.011);
      for (const [cxr] of S.bars || []) {
        const y = cxr * H * 1.5;
        ctx.beginPath();
        ctx.moveTo(-L * 0.42, y);
        ctx.quadraticCurveTo(0, y * 0.92, L * 0.36, y * 1.04);
        ctx.stroke();
      }
    } else if (S.pattern === "palette") {
      // the regal tang's dark "painter's palette" marking
      ctx.beginPath();
      ctx.moveTo(-L * 0.02, -H * 0.9);
      ctx.bezierCurveTo(-L * 0.3, -H * 0.6, -L * 0.34, H * 0.2, -L * 0.16, H * 0.7);
      ctx.bezierCurveTo(-L * 0.06, H * 0.4, -L * 0.01, 0, -L * 0.02, -H * 0.9);
      ctx.closePath();
      ctx.fillStyle = "rgba(8, 16, 44, 0.86)";
      ctx.fill();
    } else if (S.pattern === "speckle") {
      // livebearers and killies: fine dark speckling over the flanks
      ctx.fillStyle = S.speckle || "rgba(28, 34, 38, 0.5)";
      for (let i = 0; i < 30; i++) {
        const a = i * 2.39996;
        const r = Math.sqrt((i + 0.5) / 30);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * L * 0.34, Math.sin(a) * r * H * 0.78, L * (0.006 + 0.008 * (((i * 7) % 4) / 4)), 0, TAU);
        ctx.fill();
      }
    } else if (S.pattern === "mottle") {
      ctx.fillStyle = "rgba(240, 190, 90, 0.5)";
      for (let i = 0; i < 24; i++) {
        const a = i * 2.39996;
        const r = Math.sqrt((i + 0.5) / 24);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * L * 0.32, Math.sin(a) * r * H * 0.78, L * (0.01 + 0.01 * (((i * 7) % 5) / 5)), 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(40, 110, 120, 0.36)";
      for (let i = 0; i < 12; i++) {
        const a = i * 1.7 + 1;
        const r = Math.sqrt((i + 0.5) / 12);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * L * 0.28, Math.sin(a) * r * H * 0.66, L * 0.008, 0, TAU);
        ctx.fill();
      }
    } else if (S.pattern === "ganoid") {
      // Gars wear diamond ganoid scales in diagonal rows: a fine crosshatch,
      // not a stipple. The rows are what make a gar look armoured rather than
      // dusty, and the flank spots of a spotted gar sit inside them.
      const step = Math.max(1.8, H * 0.3);
      ctx.strokeStyle = S.scaleLine || "rgba(26, 34, 18, 0.18)";
      ctx.lineWidth = Math.max(0.25, L * 0.0022);
      ctx.beginPath();
      for (let k = -20; k < 20; k++) {
        const x = k * step;
        ctx.moveTo(x, -H * 1.3);
        ctx.lineTo(x + H * 2.6, H * 1.3);
        ctx.moveTo(x, H * 1.3);
        ctx.lineTo(x + H * 2.6, -H * 1.3);
      }
      ctx.stroke();
      if (S.spots) {
        ctx.fillStyle = S.spots;
        for (let r = 0; r < 7; r++) {
          for (let c = 0; c < 3; c++) {
            const x = -L * 0.3 + r * L * 0.095 + (c % 2) * L * 0.045;
            const y = H * (c === 0 ? -0.62 : c === 1 ? -0.05 : 0.58) + H * 0.1 * Math.sin(r);
            const rr = Math.max(0.6, L * (0.008 + 0.003 * ((r + c) % 3)));
            ctx.beginPath();
            ctx.ellipse(x, y, rr * 1.5, rr, 0, 0, TAU);
            ctx.fill();
          }
        }
      }
    } else if (S.pattern === "sheen") {
      const sheen = ctx.createLinearGradient(0, -H * 1.2, 0, H * 0.1);
      sheen.addColorStop(0, "rgba(235, 255, 255, 0.18)");
      sheen.addColorStop(1, "rgba(235, 255, 255, 0)");
      ctx.fillStyle = sheen;
      ctx.fillRect(-L * 0.5, -H * 1.4, L, H * 1.6);
      if (L > 22) {
        ctx.strokeStyle = "rgba(232, 255, 255, 0.1)";
        ctx.lineWidth = Math.max(0.3, L * 0.005);
        for (let row = 0; row < 3; row++) {
          const y = -H * 0.2 + row * H * 0.28;
          for (let i = 0; i < 5; i++) {
            ctx.beginPath();
            ctx.arc(-L * 0.2 + i * L * 0.1, y, L * 0.045, Math.PI * 0.15, Math.PI * 0.85);
            ctx.stroke();
          }
        }
      }
    }

    // A species-defining patch at the tail wrist (the Achilles tang's saddle).
    if (S.tailPatch) this.peduncle(ctx, L, H, S);

    // The ocellus on a peacock bass's tail wrist: a pale halo round a dark disc.
    if (S.eyeSpot) {
      const ex = -L * 0.26; // on the caudal peduncle: further back falls past the body
      ctx.beginPath();
      ctx.arc(ex, 0, H * 0.23, 0, TAU);
      ctx.fillStyle = "rgba(250, 246, 226, 0.92)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex, 0, H * 0.14, 0, TAU);
      ctx.fillStyle = "rgba(26, 22, 14, 0.88)";
      ctx.fill();
    }

    ctx.restore();
  }

  // The thin dark outline that keeps a fish readable against the water.
  rim(ctx, L, H, bend, S, snout) {
    this.bodyPath(ctx, L, H, bend, snout, S.boxy);
    ctx.strokeStyle = S.outline;
    ctx.lineWidth = Math.max(0.45, L * 0.0062);
    // Softened: a fish has no ink outline. What it has is a dark edge where the
    // body turns away, so the line stays for readability at tank size and gives
    // way to the shading at 1:1.
    ctx.globalAlpha *= 0.62;
    ctx.stroke();
    ctx.globalAlpha /= 0.62;
  }

  // ---- end-on views -------------------------------------------------------
  // A fish swimming at the glass is not a squashed side view: you see the
  // cross-section of its body, both eyes, the gill plates, the mouth and the
  // pectorals standing out on either side. The rear view is the same animal
  // from the other end, with the caudal fin nearest the camera. Both are built
  // from the species' own colours, fins and proportions, so a tang is a tall
  // oval, a gar a narrow one and a cowfish nearly round.
  facePath(ctx, W, H) {
    ctx.beginPath();
    ctx.moveTo(0, -H * 1.02);
    ctx.bezierCurveTo(-W * 0.58, -H * 1.02, -W * 0.98, -H * 0.7, -W, -H * 0.08);
    ctx.bezierCurveTo(-W * 1.01, H * 0.28, -W * 0.7, H * 0.66, -W * 0.32, H * 0.88);
    ctx.quadraticCurveTo(0, H * 1.02, W * 0.32, H * 0.88);
    ctx.bezierCurveTo(W * 0.7, H * 0.66, W * 1.01, H * 0.28, W, -H * 0.08);
    ctx.bezierCurveTo(W * 0.98, -H * 0.7, W * 0.58, -H * 1.02, 0, -H * 1.02);
    ctx.closePath();
  }

  // The eye, seen straight on. Same layers as the profile eye — socket, wet
  // ball, iris round a big pupil, one hard highlight — but its own builder, so
  // the two views cannot drift apart as one of them is tuned.
  eyeBall(ctx, x, y, r, S, outward = 0) {
    const socket = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 1.9);
    socket.addColorStop(0, lit("cool", 0));
    socket.addColorStop(0.55, lit("cool", 0.11));
    socket.addColorStop(1, lit("cool", 0));
    ctx.fillStyle = socket;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.9, 0, TAU);
    ctx.fill();

    const ball = ctx.createRadialGradient(x - r * 0.26, y - r * 0.3, r * 0.05, x, y, r * 1.06);
    ball.addColorStop(0, "rgba(176, 212, 218, 0.4)");
    ball.addColorStop(0.28, "rgba(70, 100, 108, 0.68)");
    ball.addColorStop(0.68, "rgba(18, 30, 36, 0.94)");
    ball.addColorStop(1, "rgba(6, 12, 16, 0.98)");
    ctx.beginPath();
    ctx.arc(x, y, r * 1.06, 0, TAU);
    ctx.fillStyle = ball;
    ctx.fill();

    // Both eyes sit on the sides of the head, so their pupils look outwards,
    // not straight ahead. Centred pupils are what turn a fish into a face.
    const px = x + outward * r * 0.16;
    const py = y + r * 0.03;
    const iris = ctx.createRadialGradient(px - r * 0.1, py - r * 0.12, r * 0.46, px, py, r);
    iris.addColorStop(0, "#04090c");
    iris.addColorStop(0.7, "#04090c");
    iris.addColorStop(0.8, S.eye || "rgba(206, 232, 236, 0.92)");
    iris.addColorStop(0.93, S.eye || "rgba(206, 232, 236, 0.92)");
    iris.addColorStop(1, "rgba(10, 26, 32, 0.94)");
    ctx.beginPath();
    ctx.arc(x, y, r * 0.99, 0, TAU);
    ctx.fillStyle = iris;
    ctx.fill();

    cc(ctx, px, py, r * 0.7, "#02070a");
    cc(ctx, x - r * 0.26, y - r * 0.3, r * 0.11, lit("white", 0.9));
    cc(ctx, x + r * 0.34, y + r * 0.3, r * 0.06, "rgba(226, 246, 250, 0.26)");

    ctx.beginPath();
    ctx.arc(x, y, r * 1.06, Math.PI * 1.04, Math.PI * 1.96);
    ctx.strokeStyle = lit("shade", 0.4);
    ctx.lineWidth = Math.max(0.3, r * 0.14);
    ctx.stroke();
  }

  // A pectoral seen end-on stands out from the flank, so both fins are visible
  // at once and their roots disappear behind the body.
  frontPectoral(ctx, side, W, H, L, S, beat) {
    const ray = !!S.rayFin;
    // A pectoral seen end-on is a fan off the flank, so its size follows the
    // body's cross-section, not its length. Sizing it from L is what made a
    // slim butterflyfish sprout two fins wider than its whole body.
    const len = ray
      ? Math.max(W * 0.55, L * 0.15)
      : Math.max(W * 0.44, Math.min(L * 0.14, W * 1.05));
    const half = len * (ray ? 0.26 : 0.34);
    ctx.save();
    ctx.translate(side * W * 0.9, H * (ray ? 0.22 : 0.32));
    ctx.scale(side, 1);
    // The two pectorals scull alternately when a fish is holding station.
    const scull = Math.sin((this.finPhase || this.phase) + (side > 0 ? 0 : 2.1)) * 0.05 * (this.finAmp || 1);
    ctx.rotate((ray ? 0.4 : 1.04) + beat + scull);

    const fan = () => {
      ctx.beginPath();
      ctx.moveTo(0, -half * 0.2);
      ctx.bezierCurveTo(len * 0.26, -half * 0.95, len * 0.72, -half * 1.02, len, -half * 0.38);
      ctx.quadraticCurveTo(len * 1.08, 0, len * 0.86, half * 0.46);
      ctx.quadraticCurveTo(len * 0.56, half * 0.9, len * 0.2, half * 0.5);
      ctx.closePath();
    };

    fan();
    const g = ctx.createRadialGradient(0, 0, len * 0.05, 0, 0, len * 1.1);
    g.addColorStop(0, S.fin[1]);
    g.addColorStop(0.5, S.fin[0]);
    g.addColorStop(1, S.fin[1]);
    ctx.save();
    ctx.globalAlpha *= ray ? 0.66 : 0.68;
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    // The socket: a dark crease where the fin leaves the body, so the fan does
    // not read as an arm sprouting from the flank.
    ctx.beginPath();
    ctx.ellipse(0, 0, len * 0.14, half * 0.3, 0, 0, TAU);
    ctx.fillStyle = lit("shade", 0.16);
    ctx.fill();

    if (ray) {
      ctx.strokeStyle = S.fin[0];
      ctx.lineWidth = Math.max(0.3, L * 0.004);
      ctx.lineCap = "round";
      const n = 7 + (this.detail > 2 ? 4 : 0);
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0 : i / (n - 1) - 0.5;
        ctx.moveTo(len * 0.04, t * half * 0.2);
        ctx.quadraticCurveTo(len * 0.55, t * half * 1.2, len * 1.22, t * half * 2.1);
      }
      ctx.stroke();
    } else {
      ctx.strokeStyle = lit("white", 0.13);
      ctx.lineWidth = Math.max(0.25, L * 0.0028);
      ctx.beginPath();
      for (let i = -2; i <= 2; i++) {
        const t = i / 2;
        ctx.moveTo(len * 0.04, t * half * 0.16);
        ctx.quadraticCurveTo(len * 0.5, t * half * 0.72, len * 0.92, t * half * 1.15);
      }
      ctx.stroke();
    }

    // the leading ray catches the lamp and places the fin in front of the body
    ctx.beginPath();
    ctx.moveTo(0, -half * 0.2);
    ctx.quadraticCurveTo(len * 0.3, -half * 0.98, len, -half * 0.38);
    ctx.strokeStyle = lit("lamp", 0.2);
    ctx.lineWidth = Math.max(0.35, L * 0.004);
    ctx.stroke();

    // The margin is thin enough to let the water through, so it ends in a soft
    // dark edge rather than stopping dead against the flank.
    ctx.beginPath();
    ctx.moveTo(len, -half * 0.38);
    ctx.quadraticCurveTo(len * 1.08, 0, len * 0.86, half * 0.46);
    ctx.strokeStyle = lit("shade", 0.18);
    ctx.lineWidth = Math.max(0.3, L * 0.0034);
    ctx.stroke();
    ctx.restore();
  }

  drawFront(ctx, L, H, W, S, snout, yaw = 0) {
    const lift = clamp(S.finLift || 1, 0.7, 2);
    const crest = H * (0.26 + 0.55 * Math.max(0, lift - 1));
    const beat = Math.sin(this.finPhase || this.phase * 1.35) * 0.16 * (this.finAmp || 1);
    const tip = H * (S.tail === "crescent" ? 1.32 : 1.12);
    // The face turns towards the snout: every feature shifts the same way, and
    // the side coming round becomes the near side, with the larger eye.
    const yawAbs = Math.abs(yaw);
    const yx = yaw * W * 0.26;
    const nearSide = yaw > 0 ? -1 : 1;
    const pump = Math.sin(this.gill || 0) * W * (0.024 + Math.min(1, this.swim || 0) * 0.012);

    // The caudal fin is behind the body; only the tips of a tall one clear its
    // outline. A fan tail is fully hidden at this angle, so it is not drawn.
    ctx.save();
    ctx.globalAlpha *= S.tail === "fan" || S.tail === "none" ? 0 : 0.24;
    // Behind a face turned off-axis, the tail's tips show on the far side.
    ctx.translate(-yaw * W * 0.34, 0);
    ctx.rotate(-yaw * 0.09);
    const tg = ctx.createLinearGradient(0, -tip, 0, tip);
    tg.addColorStop(0, S.tailColors[0]);
    tg.addColorStop(0.5, S.tailColors[1]);
    tg.addColorStop(1, S.tailColors[0]);
    ctx.fillStyle = tg;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, dir * H * 0.18);
      ctx.quadraticCurveTo(-W * 0.52, dir * H * 0.5, -W * 0.3, dir * tip);
      ctx.quadraticCurveTo(0, dir * H * 0.62, W * 0.3, dir * tip);
      ctx.quadraticCurveTo(W * 0.52, dir * H * 0.5, 0, dir * H * 0.18);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Dorsal and anal fins, seen edge-on: two low crests over and under the
    // body. A tall-finned species keeps its height in this view too.
    ctx.save();
    ctx.translate(-yaw * W * 0.16, 0);
    for (const dir of [-1, 1]) {
      const h = dir < 0 ? crest : crest * 0.52;
      ctx.beginPath();
      ctx.moveTo(-W * 0.46, dir * H * 0.78);
      ctx.quadraticCurveTo(-W * 0.2, dir * (H + h), 0, dir * (H + h * 1.05));
      ctx.quadraticCurveTo(W * 0.2, dir * (H + h), W * 0.46, dir * H * 0.78);
      ctx.closePath();
      const fg = ctx.createLinearGradient(0, dir * H, 0, dir * (H + h));
      fg.addColorStop(0, S.fin[1]);
      fg.addColorStop(1, S.fin[0]);
      ctx.fillStyle = fg;
      ctx.globalAlpha *= 0.85;
      ctx.fill();
      ctx.globalAlpha /= 0.85;
      if (S.spiny) {
        ctx.strokeStyle = S.finEdge || "rgba(20, 40, 50, 0.5)";
        ctx.lineWidth = Math.max(0.3, L * 0.004);
        ctx.beginPath();
        for (let i = -2; i <= 2; i++) {
          const t = i / 2;
          ctx.moveTo(t * W * 0.4, dir * H * 0.82);
          ctx.lineTo(t * W * 0.32, dir * (H + h * (0.8 - Math.abs(t) * 0.2)));
        }
        ctx.stroke();
      }
    }
    ctx.restore();

    // The body: a rounded cross-section, darkest on the back and palest on the
    // belly, exactly as the flank is shaded.
    this.facePath(ctx, W, H);
    const bg = ctx.createLinearGradient(0, -H * 1.05, 0, H * 1.05);
    for (const [stop, color] of S.body) bg.addColorStop(stop, color);
    ctx.fillStyle = bg;
    ctx.fill();

    ctx.save();
    this.facePath(ctx, W, H);
    ctx.clip();

    // The flanks turn away from the lamp at both edges of the face.
    const sideG = ctx.createLinearGradient(-W + yx, 0, W + yx, 0);
    sideG.addColorStop(0, lit("shade", 0.3));
    sideG.addColorStop(0.26, lit("shade", 0.02));
    sideG.addColorStop(0.58, lit("lamp", 0.04));
    sideG.addColorStop(0.8, lit("shade", 0.06));
    sideG.addColorStop(1, lit("shade", 0.32));
    ctx.fillStyle = sideG;
    ctx.fillRect(-W * 1.1, -H * 1.1, W * 2.2, H * 2.2);

    ctx.fillStyle = vgrad(ctx, H * 0.1, H * 1.04, [
      [0, "shade", 0],
      [0.62, "shade", 0.1],
      [1, "shade", 0.24],
    ]);
    ctx.fillRect(-W, -H * 0.1, W * 2, H * 1.2);

    ctx.fillStyle = vgrad(ctx, -H * 1.04, -H * 0.08, [
      [0, "lamp", 0.14],
      [1, "lamp", 0],
    ]);
    ctx.fillRect(-W, -H * 1.1, W * 2, H);

    ctx.fillStyle = glow(ctx, -W * 0.32, -H * 0.34, 0, Math.max(W, H) * 0.9, [
      [0, "lamp", 0.1],
      [1, "lamp", 0],
    ]);
    ctx.fillRect(-W, -H, W * 2, H * 2);

    if (S.faceMask) {
      const mask = ctx.createRadialGradient(yx * 0.6, H * 0.08, H * 0.05, yx * 0.6, H * 0.08, Math.max(W, H) * 0.8);
      mask.addColorStop(0, S.faceMask);
      mask.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = mask;
      ctx.fillRect(-W, -H, W * 2, H * 2);
    }

    // A bar through the eye, seen end-on, runs across the front of the head;
    // a pale band behind the gill shows only as a sliver at either edge. Both
    // are what make the same fish recognisable from the front.
    if (S.pattern === "bars" && S.bars && S.bars.length) {
      const bh = clamp(S.bars[0][1], 0.02, 0.08) * L * 0.42;
      const bar = S.barColor || "rgba(16, 22, 28, 0.7)";
      const bg2 = ctx.createLinearGradient(0, -H * 0.3 - bh, 0, -H * 0.3 + bh);
      bg2.addColorStop(0, "rgba(0, 0, 0, 0)");
      bg2.addColorStop(0.32, bar);
      bg2.addColorStop(0.7, bar);
      bg2.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = bg2;
      ctx.fillRect(-W + yx, -H * 0.3 - bh, W * 2, bh * 2);
    } else if (S.pattern === "bands" && S.bands && S.bands.length) {
      ctx.fillStyle = "rgba(255, 250, 240, 0.5)";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(side * W * 0.94 + yx * 0.5, H * 0.02, W * 0.16, H * 0.7, 0, 0, TAU);
        ctx.fill();
      }
    }

    // The two edges of the gill covers, running down the cheeks to the throat.
    // The soft shadow behind the plate is what gives the head a near cheek and
    // a far one instead of two flat sides of a ball.
    for (const side of [-1, 1]) {
      // The opercular plate lifts on every breath, and the whole cheek slides
      // with the face. A plate painted in one fixed place is the thing that
      // makes an end-on fish look embalmed.
      ctx.save();
      ctx.translate(side * pump + yx * 0.7, 0);
      ctx.fillStyle = glow(ctx, side * W * 0.66, -H * 0.02, 0, H * 0.8, [
        [0, "cool", 0.12],
        [1, "cool", 0],
      ]);
      ctx.fillRect(side > 0 ? W * 0.2 : -W, -H, W * 0.8, H * 2);

      // The plate itself: a broad, soft band behind its edge, so the cheek is
      // a curved cover over the gills rather than a line painted on the face.
      ctx.beginPath();
      ctx.moveTo(side * W * 0.74, -H * 0.56);
      ctx.bezierCurveTo(side * W * 0.69, -H * 0.14, side * W * 0.6, H * 0.14, side * W * 0.43, H * 0.38);
      ctx.lineTo(side * W * 0.56, H * 0.46);
      ctx.bezierCurveTo(side * W * 0.8, H * 0.16, side * W * 0.95, -H * 0.24, side * W * 0.84, -H * 0.6);
      ctx.closePath();
      ctx.fillStyle = lit("shade", 0.07);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(side * W * 0.74, -H * 0.56);
      ctx.bezierCurveTo(side * W * 0.69, -H * 0.14, side * W * 0.6, H * 0.14, side * W * 0.43, H * 0.38);
      ctx.strokeStyle = lit("shade", 0.3);
      ctx.lineWidth = Math.max(0.4, L * 0.0052);
      ctx.lineCap = "butt";
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(side * W * 0.7, -H * 0.54);
      ctx.bezierCurveTo(side * W * 0.65, -H * 0.12, side * W * 0.56, H * 0.14, side * W * 0.39, H * 0.36);
      ctx.strokeStyle = lit("white", 0.16);
      ctx.lineWidth = Math.max(0.28, L * 0.0032);
      ctx.stroke();
      ctx.restore();
    }

    // Skin is not one flat tone from the front either. A few soft pigment
    // patches, seeded off the species, keep the face from reading as plastic.
    let seed = 0;
    for (let i = 0; i < this.species.length; i++) seed = (seed * 31 + this.species.charCodeAt(i)) % 9973;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < 6; i++) {
      const mx = (rnd() - 0.5) * W * 1.5 + yx * 0.4;
      const my = (rnd() - 0.5) * H * 1.5;
      const mr = Math.max(1, Math.min(W, H) * (0.14 + rnd() * 0.2));
      ctx.fillStyle = glow(ctx, mx, my, 0, mr, [
        [0, rnd() < 0.5 ? "shade" : "lamp", 0.04],
        [1, "shade", 0],
      ]);
      ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    }

    ctx.restore();

    // The pectorals come over the flank, as they do on the near side of a fish:
    // a shadow on the body under the root, then the fin itself. Drawn behind the
    // body they read as arms growing out of the silhouette.
    for (const side of [-1, 1]) {
      const near = side === nearSide;
      ctx.save();
      ctx.translate(yx * 0.5 + (near ? side * yawAbs * W * 0.05 : 0), 0);
      // The far pectoral is round the body: at an angle it is dimmer and reads
      // as being on the other side of the fish, not as its twin.
      if (!near) ctx.globalAlpha *= 1 - yawAbs * 0.45;
      ctx.fillStyle = glow(ctx, side * W * 0.82, H * 0.3, 0, L * 0.13, [
        [0, "shade", 0.12],
        [1, "shade", 0],
      ]);
      ctx.fillRect(side > 0 ? W * 0.5 : -W * 1.1, H * 0.05, W * 0.6, H * 0.6);
      this.frontPectoral(ctx, side, W, H, L, S, beat);
      ctx.restore();
    }

    // Eyes on both sides of the head, high and wide as they are on a real fish
    // seen from the front. A fish eye that fills a third of the face is the
    // thing that makes every front view look like a cartoon.
    const eyeR = Math.max(0.8, Math.min(L * 0.026, W * 0.22));
    const eyeX = W * 0.72;
    const eyeY = -H * 0.34;
    for (const side of [-1, 1]) {
      const near = side === nearSide;
      const ex = side * eyeX + yx + (near ? yaw * W * 0.05 : -yaw * W * 0.04);
      const er = eyeR * (near ? 1 + yawAbs * 0.15 : 1 - yawAbs * 0.2);
      ctx.fillStyle = glow(ctx, ex, eyeY + er * 0.9, 0, er * 2.6, [
        [0, "shade", 0.12],
        [1, "shade", 0],
      ]);
      ctx.fillRect(ex - er * 3, eyeY - er, er * 6, er * 5);
      this.eyeBall(ctx, ex, eyeY, er, S, side);
    }

    // A long snout points at the camera, so it reads as a small ring of skin
    // around the mouth rather than as length.
    const sn = snout;
    if (sn > L * 0.012) {
      const rr = Math.max(W * 0.16, sn * 0.18);
      const ry = Math.max(H * 0.09, sn * 0.16);
      ctx.beginPath();
      ctx.ellipse(yx, H * 0.18, rr, ry, 0, 0, TAU);
      ctx.fillStyle = S.body[Math.min(S.body.length - 1, 2)][1];
      ctx.fill();
      ctx.fillStyle = vgrad(ctx, H * 0.18 - ry, H * 0.18 + ry, [
        [0, "lamp", 0.2],
        [0.55, "lamp", 0],
        [1, "shade", 0.2],
      ]);
      ctx.fill();
      ctx.strokeStyle = S.outline;
      ctx.lineWidth = Math.max(0.3, L * 0.004);
      ctx.globalAlpha *= 0.7;
      ctx.stroke();
      ctx.globalAlpha /= 0.7;
    }

    const breath = 0.5 + 0.5 * Math.sin(this.gill || this.phase);
    const open = 0.25 + breath * 0.25 + (this.feedPulse || 0) * 0.9;
    const mouthY = sn > L * 0.012 ? H * 0.18 : H * 0.4;
    const mw = Math.max(0.45, W * (sn > L * 0.012 ? 0.2 : 0.18));
    const mh = Math.max(0.28, H * 0.026 + open * H * 0.02);

    // The snout is a plane of its own, not the front of an egg: a ridge from
    // between the eyes down to the mouth, lit on one side and creased at its
    // base. Only the side creases are stroked — a closed outline puts a hard
    // horizontal line over the mouth, which reads as a moustache.
    if (sn <= L * 0.012) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(yx - W * 0.38, -H * 0.04);
      ctx.quadraticCurveTo(yx - W * 0.33, H * 0.38, yx, H * 0.52);
      ctx.quadraticCurveTo(yx + W * 0.33, H * 0.38, yx + W * 0.38, -H * 0.04);
      ctx.closePath();
      ctx.fillStyle = vgrad(ctx, -H * 0.1, H * 0.6, [
        [0, "lamp", 0.08],
        [0.6, "lamp", 0.015],
        [1, "shade", 0.08],
      ]);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(yx - W * 0.38, -H * 0.04);
      ctx.quadraticCurveTo(yx - W * 0.33, H * 0.38, yx, H * 0.52);
      ctx.quadraticCurveTo(yx + W * 0.33, H * 0.38, yx + W * 0.38, -H * 0.04);
      ctx.strokeStyle = lit("shade", 0.1);
      ctx.lineWidth = Math.max(0.25, L * 0.003);
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.ellipse(yx * 1.1, mouthY, mw, mh, 0, 0, TAU);
    ctx.fillStyle = "rgba(30, 14, 10, 0.9)";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(yx * 1.1, mouthY - mh * 0.35, mw * 1.04, mh * 0.8, 0, Math.PI, TAU);
    ctx.strokeStyle = "rgba(255, 242, 228, 0.24)";
    ctx.lineWidth = Math.max(0.28, L * 0.0042);
    ctx.stroke();

    // The jaw folds run from the corners of the mouth back under the cheeks.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(yx * 1.1 + side * mw * 1.1, mouthY + mh * 0.2);
      ctx.quadraticCurveTo(yx * 0.7 + side * W * 0.44, mouthY + H * 0.06, side * W * 0.4 + yx * 0.5, H * 0.58);
      ctx.strokeStyle = lit("shade", 0.15);
      ctx.lineWidth = Math.max(0.26, L * 0.0036);
      ctx.stroke();
    }

    // Nostrils: a pair of tiny pits on the snout, the same as in profile.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(yx * 1.1 + side * W * 0.14, H * 0.03, Math.max(0.3, L * 0.0055), Math.max(0.22, L * 0.0038), 0.3, 0, TAU);
      ctx.fillStyle = "rgba(18, 28, 28, 0.38)";
      ctx.fill();
    }

    // Pelvic fins hang under the chin, close together.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * W * 0.22 + yx * 0.4, H * 0.8);
      ctx.rotate(-side * 0.32);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(side * W * 0.18, H * 0.26, side * W * 0.04, H * 0.44);
      ctx.quadraticCurveTo(0, H * 0.16, 0, 0);
      ctx.fillStyle = S.fin[0];
      ctx.globalAlpha *= 0.5;
      ctx.fill();
      ctx.restore();
    }

    // A cowfish carries its horns over the eyes; seen end-on they are the
    // clearest thing about it.
        if (S.horns) {
      ctx.save();
      ctx.translate(yx * 0.5, 0);
      for (const side of [-1, 1]) {

        ctx.beginPath();
        ctx.moveTo(side * W * 0.58, -H * 0.72);
        ctx.quadraticCurveTo(side * W * 0.68, -H * 1.08, side * W * 0.82, -H * 1.34);
        ctx.quadraticCurveTo(side * W * 0.6, -H * 1.0, side * W * 0.4, -H * 0.84);
        ctx.closePath();
        ctx.fillStyle = S.body[3] ? S.body[3][1] : S.fin[0];
        ctx.fill();
        ctx.strokeStyle = S.outline;
        ctx.lineWidth = Math.max(0.35, L * 0.0045);
        ctx.stroke();
      }
      ctx.restore();
    }

    this.facePath(ctx, W, H);
    ctx.strokeStyle = S.outline;
    ctx.lineWidth = Math.max(0.45, L * 0.0058);
    ctx.globalAlpha *= 0.66;
    ctx.stroke();
    ctx.globalAlpha /= 0.66;
  }

  drawRear(ctx, L, H, W, S, yaw = 0) {
    const lift = clamp(S.finLift || 1, 0.7, 2);
    const crest = H * (0.32 + 0.6 * Math.max(0, lift - 1));
    const beat = Math.sin((this.finPhase || this.phase * 1.35) + 0.7) * 0.12 * (this.finAmp || 1);
    const yawAbs = Math.abs(yaw);
    const yx = yaw * W * 0.22;

    // Dorsal and anal crests, then the pectorals, then the shoulders over them.
    for (const dir of [-1, 1]) {
      const h = dir < 0 ? crest : crest * 0.5;
      ctx.beginPath();
      ctx.moveTo(-W * 0.46, dir * H * 0.8);
      ctx.quadraticCurveTo(-W * 0.2, dir * (H + h), 0, dir * (H + h * 1.04));
      ctx.quadraticCurveTo(W * 0.2, dir * (H + h), W * 0.46, dir * H * 0.8);
      ctx.closePath();
      const fg = ctx.createLinearGradient(0, dir * H, 0, dir * (H + h));
      fg.addColorStop(0, S.fin[1]);
      fg.addColorStop(1, S.fin[0]);
      ctx.fillStyle = fg;
      ctx.globalAlpha *= 0.8;
      ctx.fill();
      ctx.globalAlpha /= 0.8;
    }

    ctx.save();
    ctx.translate(yx * 0.5, 0);
    this.frontPectoral(ctx, -1, W, H, L, S, beat);
    this.frontPectoral(ctx, 1, W, H, L, S, beat);
    ctx.restore();

    this.facePath(ctx, W, H);
    const bg = ctx.createLinearGradient(0, -H * 1.05, 0, H * 1.05);
    for (const [stop, color] of S.body) bg.addColorStop(stop, color);
    ctx.fillStyle = bg;
    ctx.fill();

    ctx.save();
    this.facePath(ctx, W, H);
    ctx.clip();
    const sideG = ctx.createLinearGradient(-W + yx, 0, W + yx, 0);
    sideG.addColorStop(0, lit("shade", 0.34));
    sideG.addColorStop(0.3, lit("shade", 0.04));
    sideG.addColorStop(0.6, lit("lamp", 0.03));
    sideG.addColorStop(1, lit("shade", 0.34));
    ctx.fillStyle = sideG;
    ctx.fillRect(-W * 1.1, -H * 1.1, W * 2.2, H * 2.2);
    ctx.fillStyle = vgrad(ctx, -H * 1.04, H * 1.04, [
      [0, "lamp", 0.08],
      [0.45, "shade", 0],
      [1, "shade", 0.2],
    ]);
    ctx.fillRect(-W, -H * 1.1, W * 2, H * 2.2);

    // The tail throws its shadow forward onto the body behind it.
    ctx.fillStyle = glow(ctx, 0, 0, H * 0.15, H * 1.1, [
      [0, "shade", 0.16],
      [1, "shade", 0],
    ]);
    ctx.fillRect(-W, -H, W * 2, H * 2);
    ctx.restore();

    // The caudal fin, nearest the camera: a vertical fan with the species' own
    // lobes. It sways a little, as the tail always does.
    const swing = Math.sin(this.phase - 0.6) * 0.16 * (this.tailAmp || 1);
    const tip = H * (S.tail === "crescent" ? 1.4 : 1.22);
    // The tail sweeps across the body's axis, so from behind it is never quite
    // centred on the peduncle.
    const sway = Math.sin(this.phase - 0.6) * W * 0.1 * (this.tailAmp || 1);
    // Seen from behind, a caudal fin is a tall shape pinched at the wrist, not
    // a round fan with four petals. Its two lobes are above and below: a wide
    // rounded pair on a fan tail, long pointed ones on a fork or crescent,
    // with the fork's notch cutting into the middle of each trailing edge.
    const waist = W * (S.tail === "fan" ? 0.24 : 0.14);
    const bulge = W * (S.tail === "fan" ? 0.56 : 0.44);
    const notch = S.tail === "fan" ? 0.9 : S.tail === "fork" ? 0.58 : 0.42;
    const halfW = bulge;
    ctx.save();
    // The tail hangs off a body that is angled away, so it shifts with the yaw
    // and turns a little with it; a fan square to the glass is a dead giveaway.
    ctx.translate(sway + yx * 0.6, 0);
    ctx.rotate(swing - yaw * 0.1);
    ctx.scale(1 - yawAbs * 0.1, 1 + yawAbs * 0.04);
    const tailPath = () => {
      ctx.beginPath();
      ctx.moveTo(-waist, 0);
      ctx.bezierCurveTo(-bulge * 1.05, -tip * 0.3, -bulge * 0.9, -tip * 0.82, -bulge * 0.34, -tip);
      ctx.quadraticCurveTo(0, -tip * notch, bulge * 0.34, -tip);
      ctx.bezierCurveTo(bulge * 0.9, -tip * 0.82, bulge * 1.05, -tip * 0.3, waist, 0);
      ctx.bezierCurveTo(bulge * 1.05, tip * 0.3, bulge * 0.9, tip * 0.82, bulge * 0.34, tip);
      ctx.quadraticCurveTo(0, tip * notch, -bulge * 0.34, tip);
      ctx.bezierCurveTo(-bulge * 0.9, tip * 0.82, -bulge * 1.05, tip * 0.3, -waist, 0);
      ctx.closePath();
    };

    tailPath();
    const tg = ctx.createRadialGradient(0, 0, H * 0.12, 0, 0, tip * 1.15);
    tg.addColorStop(0, S.tailColors[1]);
    tg.addColorStop(0.4, S.tailColors[0]);
    tg.addColorStop(1, S.tailColors[0]);
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.fillStyle = vgrad(ctx, -tip, tip, [
      [0, "lamp", 0.2],
      [0.45, "white", 0],
      [1, "shade", 0.24],
    ]);
    ctx.fill();

    ctx.save();
    tailPath();
    ctx.clip();
    // Rays radiate from the wrist on the body to the trailing margin.
    ctx.strokeStyle = lit("shade", 0.1);
    ctx.lineWidth = Math.max(0.35, L * 0.0032);
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const a = -Math.PI / 2 + (i / 12) * Math.PI;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * halfW * 1.1, Math.sin(a) * tip * 1.05);
    }
    ctx.stroke();
    ctx.strokeStyle = lit("white", 0.08);
    ctx.lineWidth = Math.max(0.22, L * 0.0022);
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const a = -Math.PI / 2 + (i / 12) * Math.PI;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * halfW * 0.98, Math.sin(a) * tip * 0.94);
    }
    ctx.stroke();

    // The wrist: dark where the muscle ends and the fin begins.
    ctx.fillStyle = glow(ctx, 0, 0, 0, H * 0.34, [
      [0, "cool", 0.34],
      [1, "cool", 0],
    ]);
    ctx.fillRect(-W, -H * 0.4, W * 2, H * 0.8);
    ctx.restore();

    tailPath();
    ctx.strokeStyle = S.tailEdge || lit("shade", 0.2);
    ctx.lineWidth = Math.max(0.4, L * 0.006);
    ctx.stroke();
    ctx.restore();

    this.facePath(ctx, W, H);
    ctx.strokeStyle = S.outline;
    ctx.lineWidth = Math.max(0.45, L * 0.0058);
    ctx.globalAlpha *= 0.66;
    ctx.stroke();
    ctx.globalAlpha /= 0.66;
  }

  drawEndOn(ctx, L, S, snout, zScale, alpha = 1, scaleX = 1) {
    const H = L * (S.aspect || 0.35) * DEPTH;
    // How wide the body is across, relative to its depth. Laterally compressed
    // fish are narrow blades seen from the front; a boxfish is almost as wide
    // as it is deep. A generous width here turns every fish into a mascot.
    const girth = S.boxy ? 0.94 : clamp((S.aspect || 0.35) * 1.05, 0.34, 0.56);
    const W = Math.max(H * girth, L * 0.05);
    const yaw = clamp(this.endYaw || 0, -END_YAW, END_YAW);
    const yawAbs = Math.abs(yaw);

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(zScale * scaleX, zScale);
    // A fish swimming at an angle also banks a little into the turn.
    ctx.rotate(this.bank * 0.5 + yaw * 0.16);
    ctx.globalAlpha = (0.9 + this.z * 0.1) * alpha;

    // The face turns towards the snout and narrows by the width that turn takes
    // off the silhouette. The angle is carried by the eyes, the mouth and the
    // offset fins rather than by a flank painted beside the body, which always
    // reads as a second fish at this size.
    ctx.save();
    ctx.translate(yaw * W * 0.4, 0);
    ctx.scale(1 - yawAbs * 0.4, 1);
    if (this.endView === "back") this.drawRear(ctx, L, H, W, S, yaw);
    else this.drawFront(ctx, L, H, W, S, snout, yaw);

    if (this.z < 0.995) {
      const k = Math.min(1, Math.max(0, 1 - this.z));
      this.facePath(ctx, W, H);
      const veil = ctx.createLinearGradient(0, -H, 0, H);
      veil.addColorStop(0, `rgba(${this.haze}, ${k * 0.14})`);
      veil.addColorStop(1, `rgba(${this.haze}, ${k * 0.3})`);
      ctx.fillStyle = veil;
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }

  draw(ctx) {
    const S = this.look;
    const L = this.length;
    // A fish that is turning shows its flank at an angle: the body foreshortens
    // along its axis, the flank deepens as it comes round, and the head slides
    // back over the shoulder. Two views only (side-on and its mirror) is what
    // makes a drawn fish read as a picture being flipped rather than an animal
    // in the water.
    const yaw = clamp(this.turn * 0.16, -0.7, 0.7);
    // A fish turning towards or away from the glass still shows its flank, just
    // shorter; the end-on views take over at the threshold, where squashing a
    // profile any further would read as a fish being rolled up.
    const out = Math.abs(this.endOn || 0);
    // A turning body keeps its breadth as its length leaves the screen. A bare
    // linear squash made a boxfish a thin blade until the frame the face took
    // over; this projected width meets the face at the per-species switch.
    const breadth = 2 * (S.aspect || 0.35) * DEPTH * girthOf(S);
    const side = Math.max(0, 1 - out);
    const foreshorten =
      (1 - Math.abs(yaw) * 0.52) *
      Math.sqrt(side * side + (breadth * out) * (breadth * out));
    const H = L * (S.aspect || 0.35) * DEPTH * (1 + Math.abs(yaw) * 0.26);
    // A fish hanging still barely bends; one driving across the tank throws a
    // wave down its whole body.
    const bend = Math.sin(this.phase) * L * (0.026 + Math.min(1.2, this.swim || 0.5) * 0.018) * (this.bodyFlex || 1);
    const snout = this.snoutOf(S, L);
    const zScale = 0.72 + this.z * 0.52;
    this._beak = !!S.beak;

    // The face begins a little before the width-matched point and is fully in
    // by a little after it. Both silhouettes are the same width there, so this
    // is a dissolve of detail, not a size change.
    // Upright forms stay side-on: a front view would put a fish face on a
    // standing body they never show.
    const upright = this.shape.form === "seahorse" || this.shape.form === "eel";
    const faceT = !upright && this.endView
      ? clamp((out - (this.endSwitch - 0.04)) / 0.08, 0, 1)
      : 0;

    const facing = Math.cos(this.angle);
    if (Math.abs(facing) > 0.12) this.flip = facing < 0 ? -1 : 1;

    const paintProfile = (alpha = 1) => {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.profileAngle());
      // A normal fish is turned over by its heading and `flip` puts it back the
      // right way up, which also faces it left. A seahorse is never turned over
      // by its heading, so its facing has to be a sideways mirror instead; the
      // same y-flip would hang it upside down.
      const uprightEel = this.shape.form === "eel";
      const mirrorX = this.shape.form === "seahorse" ? this.flip : 1;
      const mirrorY = this.shape.form === "seahorse" || uprightEel ? 1 : this.flip;
      ctx.scale(zScale * foreshorten * mirrorX, zScale * mirrorY);
      ctx.rotate(this.bank * this.flip);
      ctx.globalAlpha = (0.9 + this.z * 0.1) * alpha;

      // A finless form (eel, pipefish, seahorse) carries its own fringe in the
      // silhouette; a fan or a spiny dorsal laid over the tube reads as a fish
      // costume on a worm.
      const finless = !!S.finless;
      if (S.rayFin) this.rays(ctx, L, H, S);
    if (S.longDorsal) this.longFin(ctx, L, H, S, true);
    if (S.banner) this.banner(ctx, L, H, S);
    // the far-side pectoral shows through the body behind it
    if (!finless && L > 26) this.pectoral(ctx, L, H, S, true);
    if (!finless) this.dorsal(ctx, L, H, bend, S);
    if (!finless) this.anal(ctx, L, H, S);
    this.tail(ctx, L, H, S);

    // The beak goes on before the body: its base is a straight edge, and under
    // the body that edge is hidden instead of cutting a line across the skull.
    if (this._beak) this.beak(ctx, L, H, S, snout);
    this.body(ctx, L, H, bend, S, snout);
    // Markings go on the bare skin first; the form shading, the scale field and
    // every highlight are then laid over them. Painted the other way round, a
    // band is a flat strip of tape laid over a rounded fish — the one thing that
    // gives drawn fish away at 1:1.
    this.markings(ctx, L, H, bend, S, snout);
    this.volume(ctx, L, H, bend, S, snout);
    if (!finless) this.operculum(ctx, L, H, bend, S, snout);
    if (S.horns) this.horns(ctx, L, H, S);
    if (!finless) this.pelvic(ctx, L, H, S);
    if (!finless) this.pectoral(ctx, L, H, S);
    this.head(ctx, L, H, bend, S, snout);
    // The silhouette last, over everything: a pattern painted right up to the
    // edge must not be allowed to erase the line that separates the fish from
    // the water.
    this.rim(ctx, L, H, bend, S, snout);

    // The low belly fringe of an eel or knifefish, the small soft fin behind
    // the dorsal, and the scalpel at the tail wrist on the surgeonfish: all
    // species-defining, all easy to miss.
      if (S.longAnal) this.longFin(ctx, L, H, S, false);
      if (S.adipose) this.adipose(ctx, L, H, S);
      if (S.caudalSpine) this.caudalSpine(ctx, L, H, S);

      // Aerial perspective. The further back a fish lives, the more water sits
      // between it and the glass: its colour drifts toward the water, its
      // contrast drops and it loses the warm end of the spectrum. Doing all
      // three at once is what the eye reads as distance, and it is why a tank
      // full of fish at several depths stops looking like stickers on a wall.
      if (this.z < 0.995) {
        const k = Math.min(1, Math.max(0, 1 - this.z));
        this.bodyPath(ctx, L, H, bend, snout, S.boxy);
        const veil = ctx.createLinearGradient(0, -H * 1.1, 0, H * 1.1);
        veil.addColorStop(0, `rgba(${this.haze}, ${k * 0.17})`);
        veil.addColorStop(1, `rgba(${this.haze}, ${k * 0.36})`);
        ctx.fillStyle = veil;
        ctx.fill();
      }

      ctx.restore();
    };

    if (faceT >= 0.999) {
      this.drawEndOn(ctx, L, S, snout, zScale);
      return;
    }
    if (faceT > 0.001) {
      // Fade the profile on a squared curve: its last few percent are the faint
      // ghost that otherwise vanishes on the frame the face becomes solid.
      paintProfile((1 - faceT) * (1 - faceT));
      // The face starts a little narrower than its settled width and grows as
      // the profile fades. That keeps the crossfade inside the width the side
      // view already has, instead of opening a wider silhouette mid-blend.
      this.drawEndOn(ctx, L, S, snout, zScale, faceT, 0.8 + 0.2 * faceT);
      return;
    }
    paintProfile();
  }
}
