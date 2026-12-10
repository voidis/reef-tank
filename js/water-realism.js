// Water, light and camera detail.
//
// The old water pass was a vertical gradient with a repeating caustic net. A
// real tank is a medium: the surface has a moving underside, light is scattered
// by suspended matter, near particles go out of focus, the glass has its own
// reflection, and a lens adds bloom, grain and a little colour split.
//
// Everything here is deterministic and cheap. The expensive shapes (bokeh,
// grain, glass dirt) are built once and reused; per-frame work is a few hundred
// vector shapes and cached blits. No full-frame pixel loops run in the live
// loop.

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function rng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// A soft round sprite. Cached because a real bokeh disc is a gradient, and
// rebuilding a gradient for every foreground mote every frame is wasted work.
function softDisc(size, r, g, b, core = 0.5) {
  const c = makeCanvas(size, size);
  const x = c.getContext("2d");
  const h = size * 0.5;
  const grad = x.createRadialGradient(h, h, 0, h, h, h);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${core})`);
  grad.addColorStop(0.3, `rgba(${r}, ${g}, ${b}, ${core * 0.72})`);
  grad.addColorStop(0.68, `rgba(${r}, ${g}, ${b}, ${core * 0.18})`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  x.fillStyle = grad;
  x.fillRect(0, 0, size, size);
  return c;
}

function bubbleSprite(size = 32) {
  const c = makeCanvas(size, size);
  const x = c.getContext("2d");
  const r = size * 0.5 - 1;
  x.beginPath();
  x.arc(size / 2, size / 2, r, 0, TAU);
  x.fillStyle = "rgba(202, 244, 255, 0.05)";
  x.fill();
  x.strokeStyle = "rgba(226, 254, 255, 0.42)";
  x.lineWidth = 1;
  x.stroke();
  x.beginPath();
  x.arc(size / 2 - r * 0.3, size / 2 - r * 0.34, r * 0.21, 0, TAU);
  x.fillStyle = "rgba(255, 255, 255, 0.78)";
  x.fill();
  return c;
}

// A faint fingerprint/smudge tile for the inside of the glass. At tank size it
// is almost invisible; at a still export it stops the front pane reading as a
// perfectly clean sheet of plastic.
function smudgeSprite(size = 256) {
  const c = makeCanvas(size, size);
  const x = c.getContext("2d");
  const rand = rng(4801);
  x.globalCompositeOperation = "lighter";
  for (let i = 0; i < 7; i++) {
    const cx = size * (0.2 + rand() * 0.6);
    const cy = size * (0.2 + rand() * 0.6);
    const rr = size * (0.08 + rand() * 0.18);
    const g = x.createRadialGradient(cx, cy, rr * 0.2, cx, cy, rr);
    g.addColorStop(0, "rgba(210, 238, 250, 0.018)");
    g.addColorStop(0.55, "rgba(210, 238, 250, 0.006)");
    g.addColorStop(1, "rgba(210, 238, 250, 0)");
    x.fillStyle = g;
    x.beginPath();
    x.arc(cx, cy, rr, 0, TAU);
    x.fill();
  }
  return c;
}

function grainSprite(size = 96) {
  const c = makeCanvas(size, size);
  const x = c.getContext("2d");
  const img = x.createImageData(size, size);
  const rand = rng(911);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + Math.round(rand() * 100);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = Math.round(rand() * 34);
  }
  x.putImageData(img, 0, 0);
  return c;
}

export class WaterRealism {
  constructor() {
    this.w = 0;
    this.h = 0;
    this.sandTop = 0;
    this.seed = 73;
    this.dust = [];
    this.bokeh = [];
    this.copepods = [];
    this.detritus = [];
    this.micro = [];
    this.grain = null;
    this.smudge = null;
    this.bubble = null;
    this._grainPatterns = null;
    this.overfeed = 0;
    this.showBubbles = true;
    this.bubbleColumns = [];
  }

  setCare(care) {
    this.overfeed = clamp(Number(care && care.overfeed) || 0, 0, 1);
  }

  setEffects(effects) {
    // The existing "Bubbles" switch must turn off the new bubble curtains too.
    // Missing effects (tests, older callers) keep the bubbles on.
    this.showBubbles = !effects || effects.bubbles !== false;
  }

  layout(w, h, sandTop) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.sandTop = sandTop || h * 0.85;

    const rand = rng(this.seed + Math.round(this.w));
    const spread = () => [rand() * this.w, rand() * this.sandTop];

    // Dust has three scales. Small and sharp reads as suspended matter; modest
    // specks read as texture; the large discs read as out-of-focus foreground
    // particles and give the lens a sense of depth.
    this.dust = [];
    for (let i = 0; i < 190; i++) {
      const [x, y] = spread();
      const near = i % 17 === 0;
      this.dust.push({
        x,
        y,
        r: near ? 2.2 + rand() * 2.2 : 0.35 + rand() * 1.15,
        a: near ? 0.09 + rand() * 0.08 : 0.05 + rand() * 0.16,
        vx: (rand() - 0.5) * 3.4,
        vy: (rand() - 0.5) * 2.2 - 0.35,
        ph: rand() * TAU,
        near,
      });
    }

    this.bokeh = [];
    for (let i = 0; i < 14; i++) {
      const [x, y] = spread();
      this.bokeh.push({
        x,
        y,
        r: 8 + rand() * 14,
        a: 0.018 + rand() * 0.032,
        vx: (rand() - 0.5) * 2.2,
        vy: (rand() - 0.5) * 1.2,
        ph: rand() * TAU,
        warm: rand() > 0.75,
      });
    }

    // Copepods are the small life a real reef is full of. They hop in short
    // bursts, not a smooth drift.
    this.copepods = [];
    for (let i = 0; i < 26; i++) {
      const [x, y] = spread();
      this.copepods.push({
        x,
        y: Math.min(this.sandTop - 20, Math.max(20, y)),
        r: 0.75 + rand() * 1.1,
        a: 0.12 + rand() * 0.18,
        ph: rand() * TAU,
        sp: 5 + rand() * 13,
        len: 1.4 + rand() * 2.8,
      });
    }

    // Sinking organic fragments: food colloids, leaf bits, coral mucus.
    this.detritus = [];
    for (let i = 0; i < 20; i++) {
      const [x, y] = spread();
      this.detritus.push({
        x,
        y: Math.max(25, Math.min(this.sandTop - 10, y)),
        r: 1.1 + rand() * 2.6,
        a: 0.08 + rand() * 0.14,
        vx: (rand() - 0.5) * 4,
        vy: 2 + rand() * 5,
        ph: rand() * TAU,
        brown: rand() > 0.45,
        rot: rand() * TAU,
      });
    }

    // Microbubbles are ellipsoidal and rise faster as they grow. They carry a
    // tiny highlight, so they read as gas and not dust.
    this.micro = [];
    for (let i = 0; i < 46; i++) {
      this.micro.push({
        x: rand() * this.w,
        y: this.sandTop - rand() * this.h * 0.55,
        r: 0.55 + rand() * 1.7,
        a: 0.16 + rand() * 0.2,
        sp: 9 + rand() * 22,
        wob: 3 + rand() * 8,
        ph: rand() * TAU,
        delay: rand() * 3,
      });
    }

    // Two quiet bubble curtains, the kind a filter return leaves in a real
    // tank. They rise from the back corners, so they sit behind the residents.
    this.bubbleColumns = [
      { x: this.w * 0.15, y: this.sandTop - 8, phase: 0.23, rate: 0.085 },
      { x: this.w * 0.84, y: this.sandTop - 8, phase: 1.7, rate: 0.062 },
    ];

    if (!this.grain) this.grain = grainSprite(96);
    if (!this.smudge) this.smudge = smudgeSprite(256);
    if (!this.bubble) this.bubble = bubbleSprite(32);
    this._grainPatterns = null;
  }

  update(dt) {
    const w = this.w;
    const sand = this.sandTop;
    for (const p of this.dust) {
      p.x += (p.vx + Math.sin(p.ph) * 0.8) * dt;
      p.y += (p.vy + Math.cos(p.ph * 1.3) * 0.5) * dt;
      if (p.x < -20) p.x = w + 20;
      if (p.x > w + 20) p.x = -20;
      if (p.y < 12) p.y = sand;
      if (p.y > sand) p.y = 12;
    }
    for (const p of this.bokeh) {
      p.x += (p.vx + Math.sin(p.ph) * 0.55) * dt;
      p.y += p.vy * dt;
      if (p.x < -30) p.x = w + 30;
      if (p.x > w + 30) p.x = -30;
      if (p.y < -20) p.y = sand;
      if (p.y > sand) p.y = -20;
    }
    for (const p of this.copepods) {
      p.ph += dt * (0.8 + p.sp * 0.03);
      p.x += Math.cos(p.ph * 1.7) * p.sp * dt;
      p.y += Math.sin(p.ph * 2.1) * p.sp * 0.45 * dt;
      if (p.x < 12) p.x = 12;
      if (p.x > w - 12) p.x = w - 12;
      if (p.y < 14) p.y = 14;
      if (p.y > sand - 12) p.y = sand - 12;
    }
    for (const p of this.detritus) {
      p.ph += dt * 0.55;
      p.x += (Math.sin(p.ph) * 3 + p.vx) * dt;
      p.y += p.vy * dt;
      p.rot += dt * 0.2;
      if (p.y > sand - 3) {
        p.y = sand - 3;
        p.vy = 0;
        p.vx *= 0.9;
      }
      if (p.x < 12) p.x = 12;
      if (p.x > w - 12) p.x = w - 12;
    }
    for (const p of this.micro) {
      if (p.delay > 0) {
        p.delay -= dt;
        continue;
      }
      p.y -= p.sp * dt;
      p.x += Math.sin(p.ph + p.y * 0.02) * p.wob * dt;
      if (p.y < 8) {
        p.y = sand - 10;
        p.x = Math.random() * w;
        p.delay = Math.random() * 2.5;
      }
    }
  }

  // ---- surface -------------------------------------------------------------
  // The underside of the surface is the strongest "you are underwater" cue. A
  // bright band is not enough: the eye expects a moving meniscus, a broad
  // Snell window, and dark total-internal-reflection wedges at the edges.
  drawSurface(ctx, t, reef) {
    const { w, h } = this;
    const tint = reef.surfaceTint || "226, 250, 255";
    const band = Math.max(26, h * 0.055);

    ctx.save();
    // TIR: the edges of the surface turn mirror-dark because light cannot leave
    // the water at a shallow angle. Two soft wedges are enough at tank size.
    for (const side of [-1, 1]) {
      const x = side < 0 ? 0 : w;
      // The wedge must reach zero before the bottom edge of its fill rect.
      // A radius wider than that rect left a hard horizontal seam halfway
      // down the tank, where the clipped gradient stopped mid-fade.
      const tirR = Math.min(w * 0.62, h * 0.46);
      const g = ctx.createRadialGradient(x, 0, 0, x, 0, tirR);
      g.addColorStop(0, "rgba(2, 26, 38, 0.32)");
      g.addColorStop(0.55, "rgba(2, 26, 38, 0.1)");
      g.addColorStop(1, "rgba(2, 26, 38, 0)");
      ctx.fillStyle = g;
      // Fill the whole frame. The gradient already dies at 0.46 h, so there
      // is no extra paint below it, and no clip edge where the old half-frame
      // rect stopped.
      ctx.fillRect(0, 0, w, h);
    }

    // Snell's window: the cone of the room above the tank that the surface
    // still lets through. It is painted as an open radial falloff, not a filled
    // ellipse: a filled ellipse leaves a hard rim across the water that reads
    // as a wire, not as light.
    const cx = w * 0.49;
    const cy = -h * 0.18;
    const window = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w * 0.42, h * 0.48));
    window.addColorStop(0, `rgba(${tint}, 0.095)`);
    window.addColorStop(0.3, `rgba(${tint}, 0.042)`);
    window.addColorStop(0.68, `rgba(${tint}, 0.009)`);
    window.addColorStop(1, `rgba(${tint}, 0)`);
    ctx.fillStyle = window;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();

    // The moving upper band and its uneven lower lip. The old straight band was
    // the main reason the top of the tank read as a UI panel.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    for (let x = w; x >= 0; x -= 20) {
      const y =
        band * 0.48 +
        Math.sin(x * 0.011 + t * 0.83) * 4.2 +
        Math.sin(x * 0.026 - t * 1.17) * 1.8 +
        Math.sin(x * 0.005 + t * 0.23) * 2.2;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const surface = ctx.createLinearGradient(0, 0, 0, band * 1.7);
    surface.addColorStop(0, `rgba(${tint}, 0.115)`);
    surface.addColorStop(0.35, `rgba(${tint}, 0.04)`);
    surface.addColorStop(1, `rgba(${tint}, 0)`);
    ctx.fillStyle = surface;
    ctx.fill();

    // Mirror ribbons on the underside: long, low-contrast, and uneven. They are
    // the visual equivalent of a reflection, not a row of scanlines.
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 7; i++) {
      const y = 5 + i * 4.1 + i * i * 0.22;
      const ph = i * 1.83 + 0.4;
      const amp = 1.2 + (i % 3) * 1.1;
      ctx.beginPath();
      for (let x = -20; x <= w + 20; x += 18) {
        const wob =
          Math.sin(x * 0.012 + t * 1.03 + ph) * amp +
          Math.sin(x * 0.031 - t * 1.51 + ph * 0.6) * 0.58;
        const yy = y + wob;
        if (x === -20) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.strokeStyle = `rgba(${tint}, ${0.032 + (i % 2) * 0.014})`;
      ctx.lineWidth = 0.8 + (i % 2) * 0.55;
      ctx.stroke();
    }

    // Dappled light refracted by the surface, just under the line.
    if (reef.dapplePattern) {
      const pat = reef.dapplePattern(ctx);
      const tile = Math.max(320, w * 0.38);
      const k = tile / 256;
      ctx.save();
      ctx.globalAlpha = 0.055;
      ctx.translate((t * 4) % tile, Math.sin(t * 0.6) * 4);
      ctx.scale(k, k);
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w / k + 2, (band * 2.2) / k);
      ctx.restore();
    }
    ctx.restore();

    // Waterline at the very top: a bright meniscus with dark contact edges.
    ctx.save();
    const men = ctx.createLinearGradient(0, 0, 0, 12);
    men.addColorStop(0, "rgba(255, 255, 255, 0.11)");
    men.addColorStop(0.35, `rgba(${tint}, 0.055)`);
    men.addColorStop(1, `rgba(${tint}, 0)`);
    ctx.fillStyle = men;
    ctx.fillRect(0, 0, w, 12);
    ctx.strokeStyle = `rgba(${tint}, 0.16)`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const y = 5 + Math.sin(x * 0.017 + t * 0.9) * 1.5 + Math.sin(x * 0.041 - t * 1.2) * 0.7;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // ---- suspended life ------------------------------------------------------
  drawBack(ctx, t, reef) {
    const nearFar = this.dust;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of nearFar) {
      if (p.near) continue;
      ctx.globalAlpha = p.a;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fillStyle = "rgba(220, 248, 255, 1)";
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // Copepods: a body, a tail and two antennae. They are only a few pixels, but
    // the irregular hops break the "everything is a smooth particle" feel.
    for (const p of this.copepods) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(p.ph) * 0.5);
      ctx.fillStyle = `rgba(220, 250, 246, ${p.a})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.len, p.r, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = `rgba(220, 250, 246, ${p.a * 0.7})`;
      ctx.lineWidth = 0.45;
      ctx.beginPath();
      ctx.moveTo(p.len * 0.5, 0);
      ctx.lineTo(p.len * 1.25, -p.r * 1.7);
      ctx.moveTo(p.len * 0.5, 0);
      ctx.lineTo(p.len * 1.25, p.r * 1.7);
      ctx.stroke();
      ctx.restore();
    }

    // Organic detritus sinks and tumbles. It is deliberately warmer than the
    // mineral dust so it reads as food/leaf, not as another speck of sand.
    for (const p of this.detritus) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.brown
        ? `rgba(146, 104, 62, ${p.a})`
        : `rgba(92, 122, 76, ${p.a})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 1.7, p.r * 0.55, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 236, 198, ${p.a * 0.35})`;
      ctx.beginPath();
      ctx.ellipse(-p.r * 0.35, -p.r * 0.15, p.r * 0.6, p.r * 0.18, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    this.drawBubbleColumns(ctx, t);

    for (const p of this.micro) {
      if (p.delay > 0) continue;
      ctx.save();
      ctx.globalAlpha = p.a;
      ctx.translate(p.x, p.y);
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, TAU);
      ctx.fillStyle = "rgba(224, 254, 255, 0.08)";
      ctx.fill();
      ctx.strokeStyle = "rgba(235, 255, 255, 0.58)";
      ctx.lineWidth = 0.55;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-p.r * 0.25, -p.r * 0.3, Math.max(0.35, p.r * 0.18), 0, TAU);
      ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
      ctx.fill();
      ctx.restore();
    }
  }

  drawBubbleColumns(ctx, t) {
    if (!this.showBubbles) return;
    const { sandTop } = this;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const col of this.bubbleColumns) {
      for (let i = 0; i < 9; i++) {
        const cycle = (t * col.rate + i * 0.117 + col.phase) % 1;
        const y = sandTop - 7 - cycle * (sandTop - 26);
        const x = col.x + Math.sin(t * 0.8 + i * 1.9 + col.phase) * (3 + cycle * 8);
        const r = 0.7 + (i % 3) * 0.55 + cycle * 0.8;
        ctx.globalAlpha = (0.18 + (i % 3) * 0.06) * (1 - cycle * 0.4);
        ctx.drawImage(this.bubble, x - r * 2, y - r * 2, r * 4, r * 4);
      }
    }
    ctx.restore();
  }

  drawFront(ctx, t, reef) {
    // Foreground bokeh. These are the particles closest to the glass; they are
    // soft, large and very faint, which is exactly how a lens sees motes.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of this.bokeh) {
      const sprite = p.warm ? this._warmDisc() : this._coolDisc();
      ctx.globalAlpha = p.a;
      ctx.drawImage(sprite, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
    ctx.restore();

    // A turbid tank is not just darker: suspended organic matter turns the
    // far water warm and lowers contrast. This is the visual side of the care
    // meter, so overfeeding has a consequence you can see.
    if (this.overfeed > 0.015) {
      ctx.save();
      const hue = this.overfeed > 0.45 ? "126, 104, 64" : "108, 132, 96";
      const haze = ctx.createLinearGradient(0, 0, 0, this.h);
      haze.addColorStop(0, `rgba(${hue}, ${0.025 * this.overfeed})`);
      haze.addColorStop(0.55, `rgba(${hue}, ${0.07 * this.overfeed})`);
      haze.addColorStop(1, `rgba(${hue}, ${0.13 * this.overfeed})`);
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.restore();
    }

    // A little glass dirt and a faint wipe, only where a real pane gets it.
    if (this.smudge) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.drawImage(this.smudge, this.w * 0.04, this.h * 0.05, this.w * 0.3, this.h * 0.32);
      ctx.globalAlpha = 0.16;
      ctx.drawImage(this.smudge, this.w * 0.68, this.h * 0.58, this.w * 0.28, this.h * 0.3);
      ctx.restore();
    }

    // Glass edge and a soft room reflection: a thin diagonal sheet of light,
    // not a flat white veil.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const room = ctx.createLinearGradient(0, 0, this.w * 0.75, this.h);
    room.addColorStop(0, "rgba(188, 230, 255, 0.018)");
    room.addColorStop(0.16, "rgba(188, 230, 255, 0.006)");
    room.addColorStop(0.4, "rgba(188, 230, 255, 0)");
    ctx.fillStyle = room;
    ctx.fillRect(0, 0, this.w, this.h);

    const edge = ctx.createLinearGradient(0, 0, 0, this.h);
    edge.addColorStop(0, "rgba(230, 255, 255, 0.06)");
    edge.addColorStop(0.1, "rgba(230, 255, 255, 0.012)");
    edge.addColorStop(1, "rgba(230, 255, 255, 0)");
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 2.2, this.h);
    ctx.fillRect(this.w - 2.2, 0, 2.2, this.h);
    ctx.restore();
  }

  // Soft caustic light over the residents. It is deliberately weak: the point
  // is that a fish crosses the same moving light as the sand, not that a net is
  // projected on the glass. The tile is the blurred one, so a bead of light on
  // a fish back is a soft patch and not a speckle at 1:1. The effect is
  // optional if a scene has no caustics.
  //
  // The strength comes from the scene (`fishLight`), not from the floor's
  // caustic strength: a creek's floor light is weaker than a reef's, but the
  // same light still has to show on a fish, or the tank reads as flat paint.
  drawAfterFish(ctx, t, reef, fish) {
    if (!reef.causticPattern || !reef.causticStrength) return;
    const light = reef.fishLight === undefined ? 0.03 : reef.fishLight;
    if (light <= 0) return;
    const { w, sandTop } = this;
    const pat = reef.causticPattern(ctx, true);
    const tile = Math.max(460, w * 0.55);
    const k = tile / 256;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = light;
    ctx.translate((t * 5.5) % tile, 40 + Math.sin(t * 0.4) * 9);
    ctx.scale(k, k);
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w / k + 2, (sandTop - 48) / k);
    ctx.restore();

    this.drawGillBubbles(ctx, t, fish);
    this.drawWakes(ctx, t, fish);
  }

  // A hard-working tail leaves a pair of soft vortices behind it. Two tapering
  // curves, no particles, no state: the wake dies the moment the fish stops.
  drawWakes(ctx, t, fish) {
    if (!fish || !fish.length || !this.showBubbles) return;
    const chosen = fish
      .filter((f) => f.z > 0.6 && f.length > 30 && f.swim > 0.8)
      .slice(0, 8);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    for (const f of chosen) {
      const L = f.length;
      const sway = Math.sin(t * 7 + (f.phase || 0)) * L * 0.012;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle);
      ctx.strokeStyle = `rgba(212, 246, 255, ${0.026 + 0.018 * clamp((f.swim - 0.8) * 1.5, 0, 1)})`;
      ctx.lineWidth = Math.max(0.55, L * 0.007);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-L * 0.46, side * L * 0.018);
        ctx.quadraticCurveTo(
          -L * 0.63, side * L * 0.035 + sway,
          -L * 0.82, side * L * 0.12 + sway * 1.6
        );
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(-L * 0.53, sway, L * 0.1, -0.9, 0.9);
      ctx.strokeStyle = "rgba(210, 246, 255, 0.02)";
      ctx.lineWidth = Math.max(0.5, L * 0.006);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // A few fish exhale visible bubbles while working hard. This is deterministic:
  // no particle state is stored, and the bubbles sit just behind the gill cover.
  drawGillBubbles(ctx, t, fish) {
    if (!this.showBubbles || !fish || !fish.length) return;
    const chosen = fish
      .filter((f) => f.z > 0.68 && f.swim > 0.65 && f.length > 26)
      .sort((a, b) => b.length - a.length)
      .slice(0, 10);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const f of chosen) {
      const phase = t * 1.8 + (f.phase || 0);
      const n = f.swim > 1.15 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const cycle = (phase + i * 0.47) % 1;
        const fade = Math.sin(cycle * Math.PI);
        if (fade < 0.08) continue;
        const back = f.length * (0.22 + cycle * 0.26);
        const side = (i ? 1 : -1) * f.length * (0.025 + cycle * 0.035);
        const x = f.x + Math.cos(f.angle) * back - Math.sin(f.angle) * side;
        const y = f.y + Math.sin(f.angle) * back + Math.cos(f.angle) * side - cycle * f.length * 0.11;
        const r = Math.max(0.5, f.length * 0.012 * (0.6 + cycle));
        ctx.globalAlpha = fade * 0.28;
        ctx.drawImage(this.bubble, x - r * 1.7, y - r * 1.7, r * 3.4, r * 3.4);
      }
    }
    ctx.restore();
  }

  // ---- lens ---------------------------------------------------------------
  // Subtle virtual-camera finishing. The tank is a real glass box, but it is
  // also seen through a lens: a little bloom, a cool shadow/warm highlight
  // split, fine grain, and two barely visible flare ghosts.
  drawPost(ctx, t, reef) {
    const { w, h } = this;

    // Bloom around the lamp, added, not painted over the whole image.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const bloom = ctx.createRadialGradient(w * 0.5, -h * 0.03, 0, w * 0.5, -h * 0.03, h * 0.48);
    bloom.addColorStop(0, "rgba(188, 242, 255, 0.018)");
    bloom.addColorStop(0.4, "rgba(150, 222, 245, 0.005)");
    bloom.addColorStop(1, "rgba(150, 222, 245, 0)");
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, w, h * 0.55);

    // Flare ghosts along the lamp-to-lens axis. Alpha is tiny; remove them and
    // the frame feels clean but synthetic.
    for (let i = 0; i < 2; i++) {
      const k = 0.2 + i * 0.28;
      const x = w * 0.5 + w * 0.12 * (i + 1);
      const y = h * 0.1 + h * 0.2 * (i + 1);
      const r = h * (0.035 + i * 0.018);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, i ? "rgba(255, 220, 170, 0.035)" : "rgba(142, 228, 255, 0.03)");
      g.addColorStop(0.4, i ? "rgba(255, 220, 170, 0.008)" : "rgba(142, 228, 255, 0.007)");
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Split tone: cool shadows, warm highlights. `soft-light` keeps skin tones
    // from turning orange and keeps the grade under the water colour.
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    const split = ctx.createLinearGradient(0, 0, w, h);
    split.addColorStop(0, "rgba(94, 188, 215, 0.05)");
    split.addColorStop(0.46, "rgba(255, 255, 255, 0)");
    split.addColorStop(1, "rgba(255, 206, 148, 0.045)");
    ctx.fillStyle = split;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Film grain. A tile is enough; the eye reads the statistics, not a fixed
    // pattern, and a tiled grain is much cheaper than a per-pixel noise pass.
    if (this.grain) {
      ctx.save();
      ctx.globalCompositeOperation = "overlay";
      ctx.globalAlpha = 0.022;
      if (!this._grainPatterns) this._grainPatterns = new WeakMap();
      let pat = this._grainPatterns.get(ctx);
      if (!pat) {
        pat = ctx.createPattern(this.grain, "repeat");
        this._grainPatterns.set(ctx, pat);
      }
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

  }

  _coolDisc() {
    if (!this._cool) this._cool = softDisc(64, 190, 240, 255, 0.3);
    return this._cool;
  }

  _warmDisc() {
    if (!this._warm) this._warm = softDisc(64, 255, 222, 170, 0.25);
    return this._warm;
  }
}
