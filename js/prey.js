// Small baitfish that predators can actually catch. They are kept out of the
// stock list and the care count; they school, flee a predator and respawn.
import { RealFish } from "./fish-render.js";

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export const PREY = {
  salt: { key: "chromis", target: 7, scale: 0.58, respawn: 60 },
  fresh: { key: "shiner", target: 7, scale: 0.55, respawn: 60 },
};

export const preyFor = (eco) => PREY[eco] || PREY.salt;

export class PreyFish extends RealFish {
  constructor(key, x, y, z = 0.7, scale = 1, cfg = { speed: 1 }) {
    super(key, x, y, z, scale, cfg);
    this.isPrey = true;
    this.detail = 1;
    // Prey stay in the water column. They have no depth pass to the glass and
    // no vertical run, so the whole school stays readable as a school.
    this.zTarget = z;
    this.zTimer = 1e9;
    this.climbIn = 1e9;
    this.endOn = 0;
    this.endView = null;
    this.endYaw = 0;
    this.feedPulse = 0;
  }

  // A little slower than the same species in the stock tank: baitfish are
  // small, not sprinting all the time. The burst still comes from the same
  // agility and cruise values, so the tuning slider keeps working.
  setSpeed(factor = 1) {
    super.setSpeed(factor * 0.78);
  }

  update(dt, world) {
    const sp = this.sp;
    const w = world.w;
    const sandTop = world.sandTop;

    this.panic = Math.max(0, this.panic - dt * 0.8);
    this.wander += (Math.random() - 0.5) * dt * 5;

    let ax = Math.cos(this.wander) * 0.55;
    let ay = Math.sin(this.wander) * 0.38;
    let danger = 0;

    // Only close predators trigger the burst. A baitfish does not spend the
    // whole day running from a fish on the other side of the tank.
    for (const p of world.predators || []) {
      const dx = this.x - p.x;
      const dy = this.y - p.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const R = 54 + p.length * 0.42 + this.length * 0.5;
      if (d < R) {
        const f = 1 - d / R;
        ax += (dx / d) * f * 20;
        ay += (dy / d) * f * 20;
        danger = Math.max(danger, f);
      }
    }

    if (danger < 0.18) {
      const sc = world.school;
      if (sc) {
        const dx = sc.x - this.x;
        const dy = sc.y - this.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const pull = Math.min(1, d / 300) * 0.75;
        ax += (dx / d) * pull;
        ay += (dy / d) * pull;
      }
    }

    for (const o of world.prey || []) {
      if (o === this || o.eaten) continue;
      const dx = this.x - o.x;
      const dy = this.y - o.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const min = (this.length + o.length) * 0.62;
      if (d < min) {
        const f = (1 - d / min) * 8;
        ax += (dx / d) * f;
        ay += (dy / d) * f;
      }
    }

    const padX = 36 + this.length * 0.3;
    const padTop = 26 + this.length * 0.25;
    const padBottom = Math.max(padTop + 30, sandTop - this.length * 0.35);
    if (this.x < padX) ax += ((padX - this.x) / padX) * 4;
    if (this.x > w - padX) ax -= ((this.x - (w - padX)) / padX) * 4;
    if (this.y < padTop) ay += ((padTop - this.y) / padTop) * 4;
    if (this.y > padBottom) ay -= Math.min(4, (this.y - padBottom) / 20) * 4;

    const mag = Math.hypot(ax, ay) || 0.001;
    const speed = sp.cruise * (1 + danger * 2.1);
    const tx = (ax / mag) * speed;
    const ty = (ay / mag) * speed;
    const k = 1 - Math.exp(-sp.agility * dt * (1 + danger * 1.2));
    this.vx += (tx - this.vx) * k;
    this.vy += (ty - this.vy) * k;

    let vmag = Math.hypot(this.vx, this.vy);
    const cap = sp.cruise * 2.2;
    if (vmag > cap) {
      this.vx *= cap / vmag;
      this.vy *= cap / vmag;
      vmag = cap;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.x = clamp(this.x, this.length * 0.3, Math.max(this.length * 0.3, w - this.length * 0.3));
    this.y = clamp(
      this.y,
      this.length * 0.22,
      Math.max(this.length * 0.22, sandTop - this.length * 0.18)
    );

    if (vmag > 4) {
      const target = Math.atan2(this.vy, this.vx);
      let diff = target - this.angle;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      this.angle += diff * Math.min(1, dt * (6 + danger * 6));
    }

    this.swim = clamp(vmag / Math.max(1, sp.cruise), 0, 1.8);
    this.phase += dt * (sp.tail + vmag * 0.06);
    this.feedPulse = 0;
    this.endOn = 0;
    this.endView = null;
    this.endYaw = 0;
    this.tickAnim(dt);
  }
}
