const TAU = Math.PI * 2;

const SPECIES = {
  clown: { length: 58, cruise: 46, agility: 2.7, tail: 7.2 },
  chromis: { length: 33, cruise: 66, agility: 4.6, tail: 12 },
  // a fish that holds one patch of the tank instead of roaming it
  territory: { length: 40, cruise: 40, agility: 3.0, tail: 7.6 },
};

export class Fish {
  constructor(kind, x, y, z = 0.7, scale = 1, traits = null) {
    this.kind = kind;
    // Per-species character, passed in by the renderer from js/personality.js.
    // The numbers here are only the fallback for a caller that has none.
    const t = traits || {};
    // Each fish gets its own tuning object. Sharing the module-level record
    // meant the last fish built rewrote the cruise speed and agility of every
    // fish with the same core type.
    this.sp = { ...SPECIES[kind] };
    this.x = x;
    this.y = y;
    this.z = z;
    this.baseLength = this.sp.length * (0.88 + Math.random() * 0.22);
    this.length = this.baseLength * scale;
    this.vx = (Math.random() < 0.5 ? -1 : 1) * this.sp.cruise * 0.6;
    this.vy = (Math.random() - 0.5) * 10;
    this.angle = Math.atan2(this.vy, this.vx);
    this.wander = this.angle;
    this.phase = Math.random() * TAU;
    this.panic = 0;
    this.orbit = Math.random() * TAU;
    this.flip = 1;

    // Personality: two fish of one species no longer share one speed, one turn
    // rate and one destination. `pace` scales cruise, `turn` scales agility and
    // `verve` the rate the heading wanders at. The shoal fields put each fish in
    // its own slot around the shoal instead of on the anchor itself.
    // A species sets the centre of each value; the jitter keeps two fish of
    // one species from ever being exact copies of each other.
    this.pace = (t.pace === undefined ? 1 : t.pace) * (0.93 + Math.random() * 0.14);
    // Not `turn`: the renderer keeps a smoothed turn rate under that name, and
    // the two would overwrite each other (a zero there stops all steering).
    this.steer = (t.steer === undefined ? 1 : t.steer) * (0.9 + Math.random() * 0.2);
    this.verve = (t.verve === undefined ? 1 : t.verve) * (0.82 + Math.random() * 0.36);
    // Where the fish keeps its station in the water: 0 is the surface, 1 the
    // sand. A goby works the floor, a chromis hangs mid-water, a tang grazes
    // the rock. `bold` is how close a scare can get before it bolts, and
    // `food` is how hard it goes for a pellet.
    this.depth = t.depth === undefined ? 0.5 : t.depth;
    this.bold = t.bold === undefined ? 0.5 : t.bold;
    this.food = t.food === undefined ? 1 : t.food;
    this.shoalAngle = Math.random() * TAU;
    this.shoalSpin = (Math.random() < 0.5 ? -1 : 1) * (0.12 + Math.random() * 0.28);
    this.shoalR = 26 + Math.random() * 110;
    // A wanderer keeps a beat of its own: a soft patch of the tank it works
    // around, which drifts, rather than one heading it random-walks into a
    // corner with and then holds.
    this.patch = {
      x,
      y,
      rx: 110 + Math.random() * 150,
      ry: 55 + Math.random() * 95,
      seed: Math.random() * TAU,
      t: Math.random() * 60,
    };
    this.shoal = null;
  }

  update(dt, world) {
    const { w, sandTop, fish, pellets, scare, home, onEat } = world;
    const sp = this.sp;
    let ax = 0;
    let ay = 0;

    this.wander += (Math.random() - 0.5) * dt * (2.6 + this.verve * 4);
    ax += Math.cos(this.wander) * 0.5;
    ay += Math.sin(this.wander) * 0.34;

    let scared = false;
    for (const s of scare) {
      const dx = this.x - s.x;
      const dy = this.y - s.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const R = (172 + this.length * 0.5) * (1.34 - this.bold * 0.68);
      if (d < R) {
        const f = 1 - d / R;
        ax += (dx / d) * f * 15;
        ay += (dy / d) * f * 15;
        // Blend toward the escape velocity by elapsed time instead of adding a
        // per-frame impulse, so the shove is identical at 60Hz and 144Hz and
        // cannot compound into a slingshot while a finger is held down.
        const flee = sp.cruise * (1.7 + f * 1.2);
        const kick = Math.min(1, dt * 14);
        this.vx += ((dx / d) * flee - this.vx) * kick;
        this.vy += ((dy / d) * flee - this.vy) * kick;
        this.panic = Math.max(this.panic, 0.55 + f * 0.5);
        scared = true;
      }
    }
    this.panic = Math.max(0, this.panic - dt * 0.6);
    const calm = 1 - Math.min(1, this.panic);

    let food = null;
    let foodD = Infinity;
    if (this.panic < 0.4) {
      for (const p of pellets) {
        if (p.eaten) continue;
        const d = Math.hypot(p.x - this.x, p.y - this.y);
        if (d < foodD) {
          foodD = d;
          food = p;
        }
      }
    }

    if (food) {
      const dx = food.x - this.x;
      const dy = food.y - this.y;
      const d = Math.hypot(dx, dy) || 0.001;
      ax += (dx / d) * 3.1;
      ay += (dy / d) * 3.1;
      if (d < this.length * 0.45) {
        food.eaten = true;
        this.panic = Math.max(0, this.panic - 0.5);
        if (onEat) onEat(food);
        food = null;
      }
    }

    // "clown" hovers loosely around the tank's home; "territory" is the same
    // instinct held to a much smaller patch of it, which is what a cichlid does.
    if (this.kind === 'clown' || this.kind === 'territory') {
      const boss = this.kind === 'territory';
      const radius = boss ? 95 : 160;
      const hd = Math.hypot(this.x - home.x, this.y - home.y);
      if (!scared && this.panic < 0.35 && !food && hd > radius) {
        const pull = Math.min(1, (hd - radius) / (boss ? 150 : 220)) * (boss ? 2.5 : 1.7);
        ax += ((home.x - this.x) / hd) * pull;
        ay += ((home.y - home.sx * 1.2 - this.y) / hd) * pull;
      }
      this.orbit += dt * (boss ? 0.95 : 0.6);
      ax += Math.cos(this.orbit) * (boss ? 0.34 : 0.22) * calm;
      ay += Math.sin(this.orbit * 1.3) * (boss ? 0.28 : 0.2) * calm;
    }

    if (this.kind === 'chromis') {
      const flock = 0.25 + calm * 0.75;
      // A species anchors its shoal on its own beat of the tank; a fish orbits
      // a slot inside it. Without the per-species anchor every shoaling fish in
      // the tank swam to the same point and stayed in one knot.
      const sc = (world.schools && this.shoal && world.schools[this.shoal]) || world.school;
      if (sc) {
        this.shoalAngle += dt * this.shoalSpin;
        const tx = sc.x + Math.cos(this.shoalAngle) * this.shoalR;
        const ty = sc.y + Math.sin(this.shoalAngle * 0.8 + this.patch.seed) * this.shoalR * 0.6;
        const dx = tx - this.x;
        const dy = ty - this.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const pull = Math.min(1, d / 280) * 0.95;
        ax += (dx / d) * pull;
        ay += (dy / d) * pull;
      }
      let cx = 0;
      let cy = 0;
      let avx = 0;
      let avy = 0;
      let n = 0;
      for (const o of fish) {
        // A shoal is one species. Counting every shoaling fish as a neighbour
        // merged all the species of the tank into one flock, whatever anchor
        // each had, which is why the tank ended up crowded in one place.
        if (o === this || o.kind !== 'chromis' || o.shoal !== this.shoal) continue;
        const dx = o.x - this.x;
        const dy = o.y - this.y;
        const d = Math.hypot(dx, dy);
        if (d < 150) {
          cx += o.x;
          cy += o.y;
          avx += o.vx;
          avy += o.vy;
          n++;
        }
      }
      if (n > 0) {
        cx /= n;
        cy /= n;
        const cdx = cx - this.x;
        const cdy = cy - this.y;
        const cd = Math.hypot(cdx, cdy) || 0.001;
        ax += (cdx / cd) * 0.8 * flock;
        ay += (cdy / cd) * 0.8 * flock;
        avx /= n;
        avy /= n;
        const av = Math.hypot(avx, avy) || 0.001;
        ax += (avx / av) * 0.95 * flock;
        ay += (avy / av) * 0.95 * flock;
      }
    }

    if (this.kind === 'solo') {
      // Solo fish patrol a beat of their own. The pull is soft and only grows
      // with distance, so a fish still hunts, feeds and crosses the tank, but it
      // comes back to its own patch instead of drifting to one spot for good.
      const pb = this.patch;
      pb.t += dt;
      const bx = pb.x + Math.cos(pb.t * 0.055 + pb.seed) * pb.rx;
      const by = pb.y + Math.sin(pb.t * 0.04 + pb.seed * 1.7) * pb.ry;
      const dx = bx - this.x;
      const dy = by - this.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const pull = Math.min(1, d / 220) * 0.45 * calm;
      ax += (dx / d) * pull;
      ay += (dy / d) * pull;
    }

    for (const o of fish) {
      if (o === this) continue;
      const dx = this.x - o.x;
      const dy = this.y - o.y;
      const d = Math.hypot(dx, dy);
      const sameKind = this.kind === o.kind;
      const min = (this.length + o.length) * (sameKind ? 0.62 : 0.42);
      if (d < min && d > 0.001) {
        const f = (1 - d / min) * (sameKind ? 8.5 : 6);
        ax += (dx / d) * f;
        ay += (dy / d) * f;
      }
    }

    const padX = 42 + this.length * 0.3;
    const padTop = 26 + this.length * 0.25;
    const padBottom = Math.max(padTop + 40, sandTop - this.length * 0.3);
    if (this.x < padX) ax += ((padX - this.x) / padX) * 4;
    if (this.x > w - padX) ax -= ((this.x - (w - padX)) / padX) * 4;
    if (this.y < padTop) ay += ((padTop - this.y) / padTop) * 4;
    if (this.y > padBottom) ay -= Math.min(4, (this.y - padBottom) / 24) * 4;

    // A soft pull toward the species' own depth band. It is weaker than every
    // other force here, so feeding, fleeing and shoaling still win, but a fish
    // no longer spreads over the whole column.
    const bandTop = padTop;
    const bandBottom = padBottom;
    const bandY = bandTop + (bandBottom - bandTop) * this.depth;
    ay += ((bandY - this.y) / Math.max(80, bandBottom - bandTop)) * 0.9 * calm;

    const mag = Math.hypot(ax, ay) || 0.001;
    let speed = sp.cruise * this.pace * (1 + this.panic * 1.35);
    // Hungry fish go for food harder; a fed tank nibbles at it.
    if (food) speed *= (foodD < 90 ? 0.75 : 1.15) * (0.88 + (world.hunger || 0) * 0.5) * (0.78 + this.food * 0.32);
    const tx = (ax / mag) * speed;
    const ty = (ay / mag) * speed;
    const k = 1 - Math.exp(-sp.agility * this.steer * dt * (1 + this.panic * 0.9));
    this.vx += (tx - this.vx) * k;
    this.vy += (ty - this.vy) * k;

    let vmag = Math.hypot(this.vx, this.vy);
    const cap = sp.cruise * this.pace * (1 + this.panic * 1.9);
    if (vmag > cap) {
      this.vx *= cap / vmag;
      this.vy *= cap / vmag;
      vmag = cap;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Guarded so a very short viewport cannot invert the min/max pair.
    const minX = this.length * 0.3;
    const minY = this.length * 0.22;
    const maxX = Math.max(minX, w - this.length * 0.3);
    const maxY = Math.max(minY, sandTop - this.length * 0.18);
    this.x = Math.min(maxX, Math.max(minX, this.x));
    this.y = Math.min(maxY, Math.max(minY, this.y));

    if (vmag > 6) {
      const target = Math.atan2(this.vy, this.vx);
      let diff = target - this.angle;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      this.angle += diff * Math.min(1, dt * (5 + this.panic * 4));
    }

    this.phase += dt * (sp.tail + vmag * 0.06);
  }

  bodyPath(ctx, L, H, bend) {
    ctx.beginPath();
    ctx.moveTo(L * 0.5, 0);
    ctx.bezierCurveTo(L * 0.42, -H * 0.86, L * 0.16, -H * 1.2, -L * 0.22, -H * 0.82 + bend * 0.6);
    ctx.bezierCurveTo(-L * 0.34, -H * 0.55 + bend, -L * 0.34, H * 0.55 + bend, -L * 0.22, H * 0.82 + bend * 0.6);
    ctx.bezierCurveTo(L * 0.16, H * 1.2, L * 0.42, H * 0.86, L * 0.5, 0);
    ctx.closePath();
  }

  drawTail(ctx, L, H, clown) {
    ctx.beginPath();
    if (clown) {
      ctx.moveTo(0, -H * 0.3);
      ctx.bezierCurveTo(-L * 0.12, -H * 1.02, -L * 0.28, -H * 1.02, -L * 0.3, -H * 0.55);
      ctx.quadraticCurveTo(-L * 0.37, 0, -L * 0.3, H * 0.55);
      ctx.bezierCurveTo(-L * 0.28, H * 1.02, -L * 0.12, H * 1.02, 0, H * 0.3);
    } else {
      ctx.moveTo(0, -H * 0.3);
      ctx.quadraticCurveTo(-L * 0.13, -H * 0.62, -L * 0.24, -H * 0.86);
      ctx.quadraticCurveTo(-L * 0.1, 0, -L * 0.24, H * 0.86);
      ctx.quadraticCurveTo(-L * 0.13, H * 0.62, 0, H * 0.3);
    }
    ctx.closePath();

    if (clown) {
      const tg = ctx.createLinearGradient(0, -H, -L * 0.3, H);
      tg.addColorStop(0, '#ff9350');
      tg.addColorStop(1, '#ef5d0b');
      ctx.fillStyle = tg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 246, 236, 0.5)';
      ctx.lineWidth = L * 0.014;
      ctx.stroke();
    } else {
      const tg = ctx.createLinearGradient(0, -H, -L * 0.28, H);
      tg.addColorStop(0, 'rgba(96, 214, 232, 0.62)');
      tg.addColorStop(1, 'rgba(58, 172, 198, 0.6)');
      ctx.fillStyle = tg;
      ctx.fill();
    }
  }

  drawFins(ctx, L, H, bend, clown) {
    const sway = Math.sin(this.phase * 0.9) * 0.1;

    ctx.beginPath();
    ctx.moveTo(L * 0.22, -H * 0.9);
    ctx.bezierCurveTo(
      L * 0.1,
      -H * (clown ? 1.95 : 1.7) + bend - sway * H,
      -L * 0.08,
      -H * (clown ? 1.85 : 1.6) + bend + sway * H,
      -L * 0.24,
      -H * 0.72
    );
    ctx.closePath();
    if (clown) {
      ctx.fillStyle = '#f26a15';
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 246, 236, 0.35)';
      ctx.lineWidth = L * 0.012;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(124, 234, 248, 0.5)';
      ctx.fill();
    }

    ctx.beginPath();
    ctx.moveTo(L * 0.12, H * 0.72);
    ctx.quadraticCurveTo(-L * 0.06, H * (clown ? 1.42 : 1.3) + sway * H, -L * 0.22, H * 0.68);
    ctx.closePath();
    ctx.fillStyle = clown ? '#f26a15' : 'rgba(124, 234, 248, 0.42)';
    ctx.fill();
  }

  draw(ctx) {
    const L = this.length;
    const clown = this.kind === 'clown';
    const H = L * (clown ? 0.33 : 0.3);
    const bend = Math.sin(this.phase) * L * 0.045;
    const tailSwing = Math.sin(this.phase - 0.55) * 0.4;
    const zScale = 0.72 + this.z * 0.52;
    // Hysteresis keeps the body from flickering when a fish swims near-vertical.
    const facing = Math.cos(this.angle);
    if (Math.abs(facing) > 0.12) this.flip = facing < 0 ? -1 : 1;
    const flip = this.flip;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    ctx.scale(zScale, zScale * flip);
    ctx.globalAlpha = 0.88 + this.z * 0.12;

    ctx.save();
    ctx.translate(-L * 0.3, bend * 0.8);
    ctx.rotate(tailSwing);
    this.drawTail(ctx, L, H, clown);
    ctx.restore();

    this.drawFins(ctx, L, H, bend, clown);

    this.bodyPath(ctx, L, H, bend);
    const bg = ctx.createLinearGradient(0, -H * 1.25, 0, H * 1.25);
    if (clown) {
      bg.addColorStop(0, '#c93f08');
      bg.addColorStop(0.35, '#ff7418');
      bg.addColorStop(0.75, '#ff9a4d');
      bg.addColorStop(1, '#ffd2a1');
    } else {
      bg.addColorStop(0, '#063d52');
      bg.addColorStop(0.3, '#0d8aa6');
      bg.addColorStop(0.68, '#2cc0d4');
      bg.addColorStop(1, '#9fe4ec');
    }
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = clown ? 'rgba(44, 22, 12, 0.45)' : 'rgba(8, 62, 80, 0.45)';
    ctx.lineWidth = L * 0.014;
    ctx.stroke();

    ctx.save();
    this.bodyPath(ctx, L, H, bend);
    ctx.clip();

    if (clown) {
      const bands = [
        [0.235, 0.085],
        [-0.045, 0.115],
        [-0.265, 0.075],
      ];
      for (const [cxr, wr] of bands) {
        const cx = cxr * L;
        const bw = wr * L;
        ctx.beginPath();
        ctx.moveTo(cx - bw * 0.5, -H * 1.9);
        ctx.bezierCurveTo(cx + bw * 0.5, -H * 0.8, cx + bw * 0.5, H * 0.8, cx - bw * 0.5, H * 1.9);
        ctx.lineTo(cx + bw * 0.85, H * 1.9);
        ctx.bezierCurveTo(cx + bw * 1.85, H * 0.8, cx + bw * 1.85, -H * 0.8, cx + bw * 0.85, -H * 1.9);
        ctx.closePath();
        ctx.fillStyle = '#fdf8f0';
        ctx.fill();
        ctx.strokeStyle = 'rgba(28, 18, 14, 0.85)';
        ctx.lineWidth = L * 0.019;
        ctx.stroke();
      }
    } else {
      const sheen = ctx.createRadialGradient(L * 0.14, -H * 0.55, 0, L * 0.14, -H * 0.55, L * 0.6);
      sheen.addColorStop(0, 'rgba(240, 255, 255, 0.18)');
      sheen.addColorStop(1, 'rgba(240, 255, 255, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(-L * 0.6, -H * 1.8, L * 1.3, H * 3.6);

      ctx.beginPath();
      ctx.moveTo(L * 0.38, -H * 0.12);
      ctx.bezierCurveTo(L * 0.2, -H * 0.3, -L * 0.06, -H * 0.26, -L * 0.26, -H * 0.06);
      ctx.strokeStyle = 'rgba(236, 255, 255, 0.18)';
      ctx.lineWidth = L * 0.05;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    ctx.restore();

    ctx.save();
    ctx.translate(L * 0.08, H * 0.26);
    ctx.rotate(0.5 + Math.sin(this.phase * 1.15) * 0.4);
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.15, L * 0.055, 0, 0, TAU);
    ctx.fillStyle = clown ? 'rgba(255, 214, 175, 0.45)' : 'rgba(206, 252, 255, 0.35)';
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(L * 0.2, -H * 0.5);
    ctx.quadraticCurveTo(L * 0.16, 0, L * 0.2, H * 0.42);
    ctx.strokeStyle = clown ? 'rgba(90, 40, 18, 0.3)' : 'rgba(6, 52, 68, 0.35)';
    ctx.lineWidth = L * 0.012;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(L * 0.5, H * 0.02);
    ctx.lineTo(L * 0.42, H * 0.14);
    ctx.strokeStyle = 'rgba(40, 20, 12, 0.45)';
    ctx.lineWidth = L * 0.016;
    ctx.lineCap = 'round';
    ctx.stroke();

    const ex = L * 0.3;
    const ey = -H * 0.3;
    ctx.beginPath();
    ctx.arc(ex, ey, L * 0.05, 0, TAU);
    ctx.fillStyle = '#101c24';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex - L * 0.013, ey - L * 0.015, L * 0.017, 0, TAU);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fill();

    if (this.z < 0.98) {
      this.bodyPath(ctx, L, H, bend);
      ctx.fillStyle = `rgba(7, 42, 56, ${(1 - this.z) * 0.24})`;
      ctx.fill();
    }

    ctx.restore();
  }
}
