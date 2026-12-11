// The large catalogue: 1,234 more species, split evenly between the reef and
// the freshwater tank. Writing every one out by hand would be a small book, so
// the records are built from name parts and a deterministic palette instead.
// Each record has the same compact shape as the other packs, and every key and
// label is unique, so js/species-pack.js can expand them like the rest.
//
// Salt: 617 records, m1-m617. Fresh: 617 records, m618-m1234.
//
// The odd silhouettes belong to genera that really have that shape. A seahorse
// is always a Hippocampus, a garden eel is always a Gorgasia, and a boxfish is
// always an Ostracion, so the name on the panel and the fish in the tank agree.

import { packSpecies } from "../species-pack.js";

const EPITHETS = [
  "azureus",
  "aureus",
  "rubellus",
  "vittatus",
  "lineatus",
  "punctatus",
  "fasciatus",
  "flavus",
  "caeruleus",
  "roseus",
  "niger",
  "argenteus",
  "violaceus",
  "citrinus",
  "reticulatus",
  "ocellatus",
  "striatus",
  "guttatus",
  "speciosus",
  "elegans",
];

// Twenty-seven ordinary reef genera and four odd-form genera. Twenty epithets
// each: 620 name pairs, of which 617 are used. No pair is repeated.
const SALT_GENERA = [
  "Cirrhilabrus",
  "Paracheilinus",
  "Pseudanthias",
  "Halichoeres",
  "Thalassoma",
  "Coris",
  "Bodianus",
  "Labroides",
  "Acanthurus",
  "Ctenochaetus",
  "Zebrasoma",
  "Naso",
  "Paracanthurus",
  "Chaetodon",
  "Prognathodes",
  "Forcipiger",
  "Heniochus",
  "Centropyge",
  "Genicanthus",
  "Pomacanthus",
  "Apolemichthys",
  "Amphiprion",
  "Chrysiptera",
  "Pomacentrus",
  "Stegastes",
  "Chromis",
  "Dascyllus",
];

// A form is the silhouette the renderer draws. Each genus below is a real
// example of that form.
const SALT_ODD = [
  { genus: "Hippocampus", form: "seahorse" },
  { genus: "Corythoichthys", form: "pipefish" },
  { genus: "Gorgasia", form: "eel" },
  { genus: "Ostracion", form: "boxfish" },
];

// The spring run has no seahorses. It does have pipefish and spiny eels, so
// those are the only odd forms in this water.
const FRESH_GENERA = [
  "Micropterus",
  "Lepomis",
  "Pomoxis",
  "Ambloplites",
  "Etheostoma",
  "Percina",
  "Notropis",
  "Cyprinella",
  "Pimephales",
  "Luxilus",
  "Semotilus",
  "Campostoma",
  "Nocomis",
  "Rhinichthys",
  "Moxostoma",
  "Hypentelium",
  "Ameiurus",
  "Ictalurus",
  "Noturus",
  "Pylodictis",
  "Fundulus",
  "Lucania",
  "Gambusia",
  "Heterandria",
  "Poecilia",
  "Xiphophorus",
  "Jordanella",
  "Elassoma",
  "Enneacanthus",
];

const FRESH_ODD = [
  { genus: "Microphis", form: "pipefish" },
  { genus: "Macrognathus", form: "eel" },
];

// HSL to #rrggbb. A palette is easier to keep coherent in HSL, and the renderer
// wants plain hex stops.
function hex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  const v = (n) => Math.round((n + m) * 255).toString(16).padStart(2, "0");
  return `#${v(r)}${v(g)}${v(b)}`;
}

// Five stops from back to belly. A palette is easier to keep coherent in HSL,
// and the renderer wants plain hex stops.
function stopsFromHue(hue, sat, stops, turn) {
  return stops.map((l, k) => hex(hue + (k - 2) * turn, sat + (k === 4 ? -8 : 0), l));
}

// Salt palettes are bright and saturated; fresh palettes are olive, bronze,
// silver and moss, which is what a spring run looks like. The hue walks with
// the golden angle, so neighbouring records never look like the same fish in
// another light.
function palette(i, fresh) {
  const hue = fresh ? (i * 79 + 38) % 220 : (i * 137.508 + 12) % 360;
  const sat = fresh ? 26 + (i % 5) * 7 : 58 + (i % 6) * 6;
  const stops = fresh ? [16, 32, 47, 64, 80] : [14, 30, 47, 66, 85];
  return stopsFromHue(hue, sat, stops, fresh ? 8 : 16);
}

// An odd form has a palette you would see on the real animal, not a random
// neon one. Seahorses are amber, ochre, rust or violet; pipefish are weed
// green; garden eels are pale sand; boxfish are yellow, blue or brown.
function formPalette(form, i) {
  if (form === "seahorse") {
    const hues = [28, 42, 12, 318];
    return stopsFromHue(hues[i % hues.length], 52 + (i % 4) * 5, [14, 30, 47, 66, 85], 10);
  }
  if (form === "pipefish") {
    const hues = [95, 72, 42];
    return stopsFromHue(hues[i % hues.length], 28 + (i % 4) * 5, [16, 30, 46, 62, 80], 7);
  }
  if (form === "eel") {
    const hues = [42, 200, 34];
    return stopsFromHue(hues[i % hues.length], 13 + (i % 3) * 4, [30, 45, 58, 72, 86], 6);
  }
  const hues = [48, 30, 205];
  return stopsFromHue(hues[i % hues.length], 58 + (i % 3) * 6, [14, 31, 50, 68, 86], 10);
}

const NORMAL_PATTERNS = ["sheen", "spots", "bands", "bars", "mottle", "lines", "none"];

// An ordinary fish: body depth, length, tail and cruising speed all vary, but
// nothing about the record asks for a special silhouette.
function normalRecord(i, fresh) {
  const genera = fresh ? FRESH_GENERA : SALT_GENERA;
  return {
    genus: genera[Math.floor(i / EPITHETS.length)],
    epithet: EPITHETS[i % EPITHETS.length],
    behavior: i % 3 === 0 ? "school" : "solo",
    length: 22 + ((i * 13) % 70),
    cruise: 22 + ((i * 11) % 46),
    agility: Math.round((2.2 + ((i * 3) % 27) / 10) * 10) / 10,
    tailRate: Math.round((5 + ((i * 5) % 70) / 10) * 10) / 10,
    max: 1 + (i % 4),
    aspect: Math.round((0.14 + ((i * 7) % 48) / 100) * 100) / 100,
    body: palette(i, fresh),
    tail: ["fan", "fork", "crescent"][i % 3],
    pattern: NORMAL_PATTERNS[i % NORMAL_PATTERNS.length],
    finLift: Math.round((1 + (i % 5) * 0.08) * 100) / 100,
    scale: i % 9 === 0 ? 0 : 1,
    spiny: i % 4 === 0,
  };
}

// A seahorse, pipefish, garden eel or boxfish. The form's own shape wins over
// the generic numbers, and the extra look fields match what the renderer draws.
function oddRecord(spec, i) {
  const base = {
    genus: spec.genus,
    epithet: EPITHETS[i % EPITHETS.length],
    behavior: "solo",
    length: 46,
    cruise: 20,
    agility: 2.2,
    tailRate: 6.5,
    max: 2,
    aspect: 0.55,
    body: formPalette(spec.form, i),
    tail: "none",
    pattern: "mottle",
    finLift: 1,
    scale: 1,
    finless: true,
  };

  if (spec.form === "seahorse") {
    return {
      ...base,
      length: 46 + (i % 10),
      bodyAxis: "x",
      shape: { form: "seahorse", eye: 1, eyeX: -0.11, eyeY: 0.31, mouthY: -0.34 },
      pattern: i % 3 === 0 ? "lines" : "mottle",
      scale: 0.8,
    };
  }

  if (spec.form === "pipefish") {
    return {
      ...base,
      length: 54 + (i % 16),
      aspect: 0.09,
      snout: 0.7,
      shape: { form: "pipefish", eye: 0.75 },
      pattern: i % 3 === 0 ? "bands" : "none",
      scale: 0,
    };
  }

  if (spec.form === "eel") {
    return {
      ...base,
      length: 58 + (i % 16),
      aspect: 0.095,
      snout: 0.05,
      shape: { form: "eel", eye: 0.75 },
      pattern: "none",
      scale: 0,
    };
  }

  return {
    ...base,
    length: 36 + (i % 14),
    aspect: 0.55,
    tail: "fan",
    shape: { form: "boxfish", eye: 0.82 },
    pattern: "spots",
  };
}

function buildPack(fresh) {
  const normalCount = 617 - (fresh ? FRESH_ODD : SALT_ODD).length * EPITHETS.length;
  const records = [];

  for (let i = 0; i < normalCount; i++) records.push(normalRecord(i, fresh));
  for (const spec of fresh ? FRESH_ODD : SALT_ODD) {
    for (let i = 0; i < EPITHETS.length; i++) records.push(oddRecord(spec, i));
  }

  return records.map((r, i) => ({
    ...r,
    key: `m${(fresh ? 617 : 0) + i + 1}`,
    label: `${r.genus} ${r.epithet}`,
  }));
}

// Expanded to the same `look` shape as every other pack, so species.js can
// merge the result directly and the panel and renderer cannot tell it apart.
export const PACK_MEGA_SALT = packSpecies(buildPack(false));
export const PACK_MEGA_FRESH = packSpecies(buildPack(true));
