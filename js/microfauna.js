// Tiny life on the sand.
//
// These are not stock and cannot be bought: they are the small animals every
// mature tank grows, and they make the floor read as a living surface instead
// of painted sand. Each one is a few pixels long, so the drawing is mostly a
// silhouette, a leg or two and a shadow. The population is seeded, so a resize
// keeps the same animals in the same places instead of reshuffling them.

const TAU = Math.PI * 2;

// 184 animals: the middle of the 140-190 range, split so the floor has a
// readable mix rather than a cloud of one kind.
const GROUPS = [
  { key: "copepod", n: 44 },
  { key: "amphipod", n: 34 },
  { key: "brittlestar", n: 20 },
  { key: "snail", n: 26 },
  { key: "worm", n: 28 },
  { key: "seaflea", n: 32 },
];

// Half-size in pixels at the tank's normal scale. The whole animal, legs and
// antennae included, stays inside the 1-4 px band the floor needs: any bigger
// and it stops being background life and starts competing with the crew.
const SIZE = {
  copepod: [0.55, 0.9],
  amphipod: [0.55, 0.95],
  brittlestar: [0.5, 0.95],
  snail: [0.55, 0.95],
  worm: [0.8, 1.45],
  seaflea: [0.55, 0.9],
};

// A small, fast PRNG. A fixed seed makes the same population on every load.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const between = (rand, a, b) => a + rand() * (b - a);

// Some kinds sit on the sand and some hover a little above it. The offsets are
// in the reef's own scale, so they stay proportional when the window changes.
const LIFT = {
  copepod: [-3.2, -0.8],
  amphipod: [-0.7, 0],
  brittlestar: [0, 0.4],
  snail: [0, 0.2],
  worm: [-0.5, 0],
  seaflea: [-2.4, -0.6],
};

const RATE = {
  copepod: 2.6,
  amphipod: 2.1,
  brittlestar: 0.42,
  snail: 0.55,
  worm: 0.8,
  seaflea: 2.2,
};

export function createMicrofauna(reef, w) {
  const rand = rng(0x5ea1f00d);
  const list = [];
  for (const group of GROUPS) {
    const [lo, hi] = SIZE[group.key];
    const [liftLo, liftHi] = LIFT[group.key];
    for (let i = 0; i < group.n; i++) {
      const kind = group.key;
      list.push({
        kind,
        // Positions are fractions of the tank width, so a resize moves the
        // population with the sand instead of piling it on one side.
        nx: between(rand, 0.015, 0.985),
        dy: between(rand, liftLo, liftHi),
        size: between(rand, lo, hi),
        dir: rand() < 0.5 ? -1 : 1,
        phase: rand() * TAU,
        timer: between(rand, 0.2, 3.4),
        speed: between(rand, 0.7, 1.4),
        // A per-animal rate, so no two wiggle in step.
        beat: between(rand, 0.75, 1.3),
        // The sea flea's dash and the copepod's hop both need a little clock.
        jump: 0,
        dart: 0,
        // Brittle stars keep a slow, uneven creep; worms keep their burrow.
        anchor: between(rand, 0.02, 0.98),
        arms: 5 + (rand() < 0.07 ? 1 : 0),
        tone: Math.floor(rand() * 3),
      });
    }
  }
  return list;
}

// The palette is kept close to the sand: warm greys, faint pink and one dark
// brown. A bright colour at this size looks like a pixel fault, not an animal.
const TONES = [
  { body: "rgba(86, 70, 50, 0.72)", edge: "rgba(46, 38, 28, 0.5)" },
  { body: "rgba(126, 105, 78, 0.7)", edge: "rgba(58, 46, 32, 0.45)" },
  { body: "rgba(166, 138, 104, 0.66)", edge: "rgba(84, 64, 44, 0.4)" },
];

export function updateMicrofauna(list, dt, world) {
  if (!list || !list.length) return;
  const w = Math.max(1, world.w || 1);
  for (const c of list) {
    c.phase += dt * RATE[c.kind] * c.beat;
    c.timer -= dt;

    switch (c.kind) {
      case "copepod": {
        // A hop is a short arc: up, over a few pixels, and back down.
        if (c.jump > 0) {
          c.jump -= dt * 3.2;
          if (c.jump < 0) c.jump = 0;
          c.nx += (c.dir * 9 * dt) / w;
        } else if (c.timer <= 0) {
          c.timer = 0.9 + (c.phase % 1) * 1.4;
          c.jump = 1;
          if (c.nx < 0.04) c.dir = 1;
          if (c.nx > 0.96) c.dir = -1;
        }
        break;
      }

      case "seaflea": {
        // A dart is quicker and flatter than a hop: a few pixels and a stop.
        if (c.dart > 0) {
          c.dart -= dt;
          c.nx += (c.dir * 24 * dt) / w;
        } else if (c.timer <= 0) {
          c.timer = 1.1 + (c.phase % 1) * 2.2;
          c.dart = 0.18;
          if (c.nx < 0.04) c.dir = 1;
          if (c.nx > 0.96) c.dir = -1;
        }
        break;
      }

      case "amphipod": {
        // Crawl in bursts: a scuttle, then a pause to feel the sand.
        const moving = c.timer > 1.1;
        if (moving) c.nx += (c.dir * 7 * c.speed * dt) / w;
        if (c.nx < 0.02) {
          c.nx = 0.02;
          c.dir = 1;
        } else if (c.nx > 0.98) {
          c.nx = 0.98;
          c.dir = -1;
        }
        break;
      }

      case "snail": {
        // A snail glides; there is no stop-start in it.
        c.nx += (c.dir * 1.5 * c.speed * dt) / w;
        if (c.nx < 0.02) {
          c.nx = 0.02;
          c.dir = 1;
        } else if (c.nx > 0.98) {
          c.nx = 0.98;
          c.dir = -1;
        }
        break;
      }

      case "brittlestar": {
        // Creep a little, rest a little, and let the arms do the moving.
        if (c.timer > 1.8) c.nx += (c.dir * 0.9 * c.speed * dt) / w;
        if (c.timer <= 0) {
          c.timer = 2.4 + (c.phase % 1) * 2.6;
          if (c.phase % 1 < 0.3) c.dir *= -1;
        }
        break;
      }

      case "worm": {
        // A detritus worm stays in one spot and stretches out to feed. Its
        // anchor is fixed; the draw pass turns phase into length.
        c.nx = c.anchor;
        break;
      }

      default:
        break;
    }

    if (c.nx < 0.012) c.nx = 0.012;
    if (c.nx > 0.988) c.nx = 0.988;
    if (c.timer <= 0) c.timer = 0.6 + ((c.phase * 3.1) % 1) * 2.8;
  }
}

function shadow(ctx, x, y, r, alpha) {
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.34, 0, 0, TAU);
  ctx.fillStyle = `rgba(28, 20, 12, ${alpha})`;
  ctx.fill();
}

export function drawMicrofauna(ctx, list, reef, t) {
  if (!list || !list.length || !reef || !reef.sandTop) return;
  // The sand life is already measured in pixels. Scaling it by the reef's
  // window factor made a 0.6-pixel animal at a narrow window, which the canvas
  // either dropped or drew as a single dim pixel. Keep a floor so the floor is
  // still alive at the size the preview panel uses.
  const s = Math.max(1.5, (reef.s || 1) * 1.4);
  const sand = reef.sandTop;
  const w = reef.w;

  for (const c of list) {
    const size = c.size * s;
    if (size < 0.35) continue;
    const x = c.nx * w;
    const hover = (c.jump || 0) * 5.5 * s;
    const y = sand + c.dy * s - hover;
    const tone = TONES[c.tone % TONES.length];

    // A soft contact shadow keeps every one of them on the sand, even the
    // ones in the middle of a hop.
    const drop = Math.max(0.5, sand + 1.5 - y);
    shadow(ctx, x, sand + 1.5, size * (c.kind === "brittlestar" ? 2.1 : 1.5), 0.16 * Math.max(0.25, 1 - drop / 26));

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(c.dir, 1);

    const sway = Math.sin(c.phase);
    const wobble = Math.sin(c.phase * 1.7 + 0.6);
    const breath = 0.8 + 0.22 * Math.sin(c.phase * 1.2);

    switch (c.kind) {
      case "copepod": {
        // A teardrop with two long antennae and a flicking tail. The antennae
        // are what the eye reads first at this size.
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 1.02, size * 0.55, -0.12 + sway * 0.08, 0, TAU);
        ctx.fillStyle = tone.body;
        ctx.fill();
        ctx.strokeStyle = tone.edge;
        ctx.lineWidth = Math.max(0.22, size * 0.16);
        ctx.beginPath();
        ctx.moveTo(size * 0.7, -size * 0.2);
        ctx.quadraticCurveTo(size * 1.8, -size * 1.15, size * 2.5, -size * 1.35 + sway * size * 0.35);
        ctx.moveTo(size * 0.62, -size * 0.05);
        ctx.quadraticCurveTo(size * 1.6, -size * 0.5, size * 2.2, -size * 0.55 + sway * size * 0.3);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-size * 0.9, 0);
        ctx.lineTo(-size * 1.65, -size * 0.34);
        ctx.lineTo(-size * 1.6, size * 0.3);
        ctx.stroke();
        // Three paddle legs, out of step.
        ctx.lineWidth = Math.max(0.18, size * 0.12);
        for (let i = 0; i < 3; i++) {
          const k = Math.sin(c.phase * 3 + i * 1.4) * size * 0.42;
          ctx.beginPath();
          ctx.moveTo(size * (0.1 + i * 0.3), size * 0.3);
          ctx.lineTo(size * (0.05 + i * 0.3) + k, size * 0.85);
          ctx.stroke();
        }
        break;
      }

      case "amphipod": {
        // A comma-shaped body lying on its side, with a row of legs under it.
        ctx.beginPath();
        ctx.ellipse(-size * 0.1, -size * 0.1, size * 1.25, size * 0.5, -0.3 + sway * 0.1, 0, TAU);
        ctx.fillStyle = tone.body;
        ctx.fill();
        ctx.strokeStyle = tone.edge;
        ctx.lineWidth = Math.max(0.2, size * 0.14);
        ctx.stroke();
        // Segment creases down the back.
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(size * (-0.6 + i * 0.5), -size * 0.42);
          ctx.lineTo(size * (-0.55 + i * 0.5), size * 0.1);
          ctx.globalAlpha = 0.45;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.beginPath();
        ctx.moveTo(-size * 1.2, -size * 0.1);
        ctx.quadraticCurveTo(-size * 1.9, -size * 0.5, -size * 2.3, -size * 0.1);
        ctx.stroke();
        // Antennae and walking legs.
        ctx.beginPath();
        ctx.moveTo(size * 1.05, -size * 0.1);
        ctx.quadraticCurveTo(size * 1.7, -size * 0.5, size * 2.0, -size * 0.1);
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const kick = Math.sin(c.phase * 2.6 + i * 1.1) * size * 0.22;
          ctx.beginPath();
          ctx.moveTo(size * (-0.55 + i * 0.32), size * 0.3);
          ctx.lineTo(size * (-0.5 + i * 0.32) + kick, size * 0.9);
          ctx.stroke();
        }
        break;
      }

      case "brittlestar": {
        // Five thin arms, each a jointed line, waving out of phase. The disc
        // stays small; the arms make the shape.
        const arm = size * 1.65;
        ctx.strokeStyle = tone.body;
        ctx.lineWidth = Math.max(0.28, size * 0.16);
        for (let i = 0; i < c.arms; i++) {
          const a = (i / c.arms) * TAU + 0.4 + Math.sin(c.phase * 0.6 + i) * 0.12;
          const wave = Math.sin(c.phase * 1.1 + i * 1.7) * 0.18;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(
            Math.cos(a + wave) * arm * 0.55,
            Math.sin(a + wave) * arm * 0.55,
            Math.cos(a + wave * 1.7) * arm,
            Math.sin(a + wave * 1.7) * arm
          );
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.5, 0, TAU);
        ctx.fillStyle = tone.edge;
        ctx.fill();
        break;
      }

      case "snail": {
        // A tiny spiral shell over a pale foot. The shell turns as it glides.
        ctx.beginPath();
        ctx.ellipse(-size * 0.15, size * 0.45, size * 1.0, size * 0.24, 0, 0, TAU);
        ctx.fillStyle = "rgba(222, 206, 178, 0.62)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-size * 0.1, -size * 0.15, size * 0.72, 0, TAU);
        ctx.fillStyle = tone.body;
        ctx.fill();
        ctx.strokeStyle = tone.edge;
        ctx.lineWidth = Math.max(0.18, size * 0.13);
        ctx.beginPath();
        ctx.arc(-size * 0.1, -size * 0.15, size * 0.46, 0.3, TAU * 0.92);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(size * 0.5, size * 0.1);
        ctx.lineTo(size * 0.82, -size * 0.42 + sway * size * 0.15);
        ctx.moveTo(size * 0.36, size * 0.18);
        ctx.lineTo(size * 0.68, -size * 0.1);
        ctx.stroke();
        break;
      }

      case "worm": {
        // Stretch, then pull in: five short segments make a line that moves
        // like a living elastic rather than a stick.
        const len = size * 2.4 * breath;
        const segs = 5;
        ctx.strokeStyle = "rgba(186, 132, 116, 0.66)";
        ctx.lineWidth = Math.max(0.3, size * 0.26);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-len * 0.1, size * 0.2);
        for (let i = 1; i <= segs; i++) {
          const k = i / segs;
          const xx = -len * 0.1 + Math.cos(k * 1.3 - 0.4) * len * k;
          const yy = size * 0.2 - Math.sin(k * 2.1 + c.phase * 0.5) * size * 0.55 * k;
          ctx.lineTo(xx, yy);
        }
        ctx.stroke();
        ctx.strokeStyle = "rgba(222, 176, 158, 0.45)";
        ctx.lineWidth = Math.max(0.18, size * 0.1);
        ctx.beginPath();
        ctx.moveTo(-len * 0.1, size * 0.12);
        ctx.lineTo(len * 0.7, size * 0.05 - size * 0.3 * breath);
        ctx.stroke();
        break;
      }

      case "seaflea": {
        // A compact oval, a tail and two antennae; the dart is in the pose.
        const crouch = c.dart > 0 ? 0.22 : 0;
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 0.95, size * (0.48 + crouch), -0.05 + sway * 0.1, 0, TAU);
        ctx.fillStyle = tone.body;
        ctx.fill();
        ctx.strokeStyle = tone.edge;
        ctx.lineWidth = Math.max(0.18, size * 0.12);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-size * 0.8, 0);
        ctx.quadraticCurveTo(-size * 1.5, -size * 0.3 + wobble * size * 0.2, -size * 2.0, -size * 0.05);
        ctx.moveTo(size * 0.65, -size * 0.15);
        ctx.quadraticCurveTo(size * 1.3, -size * 0.55, size * 1.65, -size * 0.8 + sway * size * 0.2);
        ctx.stroke();
        for (let i = 0; i < 3; i++) {
          const kick = Math.sin(c.phase * 4 + i * 1.3) * size * 0.18;
          ctx.beginPath();
          ctx.moveTo(size * (-0.3 + i * 0.3), size * 0.35);
          ctx.lineTo(size * (-0.26 + i * 0.3) + kick, size * 0.8);
          ctx.stroke();
        }
        break;
      }

      default:
        break;
    }

    ctx.restore();
  }
}
