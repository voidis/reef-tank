// The reef the desktop app actually paints.
//
// js/core/reef.js is synced from voidis/reef-tank by `npm run sync`, so this
// app's own water pass lives here instead of in that file: the water column,
// the far wall in its haze, the sand underfoot, the light that falls through
// both, and a background cache that can be rebuilt at export resolution. A sync
// of the core can never take the desktop's water with it.
//
// The fresh tank extends this class, so both waters get the same treatment and
// only their palettes and scenery differ.
import { Reef } from "./reef.js";
import { WaterRealism } from "./water-realism.js";

const TAU = Math.PI * 2;

function rng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const displayScale = () =>
  Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1);

// A reef floor: pale carbonate sand over rock, warm at the top where the light
// lands and cold and dark where it drops away under the tank.
const REEF_SAND = {
  top: "#eddab4",
  mid: "#d3bb92",
  deep: "#a58e68",
  floor: "#6d5b3d",
  grain: "230, 212, 172",
  lip: "rgba(255, 250, 234, 0.34)",
  lipShadow: "rgba(14, 30, 38, 0.42)",
  lipShadowSoft: "rgba(14, 30, 38, 0.14)",
  lipShadowClear: "rgba(14, 30, 38, 0)",
  fall: "rgba(8, 30, 40, 0.15)",
  fallClear: "rgba(10, 44, 58, 0)",
  farSand: "rgba(30, 120, 144, 0.24)",
  farSandSoft: "rgba(30, 122, 146, 0.06)",
  farSandClear: "rgba(28, 122, 146, 0)",
};

// A long, slow ridge of sand, sampled every 14 px.
function ridge(g, w, y, amp, phase, wobble) {
  g.beginPath();
  for (let x = -24; x <= w + 24; x += 14) {
    const yy =
      y +
      Math.sin(x * 0.0072 + phase) * amp +
      Math.sin(x * 0.021 - phase * 1.6) * wobble;
    if (x === -24) g.moveTo(x, yy);
    else g.lineTo(x, yy);
  }
}

export class SceneReef extends Reef {
  constructor() {
    super();
    // Device pixels per logical pixel in the cached scenery. It starts at the
    // display ratio — a Retina panel must not get a 1× backdrop behind 2× fish
    // — and a still export raises it to the 8K scale for one frame.
    this.pixelScale = displayScale();
    this.bgDetail = Math.max(1, this.pixelScale / 2);
    this.motes = [];
    this.caustic = null;
    this.causticTint = "214, 250, 255";
    this.causticStrength = 1;
    // The share of the soft caustic tile that lands on the fish. Separate from
    // the floor light, because a scene can have a dim floor and a lit fish.
    this.fishLight = 0.03;
    // How much of the drifting light is drawn over the column. A reef is lit
    // from overhead; a creek is dimmer and its light is mostly green murk.
    this.waterLight = 1;
    this.surfaceTint = "226, 250, 255";
    // The colour a far fish fades toward, and that a thin fin melts into.
    this.hazeRGB = "18, 94, 116";
    this.waterEdge = "rgba(20, 104, 126, 0.45)";
    this.sandTint = REEF_SAND;
    this._patterns = null;
    this._mote = null;
    // The water and camera pass. It owns the moving surface, suspended life,
    // glass detail and lens finish; the scene owns layout and colour.
    this.realism = new WaterRealism();
  }

  layout(w, h) {
    super.layout(w, h);
    // Two mote layers: a far one of crisp specks that reads as texture, and a
    // near one of big soft blobs that reads as depth of field. The near layer
    // is what says the camera is inside the water rather than looking at it.
    this.motes = [];
    if (this.realism) this.realism.layout(w, h, this.sandTop);
    for (let i = 0; i < 22; i++) {
      const near = i % 3 === 0;
      this.motes.push({
        x: Math.random() * w,
        y: Math.random() * this.sandTop,
        r: near ? 9 + Math.random() * 16 : 1.2 + Math.random() * 2.6,
        sp: (near ? 6 : 2) + Math.random() * (near ? 8 : 5),
        ph: Math.random() * TAU,
        drift: -4 + Math.random() * 9,
        near,
      });
    }
  }

  update(dt) {
    super.update(dt);
    if (this.realism) this.realism.update(dt);
    for (const m of this.motes) {
      m.y -= m.sp * dt;
      m.x += (m.drift + Math.sin(this.tAnim * 0.22 + m.ph) * 2.2) * dt;
      if (m.y < -24) {
        m.y = this.sandTop + 14;
        m.x = Math.random() * this.w;
      }
      if (m.x < -24) m.x = this.w + 24;
      if (m.x > this.w + 24) m.x = -24;
    }
  }

  // The core's shafts are five wide polygons blurred by 16 px. At tank size
  // those overlap into broad diagonal bands. A continuous beam, however thin,
  // still becomes a stripe once it is stretched across the tank, so these are
  // broken into short soft segments along the beam path. Light through moving
  // surface facets, not a set of painted wedges.
  buildShafts() {
    const { w, h } = this;
    const dpr = Math.min(2, displayScale());
    const tint = this.causticTint || "214, 250, 255";
    this.shaftLayers = [];
    for (let k = 0; k < 2; k++) {
      const c = document.createElement("canvas");
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      const g = c.getContext("2d");
      g.scale(dpr, dpr);
      g.globalCompositeOperation = "lighter";
      const rand = rng(911 + k * 31);
      for (let i = 0; i < 6; i++) {
        const x0 = w * (0.05 + i * 0.17) + k * 21;
        const skew = 50 + i * 15 + k * 11;
        const angle = Math.atan2(skew, this.sandTop + 20);
        for (let s = 0; s < 6; s++) {
          const y = h * (0.06 + s * 0.135) + rand() * h * 0.03;
          const x = x0 + (skew * y) / (this.sandTop + 20) + (rand() - 0.5) * 26;
          const rx = 5 + rand() * 9;
          const ry = 16 + rand() * 26;
          const a = (0.045 - s * 0.004) * (1 - y / (this.sandTop + 40));
          if (a <= 0.002) continue;
          g.save();
          g.translate(x, y);
          g.rotate(angle);
          const grad = g.createRadialGradient(0, 0, 0, 0, 0, rx);
          grad.addColorStop(0, `rgba(${tint}, ${a})`);
          grad.addColorStop(0.5, `rgba(${tint}, ${a * 0.35})`);
          grad.addColorStop(1, `rgba(${tint}, 0)`);
          g.fillStyle = grad;
          g.scale(1, ry / rx);
          g.beginPath();
          g.arc(0, 0, rx, 0, TAU);
          g.fill();
          g.restore();
        }
      }
      this.shaftLayers.push(c);
    }
  }

  // Rebuilding at a chosen scale is what the still export needs: the same
  // scenery painted at 8K, instead of a 2× cache blown up six times.
  buildBackground(scale = displayScale()) {
    const { w, h } = this;
    const dpr = Math.max(0.5, scale);
    this.pixelScale = dpr;
    this.bgDetail = Math.max(1, dpr / 2);
    const c = document.createElement("canvas");
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext("2d");
    g.scale(dpr, dpr);

    this.drawWater(g);
    // The far wall sits at the back of the tank, outside the focal plane the
    // fish occupy. A little softness there is most of what separates a camera
    // image from a flat painting.
    g.save();
    // Blurring a 36-megapixel export costs tens of seconds, and 2.2 CSS px
    // is invisible at 8K anyway. Apply the focus falloff only at display
    // scale, where the eye can actually see it.
    if ("filter" in g && dpr <= 2) g.filter = "blur(2.2px)";
    this.drawDistantReef(g);
    g.restore();
    this.drawSand(g);
    if (this.bgDetail > 1) this.extraGrit(g);
    // Rocks and spires are painted per frame instead of baked in: the moving
    // caustics have to fall on the sand behind them, which one flat backdrop
    // cannot express. Both draw deterministically, so nothing flickers.

    this.bg = c;
    this.buildShafts();
  }

  // Paint the scenery at export resolution, remembering what the window had so
  // the caller can put it back exactly — including the light shafts, which the
  // rebuild replaces even when the tank has them switched off.
  beginStill(scale) {
    const live = { background: this.pixelScale, shafts: this.shaftLayers };
    this.buildBackground(scale);
    return live;
  }

  endStill(live) {
    this.buildBackground((live && live.background) || displayScale());
    this.shaftLayers = live ? live.shafts : this.shaftLayers;
  }

  // A high-resolution rebuild gets extra, finer grit rather than the same 1×
  // specks magnified into pebbles when the still is viewed at 100%.
  extraGrit(g) {
    const { w, h } = this;
    const top = this.sandTop;
    const k = this.bgDetail;
    const rand = rng(9);
    g.save();
    this.sandPath(g);
    g.clip();
    for (let i = 0; i < Math.round(180 * (k - 1)); i++) {
      const x = rand() * w;
      const y = top + rand() * (h - top + 30);
      g.fillStyle = rand() > 0.5 ? "rgba(255, 246, 222, 0.16)" : "rgba(56, 40, 22, 0.16)";
      g.fillRect(x, y, 1.7 / k, 1.3 / k);
    }
    g.restore();
  }

  // ---- water -------------------------------------------------------------
  // The column itself. A single vertical gradient reads as a blue wall, so this
  // is built in layers the way real water looks: a bright surface, uneven
  // density (the blobs), a fall-off of both light and warmth with depth, and a
  // haze band where the floor recedes.
  drawWater(g) {
    const { w, h } = this;

    const water = g.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, "#31adc4");
    water.addColorStop(0.04, "#2098b1");
    water.addColorStop(0.15, "#147f99");
    water.addColorStop(0.32, "#0c617c");
    water.addColorStop(0.5, "#084a61");
    water.addColorStop(0.68, "#063647");
    water.addColorStop(0.85, "#042531");
    water.addColorStop(1, "#031a24");
    g.fillStyle = water;
    g.fillRect(0, 0, w, h);

    // The lamp over the tank: a broad cone hanging from the middle of the
    // surface, and the halo it throws around the top of the water.
    const lamp = g.createRadialGradient(w * 0.5, -h * 0.36, h * 0.02, w * 0.5, -h * 0.26, h * 1.2);
    lamp.addColorStop(0, "rgba(226, 255, 255, 0.5)");
    lamp.addColorStop(0.14, "rgba(160, 240, 255, 0.26)");
    lamp.addColorStop(0.44, "rgba(96, 206, 232, 0.1)");
    lamp.addColorStop(1, "rgba(70, 180, 214, 0)");
    g.fillStyle = lamp;
    g.fillRect(0, 0, w, h);

    // Uneven density: six huge, almost invisible volumes. Water that is
    // mathematically smooth looks like paint; a little structure at the scale
    // of the tank is what makes it read as a medium.
    const rand = rng(313);
    for (let i = 0; i < 7; i++) {
      const x = rand() * w;
      const y = rand() * h * 0.82;
      const rx = w * (0.13 + rand() * 0.24);
      const ry = h * (0.09 + rand() * 0.22);
      const light = rand() > 0.45;
      g.save();
      g.translate(x, y);
      g.scale(1, ry / rx);
      const blob = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      blob.addColorStop(0, light ? "rgba(128, 232, 248, 0.05)" : "rgba(2, 24, 34, 0.06)");
      blob.addColorStop(0.62, light ? "rgba(128, 232, 248, 0.02)" : "rgba(2, 24, 34, 0.025)");
      blob.addColorStop(1, "rgba(0, 0, 0, 0)");
      g.fillStyle = blob;
      g.beginPath();
      g.arc(0, 0, rx, 0, TAU);
      g.fill();
      g.restore();
    }

    // Colour absorption with distance from the lamp: near the surface the water
    // keeps a green note, further down the red is gone and everything goes
    // blue-black. That vertical shift is the single strongest depth cue.
    const absorb = g.createLinearGradient(0, h * 0.2, 0, h);
    absorb.addColorStop(0, "rgba(6, 56, 74, 0)");
    absorb.addColorStop(0.5, "rgba(5, 36, 50, 0.12)");
    absorb.addColorStop(1, "rgba(3, 20, 28, 0.34)");
    g.fillStyle = absorb;
    g.fillRect(0, 0, w, h);
  }

  // The far wall of the tank: three bands of reef, each one further back and
  // more washed out by the water in between. A flat silhouette at the back of a
  // tank always reads as a painted backdrop; receding layers read as distance.
  drawDistantReef(g) {
    const { w, h } = this;
    const baseY = this.sandTop - 4;
    const rand = rng(451);

    const bands = [
      { rise: h * 0.1, alpha: 0.14, rgb: "44, 136, 156", lumps: 11 },
      { rise: h * 0.062, alpha: 0.2, rgb: "24, 100, 120", lumps: 9 },
      { rise: h * 0.034, alpha: 0.26, rgb: "12, 68, 86", lumps: 7 },
    ];

    for (const band of bands) {
      g.fillStyle = `rgba(${band.rgb}, ${band.alpha})`;
      g.beginPath();
      g.moveTo(-30, baseY + 14);
      let x = -30;
      let guard = 0;
      while (x < w + 30 && guard++ < 60) {
        const span = w * (0.035 + rand() * 0.085);
        const peak = baseY - band.rise * (0.12 + rand() * 0.95);
        if (rand() > 0.45) {
          // A broken edge: reef rock has shoulders and chimneys, not dunes.
          g.lineTo(x + span * 0.34, peak);
          g.lineTo(x + span * 0.52, baseY - band.rise * (0.1 + rand() * 0.28));
          g.lineTo(x + span * 0.78, baseY - band.rise * (0.2 + rand() * 0.5));
          g.lineTo(x + span, baseY - band.rise * 0.08);
        } else {
          g.quadraticCurveTo(x + span * 0.5, peak, x + span, baseY - band.rise * 0.1);
        }
        x += span;
      }
      g.lineTo(w + 30, baseY + 14);
      g.closePath();
      g.fill();
    }

    // Sponges and soft fingers on the middle band: vertical shapes are what the
    // eye reads as coral rather than as another rock.
    g.lineCap = "round";
    for (let i = 0; i < 14; i++) {
      const x = w * (0.04 + rand() * 0.92);
      const top = baseY - h * (0.03 + rand() * 0.13);
      g.strokeStyle = `rgba(26, 118, 132, ${0.16 + rand() * 0.16})`;
      g.lineWidth = 2 + rand() * 5;
      g.beginPath();
      g.moveTo(x, baseY + 6);
      g.quadraticCurveTo(x - 6 + rand() * 12, (baseY + top) / 2, x + 4 - rand() * 8, top);
      g.stroke();
    }

    // The haze that separates the far wall from the floor: light scattered by
    // the water between the camera and the back of the tank.
    const haze = g.createLinearGradient(0, baseY - h * 0.16, 0, baseY + 10);
    haze.addColorStop(0, "rgba(30, 124, 148, 0)");
    haze.addColorStop(0.6, "rgba(32, 130, 152, 0.08)");
    haze.addColorStop(1, "rgba(44, 148, 168, 0.26)");
    g.fillStyle = haze;
    g.fillRect(0, baseY - h * 0.16, w, h * 0.17);

    // A few out-of-focus specks far behind the scenery, so even the empty water
    // at the back has something in it.
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 26; i++) {
      const x = rand() * w;
      const y = rand() * baseY;
      const r = 1 + rand() * 2.2;
      const s = g.createRadialGradient(x, y, 0, x, y, r * 2.6);
      s.addColorStop(0, "rgba(206, 246, 255, 0.16)");
      s.addColorStop(1, "rgba(206, 246, 255, 0)");
      g.fillStyle = s;
      g.beginPath();
      g.arc(x, y, r * 2.6, 0, TAU);
      g.fill();
    }
    g.globalCompositeOperation = "source-over";
  }

  // ---- sand --------------------------------------------------------------
  // The floor as a surface rather than a band of colour: carbonate sand with
  // long low ripples, a scatter of shell and gravel, its own contact shadow
  // where it turns away from the light, and a wet sheen where it comes close to
  // the glass.
  sandTones() {
    return this.sandTint;
  }

  sandBed(g) {
    const { w, h } = this;
    const top = this.sandTop;
    const tones = this.sandTones();

    this.sandPath(g);
    const sand = g.createLinearGradient(0, top - 46, 0, h);
    sand.addColorStop(0, tones.top);
    sand.addColorStop(0.3, tones.mid);
    sand.addColorStop(0.7, tones.deep);
    sand.addColorStop(1, tones.floor);
    g.fillStyle = sand;
    g.fill();

    g.save();
    this.sandPath(g);
    g.clip();

    // Ripples: broad parallel waves with a slow wobble, lit along the crest and
    // shadowed in the trough. Rows of arcs read as a woven mat, which is what
    // the old floor looked like.
    const rows = 10;
    for (let row = 0; row < rows; row++) {
      const y = top + 6 + row * ((h - top + 40) / rows);
      const amp = 2.4 + row * 1.15;
      const phase = row * 1.7 + 0.6;
      ridge(g, w, y - 1.6, amp, phase, 0.7 + row * 0.16);
      g.strokeStyle = `rgba(255, 247, 226, ${0.055 + row * 0.004})`;
      g.lineWidth = 1.3 + row * 0.18;
      g.stroke();
      ridge(g, w, y + 2.2, amp, phase, 0.7 + row * 0.16);
      g.strokeStyle = `rgba(74, 54, 28, ${0.06 + row * 0.004})`;
      g.lineWidth = 1.7 + row * 0.24;
      g.stroke();
    }

    // Shell grit and gravel: irregular, some of it catching the light, with a
    // shadow on one side so it sits in the sand instead of on top of it.
    const rand = rng(9);
    const detail = this.bgDetail || 1;
    for (let i = 0; i < 300 * detail; i++) {
      const x = rand() * w;
      const y = top + rand() * (h - top + 34);
      const s = (0.7 + rand() * 1.9) / Math.sqrt(detail);
      g.fillStyle = rand() > 0.45 ? `rgba(${tones.grain}, 0.2)` : "rgba(52, 38, 20, 0.18)";
      g.beginPath();
      g.ellipse(x, y, s, s * 0.7, rand() * 3, 0, TAU);
      g.fill();
    }
    // Fine grain, then the coarser gravel below: sand is a mass of grains, and
    // at close range the texture is what stops it reading as painted plastic.
    for (let i = 0; i < 1600 * detail; i++) {
      const x = rand() * w;
      const y = top + rand() * (h - top + 30);
      const v = rand();
      g.fillStyle =
        v > 0.55
          ? `rgba(255, 250, 232, ${0.04 + v * 0.1})`
          : `rgba(48, 36, 18, ${0.04 + v * 0.09})`;
      g.fillRect(x, y, 0.9 / Math.sqrt(detail) + 0.35, 0.9 / Math.sqrt(detail) + 0.35);
    }
    for (let i = 0; i < 22; i++) {
      const x = rand() * w;
      const y = top + 6 + rand() * (h - top + 10);
      const rx = (2.4 + rand() * 5.5) / Math.sqrt(detail);
      g.fillStyle = "rgba(50, 36, 18, 0.22)";
      g.beginPath();
      g.ellipse(x + rx * 0.3, y + rx * 0.4, rx, rx * 0.55, 0.2, 0, TAU);
      g.fill();
      g.fillStyle = rand() > 0.5 ? "rgba(236, 226, 200, 0.55)" : "rgba(168, 146, 108, 0.5)";
      g.beginPath();
      g.ellipse(x, y, rx, rx * 0.55, 0.2, 0, TAU);
      g.fill();
      g.fillStyle = "rgba(255, 252, 238, 0.4)";
      g.beginPath();
      g.ellipse(x - rx * 0.2, y - rx * 0.2, rx * 0.5, rx * 0.24, 0.2, 0, TAU);
      g.fill();
    }

    // The lip casts a shadow back into the sand, which is what makes the floor
    // meet the water instead of ending at a drawn line.
    const lipShadow = g.createLinearGradient(0, top - 3, 0, top + 26);
    lipShadow.addColorStop(0, tones.lipShadow);
    lipShadow.addColorStop(0.45, tones.lipShadowSoft);
    lipShadow.addColorStop(1, tones.lipShadowClear);
    g.fillStyle = lipShadow;
    g.fillRect(0, top - 4, w, 32);

    // The floor turns away: darker and cooler toward the front of the tank,
    // which is where the light stops reaching the sand.
    const fall = g.createLinearGradient(0, top + 10, 0, h);
    fall.addColorStop(0, tones.fallClear);
    fall.addColorStop(1, tones.fall);
    g.fillStyle = fall;
    g.fillRect(0, top, w, h - top + 20);

    // The water between the camera and the back of the floor: the far sand is
    // hazier than the near sand, which is what stops the floor reading as a
    // strip glued to the back wall.
    const far = g.createLinearGradient(0, top, 0, top + h * 0.16);
    far.addColorStop(0, tones.farSand);
    far.addColorStop(0.55, tones.farSandSoft);
    far.addColorStop(1, tones.farSandClear);
    g.fillStyle = far;
    g.fillRect(0, top - 4, w, h * 0.17);

    g.restore();

    // The bright lip where the floor meets the water, then a soft shadow under
    // it so the two surfaces are not a straight line of contrast.
    g.beginPath();
    g.moveTo(-20, top + 9);
    g.bezierCurveTo(w * 0.2, top - 22, w * 0.48, top + 24, w * 0.72, top - 8);
    g.bezierCurveTo(w * 0.87, top - 28, w * 0.96, top + 8, w + 20, top - 2);
    g.strokeStyle = tones.lip;
    g.lineWidth = 1.2;
    g.globalAlpha = 0.32;
    g.stroke();
    g.globalAlpha = 1;
  }

  drawSand(g) {
    this.sandBed(g);
  }

  // ---- light ---------------------------------------------------------------
  // Caustics: the moving net of light the surface focuses onto the sand. The
  // bright curves are the boundaries between Voronoi cells, not a drawn grid:
  // no side is straight, no two cells have the same shape, and a warp bends the
  // whole field. A regular lattice is what read as a square net before.
  //
  // The tile is computed once, on the CPU, at 256 px. Every sample wraps, so it
  // is seamless without a crop or a blur pass over nine copies.
  buildCaustics() {
    const size = 256;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const g = c.getContext("2d");
    const img = g.createImageData(size, size);
    const data = img.data;
    const rand = rng(2024);
    const tint = this.causticTint || "214, 250, 255";
    const [tr, tg, tb] = tint.split(",").map((v) => Number(v) || 0);

    // Two point sets: broad cells make the main ribbons, finer cells add the
    // thin threads that cross open water and break the ribbons up.
    const points = (n) => {
      const out = [];
      for (let i = 0; i < n; i++) out.push([rand() * size, rand() * size]);
      return out;
    };
    const broad = points(24);
    const thin = points(31);
    const half = size / 2;

    // Distance to the nearest cell boundary, on a torus. This is what makes the
    // tile wrap exactly: every site is tested against its nearest image too.
    const edge = (list, x, y) => {
      let d1 = 1e9;
      let d2 = 1e9;
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        let dx = Math.abs(x - s[0]);
        if (dx > half) dx = size - dx;
        let dy = Math.abs(y - s[1]);
        if (dy > half) dy = size - dy;
        const d = dx * dx + dy * dy;
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) d2 = d;
      }
      return Math.sqrt(d2) - Math.sqrt(d1);
    };

    // Slow periodic value noise. It decides where a ribbon is thick and bright
    // and where it fades almost out, so the field is never a uniform line.
    const lattice = (n) => {
      const a = new Float32Array(n * n);
      for (let i = 0; i < a.length; i++) a[i] = rand();
      return a;
    };
    const n1 = lattice(6);
    const n2 = lattice(11);
    const n3 = lattice(9);
    const n4 = lattice(13);
    const n5 = lattice(5);
    const sample = (a, cells, x, y) => {
      const fx = x * cells;
      const fy = y * cells;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      let tx = fx - ix;
      let ty = fy - iy;
      tx = tx * tx * (3 - 2 * tx);
      ty = ty * ty * (3 - 2 * ty);
      const ax = ((ix % cells) + cells) % cells;
      const ay = ((iy % cells) + cells) % cells;
      const bx = (ax + 1) % cells;
      const by = (ay + 1) % cells;
      const a00 = a[ay * cells + ax];
      const a10 = a[ay * cells + bx];
      const a01 = a[by * cells + ax];
      const a11 = a[by * cells + bx];
      const top = a00 + (a10 - a00) * tx;
      const bot = a01 + (a11 - a01) * tx;
      return top + (bot - top) * ty;
    };

    // One smooth step, used to turn a noise value into a soft gate.
    const smooth = (v, lo, hi) => {
      const t = v < lo ? 0 : v > hi ? 1 : (v - lo) / (hi - lo);
      return t * t * (3 - 2 * t);
    };

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const u = px / size;
        const v = py / size;
        // Periodic warp. Integer wave counts keep it seamless, and five waves
        // together bend the cell boundaries into slow wandering curves.
        const wx =
          px +
          Math.sin(TAU * (2 * v) + 1.1) * 8.5 +
          Math.sin(TAU * (3 * u) + 2.3) * 3.2 +
          Math.cos(TAU * (5 * v) - 0.4) * 2.4 +
          Math.sin(TAU * (9 * v) + 2.6) * 1.8 +
          Math.cos(TAU * (7 * u) + 0.2) * 1.2;
        const wy =
          py +
          Math.cos(TAU * (2 * u) + 0.7) * 7.2 +
          Math.sin(TAU * (4 * v) + 1.9) * 3.4 +
          Math.sin(TAU * (3 * u) - 0.8) * 2.1 +
          Math.cos(TAU * (8 * u) + 1.4) * 1.6 +
          Math.sin(TAU * (10 * v) + 2.9) * 1.1;
        const e1 = edge(broad, wx, wy);
        const e2 = edge(thin, wx, wy);
        const v1 = sample(n1, 6, u, v);
        const v2 = sample(n2, 11, u, v);
        const v3 = sample(n3, 9, u, v);
        const v4 = sample(n4, 13, u, v);
        const pools = sample(n5, 5, u, v);
        // A ribbon is thick and bright where the noise is high, and a thin
        // faint hairline where it is low. Real caustics vary along their length.
        const width = 1.3 + 2.4 * v1;
        const core = Math.exp(-(e1 * e1) / (width * width));
        const thread = Math.exp(-(e2 * e2) / (1.3 * 1.3));
        const glow = Math.exp(-(e1 * e1) / (10 * 10));
        // Caustics are not a drawn outline: they break into bright dashes and
        // round hot spots, with dark water between. A continuous line is what
        // made the old mesh read as cracks or a net. The dash gate also cuts
        // the wide halo, or the faint copy of every cell edge still shows.
        const dash = smooth(v4, 0.42, 0.6);
        const bead = Math.pow(v4, 7);
        // The thread and the halo share one gate. It has to reach zero over
        // broad patches, or the faint copy of every cell boundary joins into a
        // net.
        const veil = dash * (0.4 + 0.6 * smooth(v3, 0.32, 0.52));
        let lum =
          Math.pow(pools, 2.2) * (0.07 + 0.04 * v2) +
          core * (0.18 + 0.82 * dash) * (0.35 + 0.65 * v1) +
          core * bead * 0.9 +
          (thread * 0.1 + glow * 0.045) * veil;
        lum = Math.pow(lum, 1.25);
        const o = (y * size + x) * 4;
        data[o] = tr;
        data[o + 1] = tg;
        data[o + 2] = tb;
        data[o + 3] = lum > 1 ? 255 : Math.round(lum * 255);
      }
    }
    g.putImageData(img, 0, 0);
    this.caustic = c;
    this._softCaustic = null;
    this._patterns = null;
  }

  // The same light, softened. On sand a bead of light is a hot spot that
  // belongs there; on a fish at 1:1 it is a speckle. Two wrapped box blurs per
  // axis give a soft tile that keeps the drift and drops the dots.
  softCaustic() {
    if (this._softCaustic) return this._softCaustic;
    if (!this.caustic) this.buildCaustics();
    const size = 256;
    const tint = this.causticTint || "214, 250, 255";
    const [tr, tg, tb] = tint.split(",").map((v) => Number(v) || 0);
    const src = this.caustic.getContext("2d").getImageData(0, 0, size, size).data;
    let a = new Float32Array(size * size);
    // Cap the peaks before the blur. A bead that is a sparkle on sand is a
    // bright dot on a fish back, and a cap turns it into a soft patch.
    for (let i = 0; i < a.length; i++) a[i] = Math.min(160, src[i * 4 + 3]);
    const pass = (input, horizontal) => {
      const out = new Float32Array(input.length);
      const r = 4;
      const n = r * 2 + 1;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          let sum = 0;
          for (let k = -r; k <= r; k++) {
            const xx = horizontal ? (x + k + size) % size : x;
            const yy = horizontal ? y : (y + k + size) % size;
            sum += input[yy * size + xx];
          }
          out[y * size + x] = sum / n;
        }
      }
      return out;
    };
    for (let i = 0; i < 2; i++) a = pass(pass(a, true), false);
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const g = c.getContext("2d");
    const img = g.createImageData(size, size);
    for (let i = 0; i < a.length; i++) {
      const o = i * 4;
      img.data[o] = tr;
      img.data[o + 1] = tg;
      img.data[o + 2] = tb;
      img.data[o + 3] = a[i];
    }
    g.putImageData(img, 0, 0);
    this._softCaustic = c;
    return c;
  }

  // A soft pattern for the light that falls on the residents; the hard tile is
  // for the floor. Both are cached per context.
  causticPattern(ctx, soft) {
    if (!this.caustic) this.buildCaustics();
    if (!this._patterns) this._patterns = new WeakMap();
    let entry = this._patterns.get(ctx);
    if (!entry) {
      entry = { hard: null, soft: null };
      this._patterns.set(ctx, entry);
    }
    const key = soft ? "soft" : "hard";
    if (!entry[key]) {
      entry[key] = ctx.createPattern(soft ? this.softCaustic() : this.caustic, "repeat");
    }
    return entry[key];
  }

  drawCaustics(ctx, t) {
    if (!this.causticStrength) return;
    const { w, h } = this;
    const top = this.sandTop;
    const pat = this.causticPattern(ctx);
    ctx.save();
    this.sandPath(ctx);
    ctx.clip();
    ctx.globalCompositeOperation = "lighter";
    const base = Math.max(360, w * 0.46);
    // Three scales, drifting at different speeds. The sum of the three is what
    // moves: a single layer sliding over the floor reads as a texture pan.
    const layers = [
      [1, 0.22, 9],
      [1.55, 0.11, -6],
      [0.72, 0.06, 4.5],
    ];
    // The sum is high enough to read as light on the sand, not as a grey
    // sketch. The broad pool in the tile keeps the gaps from going flat black,
    // and the dashes keep the bright parts from joining into a net.
    //
    // The fill stays axis-aligned and just large enough to cover the floor.
    // A rotated, over-sized fill looked the same on screen but made Skia tile
    // a pattern surface several thousand pixels wide, with stalls over 500 ms.
    for (let i = 0; i < layers.length; i++) {
      const [scale, alpha, speed] = layers[i];
      const tile = base * scale;
      const shift = (t * speed) % tile;
      // One tile of margin on each side covers the drift, which is always
      // shorter than a tile.
      const tw = (w * 256) / tile + 256;
      const th = ((h - top + 90) * 256) / tile + 256;
      ctx.save();
      // A slow breath in the strength, so the floor never looks like a fixed
      // texture sliding past. The phase of each scale is independent.
      const breath = 0.9 + 0.1 * Math.sin(t * 0.5 + i * 1.9);
      ctx.globalAlpha = alpha * breath * this.causticStrength;
      ctx.translate(shift, top - 44 + Math.sin(t * 0.35 + i * 1.7) * 5);
      ctx.scale(tile / 256, tile / 256);
      ctx.fillStyle = pat;
      ctx.fillRect(-256, -256, tw, th);
      ctx.restore();
    }
    ctx.restore();
  }

  // A tile of soft, irregular light for the water column. The sand gets the
  // crisp caustic net — that is what focused light does to a floor — but in open
  // water the same light is blurred into drifting patches. A net over the whole
  // tank reads as a pattern on a wall, not as water.
  buildDapple() {
    const size = 256;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const g = c.getContext("2d");
    const rand = rng(7331);
    const tint = this.causticTint;

    // Shapes are generated once and then stamped at nine offsets, so the tile
    // wraps over its own edges without a visible seam.
    const blobs = [];
    for (let i = 0; i < 20; i++) {
      blobs.push([rand() * size, rand() * size, 14 + rand() * 50, 0.1 + rand() * 0.18]);
    }
    // Elongated soft patches, not long straight strokes. The old tile had
    // twelve broad bands; once repeated and scaled they became horizontal
    // stripes across the whole tank. A rotated ellipse still reads as refracted
    // light, but it cannot line up into a band.
    const smears = [];
    for (let i = 0; i < 24; i++) {
      smears.push({
        x: rand() * size,
        y: rand() * size,
        rx: 10 + rand() * 30,
        ry: 4 + rand() * 11,
        rot: rand() * TAU,
        a: 0.035 + rand() * 0.095,
      });
    }

    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        for (const [x, y, r, a] of blobs) {
          const cx = x + ox * size;
          const cy = y + oy * size;
          const s = g.createRadialGradient(cx, cy, 0, cx, cy, r);
          s.addColorStop(0, `rgba(${tint}, ${a})`);
          s.addColorStop(0.62, `rgba(${tint}, ${a * 0.4})`);
          s.addColorStop(1, `rgba(${tint}, 0)`);
          g.fillStyle = s;
          g.beginPath();
          g.arc(cx, cy, r, 0, TAU);
          g.fill();
        }
        for (const smear of smears) {
          g.save();
          g.translate(smear.x + ox * size, smear.y + oy * size);
          g.rotate(smear.rot);
          g.scale(1, smear.ry / smear.rx);
          const s = g.createRadialGradient(0, 0, 0, 0, 0, smear.rx);
          s.addColorStop(0, `rgba(${tint}, ${smear.a})`);
          s.addColorStop(0.55, `rgba(${tint}, ${smear.a * 0.35})`);
          s.addColorStop(1, `rgba(${tint}, 0)`);
          g.fillStyle = s;
          g.beginPath();
          g.arc(0, 0, smear.rx, 0, TAU);
          g.fill();
          g.restore();
        }
      }
    }
    this.dapple = c;
    this._dapplePatterns = null;
  }

  dapplePattern(ctx) {
    if (!this.dapple) this.buildDapple();
    if (!this._dapplePatterns) this._dapplePatterns = new WeakMap();
    let pat = this._dapplePatterns.get(ctx);
    if (!pat) {
      pat = ctx.createPattern(this.dapple, "repeat");
      this._dapplePatterns.set(ctx, pat);
    }
    return pat;
  }

  // The light, falling through the column onto the residents. Drawn after the
  // fish so the same light that crosses the sand crosses their backs, and faded
  // with depth so it dies out before it reaches the floor.
  //
  // Direct soft ellipses, not a repeated bitmap. The old 256 px tile was cheap,
  // but its broad strokes repeated at the tile size and read as horizontal
  // bands. Independent patches cannot line up into a stripe.
  drawWaterLight(ctx, t) {
    if (!this.causticStrength) return;
    const { w, sandTop } = this;
    const bottom = Math.max(1, sandTop * 0.94);
    if (!this._lightPatches) {
      const rand = rng(8381);
      this._lightPatches = [];
      for (let i = 0; i < 22; i++) {
        this._lightPatches.push({
          x: 0.03 + rand() * 0.94,
          y: 0.04 + rand() * 0.64,
          rx: 0.018 + rand() * 0.045,
          ry: 0.009 + rand() * 0.026,
          ph: rand() * TAU,
          speed: 0.18 + rand() * 0.3,
          warm: rand() > 0.72,
        });
      }
    }

    const tint = this.causticTint;

    // Paint the patches into a small cached map and blit it. Twenty-two radial
    // fills straight onto an 8K frame cost 28 seconds; the same fills on a
    // 720 px map cost almost nothing and upscale invisibly, because every edge
    // is already soft.
    const cap = 720;
    const down = Math.min(1, cap / w);
    const lw = Math.max(1, Math.round(w * down));
    const lh = Math.max(1, Math.round(bottom * down));
    if (!this._lightMap) this._lightMap = document.createElement("canvas");
    const c = this._lightMap;
    if (c.width !== lw || c.height !== lh) {
      c.width = lw;
      c.height = lh;
      this._lightStamp = -1;
    }
    const stamp = Math.floor(t * 18);
    if (this._lightStamp !== stamp) {
      this._lightStamp = stamp;
      const g = c.getContext("2d");
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, lw, lh);
      g.globalCompositeOperation = "lighter";
      for (const p of this._lightPatches) {
        const x = p.x * lw + Math.sin(t * p.speed + p.ph) * lw * 0.012;
        const y = p.y * lh + Math.cos(t * p.speed * 0.8 + p.ph * 1.3) * lh * 0.018;
        const rx = p.rx * lw;
        const ry = p.ry * lh;
        // Light dies out before the floor, and each patch is a little
        // different so the tank never shows the same dapple twice.
        const depth = Math.max(0, Math.min(1, 1 - y / lh));
        const a = (p.warm ? 0.03 : 0.042) * this.causticStrength * this.waterLight * depth;
        if (a < 0.002) continue;
        g.save();
        g.translate(x, y);
        g.scale(1, ry / rx);
        const grad = g.createRadialGradient(0, 0, 0, 0, 0, rx);
        grad.addColorStop(0, `rgba(${tint}, ${a})`);
        grad.addColorStop(0.55, `rgba(${tint}, ${a * 0.36})`);
        grad.addColorStop(1, `rgba(${tint}, 0)`);
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 0, rx, 0, TAU);
        g.fill();
        g.restore();
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(c, 0, 0, w, bottom);
    ctx.restore();
  }

  // Contact shadows: a rock standing on sand without one floats. Drawn per frame
  // just before the rocks, offset towards the lamp so the tank reads as lit from
  // above and slightly behind.
  drawGroundShadows(ctx) {
    ctx.save();
    for (const r of this.rocks) {
      const cx = r.x + r.rx * 0.12;
      const cy = r.y + r.ry * 0.62;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r.rx * 1.25);
      g.addColorStop(0, "rgba(12, 14, 12, 0.26)");
      g.addColorStop(0.5, "rgba(12, 14, 12, 0.1)");
      g.addColorStop(1, "rgba(12, 14, 12, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r.rx * 1.2, r.ry * 0.5, 0, 0, TAU);
      ctx.fill();
    }
    for (const sp of this.spires) {
      const cx = sp.x + sp.w * 0.18;
      const cy = this.sandTop + 6;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, sp.w * 1.7);
      g.addColorStop(0, "rgba(10, 12, 12, 0.3)");
      g.addColorStop(1, "rgba(10, 12, 12, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, sp.w * 1.6, sp.w * 0.42, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  moteSprite() {
    if (this._mote) return this._mote;
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(216, 246, 255, 0.55)");
    grad.addColorStop(0.55, "rgba(216, 246, 255, 0.16)");
    grad.addColorStop(1, "rgba(216, 246, 255, 0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    this._mote = c;
    return c;
  }

  drawMotes(ctx) {
    const near = this.moteSprite();
    ctx.save();
    // Far motes: crisp, faint, small.
    ctx.globalAlpha = 0.13;
    for (const m of this.motes) {
      if (m.near) continue;
      ctx.drawImage(near, m.x - m.r * 2, m.y - m.r * 2, m.r * 4, m.r * 4);
    }
    // Near motes: big and soft, the depth of field of a camera inside the water.
    ctx.globalAlpha = 0.1;
    for (const m of this.motes) {
      if (!m.near) continue;
      ctx.drawImage(near, m.x - m.r, m.y - m.r, m.r * 2, m.r * 2);
    }
    ctx.restore();
  }

  // The near side of the glass: bubbles, the soft mass of rock almost against
  // the pane, its sheen and the vignette. The core draws those corners as hard
  // polygons, which read as torn corners on the frame; soft masses read as
  // something close to the camera, which is what they are.
  drawFront(ctx, t) {
    const { w, h } = this;

    for (const b of this.bubbles) {
      if (b.delay > 0) continue;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fillStyle = "rgba(206, 248, 255, 0.1)";
      ctx.fill();
      ctx.strokeStyle = "rgba(220, 252, 255, 0.3)";
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.32, b.y - b.r * 0.34, Math.max(0.5, b.r * 0.24), 0, TAU);
      ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
      ctx.fill();
    }

    const near = [
      [w * 0.02, h * 1.06, w * 0.2, h * 0.44, 0.3],
      [w * 0.98, h * 1.07, w * 0.17, h * 0.36, 0.28],
    ];
    for (const [x, y, rx, ry, a] of near) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
      g.addColorStop(0, `rgba(3, 20, 28, ${a})`);
      g.addColorStop(0.5, `rgba(3, 20, 28, ${a * 0.45})`);
      g.addColorStop(1, "rgba(3, 20, 28, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
      ctx.fill();
    }

    const glass = ctx.createLinearGradient(0, 0, w * 0.95, h * 0.55);
    glass.addColorStop(0, "rgba(255, 255, 255, 0.05)");
    glass.addColorStop(0.22, "rgba(255, 255, 255, 0.016)");
    glass.addColorStop(0.42, "rgba(255, 255, 255, 0.006)");
    glass.addColorStop(0.6, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = glass;
    ctx.fillRect(0, 0, w, h);

    const vig = ctx.createRadialGradient(
      w * 0.48,
      h * 0.44,
      Math.min(w, h) * 0.24,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.78
    );
    vig.addColorStop(0, "rgba(3, 16, 24, 0)");
    vig.addColorStop(0.72, "rgba(3, 16, 24, 0.14)");
    vig.addColorStop(1, "rgba(3, 16, 24, 0.52)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  // The core reef's frame, with the water pass inserted and the scenery moved
  // to the near side of the caustics. Keep the layer order in step with
  // `Reef.drawBackground` in js/core/reef.js: this override shadows it, so a
  // layer added to the core later has to be added here too.
  drawBackground(ctx, t) {
    const { w, h } = this;
    ctx.drawImage(this.bg, 0, 0, w, h);
    this.drawCaustics(ctx, t);
    this.drawGroundShadows(ctx);
    for (const r of this.rocks) this.drawRock(ctx, r);
    for (const sp of this.spires) this.drawSpire(ctx, sp);
    if (this.realism) this.realism.drawSurface(ctx, t, this);

    if (this.shaftLayers) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let k = 0; k < this.shaftLayers.length; k++) {
        ctx.globalAlpha = Math.max(0.01, 0.16 + 0.11 * Math.sin(t * 0.32 + k * 2.1));
        ctx.drawImage(this.shaftLayers[k], 0, 0, w, h);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    for (const s of this.snow) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fillStyle = "rgba(208, 242, 250, 0.17)";
      ctx.fill();
    }
    this.drawMotes(ctx);
    if (this.realism) this.realism.drawBack(ctx, t, this);

    for (const clump of this.grass) this.drawGrass(ctx, clump, t);
    for (const c of this.corals) {
      if (c.kind === "branch") this.drawBranchCoral(ctx, c, t);
      else if (c.kind === "fan") this.drawFanCoral(ctx, c, t);
      else this.drawTubes(ctx, c, t);
    }
    this.drawAnemone(ctx, t);

    // The water between the camera and the back of the floor. Everything sitting
    // on the sand is behind a metre of water, so it is hazier, cooler and lower
    // in contrast than the fish in front of it. Without this the anemone and the
    // corals read as neon shapes stuck to the glass.
    const back = ctx.createLinearGradient(0, this.sandTop - h * 0.3, 0, h);
    back.addColorStop(0, `rgba(${this.hazeRGB}, 0)`);
    back.addColorStop(0.4, `rgba(${this.hazeRGB}, 0.07)`);
    back.addColorStop(1, `rgba(${this.hazeRGB}, 0.1)`);
    ctx.fillStyle = back;
    ctx.fillRect(0, this.sandTop - h * 0.3, w, h);
  }
}
