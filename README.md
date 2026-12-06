# Reef

A small saltwater aquarium for the browser: two clownfish hosting in an anemone, a school of chromis, sand, rock, corals, bubbles and drifting light shafts — all drawn procedurally on a 2D canvas.

**Live tank: https://voidis.github.io/reef-tank/**

This repo is the only home of the tank. Push to `main` and GitHub Pages redeploys it; the Freebuff copy was unpublished so the two can't drift apart.

## Controls

| Action | Result |
| --- | --- |
| Tap / click | Drops a pinch of pellets; the fish swim up and eat them |
| Press & hold, or drag | Stirs the water: a ripple spreads and nearby fish scatter |
| Resize the window | The reef re-lays out to fit |

A tap is a press released within 220 ms that moved less than 10 px. Anything longer or further is a stir.

## Run locally

No build step and no dependencies:

```sh
python3 -m http.server 3001
# then open http://localhost:3001
```

## Files

- `index.html`, `styles.css` — page shell and the full-screen canvas
- `js/main.js` — loop, pellets, crumbs, ripples, pointer handling, resize
- `js/fish.js` — fish steering, schooling, eating and procedural drawing
- `js/reef.js` — cached reef background, anemone, light shafts, bubbles

## Desktop build

The same tank packaged as a desktop app lives in the private `reef-tank-desktop` repo (`npm install && npm start`).
