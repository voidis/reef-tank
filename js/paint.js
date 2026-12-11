// One frame of the tank, painted into any 2-D context.
//
// The live loop and the 8K still export both call this, so a saved picture can
// never drift from what the window shows: the export only changes the surface
// it is painted on, never the order or the content of the drawing.
import { drawDecor } from "./decor.js";
import { drawMicrofauna } from "./microfauna.js";

const TAU = Math.PI * 2;
const SCARE_RADIUS = 158;

function drawPellets(ctx, pellets) {
  for (const p of pellets) {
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

function drawCrumbs(ctx, crumbs) {
  for (const c of crumbs) {
    const a = 1 - c.life / c.max;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 1.6 * a + 0.4, 0, TAU);
    ctx.fillStyle = `rgba(250, 210, 160, ${0.7 * a})`;
    ctx.fill();
  }
}

function drawRings(ctx, rings) {
  for (const r of rings) {
    const k = r.age / 0.55;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 8 + k * 92, 0, TAU);
    ctx.strokeStyle = `rgba(255, 214, 168, ${0.4 * (1 - k)})`;
    ctx.lineWidth = 2.4 * (1 - k) + 0.4;
    ctx.stroke();
  }
}

function drawScare(ctx, scare) {
  for (const s of scare) {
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

// The environment presets are colour grades applied over the finished frame,
// so sand, rock, fish and light all pick up the same water colour.
function grade(ctx, env, w, h) {
  if (!env) return;
  for (const layer of [env.water, env.haze]) {
    if (!layer || layer.strength <= 0) continue;
    ctx.save();
    ctx.globalCompositeOperation = layer.blend;
    ctx.globalAlpha = layer.strength;
    ctx.fillStyle = layer.color;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

// `view` is a plain snapshot of the tank: the scene, its residents, the
// settings that change the look, and the transient bits (food, ripples).
export function paintTank(ctx, view) {
  const { reef, fish, prey = [], critters, decor, effects, care, pellets, crumbs, rings, scare, t, w, h, env, microfauna = [] } = view;

  // Water clarity is not a HUD number: overfeeding puts visible flocs in the
  // column and turns the far water slightly opaque.
  if (reef.realism) {
    reef.realism.setCare(care);
    reef.realism.setEffects(effects);
  }
  reef.drawBackground(ctx, t);
  drawDecor(ctx, decor, reef, t);
  // Small sand life belongs to the scenery: it sits on the floor, behind the
  // fish, and never takes part in the stock.
  drawMicrofauna(ctx, microfauna, reef, t);

  if (effects.shadows) {
    for (const f of fish) f.drawShadow(ctx, reef.sandTop);
    for (const p of prey) p.drawShadow(ctx, reef.sandTop);
  }

  drawPellets(ctx, pellets);

  // Every fish draws its thin fin edges and its distance as the water it is
  // actually swimming in, so the tank lends them its colour instead of each
  // species carrying a fixed blue.
  const edge = reef.waterEdge || "rgba(20, 104, 126, 0.45)";
  const haze = reef.hazeRGB || "18, 94, 116";
  for (const f of fish) {
    f.waterEdge = edge;
    f.haze = haze;
  }
  for (const p of prey) {
    p.waterEdge = edge;
    p.haze = haze;
  }

  // Baitfish go down first, under the larger residents. A predator that crosses
  // one is then in front of it, which is how the eye reads a chase.
  for (const p of prey) p.draw(ctx);
  for (const f of fish) f.draw(ctx);

  for (const c of critters) c.draw(ctx);

  // The caustic light falling through the column, over the residents and the
  // scenery alike. Drawing it after the fish is what ties them to the water:
  // the same moving light that crosses the sand crosses their backs.
  // Optional: a scene that has no water-light pass of its own is simply a scene
  // without one, and the composer should not care which it was handed.
  if (reef.drawWaterLight) reef.drawWaterLight(ctx, t);
  // The same caustic net that crosses the sand also crosses the fish, and a
  // working fish leaves a few gill bubbles. Both are cheap and both are what
  // makes the residents look like they are inside the water, not pasted on it.
  if (reef.realism) reef.realism.drawAfterFish(ctx, t, reef, fish);

  drawCrumbs(ctx, crumbs);
  drawScare(ctx, scare);
  drawRings(ctx, rings);

  reef.drawFront(ctx, t);
  if (reef.realism) reef.realism.drawFront(ctx, t, reef);
  grade(ctx, env, w, h);
  // Lens finish goes after the water grade so bloom and grain sit on the final
  // image, the way a camera would record it.
  if (reef.realism) reef.realism.drawPost(ctx, t, reef);
}
