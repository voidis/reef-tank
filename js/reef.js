const TAU = Math.PI * 2;

function rng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const mix = (v) =>
    Math.max(0, Math.min(255, Math.round(amount > 0 ? v + (255 - v) * amount : v * (1 + amount))));
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

function blobPath(ctx, x, y, rx, ry, seed, wobble = 0.26, n = 11) {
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

export class Reef {
  constructor() {
    this.w = 0;
    this.h = 0;
    this.s = 1;
    this.tAnim = 0;
    this.sandTop = 0;
    this.rocks = [];
    this.corals = [];
    this.grass = [];
    this.bubbles = [];
    this.snow = [];
    this.anemone = { x: 0, y: 0, sx: 30 };
    this.bg = null;
  }

  layout(w, h) {
    this.w = w;
    this.h = h;
    const s = Math.max(0.58, Math.min(w / 1280, h / 800, 1.4));
    this.s = s;
    this.sandTop = h - Math.max(62, h * 0.15);

    this.rocks = [
      { x: w * 0.085, rx: w * 0.072, ry: h * 0.062, seed: 31, tint: 0 },
      { x: w * 0.3, rx: w * 0.04, ry: h * 0.032, seed: 77, tint: 1 },
      { x: w * 0.66, rx: w * 0.055, ry: h * 0.045, seed: 129, tint: 0 },
      { x: w * 0.845, rx: w * 0.038, ry: h * 0.026, seed: 211, tint: 1 },
      { x: w * 0.955, rx: w * 0.045, ry: h * 0.036, seed: 407, tint: 0 },
    ].map((r) => ({ ...r, y: this.sandTop + r.ry * 0.3 }));

    this.anemone = { x: w * 0.42, y: this.sandTop + 8, sx: 64 * s };

    this.corals = [
      { kind: 'branch', x: w * 0.05, y: this.sandTop + 4, scale: 1.5 * s, phase: 0.4, color: '#ef94a8' },
      { kind: 'branch', x: w * 0.81, y: this.sandTop + 14, scale: 0.7 * s, phase: 2.1, color: '#d894e0' },
      { kind: 'branch', x: w * 0.775, y: this.sandTop - h * 0.2 + 16, scale: 0.62 * s, phase: 1.2, color: '#f0a2b4' },
      { kind: 'fan', x: w * 0.945, y: this.sandTop - 34 * s, scale: 1.0 * s, size: 1.85, phase: 1.7, color: '#b08ae0' },
      { kind: 'fan', x: w * 0.2, y: this.sandTop + 8, scale: 0.75 * s, size: 1.1, phase: 3.2, color: '#8fb6e6' },
      { kind: 'tubes', x: w * 0.71, y: this.sandTop + 8, scale: 0.85 * s, phase: 2.6, color: '#eaa869' },
      { kind: 'tubes', x: w * 0.235, y: this.sandTop + 12, scale: 0.5 * s, phase: 0.9, color: '#d98f7a' },
    ];

    this.spires = [
      { x: w * 0.775, w: w * 0.052, h: h * 0.2, seed: 91 },
      { x: w * 0.145, w: w * 0.03, h: h * 0.08, seed: 55 },
    ];

    this.grass = [
      { x: w * 0.36, y: this.sandTop + 10, scale: 0.9 * s, phase: 0.2 },
      { x: w * 0.585, y: this.sandTop + 6, scale: 0.7 * s, phase: 1.9 },
      { x: w * 0.155, y: this.sandTop + 4, scale: 1.1 * s, phase: 3.4 },
      { x: w * 0.9, y: this.sandTop + 14, scale: 0.65 * s, phase: 4.6 },
    ];

    this.bubbles = [];
    for (let i = 0; i < 14; i++) {
      this.bubbles.push({
        x: w * (0.05 + Math.random() * 0.9),
        y: this.sandTop - Math.random() * h * 0.5,
        r: 1 + Math.random() * 2.4,
        sp: 24 + Math.random() * 42,
        ph: Math.random() * TAU,
        wob: 8 + Math.random() * 18,
        delay: Math.random() * 4,
      });
    }

    this.snow = [];
    for (let i = 0; i < 80; i++) {
      this.snow.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.5 + Math.random() * 1.3,
        sp: 3 + Math.random() * 9,
        ph: Math.random() * TAU,
        drift: -5 + Math.random() * 12,
      });
    }

    this.buildBackground();
  }

  update(dt) {
    this.tAnim += dt;
    for (const b of this.bubbles) {
      if (b.delay > 0) {
        b.delay -= dt;
        continue;
      }
      b.y -= b.sp * dt;
      b.x += Math.sin(this.tAnim * 1.6 + b.ph) * b.wob * dt;
      if (b.y < -12) {
        b.y = this.sandTop + 4 + Math.random() * 14;
        b.x = this.w * (0.04 + Math.random() * 0.92);
        b.r = 1 + Math.random() * 2.6;
        b.sp = 26 + Math.random() * 44;
        b.delay = Math.random() * 2.5;
      }
    }
    for (const s of this.snow) {
      s.y += s.sp * dt;
      s.x += (s.drift + Math.sin(this.tAnim * 0.35 + s.ph) * 4) * dt;
      if (s.y > this.h + 8) {
        s.y = -8;
        s.x = Math.random() * this.w;
      }
      if (s.x < -8) s.x = this.w + 8;
      if (s.x > this.w + 8) s.x = -8;
    }
  }

  buildBackground() {
    const { w, h } = this;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const c = document.createElement('canvas');
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);

    this.drawWater(g);
    this.drawDistantReef(g);
    this.drawSand(g);
    for (const r of this.rocks) this.drawRock(g, r);
    for (const sp of this.spires) this.drawSpire(g, sp);

    this.bg = c;
    this.buildShafts();
  }

  drawSpire(g, sp) {
    const { sandTop } = this;
    const topY = sandTop - sp.h;
    const half = sp.w * 0.5;
    g.beginPath();
    g.moveTo(sp.x - half * 1.35, sandTop + 10);
    g.bezierCurveTo(sp.x - half * 1.2, sandTop - sp.h * 0.45, sp.x - half * 1.15, topY + sp.h * 0.12, sp.x - half * 0.55, topY);
    g.quadraticCurveTo(sp.x, topY - sp.h * 0.11, sp.x + half * 0.6, topY + sp.h * 0.03);
    g.bezierCurveTo(sp.x + half * 1.1, topY + sp.h * 0.2, sp.x + half * 1.25, sandTop - sp.h * 0.4, sp.x + half * 1.3, sandTop + 10);
    g.closePath();

    const grad = g.createLinearGradient(sp.x - half, topY, sp.x + half * 1.4, sandTop);
    grad.addColorStop(0, '#8f83a6');
    grad.addColorStop(0.4, '#5d5576');
    grad.addColorStop(1, '#241f30');
    g.fillStyle = grad;
    g.fill();

    g.save();
    g.clip();
    const rand = rng(sp.seed);
    for (let i = 0; i < 26; i++) {
      const x = sp.x - half * 1.3 + rand() * half * 2.6;
      const y = topY + rand() * sp.h;
      const pick = rand();
      g.beginPath();
      g.arc(x, y, 1.5 + rand() * 4.5, 0, TAU);
      g.fillStyle =
        pick > 0.7 ? 'rgba(238, 152, 178, 0.22)' : pick > 0.4 ? 'rgba(152, 226, 202, 0.16)' : 'rgba(12, 12, 22, 0.24)';
      g.fill();
    }
    const rim = g.createLinearGradient(sp.x - half, 0, sp.x + half, 0);
    rim.addColorStop(0, 'rgba(214, 244, 255, 0.3)');
    rim.addColorStop(0.55, 'rgba(214, 244, 255, 0)');
    g.fillStyle = rim;
    g.fillRect(sp.x - half * 1.4, topY - 20, half * 3, sp.h + 40);
    g.restore();
  }

  buildShafts() {
    const { w, h } = this;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.shaftLayers = [];
    for (let k = 0; k < 2; k++) {
      const c = document.createElement('canvas');
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      const g = c.getContext('2d');
      g.scale(dpr, dpr);
      if ('filter' in g) g.filter = 'blur(16px)';
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const p = i / 4;
        const x = w * (0.06 + p * 0.9) + k * 42 + Math.sin(i * 1.7 + k) * 28;
        const skew = 78 + i * 26;
        const beam = g.createLinearGradient(x, 0, x + skew, this.sandTop + 50);
        beam.addColorStop(0, 'rgba(200, 244, 255, 0.15)');
        beam.addColorStop(0.6, 'rgba(200, 244, 255, 0.045)');
        beam.addColorStop(1, 'rgba(200, 244, 255, 0)');
        g.fillStyle = beam;
        g.beginPath();
        g.moveTo(x - 64, -20);
        g.lineTo(x + 64, -20);
        g.lineTo(x + skew + 132, this.sandTop + 60);
        g.lineTo(x + skew - 118, this.sandTop + 60);
        g.closePath();
        g.fill();
      }
      this.shaftLayers.push(c);
    }
  }

  sandPath(g) {
    const { w, h } = this;
    const top = this.sandTop;
    g.beginPath();
    g.moveTo(-20, h + 20);
    g.lineTo(-20, top + 8);
    g.bezierCurveTo(w * 0.2, top - 24, w * 0.48, top + 22, w * 0.72, top - 10);
    g.bezierCurveTo(w * 0.87, top - 30, w * 0.96, top + 6, w + 20, top - 4);
    g.lineTo(w + 20, h + 20);
    g.closePath();
  }

  drawWater(g) {
    const { w, h } = this;
    const water = g.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, '#10849f');
    water.addColorStop(0.28, '#0a6079');
    water.addColorStop(0.58, '#063d50');
    water.addColorStop(1, '#031c28');
    g.fillStyle = water;
    g.fillRect(0, 0, w, h);

    const glow = g.createRadialGradient(w * 0.52, -h * 0.2, 0, w * 0.52, -h * 0.2, h * 1.0);
    glow.addColorStop(0, 'rgba(190, 245, 255, 0.4)');
    glow.addColorStop(0.5, 'rgba(120, 215, 235, 0.12)');
    glow.addColorStop(1, 'rgba(120, 215, 235, 0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
  }

  drawDistantReef(g) {
    const { w } = this;
    const baseY = this.sandTop - 6;
    const rand = rng(451);
    g.fillStyle = 'rgba(4, 46, 60, 0.62)';
    for (let i = 0; i < 7; i++) {
      const x = w * (0.04 + i * 0.15 + rand() * 0.04);
      const rx = w * (0.05 + rand() * 0.05);
      const ry = 12 + rand() * 26;
      blobPath(g, x, baseY, rx, ry, 600 + i * 37, 0.5, 9);
      g.fill();
    }
    for (let i = 0; i < 5; i++) {
      const x = w * (0.12 + i * 0.19 + rand() * 0.05);
      const hgt = 34 + rand() * 52;
      g.strokeStyle = 'rgba(6, 54, 68, 0.55)';
      g.lineWidth = 3;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, baseY + 6);
      g.quadraticCurveTo(x - 8, baseY - hgt * 0.6, x + 6, baseY - hgt);
      g.stroke();
      g.beginPath();
      g.moveTo(x, baseY + 6);
      g.quadraticCurveTo(x + 12, baseY - hgt * 0.5, x + 22, baseY - hgt * 0.72);
      g.stroke();
    }
  }

  drawSand(g) {
    const { w, h } = this;
    const top = this.sandTop;

    this.sandPath(g);
    const sand = g.createLinearGradient(0, top - 30, 0, h);
    sand.addColorStop(0, '#d9c4a0');
    sand.addColorStop(0.35, '#bda87f');
    sand.addColorStop(0.75, '#8a7856');
    sand.addColorStop(1, '#4a3d2a');
    g.fillStyle = sand;
    g.fill();

    g.save();
    this.sandPath(g);
    g.clip();

    const rows = 22;
    for (let row = 0; row < rows; row++) {
      const y = top + 2 + row * ((h - top + 20) / rows);
      const amp = 1.5 + row * 0.14;
      for (let x = -80; x < w + 90; x += 88) {
        const cx = x + (row % 2) * 44;
        const yy = y + Math.sin(cx * 0.011 + row * 0.9) * 2;
        g.beginPath();
        g.ellipse(cx, yy, 44, amp, 0, Math.PI * 1.04, Math.PI * 1.96);
        g.strokeStyle = `rgba(255, 247, 226, ${0.07 + row * 0.002})`;
        g.lineWidth = 1.6;
        g.stroke();
        g.beginPath();
        g.ellipse(cx, yy + 2.4, 44, amp, 0, Math.PI * 1.04, Math.PI * 1.96);
        g.strokeStyle = 'rgba(94, 70, 42, 0.085)';
        g.lineWidth = 1.9;
        g.stroke();
      }
    }

    const rand = rng(9);
    for (let i = 0; i < 180; i++) {
      const x = rand() * w;
      const y = top + rand() * (h - top + 30);
      g.fillStyle = rand() > 0.5 ? 'rgba(255, 246, 222, 0.16)' : 'rgba(56, 40, 22, 0.16)';
      g.fillRect(x, y, 1.7, 1.3);
    }

    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) {
      const gx = w * (0.06 + i * 0.098);
      const gy = top + 14 + ((i * 37) % 60);
      const gl = g.createRadialGradient(gx, gy, 0, gx, gy, 60 + (i % 3) * 34);
      gl.addColorStop(0, 'rgba(232, 252, 255, 0.16)');
      gl.addColorStop(1, 'rgba(232, 252, 255, 0)');
      g.fillStyle = gl;
      g.beginPath();
      g.ellipse(gx, gy, 70 + (i % 3) * 30, 26 + (i % 4) * 12, 0, 0, TAU);
      g.fill();
    }
    g.restore();

    g.beginPath();
    g.moveTo(-20, top + 9);
    g.bezierCurveTo(w * 0.2, top - 22, w * 0.48, top + 24, w * 0.72, top - 8);
    g.bezierCurveTo(w * 0.87, top - 28, w * 0.96, top + 8, w + 20, top - 2);
    g.strokeStyle = 'rgba(255, 249, 232, 0.35)';
    g.lineWidth = 2.5;
    g.stroke();
  }

  drawRock(g, r) {
    blobPath(g, r.x, r.y, r.rx, r.ry, r.seed);
    const grad = g.createLinearGradient(r.x - r.rx * 0.4, r.y - r.ry, r.x + r.rx * 0.5, r.y + r.ry);
    if (r.tint === 0) {
      grad.addColorStop(0, '#8a7fa0');
      grad.addColorStop(0.42, '#5c5474');
      grad.addColorStop(1, '#272436');
    } else {
      grad.addColorStop(0, '#7d7078');
      grad.addColorStop(0.5, '#524a55');
      grad.addColorStop(1, '#232029');
    }
    g.fillStyle = grad;
    g.fill();

    g.save();
    g.clip();
    const rand = rng(r.seed + 5);
    for (let i = 0; i < 26; i++) {
      const a = rand() * TAU;
      const d = Math.sqrt(rand());
      const x = r.x + Math.cos(a) * r.rx * d;
      const y = r.y + Math.sin(a) * r.ry * d;
      const pick = rand();
      g.beginPath();
      g.arc(x, y, 1.4 + rand() * 4.2, 0, TAU);
      g.fillStyle =
        pick > 0.72
          ? 'rgba(236, 150, 176, 0.2)'
          : pick > 0.45
            ? 'rgba(150, 224, 200, 0.16)'
            : 'rgba(14, 16, 26, 0.22)';
      g.fill();
    }
    const top = g.createLinearGradient(r.x, r.y - r.ry, r.x, r.y + r.ry * 0.1);
    top.addColorStop(0, 'rgba(216, 246, 255, 0.26)');
    top.addColorStop(1, 'rgba(216, 246, 255, 0)');
    g.fillStyle = top;
    g.fillRect(r.x - r.rx * 1.2, r.y - r.ry * 1.2, r.rx * 2.4, r.ry * 2.4);

    g.strokeStyle = 'rgba(12, 12, 20, 0.28)';
    g.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      const x0 = r.x - r.rx * 0.7 + rand() * r.rx * 1.4;
      g.beginPath();
      g.moveTo(x0, r.y - r.ry * 0.9);
      g.quadraticCurveTo(x0 + 10 - rand() * 20, r.y, x0 + 6 - rand() * 12, r.y + r.ry * 0.9);
      g.stroke();
    }
    g.restore();
  }

  drawBranchCoral(ctx, c, t) {
    const s = c.scale;
    const grow = (x, y, len, ang, width, depth) => {
      if (depth <= 0 || len < 3) return;
      const sway = Math.sin(t * 0.8 + x * 0.02 + depth * 1.4 + c.phase) * 0.05;
      const a = ang + sway;
      const x2 = x + Math.cos(a) * len;
      const y2 = y + Math.sin(a) * len;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x2, y2);
      ctx.lineCap = 'round';
      ctx.lineWidth = width;
      ctx.strokeStyle = depth > 2 ? c.color : shade(c.color, 0.34);
      ctx.stroke();
      if (depth <= 2) {
        ctx.beginPath();
        ctx.arc(x2, y2, width * 0.62, 0, TAU);
        ctx.fillStyle = shade(c.color, 0.5);
        ctx.fill();
        return;
      }
      grow(x2, y2, len * 0.72, a - 0.44, width * 0.66, depth - 1);
      grow(x2, y2, len * 0.68, a + 0.48, width * 0.62, depth - 1);
      grow(x2, y2, len * 0.52, a + 0.03, width * 0.54, depth - 1);
    };
    grow(c.x, c.y, 44 * s, -Math.PI / 2, 11 * s, 4);

    ctx.beginPath();
    ctx.ellipse(c.x, c.y + 2 * s, 20 * s, 5.5 * s, 0, 0, TAU);
    ctx.fillStyle = shade(c.color, -0.5);
    ctx.fill();
  }

  drawFanCoral(ctx, c, t) {
    const s = c.scale;
    const sway = Math.sin(t * 0.6 + c.phase) * 0.05;
    const R = 58 * s * (c.size || 1);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(sway);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -R * 0.2);
    ctx.strokeStyle = shade(c.color, -0.32);
    ctx.lineWidth = 4.5 * s;
    ctx.lineCap = 'round';
    ctx.stroke();

    const N = 15;
    const ends = [];
    for (let i = 0; i < N; i++) {
      const k = i / (N - 1) - 0.5;
      const a = -Math.PI / 2 + k * 2.05;
      const len = R * (0.74 + 0.26 * Math.cos(k * 2.3));
      const x2 = Math.cos(a) * len;
      const y2 = -R * 0.2 + Math.sin(a) * len;
      ends.push([x2, y2]);
      ctx.beginPath();
      ctx.moveTo(0, -R * 0.2);
      ctx.quadraticCurveTo(x2 * 0.26, y2 * 0.92, x2, y2);
      ctx.strokeStyle = i % 2 ? c.color : shade(c.color, 0.2);
      ctx.lineWidth = 2.2 * s;
      ctx.stroke();
    }

    for (let f = 0.34; f < 0.95; f += 0.2) {
      ctx.beginPath();
      for (let i = 0; i < ends.length; i++) {
        const x = ends[i][0] * f;
        const y = -R * 0.2 * (1 - f) + ends[i][1] * f;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(196, 170, 240, 0.4)';
      ctx.lineWidth = 1.4 * s;
      ctx.stroke();
    }

    for (const [x, y] of ends) {
      ctx.beginPath();
      ctx.arc(x, y, 2.2 * s, 0, TAU);
      ctx.fillStyle = shade(c.color, 0.45);
      ctx.fill();
    }
    ctx.restore();
  }

  drawTubes(ctx, c, t) {
    const s = c.scale;
    const tubes = [
      { dx: -17, h: 48, r: 7.5 },
      { dx: 0, h: 74, r: 9.5 },
      { dx: 16, h: 42, r: 6.5 },
      { dx: -3, h: 32, r: 5 },
    ];
    for (const tb of tubes) {
      const sway = Math.sin(t * 1.05 + tb.dx * 0.18 + c.phase) * 3 * s;
      const x = c.x + tb.dx * s + sway;
      const base = c.y;
      const top = c.y - tb.h * s;
      const g = ctx.createLinearGradient(x - tb.r * s, 0, x + tb.r * s, 0);
      g.addColorStop(0, shade(c.color, -0.34));
      g.addColorStop(0.42, c.color);
      g.addColorStop(1, shade(c.color, -0.46));

      ctx.beginPath();
      ctx.moveTo(c.x + tb.dx * s, base);
      ctx.quadraticCurveTo(x + sway * 0.5, (base + top) / 2, x, top);
      ctx.strokeStyle = g;
      ctx.lineWidth = tb.r * 2 * s;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(x, top, tb.r * 0.98 * s, tb.r * 0.44 * s, 0, 0, TAU);
      ctx.fillStyle = shade(c.color, 0.3);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x, top, tb.r * 0.58 * s, tb.r * 0.24 * s, 0, 0, TAU);
      ctx.fillStyle = 'rgba(34, 18, 10, 0.62)';
      ctx.fill();
    }
  }

  drawGrass(ctx, clump, t) {
    const s = clump.scale;
    for (let i = 0; i < 7; i++) {
      const lean = (i / 6 - 0.5) * 26 * s;
      const hgt = (34 + ((i * 13) % 26)) * s;
      const sway = Math.sin(t * 0.9 + clump.phase + i * 0.7) * 8 * s;
      ctx.beginPath();
      ctx.moveTo(clump.x + lean * 0.25, clump.y);
      ctx.quadraticCurveTo(
        clump.x + lean * 0.7 + sway * 0.4,
        clump.y - hgt * 0.6,
        clump.x + lean + sway,
        clump.y - hgt
      );
      ctx.strokeStyle = i % 2 ? 'rgba(58, 138, 118, 0.9)' : 'rgba(86, 168, 132, 0.85)';
      ctx.lineWidth = (2.6 - (i % 3) * 0.4) * s;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  drawAnemone(ctx, t) {
    const { x, y, sx } = this.anemone;
    if (!sx) return;

    ctx.beginPath();
    ctx.ellipse(x, y, sx * 0.72, sx * 0.26, 0, 0, TAU);
    const base = ctx.createLinearGradient(x, y - sx * 0.4, x, y + sx * 0.3);
    base.addColorStop(0, '#b3f2cf');
    base.addColorStop(1, '#31795e');
    ctx.fillStyle = base;
    ctx.fill();

    const N = 29;
    for (let i = 0; i < N; i++) {
      const k = i / (N - 1);
      const ox = x + (k - 0.5) * sx * 1.35;
      const lift = Math.sin(k * Math.PI) * sx * 0.26;
      const sway = Math.sin(t * 1.35 + i * 0.68) * sx * 0.12;
      const len = sx * (0.38 + 0.5 * Math.sin(k * Math.PI));
      const tipX = ox + sway + (k - 0.5) * sx * 0.24;
      const tipY = y - lift - len;

      ctx.beginPath();
      ctx.moveTo(ox, y - sx * 0.06);
      ctx.quadraticCurveTo(ox + sway * 0.6, (y + tipY) / 2, tipX, tipY);
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(226, 253, 236, 0.95)' : 'rgba(141, 226, 178, 0.9)';
      ctx.lineWidth = Math.max(2, sx * 0.075);
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tipX, tipY, Math.max(1.6, sx * 0.045), 0, TAU);
      ctx.fillStyle = i % 2 ? '#f9c6d8' : '#ffe3ed';
      ctx.fill();
    }
  }

  drawBackground(ctx, t) {
    const { w, h } = this;
    ctx.drawImage(this.bg, 0, 0, w, h);

    if (this.shaftLayers) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < this.shaftLayers.length; k++) {
        ctx.globalAlpha = Math.max(0.06, 0.5 + 0.34 * Math.sin(t * 0.32 + k * 2.1));
        ctx.drawImage(this.shaftLayers[k], 0, 0, w, h);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    for (const s of this.snow) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fillStyle = 'rgba(208, 242, 250, 0.17)';
      ctx.fill();
    }

    for (const clump of this.grass) this.drawGrass(ctx, clump, t);
    for (const c of this.corals) {
      if (c.kind === 'branch') this.drawBranchCoral(ctx, c, t);
      else if (c.kind === 'fan') this.drawFanCoral(ctx, c, t);
      else this.drawTubes(ctx, c, t);
    }
    this.drawAnemone(ctx, t);
  }

  drawFront(ctx, t) {
    const { w, h } = this;
    const s = this.s;

    for (const b of this.bubbles) {
      if (b.delay > 0) continue;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fillStyle = 'rgba(206, 248, 255, 0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(220, 252, 255, 0.44)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.32, b.y - b.r * 0.34, Math.max(0.5, b.r * 0.24), 0, TAU);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(3, 20, 29, 0.62)';
    ctx.beginPath();
    ctx.moveTo(-30, h + 30);
    ctx.quadraticCurveTo(w * 0.012, h * 0.65, w * 0.085, h * 0.8);
    ctx.quadraticCurveTo(w * 0.14, h * 0.91, w * 0.185, h + 30);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(3, 20, 29, 0.6)';
    ctx.lineWidth = 22 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w + 8, h * 0.74);
    ctx.quadraticCurveTo(w * 0.958, h * 0.87, w * 0.936, h + 20);
    ctx.stroke();

    const glass = ctx.createLinearGradient(0, 0, w * 0.95, h * 0.55);
    glass.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
    glass.addColorStop(0.22, 'rgba(255, 255, 255, 0.018)');
    glass.addColorStop(0.42, 'rgba(255, 255, 255, 0.006)');
    glass.addColorStop(0.6, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glass;
    ctx.fillRect(0, 0, w, h);

    const vig = ctx.createRadialGradient(
      w * 0.48,
      h * 0.44,
      Math.min(w, h) * 0.22,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.8
    );
    vig.addColorStop(0, 'rgba(3, 16, 24, 0)');
    vig.addColorStop(0.72, 'rgba(3, 16, 24, 0.16)');
    vig.addColorStop(1, 'rgba(3, 16, 24, 0.62)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }
}
