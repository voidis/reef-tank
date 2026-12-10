// A Florida freshwater tank: a limestone-and-sand bottom, cypress driftwood,
// eelgrass in the current, and either clear spring water or tea-stained tannin.
// It plugs into the reef as a subclass so every system that already knows how
// to walk on `reef.rocks` or hang off `reef.spires` keeps working unchanged.
import { SceneReef } from "./scene-reef.js";

const TAU = Math.PI * 2;

// Two looks for the same tank. Only colour changes between them; the layout
// (where the rocks, wood and grass are) stays put, so switching themes does not
// shuffle the fish's home or the crew's perches.
export const THEMES = {
  spring: {
    label: "Spring run",
    water: ["#a9e0cf", "#5fb8a4", "#227f6f", "#0d4a41"],
    light: "rgba(224, 255, 246, 0.42)",
    haze: "rgba(150, 226, 208, 0.14)",
    sand: ["#efe7cf", "#dcd0b2", "#b6a888", "#6f6448"],
    sandLine: "rgba(255, 253, 240, 0.5)",
    rock: ["#d9d2c1", "#b9b1a0", "#7d7666"],
    rockSpeck: "rgba(255, 252, 238, 0.22)",
    wood: ["#8a7458", "#6b5a48", "#3d3226"],
    grass: ["#3f6b33", "#6f9c45", "#8dbb5c"],
    tuft: "rgba(120, 160, 80, 0.22)",
    litter: "rgba(92, 70, 38, 0.12)",
    distant: "rgba(44, 82, 68, 0.55)",
    vignette: "rgba(6, 32, 28, 0.5)",
    bubble: "rgba(228, 255, 248, 0.4)",
  },
  tannin: {
    label: "Tannin creek",
    water: ["#c79a63", "#8b5a2e", "#4e2f16", "#221208"],
    light: "rgba(255, 226, 170, 0.3)",
    haze: "rgba(196, 140, 74, 0.16)",
    sand: ["#cbb997", "#b6a27f", "#8a7757", "#4c3d26"],
    sandLine: "rgba(238, 214, 172, 0.34)",
    rock: ["#b5a992", "#8f846f", "#544b3c"],
    rockSpeck: "rgba(236, 214, 176, 0.16)",
    wood: ["#6a5540", "#4b3a2a", "#3a2c1e"],
    grass: ["#3a5a2c", "#5d7d38", "#7d9a4c"],
    tuft: "rgba(120, 120, 60, 0.18)",
    litter: "rgba(78, 46, 20, 0.28)",
    distant: "rgba(52, 38, 20, 0.6)",
    vignette: "rgba(24, 12, 4, 0.58)",
    bubble: "rgba(255, 236, 208, 0.32)",
  },
};

const rng = (seed) => {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

function blob(ctx, x, y, rx, ry, seed, wobble = 0.3, n = 12) {
  const rand = rng(seed);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const k = 1 - wobble / 2 + rand() * wobble;
    pts.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
  }
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const first = mid(pts[n - 1], pts[0]);
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % n]);
    ctx.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  ctx.closePath();
}

export class FreshReef extends SceneReef {
  constructor() {
    super();
    this.theme = "spring";
    this.corals = [];
    // The surface sheen and vignette never change, so they are baked once per
    // resize instead of being rebuilt as gradients every frame.
    this.overlay = null;
    this.duckweed = [];
    // A creek's light is greener and its caustics weaker than a reef's.
    this.causticTint = "228, 255, 232";
    this.causticStrength = 0.45;
    // The fish light is not scaled down with the floor light. This tank is
    // much brighter than the reef (smoke mean about 146 against 80), so at the
    // reef's 0.03 the patches measured about 1 to 2 of 255 and read as nothing
    // at 1:1 or at 2x. This value puts a soft, visible band on the fish and
    // still no speckle.
    this.fishLight = 0.05;
    // A creek is not lit from a lamp: the drifting light is dimmer and would
    // read as fog if it were drawn as strongly as a reef's.
    this.waterLight = 0.55;
    this.surfaceTint = "236, 255, 236";
    // Creek water is green, and tannin water is brown: the fish fade into it
    // and their fin edges let it through.
    this.hazeRGB = "86, 150, 134";
    this.waterEdge = "rgba(88, 152, 136, 0.45)";
  }

  palette() {
    return THEMES[this.theme] || THEMES.spring;
  }

  setTheme(name) {
    if (!THEMES[name] || name === this.theme) return;
    this.theme = name;
    this.hazeRGB = name === "tannin" ? "122, 84, 44" : "86, 150, 134";
    this.waterEdge = name === "tannin" ? "rgba(126, 88, 48, 0.42)" : "rgba(88, 152, 136, 0.45)";
    // The light tiles are built from the old palette: drop them so the next
    // frame rebuilds in the new one.
    this.caustic = null;
    this.dapple = null;
    this._patterns = null;
    this._dapplePatterns = null;
    if (this.bg) this.buildBackground();
    this.buildOverlay();
  }

  // Glass sheen + vignette, painted once and blitted each frame.
  buildOverlay() {
    const { w, h } = this;
    if (!w || !h) return;
    const p = this.palette();
    // Stored at CSS-pixel size and blitted 1:1: a scaled blit costs far more
    // per frame than the one-off cost of painting the gradient at full size.
    const k = 1;
    const c = document.createElement("canvas");
    c.width = Math.max(2, Math.round(w * k));
    c.height = Math.max(2, Math.round(h * k));
    const g = c.getContext("2d");
    g.scale(k, k);

    const glass = g.createLinearGradient(0, 0, w * 0.9, h * 0.6);
    glass.addColorStop(0, "rgba(255, 255, 255, 0.05)");
    glass.addColorStop(0.25, "rgba(255, 255, 255, 0.016)");
    glass.addColorStop(0.55, "rgba(255, 255, 255, 0)");
    g.fillStyle = glass;
    g.fillRect(0, 0, w, h);

    const vig = g.createRadialGradient(
      w * 0.48,
      h * 0.44,
      Math.min(w, h) * 0.24,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.8
    );
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(0.72, p.vignette.replace(/0\.\d+\)/, "0.1)"));
    vig.addColorStop(1, p.vignette);
    g.fillStyle = vig;
    g.fillRect(0, 0, w, h);

    this.overlay = c;
  }

  // The tank is laid out the same way the reef is — sand line, a handful of
  // solid objects, weed along the bottom — so decor anchoring, perches and the
  // critters' sand-walking all work without knowing which ecosystem they are in.
  layout(w, h) {
    super.layout(w, h);
    const s = this.s;
    const sand = this.sandTop;

    this.rocks = [
      { x: w * 0.1, rx: w * 0.085, ry: h * 0.05, seed: 23, tint: 0 },
      { x: w * 0.34, rx: w * 0.05, ry: h * 0.03, seed: 141, tint: 1 },
      { x: w * 0.68, rx: w * 0.062, ry: h * 0.038, seed: 88, tint: 0 },
      { x: w * 0.9, rx: w * 0.05, ry: h * 0.028, seed: 305, tint: 1 },
    ].map((r) => ({ ...r, y: sand + r.ry * 0.34 }));

    // Eelgrass and vallisneria: taller and denser than reef weed, in a few
    // stands instead of scattered clumps.
    this.grass = [
      { x: w * 0.2, y: sand + 10, scale: 1.25 * s, phase: 0.3, tall: true },
      { x: w * 0.245, y: sand + 16, scale: 0.95 * s, phase: 1.6, tall: true },
      { x: w * 0.52, y: sand + 8, scale: 1.05 * s, phase: 2.7, tall: false },
      { x: w * 0.565, y: sand + 14, scale: 0.8 * s, phase: 4.1, tall: false },
      { x: w * 0.8, y: sand + 12, scale: 1.15 * s, phase: 1.1, tall: true },
      { x: w * 0.845, y: sand + 18, scale: 0.85 * s, phase: 3.6, tall: false },
      { x: w * 0.04, y: sand + 6, scale: 0.9 * s, phase: 5.2, tall: false },
    ];

    // Cypress knees and a sunken stump: the vertical shapes fish circle and the
    // crew climbs.
    this.spires = [
      { x: w * 0.735, w: w * 0.042, h: h * 0.24, seed: 71, kind: "stump" },
      { x: w * 0.455, w: w * 0.022, h: h * 0.12, seed: 12, kind: "knee" },
      { x: w * 0.965, w: w * 0.03, h: h * 0.17, seed: 260, kind: "knee" },
    ];

    // The bass and bluegill hang around the old stump, the way they do around
    // cover in a real creek; this is the tank's "home" anchor.
    this.anemone = { x: w * 0.735, y: sand + 8, sx: 58 * s };

    this.corals = [];
    this.bubbles = [];
    for (let i = 0; i < 10; i++) {
      this.bubbles.push({
        x: w * (0.04 + Math.random() * 0.92),
        y: sand - Math.random() * h * 0.45,
        r: 0.9 + Math.random() * 1.9,
        sp: 22 + Math.random() * 36,
        ph: Math.random() * TAU,
        wob: 7 + Math.random() * 15,
        delay: Math.random() * 4,
      });
    }

    // No marine snow: a freshwater tank gets the odd drifting bit of leaf, not
    // a constant flurry, so this stays empty and the tint does the work.
    this.snow = [];

    const rand = rng(77);
    this.duckweed = [];
    for (let i = 0; i < 34; i++) {
      this.duckweed.push({
        x: rand() * w,
        y: 6 + rand() * 26,
        r: 1.6 + rand() * 3,
        tone: i % 4 === 0,
        ph: rand() * TAU,
      });
    }
  }

  buildBackground(scale = Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) || 1)) {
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
    this.drawDistantReef(g);
    this.drawSand(g);
    // Limestone and driftwood are painted per frame by the reef's
    // drawBackground, so the moving caustics can lie behind them.

    this.bg = c;
    this.buildShafts();
  }

  // ---- the cached background ---------------------------------------------
  drawWater(g) {
    const { w, h } = this;
    const p = this.palette();

    const water = g.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, p.water[0]);
    water.addColorStop(0.3, p.water[1]);
    water.addColorStop(0.62, p.water[2]);
    water.addColorStop(1, p.water[3]);
    g.fillStyle = water;
    g.fillRect(0, 0, w, h);

    // Light coming in from above the surface.
    const glow = g.createRadialGradient(w * 0.46, -h * 0.22, 0, w * 0.46, -h * 0.22, h * 1.05);
    glow.addColorStop(0, p.light.replace(/0\.\d+\)/, "0.13)"));
    glow.addColorStop(0.55, p.haze);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);

    // Dappled patches where the surface breaks the light, stronger in spring.
    // Small and scattered: nine ellipses 120 px across overlapped into broad
    // diagonal bands at tank size, which read as a defect rather than light.
    const rand = rng(this.theme === "spring" ? 17 : 41);
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 30; i++) {
      const x = rand() * w;
      const y = rand() * h * 0.6;
      const rx = 14 + rand() * 34;
      const ry = 7 + rand() * 15;
      const rot = (rand() - 0.5) * 1.2;
      const patch = g.createRadialGradient(x, y, 0, x, y, rx);
      patch.addColorStop(0, this.theme === "spring" ? "rgba(232, 255, 246, 0.035)" : "rgba(255, 226, 176, 0.03)");
      patch.addColorStop(0.6, this.theme === "spring" ? "rgba(232, 255, 246, 0.012)" : "rgba(255, 226, 176, 0.01)");
      patch.addColorStop(1, "rgba(255, 255, 255, 0)");
      g.fillStyle = patch;
      g.beginPath();
      g.ellipse(x, y, rx, ry, rot, 0, TAU);
      g.fill();
    }
    g.globalCompositeOperation = "source-over";
  }

  // The far bank: cypress and willow silhouettes rather than a reef wall.
  drawDistantReef(g) {
    const { w, h } = this;
    const p = this.palette();
    const baseY = this.sandTop - 2;
    const rand = rng(613);

    g.fillStyle = p.distant;
    for (let i = 0; i < 9; i++) {
      const x = w * (0.02 + i * 0.12 + rand() * 0.03);
      const rx = w * (0.045 + rand() * 0.05);
      const ry = 10 + rand() * 22;
      blob(g, x, baseY, rx, ry, 500 + i * 43, 0.5, 9);
      g.fill();
    }

    // Tree trunks and a couple of leaning limbs, soft in the haze.
    g.strokeStyle = this.theme === "spring" ? "rgba(44, 78, 64, 0.42)" : "rgba(46, 32, 16, 0.52)";
    g.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const x = w * (0.08 + i * 0.17 + rand() * 0.05);
      const hgt = 50 + rand() * (h * 0.3);
      g.lineWidth = 3 + rand() * 3;
      g.beginPath();
      g.moveTo(x, baseY + 8);
      g.quadraticCurveTo(x - 10 + rand() * 20, baseY - hgt * 0.55, x + 8 - rand() * 16, baseY - hgt);
      g.stroke();
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, baseY - hgt * 0.6);
      g.quadraticCurveTo(x + 16, baseY - hgt * 0.78, x + 30 + rand() * 18, baseY - hgt * 0.86);
      g.stroke();
    }

    // A soft band of weed where the bank meets the water.
    g.fillStyle = this.theme === "spring" ? "rgba(52, 92, 62, 0.4)" : "rgba(50, 40, 20, 0.45)";
    g.beginPath();
    g.moveTo(0, baseY + 10);
    for (let x = 0; x <= w; x += 40) {
      g.lineTo(x, baseY - 6 - Math.sin(x * 0.02) * 5 - rand() * 6);
    }
    g.lineTo(w, baseY + 14);
    g.closePath();
    g.fill();
  }

  // The creek floor uses the shared sand bed, so both tanks get the same
  // ripples, grit and depth haze, and only the palette and the litter differ.
  sandTones() {
    const p = this.palette();
    return {
      top: p.sand[0],
      mid: p.sand[1],
      deep: p.sand[2],
      floor: p.sand[3],
      grain: "234, 224, 198",
      lip: p.sandLine,
      // Creek water is green (or tea-brown), so the haze over the far floor,
      // the drop-away at the front and the shadow under the lip are all taken
      // from the theme rather than from the reef's teal.
      lipShadow: this.theme === "tannin" ? "rgba(38, 22, 10, 0.42)" : "rgba(18, 44, 36, 0.4)",
      lipShadowSoft: this.theme === "tannin" ? "rgba(38, 22, 10, 0.14)" : "rgba(18, 44, 36, 0.13)",
      lipShadowClear: "rgba(0, 0, 0, 0)",
      fall: this.theme === "tannin" ? "rgba(28, 16, 8, 0.2)" : "rgba(12, 34, 30, 0.15)",
      fallClear: "rgba(0, 0, 0, 0)",
      farSand: this.theme === "tannin" ? "rgba(122, 84, 44, 0.26)" : "rgba(70, 150, 132, 0.2)",
      farSandSoft: this.theme === "tannin" ? "rgba(122, 84, 44, 0.08)" : "rgba(70, 150, 132, 0.07)",
      farSandClear: "rgba(0, 0, 0, 0)",
    };
  }

  drawSand(g) {
    this.sandBed(g);
    this.fallenLitter(g);
  }

  // Fallen leaves and twigs: the thing that makes a creek bottom a creek.
  fallenLitter(g) {
    const { w, h } = this;
    const p = this.palette();
    const top = this.sandTop;
    const litter = rng(907);

    g.save();
    this.sandPath(g);
    g.clip();
    for (let i = 0; i < 26; i++) {
      const x = litter() * w;
      const y = top + 10 + litter() * (h - top + 10);
      const len = 6 + litter() * 12;
      g.save();
      g.translate(x, y);
      g.rotate(litter() * TAU);
      g.beginPath();
      g.ellipse(0, 0, len, len * 0.32, 0, 0, TAU);
      g.fillStyle = p.litter;
      g.fill();
      g.beginPath();
      g.moveTo(-len, 0);
      g.lineTo(len, 0);
      g.strokeStyle = "rgba(60, 40, 20, 0.16)";
      g.lineWidth = 0.8;
      g.stroke();
      g.restore();
    }
    g.restore();
  }

  // Limestone: pale, pitted, water-worn.
  drawRock(g, r) {
    const p = this.palette();
    blob(g, r.x, r.y, r.rx, r.ry, r.seed);
    const grad = g.createLinearGradient(r.x - r.rx * 0.4, r.y - r.ry, r.x + r.rx * 0.5, r.y + r.ry);
    grad.addColorStop(0, p.rock[0]);
    grad.addColorStop(0.5, p.rock[1]);
    grad.addColorStop(1, p.rock[2]);
    g.fillStyle = grad;
    g.fill();

    g.save();
    g.clip();
    const rand = rng(r.seed + 7);
    for (let i = 0; i < 20; i++) {
      const a = rand() * TAU;
      const d = Math.sqrt(rand());
      const x = r.x + Math.cos(a) * r.rx * d;
      const y = r.y + Math.sin(a) * r.ry * d;
      g.beginPath();
      g.arc(x, y, 1 + rand() * 3.6, 0, TAU);
      g.fillStyle = rand() > 0.6 ? p.rockSpeck : "rgba(60, 54, 42, 0.14)";
      g.fill();
    }
    // A highlight along the top edge.
    g.beginPath();
    g.ellipse(r.x - r.rx * 0.1, r.y - r.ry * 0.55, r.rx * 0.7, r.ry * 0.28, -0.06, Math.PI * 1.02, Math.PI * 1.98);
    g.strokeStyle = "rgba(255, 253, 240, 0.4)";
    g.lineWidth = 1.6;
    g.stroke();
    g.restore();
  }

  // Cypress knee and sunken stump: both are grey-brown wood, worn smooth.
  drawSpire(g, sp) {
    const p = this.palette();
    const { x, h: height, w: width } = sp;
    const base = this.sandTop + 6;
    const top = base - height;
    const half = width * 0.5;

    g.beginPath();
    g.moveTo(x - half, base + 8);
    g.bezierCurveTo(x - half * 1.15, base - height * 0.45, x - half * 0.7, top + height * 0.2, x - half * 0.55, top);
    g.quadraticCurveTo(x, top - width * 0.18, x + half * 0.6, top);
    g.bezierCurveTo(x + half * 0.8, top + height * 0.22, x + half * 1.2, base - height * 0.42, x + half, base + 8);
    g.closePath();

    const grad = g.createLinearGradient(x - half, top, x + half, base);
    grad.addColorStop(0, p.wood[0]);
    grad.addColorStop(0.55, p.wood[1]);
    grad.addColorStop(1, p.wood[2]);
    g.fillStyle = grad;
    g.fill();

    g.save();
    g.clip();
    // Grain.
    g.strokeStyle = "rgba(30, 22, 14, 0.16)";
    g.lineWidth = 1.1;
    for (let i = 0; i < 7; i++) {
      const k = i / 7;
      g.beginPath();
      g.moveTo(x - half + k * width * 0.5, base + 6);
      g.quadraticCurveTo(x - half + k * width * 0.7 + Math.sin(k * 6) * 4, base - height * 0.5, x - half + k * width * 0.9, top - 2);
      g.stroke();
    }
    const shadeBand = g.createLinearGradient(x - half, 0, x + half, 0);
    shadeBand.addColorStop(0, "rgba(255, 250, 236, 0.2)");
    shadeBand.addColorStop(0.45, "rgba(255, 255, 255, 0)");
    shadeBand.addColorStop(1, "rgba(18, 12, 8, 0.28)");
    g.fillStyle = shadeBand;
    g.fillRect(x - half, top, width, height + 10);
    g.restore();

    // Roots where it meets the sand.
    g.strokeStyle = p.wood[1];
    g.lineCap = "round";
    for (const dir of [-1, 1]) {
      g.lineWidth = Math.max(2, width * 0.13);
      g.beginPath();
      g.moveTo(x + dir * half * 0.7, base - 2);
      g.quadraticCurveTo(x + dir * (half + 10), base + 2, x + dir * (half + 20), base + 10);
      g.stroke();
    }

    // The stump has a hollow top, the knees are just worn points.
    if (sp.kind === "stump") {
      g.beginPath();
      g.ellipse(x, top + 2, half * 0.62, width * 0.12, 0, 0, TAU);
      g.fillStyle = "rgba(20, 14, 9, 0.55)";
      g.fill();
    }
  }

  // ---- per-frame bits -----------------------------------------------------
  drawGrass(ctx, clump, t) {
    const p = this.palette();
    const s = clump.scale;
    const blades = clump.tall ? 10 : 8;
    const reach = clump.tall ? 1.5 : 1.05;

    for (let i = 0; i < blades; i++) {
      const k = i / (blades - 1) - 0.5;
      const lean = k * 30 * s;
      const hgt = (40 + ((i * 17) % 34)) * s * reach;
      const sway = Math.sin(t * 0.75 + clump.phase + i * 0.6) * 10 * s;
      const tipX = clump.x + lean * 1.5 + sway;
      const tipY = clump.y - hgt;

      ctx.beginPath();
      ctx.moveTo(clump.x + lean * 0.2, clump.y);
      ctx.bezierCurveTo(
        clump.x + lean * 0.5 + sway * 0.3,
        clump.y - hgt * 0.45,
        clump.x + lean * 1.1 + sway * 0.7,
        clump.y - hgt * 0.8,
        tipX,
        tipY
      );
      const tone = i % 3;
      ctx.strokeStyle = p.grass[tone];
      ctx.lineWidth = (3.1 - (i % 3) * 0.6) * s;
      ctx.lineCap = "round";
      ctx.stroke();
    }

    // A little detritus caught in the stand.
    ctx.beginPath();
    ctx.ellipse(clump.x, clump.y + 2, 22 * s, 4 * s, 0, 0, TAU);
    ctx.fillStyle = p.tuft;
    ctx.fill();
  }

  // The "home" anchor is a sunken stump top, not an anemone.
  drawAnemone(ctx, t) {
    const { x, y, sx } = this.anemone;
    if (!sx) return;
    const p = this.palette();

    ctx.beginPath();
    ctx.ellipse(x, y, sx * 0.66, sx * 0.2, 0, 0, TAU);
    const grad = ctx.createLinearGradient(x, y - sx * 0.2, x, y + sx * 0.16);
    grad.addColorStop(0, p.wood[0]);
    grad.addColorStop(1, p.wood[2]);
    ctx.fillStyle = grad;
    ctx.fill();

    // A few root spurs and a pair of young shoots, swaying.
    ctx.strokeStyle = p.grass[1];
    ctx.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const k = i / 4 - 0.5;
      const sway = Math.sin(t * 0.9 + i * 1.3) * sx * 0.07;
      ctx.beginPath();
      ctx.moveTo(x + k * sx * 0.9, y - sx * 0.04);
      ctx.quadraticCurveTo(
        x + k * sx * 1.05 + sway * 0.4,
        y - sx * 0.3,
        x + k * sx * 1.15 + sway,
        y - sx * (0.42 + 0.12 * Math.cos(i))
      );
      ctx.lineWidth = Math.max(1.4, sx * 0.05);
      ctx.stroke();
    }
  }

  drawFront(ctx, t) {
    const { w, h } = this;
    const p = this.palette();
    const s = this.s;

    // An air stone in the corner, like every home tank has.
    for (const b of this.bubbles) {
      if (b.delay > 0) continue;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fillStyle = "rgba(240, 255, 250, 0.07)";
      ctx.fill();
      ctx.strokeStyle = p.bubble;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // Surface: duckweed and one lily pad, seen from just below.
    for (const d of this.duckweed) {
      const bob = Math.sin(t * 0.6 + d.ph) * 1.2;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y + bob, d.r, d.r * 0.72, 0, 0, TAU);
      ctx.fillStyle = d.tone ? "rgba(140, 194, 108, 0.55)" : "rgba(104, 164, 84, 0.45)";
      ctx.fill();
    }

    const pad = (px, py, pr, tilt) => {
      const bob = Math.sin(t * 0.5 + tilt * 4) * 1.6;
      ctx.save();
      ctx.translate(px, py + bob);
      ctx.rotate(tilt);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.ellipse(0, 0, pr, pr * 0.42, 0, Math.PI * 0.18, Math.PI * 1.82);
      ctx.closePath();
      ctx.fillStyle = "rgba(96, 150, 78, 0.75)";
      ctx.fill();
      ctx.strokeStyle = "rgba(58, 104, 56, 0.6)";
      ctx.lineWidth = Math.max(1, pr * 0.05);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(pr * 0.92, pr * 0.1);
      ctx.strokeStyle = "rgba(70, 118, 60, 0.5)";
      ctx.stroke();
      ctx.restore();
    };
    pad(w * 0.24, 24, 34 * s, 0.06);
    pad(w * 0.79, 17, 26 * s, -0.1);

    // Glass sheen and vignette, blitted from the cached overlay.
    if (!this.overlay) this.buildOverlay();
    if (this.overlay) ctx.drawImage(this.overlay, 0, 0, w, h);
  }
}

export default FreshReef;
