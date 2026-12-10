// Each freshwater species swims the way its real counterpart does. Numbers are
// multipliers, not absolutes: pace 0.55–1.6 against the species' own cruise
// speed, steer 0.7–1.7, verve 0.3–1.8, depth 0.05–0.95 (0 surface, 1 sand),
// bold 0.05–0.95 (high is fearless), food 0.6–1.6. The core applies them.
export const FRESH_TRAITS = {
  // ---- black bass and their ambush kin ------------------------------------
  largemouth: { pace: 0.58, steer: 0.9, verve: 0.55, depth: 0.62, bold: 0.62, food: 1.45 },
  spottedbass: { pace: 0.92, steer: 1.15, verve: 0.7, depth: 0.5, bold: 0.6, food: 1.3 },
  shoalbass: { pace: 1.18, steer: 1.3, verve: 0.8, depth: 0.4, bold: 0.45, food: 1.2 },
  stripedbass: { pace: 1.42, steer: 1.25, verve: 0.9, depth: 0.42, bold: 0.4, food: 1.25 },
  whitebass: { pace: 1.36, steer: 1.35, verve: 0.85, depth: 0.38, bold: 0.38, food: 1.15 },
  peacockbass: { pace: 1.3, steer: 1.4, verve: 0.95, depth: 0.52, bold: 0.55, food: 1.25 },

  // ---- sunfish: hover, pick, patrol the weeds ------------------------------
  bluegill: { pace: 0.78, steer: 1.25, verve: 0.85, depth: 0.45, bold: 0.42, food: 1.1 },
  redear: { pace: 0.66, steer: 1.1, verve: 0.7, depth: 0.82, bold: 0.35, food: 0.95 },
  pumpkinseed: { pace: 0.72, steer: 1.3, verve: 0.9, depth: 0.5, bold: 0.38, food: 1.05 },
  greensunfish: { pace: 0.74, steer: 1.2, verve: 0.75, depth: 0.68, bold: 0.7, food: 1.2 },
  warmouth: { pace: 0.6, steer: 0.95, verve: 0.6, depth: 0.72, bold: 0.66, food: 1.18 },
  redbreast: { pace: 0.82, steer: 1.3, verve: 0.95, depth: 0.42, bold: 0.36, food: 1 },
  longear: { pace: 0.7, steer: 1.28, verve: 0.88, depth: 0.48, bold: 0.3, food: 0.92 },
  dollarsunfish: { pace: 0.64, steer: 1.18, verve: 0.8, depth: 0.3, bold: 0.28, food: 0.9 },
  bluespotted: { pace: 0.62, steer: 1.05, verve: 0.72, depth: 0.7, bold: 0.34, food: 0.88 },
  bandedsunfish: { pace: 0.68, steer: 1.22, verve: 1.05, depth: 0.58, bold: 0.24, food: 0.86 },

  // ---- minnows, shiners and top-water fish --------------------------------
  shiner: { pace: 1.32, steer: 1.5, verve: 1.25, depth: 0.32, bold: 0.2, food: 0.85 },
  spotted: { pace: 1.12, steer: 1.45, verve: 1.1, depth: 0.38, bold: 0.18, food: 0.8 },
  coastalshiner: { pace: 1.2, steer: 1.42, verve: 1.15, depth: 0.24, bold: 0.22, food: 0.82 },
  threadfinshad: { pace: 1.58, steer: 1.55, verve: 1.35, depth: 0.28, bold: 0.15, food: 0.78 },
  gizzardshad: { pace: 1.5, steer: 1.48, verve: 1.2, depth: 0.34, bold: 0.16, food: 0.8 },
  mosquitofish: { pace: 1.1, steer: 1.6, verve: 1.4, depth: 0.1, bold: 0.4, food: 1.05 },
  leastkillifish: { pace: 0.85, steer: 1.55, verve: 1.2, depth: 0.12, bold: 0.14, food: 0.7 },
  flagfish: { pace: 1.05, steer: 1.35, verve: 1.0, depth: 0.36, bold: 0.32, food: 0.95 },
  bluefin: { pace: 0.95, steer: 1.4, verve: 1.1, depth: 0.2, bold: 0.2, food: 0.75 },
  topminnow: { pace: 0.9, steer: 1.5, verve: 1.15, depth: 0.07, bold: 0.24, food: 0.9 },
  blackstripe: { pace: 0.88, steer: 1.45, verve: 1.05, depth: 0.08, bold: 0.19, food: 0.85 },
  rainwaterkillie: { pace: 0.75, steer: 1.35, verve: 0.95, depth: 0.14, bold: 0.12, food: 0.72 },
  stripedkillie: { pace: 0.93, steer: 1.42, verve: 1.0, depth: 0.16, bold: 0.18, food: 0.76 },

  // ---- livebearers ---------------------------------------------------------
  molly: { pace: 0.88, steer: 1.25, verve: 0.9, depth: 0.24, bold: 0.44, food: 1.05 },
  guppy: { pace: 0.97, steer: 1.5, verve: 1.2, depth: 0.18, bold: 0.33, food: 0.95 },
  platy: { pace: 0.8, steer: 1.32, verve: 0.86, depth: 0.35, bold: 0.4, food: 1 },
  swordtail: { pace: 1.06, steer: 1.38, verve: 1.0, depth: 0.3, bold: 0.46, food: 1.08 },

  // ---- gar, bowfin and other air-breathers --------------------------------
  gar: { pace: 0.55, steer: 0.72, verve: 0.5, depth: 0.16, bold: 0.55, food: 1.35 },
  longnosegar: { pace: 0.56, steer: 0.71, verve: 0.46, depth: 0.2, bold: 0.5, food: 1.3 },
  spottedgar: { pace: 0.57, steer: 0.75, verve: 0.55, depth: 0.26, bold: 0.48, food: 1.28 },
  alligatorgar: { pace: 0.55, steer: 0.7, verve: 0.4, depth: 0.22, bold: 0.58, food: 1.38 },
  bowfin: { pace: 0.63, steer: 0.8, verve: 0.6, depth: 0.7, bold: 0.68, food: 1.32 },
  snakehead: { pace: 0.7, steer: 0.85, verve: 0.55, depth: 0.14, bold: 0.72, food: 1.4 },
  walkingcat: { pace: 0.6, steer: 0.78, verve: 0.5, depth: 0.86, bold: 0.7, food: 1.2 },

  // ---- catfish: the floor is home -----------------------------------------
  channelcat: { pace: 0.72, steer: 0.85, verve: 0.62, depth: 0.86, bold: 0.52, food: 1.28 },
  bluecat: { pace: 0.8, steer: 0.9, verve: 0.66, depth: 0.88, bold: 0.5, food: 1.22 },
  flatheadcat: { pace: 0.57, steer: 0.72, verve: 0.42, depth: 0.9, bold: 0.58, food: 1.34 },
  whitecat: { pace: 0.76, steer: 0.88, verve: 0.7, depth: 0.84, bold: 0.46, food: 1.15 },
  brownbullhead: { pace: 0.68, steer: 0.82, verve: 0.6, depth: 0.89, bold: 0.62, food: 1.18 },
  yellowbullhead: { pace: 0.65, steer: 0.86, verve: 0.58, depth: 0.87, bold: 0.56, food: 1.12 },
  madtom: { pace: 0.58, steer: 1.1, verve: 0.5, depth: 0.91, bold: 0.1, food: 0.9 },
  pleco: { pace: 0.55, steer: 0.75, verve: 0.35, depth: 0.92, bold: 0.6, food: 0.95 },
  corydoras: { pace: 0.86, steer: 1.45, verve: 0.8, depth: 0.9, bold: 0.3, food: 1.05 },
  clownloach: { pace: 0.95, steer: 1.3, verve: 0.9, depth: 0.84, bold: 0.26, food: 1.02 },

  // ---- eels ---------------------------------------------------------------
  americaneel: { pace: 0.56, steer: 1.0, verve: 0.3, depth: 0.94, bold: 0.2, food: 1.25 },
  swampeel: { pace: 0.58, steer: 0.95, verve: 0.32, depth: 0.9, bold: 0.22, food: 1.1 },

  // ---- cichlids: bold, territorial, curious ------------------------------
  oscar: { pace: 0.68, steer: 1.15, verve: 0.7, depth: 0.5, bold: 0.85, food: 1.35 },
  mayan: { pace: 0.85, steer: 1.28, verve: 0.8, depth: 0.46, bold: 0.78, food: 1.2 },
  bluetilapia: { pace: 0.75, steer: 1.0, verve: 0.6, depth: 0.55, bold: 0.8, food: 1.1 },
  niletilapia: { pace: 0.78, steer: 1.05, verve: 0.65, depth: 0.52, bold: 0.82, food: 1.12 },
  jaguar: { pace: 0.7, steer: 1.2, verve: 0.75, depth: 0.6, bold: 0.88, food: 1.25 },
  convictcichlid: { pace: 0.9, steer: 1.35, verve: 0.85, depth: 0.66, bold: 0.75, food: 1.08 },
  firemouth: { pace: 0.66, steer: 1.18, verve: 0.7, depth: 0.74, bold: 0.72, food: 1.05 },
  jackdempsey: { pace: 0.72, steer: 1.12, verve: 0.72, depth: 0.58, bold: 0.9, food: 1.15 },
  reddevil: { pace: 0.82, steer: 1.22, verve: 0.9, depth: 0.5, bold: 0.92, food: 1.2 },
  midas: { pace: 0.74, steer: 1.08, verve: 0.68, depth: 0.48, bold: 0.86, food: 1.14 },
  jewelcichlid: { pace: 0.95, steer: 1.4, verve: 0.95, depth: 0.62, bold: 0.6, food: 1.0 },

  // ---- knifefish and oddballs --------------------------------------------
  clownknife: { pace: 0.58, steer: 0.95, verve: 0.42, depth: 0.4, bold: 0.25, food: 1.3 },

  // ---- carp and goldfish ---------------------------------------------------
  goldfish: { pace: 0.6, steer: 1.0, verve: 0.55, depth: 0.55, bold: 0.55, food: 1.3 },
  koi: { pace: 0.65, steer: 0.95, verve: 0.5, depth: 0.22, bold: 0.75, food: 1.4 },

  // ---- tetras, barbs and the planted-tank fish ---------------------------
  neontetra: { pace: 0.98, steer: 1.55, verve: 1.1, depth: 0.44, bold: 0.1, food: 0.8 },
  blackskirt: { pace: 0.9, steer: 1.42, verve: 1.0, depth: 0.52, bold: 0.24, food: 0.9 },
  tigerbarb: { pace: 1.15, steer: 1.5, verve: 1.2, depth: 0.4, bold: 0.35, food: 1.05 },
  freshwaterangel: { pace: 0.55, steer: 0.92, verve: 0.38, depth: 0.56, bold: 0.18, food: 0.88 },
};
