# Reef

A small living aquarium for the browser: clownfish in an anemone, a school of chromis, sand, rock, coral, bubbles and drifting light — all drawn on a 2D canvas. The panel adds a second water, a Florida freshwater spring, and lets you stock, feed and decorate either tank.

**Live tank:** https://voidis.github.io/reef-tank/

This repo is the only home of the web tank. Push to `main` and GitHub Pages redeploys it.

## What is new in 1.5.4

- **1,496 species** — 749 reef fish and 747 freshwater fish. That is **1,234 more** than before, with unique names, palettes, patterns, fin shapes and body forms.
- **A freshwater spring** — switch water from the panel. Each water has its own fish, plants, light and decorations.
- **44 decorations** — 24 new pieces: sponges, anemones, brain and mushroom corals, sea whips, clams, barnacles, tunicates, feather dusters, zoanthid mats, conchs and sea cucumbers.
- **184 tiny sand animals** — copepods, amphipods, brittle stars, baby snails, detritus worms and sea fleas.
- **Better odd-shaped fish** — the seahorse and garden eel stay upright and clear of the glass. The pipefish and eel eyes fit their slim heads. The generated odd forms carry the right genus names.
- **Find a species** — type in the box to shorten every fish menu to the matches. The panel title shows the version.

## Controls

| Action | Result |
| --- | --- |
| Tap / click | Drops a pinch of pellets; fish swim up and eat them |
| Press and hold, or drag | Stirs the water: a ripple spreads and nearby fish scatter |
| Gear button | Opens the panel: water, stock, decorations, care, size, speed and current |
| Resize the window | The tank re-lays out to fit |

A tap is a press released within 220 ms that moved less than 10 px. Anything longer or further is a stir.

## Run locally

No build step and no dependencies:

```sh
python3 -m http.server 3001
# then open http://localhost:3001
```

## Files

- `index.html`, `styles.css` — page shell, panel and full-screen canvas
- `js/main.js` — loop, pellets, crumbs, ripples, pointer handling, resize
- `js/fish-render.js` — fish drawing: bodies, fins, eyes, patterns and the special forms
- `js/fish.js` — fish steering, schooling and eating
- `js/species.js`, `js/packs/` — the catalogue, including the 1,234 generated species
- `js/decor.js`, `js/packs/pack-mega-decor.js` — decoration painters and data
- `js/microfauna.js` — the tiny animals on the sand
- `js/reef.js`, `js/scene-reef.js`, `js/scene-fresh.js` — cached backgrounds and light
- `js/ui.js` — panel, stock lists and the species finder
- `js/still.js` — the 7680-pixel PNG snapshot

## Desktop build

The same tank is wrapped in Electron in the private `reef-tank-desktop` repo (`npm ci && npm start`). It adds a saveable PNG, draggable decorations and offline runs.
