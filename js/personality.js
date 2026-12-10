// Each species swims the way its real counterpart does. The table itself lives
// in two files, one per water type, so the marine and freshwater work can be read
// apart; this module is only the lookup the renderer calls.
//
// Fields, all passed to the synced core (js/fish.js):
//   pace   0.55–1.6  cruise speed against the species' own speed
//   steer  0.7–1.7   how sharply it can change heading
//   verve  0.3–1.8   how much its heading wanders while it swims
//   depth  0.05–0.95 where it keeps station: 0 at the surface, 1 on the sand
//   bold   0.05–0.95 how close a scare gets before it bolts (high is fearless)
//   food   0.6–1.6   how hard it goes for a pellet
import { SALT_TRAITS } from "./personality-salt.js";
import { FRESH_TRAITS } from "./personality-fresh.js";

export const TRAITS = { ...SALT_TRAITS, ...FRESH_TRAITS };

// A fish with no entry still gets a stable character of its own, built from its
// body and its swim data. Two fish of different build never behave alike, and
// a species added later does not default to a cardboard cut-out.
export function traitsFor(key, species = {}) {
  const own = TRAITS[key];
  if (own) return own;

  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  const rand = ((h >>> 0) % 1000) / 1000;

  const look = species.look || {};
  const aspect = look.aspect || 0.35;
  const cruise = species.cruise || 40;
  const bottom = look.barbels || look.beak || look.boxy ? 0.8 : aspect > 0.5 ? 0.55 : 0.5;

  return {
    pace: Math.round((0.75 + (cruise / 80) * 0.5 + rand * 0.15) * 100) / 100,
    steer: Math.round((0.85 + (species.agility || 3) * 0.08 + rand * 0.1) * 100) / 100,
    verve: Math.round((0.7 + rand * 0.6) * 100) / 100,
    depth: Math.round((bottom + (rand - 0.5) * 0.16) * 100) / 100,
    bold: Math.round((0.3 + (1 - aspect) * 0.45 + rand * 0.2) * 100) / 100,
    food: Math.round((0.85 + rand * 0.4) * 100) / 100,
  };
}
