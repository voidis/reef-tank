// Compact species records, expanded into the `look` shape js/fish.js draws.
//
// The first two catalogues hand-wrote every colour (body stops, fin, tail,
// outline, eye) for each fish. At this size that is a page of numbers per
// species and a chance of a typo in each, so the newer species are recorded as
// a handful of palette entries and the shared parts — outline, fin edge, tail
// and eye colours — are derived from them here. The result is the same object
// js/fish.js always got; the renderer needs no knowledge of this file.

const STOPS = [0, 0.26, 0.56, 0.84, 1];

// "#rrggbb" -> "rgba(r, g, b, a)", so the derived colours keep the species'
// own hue instead of every fish sharing one hand-picked black.
function fade(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function packSpecies(records) {
  const out = {};

  for (const r of records) {
    // back -> belly, five stops: the top of the body is always the darkest and
    // the belly the palest, which is what makes a flat shape read as a fish.
    const [back, flank, mid, belly, tip] = r.body;

    out[r.key] = {
      label: r.label,
      behavior: r.behavior,
      length: r.length,
      cruise: r.cruise,
      agility: r.agility,
      tailRate: r.tailRate,
      max: r.max,
      // A pack may carry its own personality and silhouette, and may add any
      // look field the renderer already knows about.
      ...(r.traits ? { traits: r.traits } : {}),
      ...(r.shape ? { shape: r.shape } : {}),
      look: {
        aspect: r.aspect,
        bodyAxis: r.bodyAxis || "y",
        body: r.body.map((color, i) => [STOPS[i], color]),
        outline: fade(back, 0.46),
        tail: r.tail || "fan",
        tailColors: [fade(belly, 0.92), fade(r.tailTint || flank, 0.9)],
        fin: [fade(belly, 0.88), fade(mid, 0.7)],
        finEdge: fade(back, 0.45),
        finLift: r.finLift || 1.05,
        pattern: r.pattern || "sheen",
        eye: fade(tip, 0.92),
        scale: r.scale === undefined ? 1.1 : r.scale,
        ...(r.bars ? { bars: r.bars, barColor: r.barColor || fade(back, 0.62) } : {}),
        ...(r.bands ? { bands: r.bands } : {}),
        ...(r.speckle ? { speckle: r.speckle } : {}),
        ...(r.spiny ? { spiny: true } : {}),
        ...(r.snout ? { snout: r.snout } : {}),
        ...(r.beak ? { beak: true } : {}),
        ...(r.rearFins ? { rearFins: true } : {}),
        ...(r.spots ? { spots: r.spots } : {}),
        ...(r.scaleLine ? { scaleLine: r.scaleLine } : {}),
        ...(r.boxy ? { boxy: true } : {}),
        ...(r.finless ? { finless: true } : {}),
        ...(r.horns ? { horns: true } : {}),
        ...(r.banner ? { banner: true } : {}),
        ...(r.tailPatch ? { tailPatch: r.tailPatch } : {}),
        ...(r.barbels ? { barbels: r.barbels } : {}),
        ...(r.adipose ? { adipose: true } : {}),
        ...(r.longDorsal ? { longDorsal: true } : {}),
        ...(r.longAnal ? { longAnal: true } : {}),
        ...(r.rayFin ? { rayFin: true } : {}),
        ...(r.eyeSpot ? { eyeSpot: true } : {}),
        ...(r.faceMask ? { faceMask: r.faceMask } : {}),
        ...(r.eyestripe ? { eyestripe: true } : {}),
        ...(r.caudalSpine ? { caudalSpine: r.caudalSpine } : {}),
        ...(r.look || {}),
      },
    };
  }

  return out;
}
