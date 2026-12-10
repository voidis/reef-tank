// Fish that take other fish in the tank. These are real piscivores, not every
// large fish: a tang grazes, a lionfish hunts. The prey itself lives in
// js/prey.js and is not part of the stock count, so a predator can eat without
// changing what the keeper chose for the tank.
const PREDATOR_KEYS = new Set([
  // marine
  "lionfish",
  "fuzzylion",
  "snowflake",
  // Florida freshwater
  "largemouth",
  "spottedbass",
  "shoalbass",
  "stripedbass",
  "whitebass",
  "peacockbass",
  "mayan",
  "jaguar",
  "oscar",
  "warmouth",
  "snakehead",
  "clownknife",
  "gar",
  "longnosegar",
  "bowfin",
  "channelcat",
  "bluecat",
  "flatheadcat",
  "whitecat",
  "brownbullhead",
  "yellowbullhead",
  "walkingcat",
]);

export const isPredator = (key) => PREDATOR_KEYS.has(key);
