// Per-species character for the marine fish, read by js/personality.js and
// handed to the synced core. Numbers are on the scales documented there:
//   pace 0.55–1.6 · steer 0.7–1.7 · verve 0.3–1.8
//   depth 0.05–0.95 (0 surface, 1 sand) · bold 0.05–0.95 · food 0.6–1.6
// A lionfish hangs almost still over the rock; a tang works the rock as it
// cruises; a goby sits on the sand; an anthias stays in the water column.
export const SALT_TRAITS = {
  // ---- anemonefish ----------------------------------------------------------
  clown: { pace: 0.92, steer: 1.25, verve: 0.7, depth: 0.62, bold: 0.72, food: 1.25 },
  blackclown: { pace: 0.88, steer: 1.2, verve: 0.66, depth: 0.64, bold: 0.68, food: 1.2 },
  percula: { pace: 0.96, steer: 1.3, verve: 0.74, depth: 0.6, bold: 0.74, food: 1.22 },
  maroon: { pace: 0.9, steer: 1.35, verve: 0.62, depth: 0.66, bold: 0.86, food: 1.3 },
  tomato: { pace: 1.0, steer: 1.22, verve: 0.7, depth: 0.63, bold: 0.78, food: 1.24 },

  // ---- shoaling open-water fish --------------------------------------------
  chromis: { pace: 1.18, steer: 1.25, verve: 0.85, depth: 0.34, bold: 0.3, food: 1.1 },
  bluereefchromis: { pace: 1.14, steer: 1.2, verve: 0.9, depth: 0.32, bold: 0.26, food: 1.05 },
  anthias: { pace: 1.22, steer: 1.3, verve: 0.95, depth: 0.3, bold: 0.28, food: 1.15 },
  bartletts: { pace: 1.3, steer: 1.28, verve: 1.0, depth: 0.27, bold: 0.24, food: 1.2 },
  dispar: { pace: 1.26, steer: 1.32, verve: 0.92, depth: 0.33, bold: 0.22, food: 1.1 },
  purplequeen: { pace: 1.2, steer: 1.24, verve: 1.05, depth: 0.28, bold: 0.18, food: 1.05 },
  chalkbass: { pace: 1.08, steer: 1.15, verve: 0.8, depth: 0.56, bold: 0.34, food: 1.15 },

  // ---- damselfish -----------------------------------------------------------
  damsel: { pace: 1.12, steer: 1.4, verve: 0.9, depth: 0.48, bold: 0.62, food: 1.1 },
  yellowtail: { pace: 1.06, steer: 1.35, verve: 0.82, depth: 0.5, bold: 0.66, food: 1.08 },
  bluedevil: { pace: 1.1, steer: 1.45, verve: 0.86, depth: 0.54, bold: 0.82, food: 1.12 },
  threestripe: { pace: 0.98, steer: 1.25, verve: 0.72, depth: 0.58, bold: 0.6, food: 1.0 },
  talbot: { pace: 1.02, steer: 1.3, verve: 0.78, depth: 0.52, bold: 0.64, food: 1.05 },
  starcki: { pace: 0.94, steer: 1.2, verve: 0.68, depth: 0.56, bold: 0.5, food: 1.0 },

  // ---- grazing surgeons (tangs) --------------------------------------------
  tang: { pace: 1.0, steer: 1.05, verve: 0.65, depth: 0.52, bold: 0.56, food: 1.35 },
  bluetang: { pace: 1.12, steer: 1.1, verve: 0.72, depth: 0.46, bold: 0.5, food: 1.25 },
  powderblue: { pace: 1.16, steer: 1.12, verve: 0.78, depth: 0.38, bold: 0.42, food: 1.2 },
  kole: { pace: 0.96, steer: 1.0, verve: 0.6, depth: 0.54, bold: 0.44, food: 1.4 },
  tomini: { pace: 0.92, steer: 0.98, verve: 0.58, depth: 0.58, bold: 0.38, food: 1.38 },
  purpletang: { pace: 1.04, steer: 1.06, verve: 0.68, depth: 0.5, bold: 0.72, food: 1.3 },
  sailfintang: { pace: 0.86, steer: 0.9, verve: 0.5, depth: 0.48, bold: 0.55, food: 1.32 },
  naso: { pace: 1.08, steer: 0.92, verve: 0.7, depth: 0.4, bold: 0.6, food: 1.25 },
  achilles: { pace: 1.28, steer: 1.2, verve: 0.9, depth: 0.34, bold: 0.4, food: 1.15 },
  convicttang: { pace: 1.02, steer: 1.08, verve: 0.62, depth: 0.5, bold: 0.48, food: 1.36 },

  // ---- cardinalfish ---------------------------------------------------------
  cardinal: { pace: 0.78, steer: 1.0, verve: 0.55, depth: 0.56, bold: 0.46, food: 1.15 },
  pajama: { pace: 0.72, steer: 0.95, verve: 0.48, depth: 0.64, bold: 0.34, food: 1.05 },
  flamecardinal: { pace: 0.7, steer: 0.92, verve: 0.46, depth: 0.72, bold: 0.3, food: 1.0 },
  orangelined: { pace: 0.68, steer: 0.94, verve: 0.44, depth: 0.7, bold: 0.28, food: 1.0 },

  // ---- basslets, dottybacks and gobies -------------------------------------
  gramma: { pace: 0.84, steer: 1.15, verve: 0.56, depth: 0.7, bold: 0.5, food: 1.1 },
  swissguard: { pace: 0.76, steer: 1.05, verve: 0.44, depth: 0.76, bold: 0.36, food: 1.02 },
  orchid: { pace: 0.82, steer: 1.12, verve: 0.5, depth: 0.74, bold: 0.42, food: 1.05 },
  neon: { pace: 0.95, steer: 1.35, verve: 0.62, depth: 0.66, bold: 0.7, food: 1.1 },
  springeri: { pace: 0.88, steer: 1.2, verve: 0.54, depth: 0.72, bold: 0.48, food: 1.06 },
  goby: { pace: 0.6, steer: 0.9, verve: 0.36, depth: 0.9, bold: 0.44, food: 0.95 },
  firefish: { pace: 0.86, steer: 1.3, verve: 0.5, depth: 0.7, bold: 0.16, food: 0.85 },
  mandarin: { pace: 0.66, steer: 1.1, verve: 0.5, depth: 0.82, bold: 0.4, food: 0.8 },

  // ---- angelfish ------------------------------------------------------------
  angelfish: { pace: 0.86, steer: 1.05, verve: 0.56, depth: 0.58, bold: 0.5, food: 1.1 },
  coralbeauty: { pace: 0.84, steer: 1.02, verve: 0.54, depth: 0.64, bold: 0.4, food: 1.08 },
  bicolorangel: { pace: 0.9, steer: 1.1, verve: 0.6, depth: 0.5, bold: 0.44, food: 1.05 },
  flameback: { pace: 0.88, steer: 1.08, verve: 0.58, depth: 0.6, bold: 0.38, food: 1.02 },
  cherub: { pace: 0.96, steer: 1.22, verve: 0.66, depth: 0.55, bold: 0.36, food: 1.0 },
  lemonpeel: { pace: 0.86, steer: 1.06, verve: 0.6, depth: 0.6, bold: 0.42, food: 1.12 },
  emperor: { pace: 0.78, steer: 0.88, verve: 0.48, depth: 0.4, bold: 0.82, food: 1.2 },
  queen: { pace: 0.76, steer: 0.86, verve: 0.46, depth: 0.42, bold: 0.78, food: 1.15 },
  regalangel: { pace: 0.74, steer: 0.96, verve: 0.44, depth: 0.46, bold: 0.22, food: 1.05 },

  // ---- butterflyfish --------------------------------------------------------
  butterfly: { pace: 0.84, steer: 1.15, verve: 0.52, depth: 0.6, bold: 0.4, food: 1.14 },
  raccoon: { pace: 0.82, steer: 1.1, verve: 0.5, depth: 0.52, bold: 0.36, food: 1.1 },
  longnose: { pace: 0.7, steer: 1.0, verve: 0.44, depth: 0.62, bold: 0.28, food: 0.9 },
  pearlscale: { pace: 0.8, steer: 1.12, verve: 0.48, depth: 0.56, bold: 0.34, food: 1.02 },
  threadfin: { pace: 0.88, steer: 1.14, verve: 0.54, depth: 0.46, bold: 0.38, food: 1.06 },
  heniochus: { pace: 0.82, steer: 1.0, verve: 0.5, depth: 0.46, bold: 0.42, food: 1.08 },

  // ---- wrasses --------------------------------------------------------------
  wrasse: { pace: 1.2, steer: 1.45, verve: 1.2, depth: 0.56, bold: 0.5, food: 1.1 },
  cleanerwrasse: { pace: 1.24, steer: 1.5, verve: 1.15, depth: 0.6, bold: 0.68, food: 1.05 },
  coris: { pace: 1.16, steer: 1.42, verve: 1.3, depth: 0.66, bold: 0.44, food: 1.2 },
  melanurus: { pace: 1.14, steer: 1.4, verve: 1.24, depth: 0.62, bold: 0.4, food: 1.18 },
  lubbocks: { pace: 1.18, steer: 1.44, verve: 1.34, depth: 0.54, bold: 0.36, food: 1.06 },
  mccosker: { pace: 1.22, steer: 1.5, verve: 1.5, depth: 0.52, bold: 0.32, food: 1.0 },
  leopardwrasse: { pace: 0.94, steer: 1.2, verve: 0.8, depth: 0.74, bold: 0.34, food: 1.02 },
  harlequintusk: { pace: 0.9, steer: 1.18, verve: 0.74, depth: 0.64, bold: 0.76, food: 1.15 },

  // ---- predators and odd shapes --------------------------------------------
  lionfish: { pace: 0.58, steer: 0.76, verve: 0.3, depth: 0.6, bold: 0.85, food: 0.6 },
  fuzzylion: { pace: 0.62, steer: 0.82, verve: 0.34, depth: 0.64, bold: 0.72, food: 0.68 },
  moorish: { pace: 0.72, steer: 0.9, verve: 0.46, depth: 0.48, bold: 0.34, food: 1.0 },
  cowfish: { pace: 0.66, steer: 0.86, verve: 0.4, depth: 0.58, bold: 0.52, food: 1.1 },
  valentini: { pace: 0.8, steer: 1.0, verve: 0.52, depth: 0.54, bold: 0.6, food: 1.2 },
  foxface: { pace: 0.9, steer: 1.02, verve: 0.56, depth: 0.5, bold: 0.26, food: 1.25 },
  bluethroat: { pace: 0.96, steer: 1.08, verve: 0.64, depth: 0.56, bold: 0.8, food: 1.3 },
  snowflake: { pace: 0.68, steer: 0.84, verve: 0.46, depth: 0.88, bold: 0.84, food: 0.7 },
};
