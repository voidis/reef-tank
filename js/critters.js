// The clean-up crew: hermit crabs that work the sand and climb the scenery,
// and cleaner shrimp that live on it. Both read the placed decorations, so a
// rock you drop in becomes something for them to climb or perch on. They are
// drawn at the reef's scale, in the same light as the fish.
import { decorAnchor } from "./decor.js";

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export const CRITTERS = {
  hermit: { label: "Hermit crab", max: 3 },
  shrimp: { label: "Cleaner shrimp", max: 2 },
};

export const CRITTER_ORDER = Object.keys(CRITTERS);

// Hermit crabs are marine. A freshwater tank keeps ghost shrimp instead, so the
// panel only offers the residents that belong in that water.
export const CREW_FOR = {
  salt: CRITTER_ORDER.slice(),
  fresh: ["shrimp"],
};

export const crewKindsFor = (eco) => CREW_FOR[eco] || CRITTER_ORDER;

const FRESH_CREW_LABELS = { shrimp: "Ghost shrimp" };

export const crewLabel = (kind, eco) =>
  (eco === "fresh" && FRESH_CREW_LABELS[kind]) || (CRITTERS[kind] ? CRITTERS[kind].label : kind);

export function normalizeCrew(raw) {
  const crew = {};
  for (const key of CRITTER_ORDER) {
    const n = Math.round(Number(raw && raw[key]) || 0);
    crew[key] = clamp(n, 0, CRITTERS[key].max);
  }
  return crew;
}

// How far above a piece of scenery a critter grips it.
const LIFT = { rock: 20, tubes: 44, branch: 26, fan: 18, kelp: 16 };
const CLIMBABLE = new Set(Object.keys(LIFT));

// Everything in the tank a critter can stand on: the pieces you placed plus
// the reef's own rocks, corals, weed and spires. The tag identifies a perch
// across frames, so a crab keeps its grip while you drag the rock around.
export function buildPerches(reef, decor) {
  const out = [];

  for (const item of decor || []) {
    if (!CLIMBABLE.has(item.kind)) continue;
    const a = decorAnchor(item, reef);
    out.push({ tag: `decor:${item.id}`, x: a.x, y: a.y - (LIFT[item.kind] || 6) * a.s });
  }

  for (const r of reef.rocks || []) {
    out.push({ tag: `rock:${r.seed}`, x: r.x, y: r.y - r.ry * 0.58 });
  }

  (reef.corals || []).forEach((c, i) => {
    const lift = c.kind === "branch" ? 10 : c.kind === "fan" ? 6 : 14;
    out.push({ tag: `coral:${i}`, x: c.x, y: c.y - lift * c.scale });
  });

  (reef.grass || []).forEach((g, i) => {
    out.push({ tag: `grass:${i}`, x: g.x, y: g.y - 4 });
  });

  (reef.spires || []).forEach((s, i) => {
    out.push({ tag: `spire:${i}`, x: s.x, y: reef.sandTop - s.h * 0.62 });
  });

  return out;
}

// Snail shells a hermit crab might move into, from plain cerith brown to a
// pale, algae-softened one.
const SHELLS = [
  { light: "#f8eee0", body: "#e4cba4", dark: "#a87f52", band: "rgba(140, 98, 58, 0.5)" },
  { light: "#f3e4ce", body: "#d5b083", dark: "#8e6339", band: "rgba(112, 72, 38, 0.5)" },
  { light: "#fbf5ea", body: "#e6d9c4", dark: "#ab9880", band: "rgba(116, 100, 76, 0.42)" },
  { light: "#f7e9db", body: "#d9baa5", dark: "#9c7460", band: "rgba(132, 84, 62, 0.5)" },
];

class Critter {
  constructor(kind) {
    this.kind = kind;
    this.unit = 1;
    this.phase = rand(0, TAU);
    this.scale = rand(0.94, 1.12);
    this.tilt = 0;
    this.tiltTarget = 0;
    this.dir = Math.random() < 0.5 ? -1 : 1;
    this.x = 0;
    this.y = 0;
    this.state = "walk";
    this.hold = rand(0.6, 2);
    this.step = 0;
    this.move = 0;
    this.tag = null;
    this.target = null;
    this.from = { x: 0, y: 0 };
    this.clean = 0;
    this.lureSeen = null;
    this.afterDown = null;
    this.rushX = 0;
  }

  get travelling() {
    return (
      this.state === "walk" ||
      this.state === "forage" ||
      this.state === "up" ||
      this.state === "down" ||
      this.state === "rush"
    );
  }

  land(reef, width) {
    this.unit = reef.s || 1;
    this.x = width * rand(0.16, 0.84);
    this.y = reef.sandTop + 2;
    this.state = "walk";
    this.tag = null;
    this.target = null;
    this.hold = rand(0.8, 2.2);
  }

  // A window resize moves the sand and every decoration, so the critter goes
  // back to walking rather than being left standing in mid water.
  reset(reef, oldWidth, width) {
    if (oldWidth > 0) this.x = (this.x / oldWidth) * width;
    this.unit = reef.s || 1;
    this.y = reef.sandTop + 2;
    this.state = "walk";
    this.tag = null;
    this.target = null;
    this.hold = rand(0.4, 1.6);
  }

  update(dt, world) {
    this.unit = world.reef.s || 1;
    this.phase += dt;

    // A pinch of food landing in the tank is the one thing that interrupts a
    // critter mid-thought: it breaks off and runs for the food.
    const lure = world.lure;
    if (lure && lure.id !== this.lureSeen) {
      this.lureSeen = lure.id;
      this.goFor(lure, world);
    }

    this.think(dt, world);
    this.tilt += ((this.tiltTarget || 0) - this.tilt) * Math.min(1, dt * 3.2);
    if (this.travelling) this.step += dt * (this.kind === "hermit" ? 7.5 : 5.5);
    if (this.clean > 0) this.clean = Math.max(0, this.clean - dt * 0.55);
  }

  // Drop whatever it is doing and head for food: down off a perch first if it
  // is up on the scenery, then a fast scuttle along the sand.
  goFor(lure, world) {
    const sand = world.reef.sandTop + 2;
    this.rushX = clamp(lure.x, 26, Math.max(26, world.w - 26));
    // Long enough to cross the tank: the timeout is a guard against never
    // arriving, not a reason to give up halfway there.
    const speed = this.kind === "hermit" ? 68 : 58;
    this.hold = 2.5 + Math.abs(this.rushX - this.x) / speed;
    this.afterDown = null;

    if (this.state === "up" || this.state === "perch") {
      this.tag = null;
      this.afterDown = "rush";
      this.startMove({ x: this.x + this.dir * 6, y: sand }, "down");
    } else {
      this.startMove({ x: this.rushX, y: sand }, "rush");
    }
  }

  // The scuttle itself: quicker than a walk, claws out, aimed at the food.
  rushStep(dt, world) {
    const sand = world.reef.sandTop + 2;
    const speed = (this.kind === "hermit" ? 68 : 58) * (this.unit * 0.5 + 0.5);
    const stepX = Math.sign(this.target.x - this.x);
    if (stepX) this.dir = stepX;
    this.x += this.dir * speed * dt;
    this.y += (sand - this.y) * Math.min(1, dt * 8);
    this.hold -= dt;
    this.clawsOpen = Math.min(1, (this.clawsOpen || 0) + dt * 4);

    if (Math.abs(this.target.x - this.x) < 6 && this.eatHere(world)) {
      // Got there with food already on the sand: eat, then pick at the spot.
      this.state = "pause";
      this.hold = rand(1.2, 2.6);
      this.clawsOpen = 1;
    } else if (this.hold <= 0) {
      // Nothing left to grab, or it never settled here.
      this.eatHere(world);
      this.state = "pause";
      this.hold = rand(1.2, 2.6);
      this.clawsOpen = 0;
    } else if (Math.abs(this.target.x - this.x) < 6) {
      // Arrived before the pinch reached the sand: wait over it, claws open.
      this.x = this.target.x;
      this.hold = Math.min(this.hold, 2.4);
    }
  }

  // Grabs the nearest pellet it can reach and leaves the rest for the fish.
  eatHere(world) {
    for (const p of world.pellets || []) {
      if (p.eaten) continue;
      if (Math.abs(p.x - this.x) < 28 && Math.abs(p.y - this.y) < 96) {
        p.eaten = true;
        this.clean = 1;
        return true;
      }
    }
    return false;
  }

  edge(world) {
    const pad = Math.max(24, world.w * 0.04);
    if (this.x < pad) {
      this.x = pad;
      this.dir = 1;
    }
    if (this.x > world.w - pad) {
      this.x = world.w - pad;
      this.dir = -1;
    }
  }

  nearestPerch(world, radius) {
    let best = null;
    let bestScore = Infinity;
    for (const spot of world.perches || []) {
      if (!spot.tag || spot.tag === this.tag) continue;
      if (spot.y > this.y - 8) continue;
      const d = Math.abs(spot.x - this.x);
      if (d > radius) continue;
      const behind = (spot.x - this.x) * this.dir < 0 ? d * 0.6 : 0;
      const score = d + behind;
      if (score < bestScore) {
        bestScore = score;
        best = spot;
      }
    }
    return best;
  }

  // A perch can move (you dragged the rock) or disappear (you removed it).
  perchHere(world) {
    if (!this.tag) return null;
    return (world.perches || []).find((spot) => spot.tag === this.tag) || null;
  }

  startMove(to, state) {
    this.from = { x: this.x, y: this.y };
    this.target = to;
    this.move = 0;
    this.state = state;
  }

  climbStep(dt, done) {
    this.move += dt;
    const k = clamp(this.move / 0.95, 0, 1);
    const e = k * k * (3 - 2 * k);
    this.x = this.from.x + (this.target.x - this.from.x) * e;
    this.y = this.from.y + (this.target.y - this.from.y) * e;
    if (k >= 1) done();
  }
}

class Hermit extends Critter {
  constructor() {
    super("hermit");
    this.scale = rand(1.34, 1.56);
    this.shell = pick(SHELLS);
    this.clawsOpen = 0;
  }

  think(dt, world) {
    const reef = world.reef;
    switch (this.state) {
      case "walk": {
        const speed = 15 * (this.unit * 0.5 + 0.5);
        this.x += this.dir * speed * dt;
        this.y = reef.sandTop + 2;
        this.edge(world);
        this.hold -= dt;
        if (this.hold > 0) break;

        const food = this.leftovers(world);
        const spot = this.nearestPerch(world, 110);
        if (food) {
          this.startMove({ x: food.x, y: reef.sandTop + 2, pellet: food }, "forage");
          this.hold = 8;
        } else if (spot && Math.random() < 0.62) {
          this.startMove(spot, "up");
        } else {
          this.state = "pause";
          this.hold = rand(1.2, 3.2);
        }
        break;
      }

      case "forage": {
        const speed = 17 * (this.unit * 0.5 + 0.5);
        const stepX = Math.sign(this.target.x - this.x);
        if (stepX) this.dir = stepX;
        this.x += this.dir * speed * dt;
        this.y = reef.sandTop + 2;
        this.hold -= dt;
        this.clawsOpen = Math.min(1, this.clawsOpen + dt * 3);
        if (Math.abs(this.target.x - this.x) < 5) {
          if (this.target.pellet) this.target.pellet.eaten = true;
          this.state = "pause";
          this.hold = rand(1.4, 2.6);
        } else if (this.hold <= 0) {
          this.state = "walk";
          this.hold = rand(2, 4);
        }
        break;
      }

      case "pause": {
        this.clawsOpen = Math.max(0, this.clawsOpen - dt * 2);
        this.hold -= dt;
        if (this.hold > 0) break;
        this.state = "walk";
        this.hold = rand(2.2, 5.5);
        if (Math.random() < 0.45) this.dir *= -1;
        break;
      }

      case "up": {
        this.climbStep(dt, () => {
          this.state = "perch";
          this.tag = this.target.tag || null;
          this.hold = rand(4.5, 9.5);
        });
        break;
      }

      case "perch": {
        const spot = this.perchHere(world);
        this.hold -= dt;
        if (spot) {
          // Follow the perch if it is dragged somewhere else.
          const k = Math.min(1, dt * 7);
          this.x += (spot.x - this.x) * k;
          this.y += (spot.y - this.y) * k;
        }
        if (!spot || this.hold <= 0) {
          this.tag = null;
          this.startMove({ x: this.x + this.dir * rand(8, 22), y: reef.sandTop + 2 }, "down");
        }
        break;
      }

      case "down": {
        this.climbStep(dt, () => {
          if (this.afterDown === "rush") {
            this.afterDown = null;
            this.startMove({ x: this.rushX, y: reef.sandTop + 2 }, "rush");
          } else {
            this.state = "walk";
            this.hold = rand(2, 5);
            if (Math.random() < 0.5) this.dir *= -1;
          }
        });
        break;
      }

      case "rush": {
        this.rushStep(dt, world);
        break;
      }

      default:
        break;
    }
  }

  // Hermit crabs are the tank's clean-up crew: they go for food the fish have
  // already let sink, not for anything still drifting down.
  leftovers(world) {
    let best = null;
    let bestD = 170;
    for (const p of world.pellets || []) {
      if (p.eaten || !p.resting || p.age < 3.5) continue;
      const d = Math.abs(p.x - this.x);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  draw(ctx) {
    const sc = this.unit * this.scale;
    if (!sc) return;

    const moving =
      this.state === "walk" ||
      this.state === "forage" ||
      this.state === "up" ||
      this.state === "down" ||
      this.state === "rush";
    const bob = moving ? Math.abs(Math.sin(this.step)) * 1.1 * sc : Math.sin(this.phase * 1.7) * 0.35 * sc;
    const shell = this.shell;

    ctx.save();
    ctx.translate(this.x, this.y - bob);
    ctx.scale(this.dir, 1);

    ctx.beginPath();
    ctx.ellipse(-1 * sc, 1.2 * sc, 13 * sc, 3 * sc, 0, 0, TAU);
    ctx.fillStyle = "rgba(8, 18, 24, 0.24)";
    ctx.fill();

    // Six walking legs, three a side, stepping out of phase.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const swing = moving
          ? Math.sin(this.step + i * 1.6 + (side < 0 ? Math.PI : 0)) * 2.4 * sc
          : Math.sin(this.phase * 1.5 + i) * 0.3 * sc;
        const hipX = (2.2 + i * 1.9) * sc;
        const hipY = -5.4 * sc;
        const kneeX = hipX + side * 3.4 * sc + swing * 0.35;
        const kneeY = hipY - 1.6 * sc - Math.abs(swing) * 0.2;
        const footX = hipX + side * 2.6 * sc + swing;
        const footY = -0.6 * sc;
        ctx.beginPath();
        ctx.moveTo(hipX, hipY);
        ctx.lineTo(kneeX, kneeY);
        ctx.lineTo(footX, footY);
        ctx.strokeStyle = "rgba(232, 176, 140, 0.96)";
        ctx.lineWidth = Math.max(1, 1.5 * sc);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(footX, footY, Math.max(0.6, 0.85 * sc), 0, TAU);
        ctx.fillStyle = "rgba(178, 104, 70, 0.92)";
        ctx.fill();
      }
    }

    // The shell: a spiral carried high on the back, whorls stepping away.
    ctx.save();
    ctx.translate(-5.2 * sc, -9.2 * sc);
    ctx.rotate(-0.22);

    const grad = ctx.createLinearGradient(-8 * sc, -8 * sc, 8 * sc, 8 * sc);
    grad.addColorStop(0, shell.light);
    grad.addColorStop(0.5, shell.body);
    grad.addColorStop(1, shell.dark);
    ctx.beginPath();
    ctx.ellipse(0, 0, 8.4 * sc, 6.9 * sc, 0, 0, TAU);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, 8.4 * sc, 6.9 * sc, 0, 0, TAU);
    ctx.clip();
    ctx.strokeStyle = shell.band;
    ctx.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      const k = i / 4;
      ctx.beginPath();
      ctx.lineWidth = Math.max(0.5, (1.7 - k * 0.5) * sc);
      ctx.ellipse(
        -1.4 * sc,
        -0.8 * sc,
        (7.7 - k * 1.8) * sc,
        (6.2 - k * 1.6) * sc,
        0.16,
        Math.PI * 0.65,
        Math.PI * 2.1
      );
      ctx.stroke();
    }
    // Aperture: the opening the crab backs into.
    ctx.beginPath();
    ctx.ellipse(8.2 * sc, 1.4 * sc, 3.6 * sc, 4.4 * sc, 0.15, 0, TAU);
    ctx.fillStyle = "rgba(52, 30, 20, 0.55)";
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.ellipse(-7.6 * sc, -5.4 * sc, 4.6 * sc, 4.1 * sc, -0.3, 0, TAU);
    ctx.fillStyle = shell.body;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-11.2 * sc, -8.4 * sc, 2.4 * sc, 2.1 * sc, -0.4, 0, TAU);
    ctx.fillStyle = shell.light;
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(-2.2 * sc, -2.4 * sc, 7.2 * sc, 4.8 * sc, 0.2, Math.PI * 1.02, Math.PI * 1.72);
    ctx.strokeStyle = "rgba(255, 252, 242, 0.55)";
    ctx.lineWidth = Math.max(0.7, 1.1 * sc);
    ctx.stroke();
    ctx.restore();

    // Body, claws and eyes, out in front of the shell.
    const body = ctx.createLinearGradient(0, -11 * sc, 0, -3 * sc);
    body.addColorStop(0, "rgba(255, 226, 202, 0.98)");
    body.addColorStop(1, "rgba(222, 158, 124, 0.98)");
    ctx.beginPath();
    ctx.ellipse(5.2 * sc, -6.4 * sc, 4.8 * sc, 3.9 * sc, -0.08, 0, TAU);
    ctx.fillStyle = body;
    ctx.fill();
    ctx.strokeStyle = "rgba(150, 84, 58, 0.3)";
    ctx.lineWidth = Math.max(0.4, 0.7 * sc);
    ctx.stroke();

    // The big claw opens when the crab is working and idles slightly parted;
    // the small one grooms constantly.
    this.claw(
      ctx,
      sc,
      9.6,
      -4.6,
      3.1,
      0.12,
      Math.max(this.clawsOpen || 0, 0.28 + 0.22 * Math.sin(this.phase * 1.35))
    );
    this.claw(ctx, sc, 8.4, -7.4, 2.2, 0.55, 0.2 + 0.18 * Math.sin(this.phase * 1.9 + 1));

    const look = Math.sin(this.phase * 0.8) * 0.12;
    for (const [ox, len, tilt] of [
      [5.2, 6.8, -0.95 + look],
      [7.4, 6.0, -0.72 + look],
    ]) {
      const ex = (ox + len * Math.cos(tilt)) * sc;
      const ey = (-7.6 + len * Math.sin(tilt)) * sc;
      ctx.beginPath();
      ctx.moveTo(ox * sc, -7.6 * sc);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = "rgba(250, 212, 184, 0.98)";
      ctx.lineWidth = Math.max(1, 1.6 * sc);
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex, ey, Math.max(0.8, 1.25 * sc), 0, TAU);
      ctx.fillStyle = "#101a1e";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex - 0.35 * sc, ey - 0.4 * sc, Math.max(0.3, 0.5 * sc), 0, TAU);
      ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
      ctx.fill();
    }

    // Two long, jointed antennae sweeping the sand ahead. They flick quickly
    // and drift slowly at the same time, which is how a hermit tastes its way
    // forward without committing its body.
    const flick = Math.sin(this.phase * 1.65) * 0.2;
    const sweep = Math.sin(this.phase * 0.82 + 0.6) * 0.16;
    for (let i = 0; i < 2; i++) {
      const baseX = (7.4 - i * 1.2) * sc;
      const baseY = (-7.6 + i * 0.8) * sc;
      const len = (10.5 - i * 1.8) * sc;
      const a = -0.5 + i * 0.26 + sweep + flick * (i ? -0.55 : 0.45);
      const midX = baseX + Math.cos(a) * len * 0.56;
      const midY = baseY + Math.sin(a) * len * 0.56 - 1.4 * sc;
      const tipX = baseX + Math.cos(a + 0.34) * len;
      const tipY =
        baseY + Math.sin(a + 0.34) * len + Math.sin(this.phase * 1.5 + i * 1.7) * 0.9 * sc;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.quadraticCurveTo(midX, midY, tipX, tipY);
      ctx.strokeStyle = "rgba(255, 236, 218, 0.72)";
      ctx.lineWidth = Math.max(0.5, 0.9 * sc);
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(tipX, tipY, Math.max(0.35, 0.55 * sc), 0, TAU);
      ctx.fillStyle = "rgba(255, 244, 228, 0.85)";
      ctx.fill();
    }

    // Short antennules between the eyes, twitching independently.
    for (let i = 0; i < 3; i++) {
      const bx = (8.4 + i * 0.8) * sc;
      const by = -8.2 * sc;
      const a = -1.15 + i * 0.2 + Math.sin(this.phase * 2.2 + i * 1.9) * 0.12;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a) * 3.4 * sc, by + Math.sin(a) * 3.4 * sc);
      ctx.strokeStyle = "rgba(255, 238, 222, 0.6)";
      ctx.lineWidth = Math.max(0.35, 0.55 * sc);
      ctx.stroke();
    }

    ctx.restore();
  }

  claw(ctx, sc, x, y, r, rot, open = 0) {
    ctx.save();
    ctx.translate(x * sc, y * sc);
    ctx.rotate(rot);
    const g = ctx.createLinearGradient(0, -r * sc, 0, r * sc);
    g.addColorStop(0, "rgba(255, 222, 198, 0.98)");
    g.addColorStop(1, "rgba(214, 140, 104, 0.96)");
    ctx.beginPath();
    ctx.ellipse(0, 0, r * sc, r * 0.62 * sc, 0, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "rgba(120, 62, 42, 0.45)";
    ctx.lineWidth = Math.max(0.5, 0.8 * sc);
    ctx.stroke();
    // Pincer gap, opening on its own hinge.
    const gap = r * (0.08 + open * 0.34);
    ctx.beginPath();
    ctx.moveTo(r * 0.48 * sc, -r * 0.26 * sc);
    ctx.quadraticCurveTo(r * 1.0 * sc, -r * 0.3 * sc, r * 1.3 * sc, -gap * sc);
    ctx.moveTo(r * 0.48 * sc, r * 0.26 * sc);
    ctx.quadraticCurveTo(r * 1.0 * sc, r * 0.3 * sc, r * 1.26 * sc, gap * sc);
    ctx.stroke();
    ctx.restore();
  }
}

class Shrimp extends Critter {
  constructor() {
    super("shrimp");
    this.scale = rand(1.3, 1.5);
    this.state = "walk";
    this.hold = rand(1, 3);
    this.pending = null;
  }

  think(dt, world) {
    const reef = world.reef;
    // Perched shrimp stand head up on the rock; walking ones lie flat.
    this.tiltTarget = this.state === "perch" ? -1.05 : this.state === "up" ? -0.7 : this.state === "down" ? -0.5 : 0;

    switch (this.state) {
      case "walk": {
        // Shrimp crawl in little bursts and stop a lot.
        if (this.hold > 0.4) this.x += this.dir * 9 * (this.unit * 0.5 + 0.5) * dt;
        this.y = reef.sandTop + 2;
        this.edge(world);
        this.hold -= dt;
        if (this.hold > 0) break;
        const spot = this.nearestPerch(world, 300);
        if (spot) {
          this.startMove(spot, "up");
        } else {
          this.hold = rand(1.6, 3.2);
          if (Math.random() < 0.5) this.dir *= -1;
        }
        break;
      }

      case "pause": {
        // A rush can end standing over a spot with nothing left to grab.
        this.hold -= dt;
        this.clawsOpen = Math.max(0, (this.clawsOpen || 0) - dt * 2);
        if (this.hold > 0) break;
        this.state = "walk";
        this.hold = rand(1.2, 3);
        if (Math.random() < 0.5) this.dir *= -1;
        break;
      }

      case "up": {
        this.climbStep(dt, () => {
          this.state = "perch";
          this.tag = this.target.tag || null;
          this.hold = rand(9, 18);
        });
        break;
      }

      case "perch": {
        const spot = this.perchHere(world);
        if (spot) {
          const k = Math.min(1, dt * 7);
          this.x += (spot.x - this.x) * k;
          this.y += (spot.y - this.y) * k;
        }
        if (this.clean <= 0 && Math.random() < dt * 0.09) this.clean = 1;
        this.hold -= dt;
        if (!spot || this.hold <= 0) {
          this.pending = spot ? this.nearestPerch(world, 230) : null;
          this.tag = null;
          this.startMove({ x: this.x, y: reef.sandTop + 2 }, "down");
        }
        break;
      }

      case "down": {
        this.climbStep(dt, () => {
          if (this.afterDown === "rush") {
            this.afterDown = null;
            this.pending = null;
            this.startMove({ x: this.rushX, y: reef.sandTop + 2 }, "rush");
          } else if (this.pending) {
            const next = this.pending;
            this.pending = null;
            this.startMove(next, "up");
          } else {
            this.state = "walk";
            this.hold = rand(1.2, 3);
          }
        });
        break;
      }

      case "rush": {
        this.rushStep(dt, world);
        break;
      }

      default:
        break;
    }
  }

  draw(ctx) {
    const sc = this.unit * this.scale;
    if (!sc) return;

    const sway = Math.sin(this.phase * 1.05) * (this.state === "perch" ? 0.07 : 0.025);
    const fan = 0.5 + 0.5 * Math.sin(this.phase * 2.2);
    const reach = this.clean > 0 ? Math.sin((1 - this.clean) * Math.PI) : 0;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.beginPath();
    ctx.ellipse(0, 1.2 * sc, 8.5 * sc, 2 * sc, 0, 0, TAU);
    ctx.fillStyle = "rgba(8, 18, 24, 0.18)";
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(this.dir, 1);
    ctx.rotate(this.tilt + sway);
    if (this.tilt < -0.3) ctx.translate(0, -4 * sc);

    // Long white antennae, sweeping back past the tail.
    for (let i = 0; i < 2; i++) {
      const flick = Math.sin(this.phase * 1.1 + i * 1.6) * 3 * sc;
      ctx.beginPath();
      ctx.moveTo(6.6 * sc, -9.2 * sc);
      ctx.bezierCurveTo(
        -2 * sc,
        (-13 - i * 1.6) * sc + flick,
        (-13 - i * 2) * sc,
        (-12 - i * 2.4) * sc + flick,
        (-20 - i * 4) * sc,
        (-6 - i * 3) * sc
      );
      ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
      ctx.lineWidth = Math.max(0.6, 0.9 * sc);
      ctx.lineCap = "round";
      ctx.stroke();
    }

    // Tail fan.
    ctx.save();
    ctx.translate(-10.4 * sc, -5.6 * sc);
    const spread = 1 + 0.09 * Math.sin(this.phase * 1.7);
    for (const [rot, len] of [
      [-0.62, 3.4],
      [-0.15, 3.8],
      [0.32, 3.2],
    ]) {
      ctx.save();
      ctx.rotate(rot * spread);
      ctx.beginPath();
      ctx.ellipse(-len * 0.6 * sc, 0, len * sc, 1.5 * sc, 0, 0, TAU);
      ctx.fillStyle = "rgba(255, 246, 238, 0.92)";
      ctx.fill();
      ctx.strokeStyle = "rgba(198, 84, 68, 0.55)";
      ctx.lineWidth = Math.max(0.4, 0.6 * sc);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Abdomen: three tapered segments with a red band along each.
    for (const seg of [
      { x: -0.4, y: -8.9, rx: 5.2, ry: 2.9, rot: 0.12 },
      { x: -5.2, y: -7.8, rx: 4.2, ry: 2.4, rot: 0.34 },
      { x: -9, y: -6.6, rx: 3.1, ry: 1.9, rot: 0.55 },
    ]) {
      // The abdomen curls and straightens as the shrimp walks: the segments
      // follow one another with a slight lag, like a chain.
      const wob = Math.sin(this.phase * 1.25 + seg.x * 0.35) * 0.035;
      const segRot = seg.rot + wob;
      const g = ctx.createLinearGradient(0, (seg.y - seg.ry) * sc, 0, (seg.y + seg.ry) * sc);
      g.addColorStop(0, "rgba(255, 253, 249, 0.98)");
      g.addColorStop(0.6, "rgba(250, 234, 224, 0.97)");
      g.addColorStop(1, "rgba(228, 194, 178, 0.94)");
      ctx.beginPath();
      ctx.ellipse(seg.x * sc, seg.y * sc, seg.rx * sc, seg.ry * sc, segRot, 0, TAU);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(
        seg.x * sc,
        (seg.y - seg.ry * 0.55) * sc,
        seg.rx * 0.82 * sc,
        seg.ry * 0.42 * sc,
        segRot,
        Math.PI * 1.06,
        Math.PI * 1.94
      );
      ctx.strokeStyle = "rgba(198, 46, 40, 0.85)";
      ctx.lineWidth = Math.max(0.8, seg.ry * 0.5 * sc);
      ctx.lineCap = "round";
      ctx.stroke();
    }

    // Carapace, with the red stripe running over it.
    const cg = ctx.createLinearGradient(0, -13 * sc, 0, -6 * sc);
    cg.addColorStop(0, "rgba(255, 254, 251, 0.98)");
    cg.addColorStop(1, "rgba(238, 210, 196, 0.96)");
    ctx.beginPath();
    ctx.ellipse(4.4 * sc, -9.6 * sc, 4.8 * sc, 3.5 * sc, -0.1, 0, TAU);
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(4.4 * sc, -10.6 * sc, 4.1 * sc, 1.9 * sc, -0.1, Math.PI * 1.05, Math.PI * 1.95);
    ctx.strokeStyle = "rgba(198, 46, 40, 0.9)";
    ctx.lineWidth = Math.max(1.1, 1.8 * sc);
    ctx.stroke();

    // Rostrum.
    ctx.beginPath();
    ctx.moveTo(8.6 * sc, -10.8 * sc);
    ctx.lineTo(12.4 * sc, -12.2 * sc);
    ctx.lineTo(8.8 * sc, -9.2 * sc);
    ctx.closePath();
    ctx.fillStyle = "rgba(252, 238, 228, 0.96)";
    ctx.fill();

    // Eyes on short stalks.
    for (const [ex, ey, r] of [
      [8.2, -10.6, 0.95],
      [6.9, -11.2, 0.88],
    ]) {
      ctx.beginPath();
      ctx.arc(ex * sc, ey * sc, Math.max(0.9, r * sc), 0, TAU);
      ctx.fillStyle = "#0e1216";
      ctx.fill();
      ctx.beginPath();
      ctx.arc((ex - 0.35) * sc, (ey - 0.45) * sc, Math.max(0.3, 0.55 * sc), 0, TAU);
      ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
      ctx.fill();
    }

    // Cleaning claws, held forward and opening when it works.
    for (let i = 0; i < 2; i++) {
      const ay = (-7.6 + i * 1.7) * sc;
      const tipX = (10.6 + reach * 3.2) * sc;
      const tipY = (ay / sc - 1.4 - reach * 1.6) * sc;
      ctx.beginPath();
      ctx.moveTo(7.4 * sc, ay);
      ctx.quadraticCurveTo((9.2 + reach * 1.2) * sc, ay - 0.8 * sc, tipX, tipY);
      ctx.strokeStyle = "rgba(248, 214, 198, 0.98)";
      ctx.lineWidth = Math.max(0.9, 1.5 * sc);
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(tipX, tipY, Math.max(0.9, 1.4 * sc), Math.max(0.7, 0.9 * sc), -0.3, 0, TAU);
      ctx.fillStyle = "rgba(255, 252, 248, 0.95)";
      ctx.fill();
      ctx.strokeStyle = "rgba(198, 84, 68, 0.5)";
      ctx.lineWidth = Math.max(0.4, 0.6 * sc);
      ctx.stroke();
    }

    // Banded swimming legs, fanning as it sits.
    for (let i = 0; i < 3; i++) {
      const bx = (1.8 - i * 2.6) * sc;
      const by = (-7.2 - i * 1.1) * sc;
      const kick = (fan - 0.5) * 2.2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx - 0.6 * sc, by + 2.2 * sc, bx - 1.6 * sc, (by / sc + 3.8 + kick * (i % 2 ? -1 : 1)) * sc);
      ctx.strokeStyle = "rgba(236, 168, 150, 0.92)";
      ctx.lineWidth = Math.max(0.6, 1 * sc);
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bx - 0.5 * sc, by + 1.9 * sc);
      ctx.lineTo(bx - 0.9 * sc, by + 2.5 * sc);
      ctx.strokeStyle = "rgba(255, 252, 248, 0.95)";
      ctx.lineWidth = Math.max(0.6, 1 * sc);
      ctx.stroke();
    }

    ctx.restore();
  }
}

export function createCritter(kind) {
  return kind === "shrimp" ? new Shrimp() : new Hermit();
}
