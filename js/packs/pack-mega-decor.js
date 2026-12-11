// Twenty-four more pieces of scenery. Most are reef animals, drawn by the new
// painters in js/decor.js; a few also suit a freshwater floor (a mussel, a
// river sponge, a bryozoan). Records use the same fields as the two variety
// packs, so the settings panel and the drag code need no new cases.
export const PACK_MEGA_DECOR = [
  // ---- sponges -------------------------------------------------------------
  { key: "vulcansponge", label: "Vulcan sponge", painter: "sponge", ground: 4, scale: [0.8, 1.25], hit: 44, layer: 1, colors: ["#c84a2a", "#d8642e", "#a83a24", "#e0824a"] },
  { key: "vasesponge", label: "Azure vase sponge", painter: "sponge", ground: 4, scale: [0.75, 1.2], hit: 42, layer: 1, colors: ["#3a7ab8", "#4a92c8", "#2a5a98", "#6aa8d8"] },

  // ---- anemones ------------------------------------------------------------
  { key: "magnetanemone", label: "Magnificent anemone", painter: "anemone", ground: 4, scale: [0.8, 1.15], hit: 40, layer: 1, colors: ["#e08aa8", "#d86a92", "#c85a82", "#e8a8bc"] },
  { key: "bubbletip", label: "Bubble-tip anemone", painter: "anemone", ground: 4, scale: [0.7, 1.05], hit: 36, layer: 1, colors: ["#8ac87a", "#a8d894", "#6ab86a", "#c8e0a8"] },

  // ---- stony corals --------------------------------------------------------
  { key: "greenbrain", label: "Green brain coral", painter: "brain", ground: 4, scale: [0.8, 1.2], hit: 50, layer: 2, colors: ["#7a9a5a", "#8aaa66", "#6a8a4a", "#a8b87a"] },
  { key: "rosebrain", label: "Rose brain coral", painter: "brain", ground: 4, scale: [0.75, 1.1], hit: 48, layer: 2, colors: ["#c08a86", "#d09a92", "#b07a78", "#e0b0a4"] },
  { key: "hairymushroom", label: "Hairy mushroom coral", painter: "mushroom", ground: 4, scale: [0.7, 1.05], hit: 34, layer: 2, colors: ["#c8a06a", "#d8b07a", "#b8905a", "#e8c89a"] },
  { key: "stripedmushroom", label: "Striped mushroom coral", painter: "mushroom", ground: 4, scale: [0.65, 1], hit: 32, layer: 2, colors: ["#9a7ac0", "#aa8ad0", "#8a6ab0", "#c0a0e0"] },

  // ---- sea whips -----------------------------------------------------------
  { key: "purplewhip", label: "Purple sea whip", painter: "whip", ground: 6, scale: [0.8, 1.2], hit: 30, layer: 1, colors: ["#8a5ab8", "#9a6ac8", "#704aa8", "#b08ad8"] },
  { key: "goldenwhip", label: "Golden sea whip", painter: "whip", ground: 6, scale: [0.75, 1.15], hit: 28, layer: 1, colors: ["#d8a04a", "#e8b45a", "#c88a3a", "#f0c87a"] },

  // ---- clams ---------------------------------------------------------------
  { key: "giantclam", label: "Giant clam", painter: "clam", ground: 5, scale: [0.8, 1.2], hit: 40, layer: 2, colors: ["#4a8ab8", "#5a9ac8", "#3a7aa8", "#7ab8d8"] },
  { key: "flutedclam", label: "Fluted clam", painter: "clam", ground: 5, scale: [0.7, 1.05], hit: 36, layer: 2, colors: ["#e0d0b0", "#d0c0a0", "#f0e0c0", "#c0a888"] },

  // ---- barnacles -----------------------------------------------------------
  { key: "acornbarnacle", label: "Acorn barnacle cluster", painter: "barnacle", ground: 4, scale: [0.7, 1.05], hit: 30, layer: 2, colors: ["#e0d8c8", "#d0c8b8", "#f0e8d8", "#b8b0a0"] },
  { key: "purplebarnacle", label: "Purple barnacle cluster", painter: "barnacle", ground: 4, scale: [0.65, 1], hit: 28, layer: 2, colors: ["#8a7ab0", "#9a8ac0", "#7a6aa0", "#b0a0d0"] },

  // ---- tunicates -----------------------------------------------------------
  { key: "goldtunicate", label: "Golden tunicates", painter: "tunicate", ground: 4, scale: [0.7, 1.05], hit: 28, layer: 2, colors: ["#d8b84a", "#e8c85a", "#c8a83a", "#f0d88a"] },
  { key: "bluetunicate", label: "Blue tunicates", painter: "tunicate", ground: 4, scale: [0.65, 1], hit: 26, layer: 2, colors: ["#5a9ab8", "#6aaac8", "#4a8aa8", "#8ac8d8"] },

  // ---- feather duster worms ------------------------------------------------
  { key: "featherduster", label: "Feather duster worm", painter: "feather", ground: 5, scale: [0.7, 1.05], hit: 26, layer: 2, colors: ["#e0a05a", "#f0b06a", "#c88a4a", "#f8c88a"] },
  { key: "christmastree", label: "Christmas tree worm", painter: "feather", ground: 5, scale: [0.6, 0.95], hit: 24, layer: 2, colors: ["#d85a5a", "#e86a6a", "#c84a4a", "#f08a8a"] },

  // ---- zoanthids -----------------------------------------------------------
  { key: "zoanthidmat", label: "Zoanthid mat", painter: "zoanthid", ground: 4, scale: [0.7, 1.05], hit: 32, layer: 2, colors: ["#7ab85a", "#8ac86a", "#6aa84a", "#a8d88a"] },
  { key: "buttonpolyp", label: "Button polyp mat", painter: "zoanthid", ground: 4, scale: [0.65, 1], hit: 30, layer: 2, colors: ["#d88a4a", "#e89a5a", "#c87a3a", "#f0b07a"] },

  // ---- shells --------------------------------------------------------------
  { key: "queenconch", label: "Queen conch", painter: "conch", ground: 5, scale: [0.8, 1.15], hit: 34, layer: 2, colors: ["#e0b8a0", "#d0a890", "#f0c8b0", "#c09880"] },
  { key: "spiderconch", label: "Spider conch", painter: "conch", ground: 5, scale: [0.75, 1.1], hit: 32, layer: 2, colors: ["#c8a878", "#b89868", "#d8b888", "#a88858"] },

  // ---- sea cucumbers -------------------------------------------------------
  { key: "seacucumber", label: "Sea cucumber", painter: "cucumber", ground: 5, scale: [0.8, 1.2], hit: 30, layer: 2, colors: ["#5a6a3a", "#6a7a4a", "#4a5a2a", "#8a9a5a"] },
  { key: "tigercucumber", label: "Tiger-tail cucumber", painter: "cucumber", ground: 5, scale: [0.75, 1.1], hit: 28, layer: 2, colors: ["#b87a4a", "#c88a5a", "#a86a3a", "#e0a06a"] },
];
