// A genuine high-resolution still of the tank.
//
// This is not a screenshot scaled up: the scene is laid out exactly as it is on
// screen (same fish, same positions, same time), then painted into a much
// larger canvas. The cached scenery is rebuilt at the export resolution and
// every fish is asked for denser scale work, so a 7680-px file carries real
// 8K detail rather than a 1280-px picture with big pixels.
//
// The scene contract is `beginStill(scale)` / `endStill(saved)`, which swaps the
// backdrop and puts it back — including the light-shaft toggle. SceneReef owns
// that pairing so a caller cannot restore half of it.
import { paintTank } from "./paint.js";

// The long edge of a "8K" still. 16:9 from a 1280×800 window lands on
// 7680×4800; a very wide window lands on 7680×<less>, still 8K across.
const STILL_LONG_EDGE = 7680;

// A cap on the total pixels, so an unusually shaped window cannot ask for a
// canvas that the GPU or the process cannot hold.
const MAX_PIXELS = 44e6;
// A narrow window needs a big scale to reach 7680 px on the long edge (a 320×460
// one needs 16.7×), so the cap is only a guard against a nonsensical scale; the
// pixel cap above is what keeps the canvas inside memory.
const MAX_SCALE = 32;

function stillScale(w, h) {
  let scale = Math.min(MAX_SCALE, Math.max(1, STILL_LONG_EDGE / Math.max(w, h)));
  if (w * h * scale * scale > MAX_PIXELS) scale = Math.sqrt(MAX_PIXELS / (w * h));
  return Math.max(1, scale);
}

// Paints the still and hands back the canvas. Synchronous, so the live frame
// loop cannot interleave with the temporary high-resolution scenery.
export function renderStill(view) {
  const w = Math.max(1, Math.round(view.w));
  const h = Math.max(1, Math.round(view.h));
  const scale = stillScale(w, h);

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  const reef = view.reef;
  // More pixels than a 2× display gets, so the vector textures can afford
  // another octave of detail without changing how the tank looks.
  const detail = Math.min(3, Math.max(1, scale));

  // The scene owns the swap both ways: scenery at export resolution, then back
  // to the window's own — including the light-shaft toggle, which a scenery
  // rebuild would otherwise switch on.
  const live = reef.beginStill(scale);
  const residents = [...view.fish, ...(view.prey || [])];
  for (const f of residents) f.detail = detail;
  try {
    paintTank(ctx, view);
  } finally {
    for (const f of residents) f.detail = 1;
    reef.endStill(live);
  }

  return { canvas, width: canvas.width, height: canvas.height, scale };
}

// PNG bytes for the painted still, through the browser encoder.
export async function stillBytes(still) {
  const { canvas } = still;
  if (!canvas.toBlob) throw new Error("this canvas cannot encode a PNG");
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("the canvas produced no image"))), "image/png");
  });
  return new Uint8Array(await blob.arrayBuffer());
}
