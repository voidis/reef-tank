import { ECOSYSTEMS, ECO_ORDER, defaultsFor, presetsFor, applyPreset } from "./settings.js";
import { SPECIES, TOTAL_LIMIT, catalogueFor } from "./species.js";
import { MAX_DECOR, createDecor, pickSpot, decorKindsFor, decorLabel } from "./decor.js";
import { CRITTERS, crewKindsFor, crewLabel } from "./critters.js";
import { careReadout } from "./care.js";

const $ = (id) => document.getElementById(id);
const copy = (value) => JSON.parse(JSON.stringify(value));

// Wires the settings panel to the settings object. `onChange` is told which
// part moved: "populate" (the fish in `detail.species` were restocked), "tune"
// (size/speed in place), "env" (water and effects only), "decor" (the scenery
// changed), "crew" (the critters in `detail.kinds`), "all" (everything) or
// "ui" (only the panel changed, the tank can stay exactly as it is).
export function mountUI(settings, onChange) {
  const panel = $("panel");
  const gear = $("panel-toggle");
  const saved = $("saved");
  // The species filter. Its text lives here, not in the input, so a rebuild of
  // the rows (a swap, a decor change, a new count) cannot lose it.
  let speciesFind = null;
  let findText = "";

  const flashSaved = () => {
    saved.classList.add("is-on");
    clearTimeout(flashSaved.timer);
    flashSaved.timer = setTimeout(() => saved.classList.remove("is-on"), 1200);
  };

  const commit = (kind, detail) => {
    onChange(kind, detail);
    flashSaved();
    renderCare();
  };

  const openPanel = (open) => {
    panel.hidden = !open;
    gear.setAttribute("aria-expanded", String(open));
  };

  // A trackpad or a free-spinning wheel moves this panel much faster than the
  // text can be read. Take the wheel ourselves and scroll 55% of the step, so
  // one notch is about half a screen instead of three. Pinch-zoom (ctrlKey) is
  // left to the browser.
  panel.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? panel.clientHeight : 1;
      panel.scrollTop += event.deltaY * unit * 0.55;
      event.preventDefault();
    },
    { passive: false }
  );

  gear.addEventListener("click", () => openPanel(panel.hidden));
  $("panel-close").addEventListener("click", () => openPanel(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) openPanel(false);
  });

  // Environment presets only recolour the water; the school keeps swimming.
  const eco = () => (settings.ecosystem === "fresh" ? "fresh" : "salt");

  // Two water types. Switching replaces the species, scenery, crew and preset
  // with that tank's defaults and asks main.js to rebuild the scene.
  const ecoChips = new Map();
  for (const key of ECO_ORDER) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.textContent = ECOSYSTEMS[key].label;
    chip.addEventListener("click", () => switchEco(key));
    $("ecosystem").append(chip);
    ecoChips.set(key, chip);
  }

  const syncEco = () => {
    for (const [key, chip] of ecoChips) chip.classList.toggle("is-on", eco() === key);
    const tip = $("eco-tip");
    if (tip) tip.textContent = `${ECOSYSTEMS[eco()].label} — ${ECOSYSTEMS[eco()].blurb}`;
  };

  const chips = new Map();
  function buildPresets() {
    $("presets").textContent = "";
    chips.clear();
    for (const [key, preset] of Object.entries(presetsFor(eco()))) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = preset.label;
      chip.addEventListener("click", () => {
        applyPreset(settings, key);
        syncChips();
        commit("env");
      });
      $("presets").append(chip);
      chips.set(key, chip);
    }
    syncChips();
  }
  const syncChips = () => {
    for (const [key, chip] of chips) chip.classList.toggle("is-on", settings.preset === key);
  };

  function switchEco(next) {
    if (next === eco()) return;
    // A filter typed for the old water can hide every fish in the new one.
    findText = "";
    if (speciesFind) speciesFind.value = "";
    const d = defaultsFor(next);
    settings.ecosystem = d.ecosystem;
    settings.preset = d.preset;
    settings.fish = copy(d.fish);
    settings.crew = copy(d.crew);
    settings.decor = copy(d.decor);
    settings.effects.snow = d.effects.snow;
    settings.water.current = d.water.current;
    renderAll();
    commit("all");
  }

  function renderAll() {
    renderSpecies();
    renderDecor();
    renderCrew();
    renderCare();
    buildPresets();
    syncEco();
  }

  // Tank care: how fed they are, how they seem, and what they currently want.
  // The frame loop calls refreshCare twice a second, so the bars follow the
  // tank without the rest of the panel being rebuilt.
  const careBox = $("care");
  const hungerFill = $("hunger-fill");
  const hungerOut = $("hunger-out");
  const moodFill = $("mood-fill");
  const moodOut = $("mood-out");
  const tasksBox = $("tasks");

  const fishTotal = () =>
    Object.keys(settings.fish.stock).reduce(
      (sum, key) => sum + (Number(settings.fish.stock[key]) || 0),
      0
    );

  function renderCare() {
    const readout = careReadout(settings.care, {
      fishCount: fishTotal(),
      decorCount: settings.decor.length,
    });

    hungerFill.style.width = `${Math.round(readout.fed * 100)}%`;
    hungerOut.textContent = readout.hungerLabel;
    moodFill.style.width = `${Math.round(readout.mood)}%`;
    moodFill.dataset.tone = readout.tone;
    moodOut.textContent = readout.moodLabel;

    tasksBox.textContent = "";
    if (!readout.tasks.length) {
      careBox.classList.add("is-calm");
      const quiet = document.createElement("p");
      quiet.className = "task is-quiet";
      quiet.textContent = "Nothing needed — the tank is settled.";
      tasksBox.append(quiet);
      return;
    }

    careBox.classList.remove("is-calm");
    for (const task of readout.tasks) {
      const row = document.createElement("div");
      row.className = "task";

      const dot = document.createElement("span");
      dot.className = "task-dot";

      const text = document.createElement("span");
      text.className = "task-text";
      const label = document.createElement("span");
      label.className = "task-label";
      label.textContent = task.label;
      const detail = document.createElement("span");
      detail.className = "task-detail";
      detail.textContent = task.detail;
      text.append(label, detail);

      row.append(dot, text);
      tasksBox.append(row);
    }
  }

  $("feed").addEventListener("click", () => {
    onChange("feed");
    renderCare();
  });

  // The 8K still takes a few seconds to paint and encode, so the button says so
  // and stays disabled until the file (or the refusal) is back.
  const stillBtn = $("export-still");
  const stillOut = $("export-out");
  stillBtn.addEventListener("click", async () => {
    if (stillBtn.disabled) return;
    stillBtn.disabled = true;
    stillOut.textContent = "painting 8K…";
    try {
      const result = await onChange("still");
      if (result && result.ok) {
        stillOut.textContent = `${result.width}×${result.height}${result.path ? " saved" : ""}`;
      } else {
        stillOut.textContent = (result && result.message) || "not saved";
      }
    } catch {
      stillOut.textContent = "export failed";
    }
    stillBtn.disabled = false;
  });

  const paints = [];

  const bindRange = (id, outId, get, set, fmt, kind) => {
    const input = $(id);
    const out = $(outId);
    const paint = () => {
      input.value = get();
      out.textContent = fmt(get());
    };
    input.addEventListener("input", () => {
      const value = Number(input.value);
      set(value);
      out.textContent = fmt(value);
      commit(kind);
    });
    paints.push(paint);
    return paint();
  };

  const bindToggle = (id, get, set) => {
    const input = $(id);
    const paint = () => {
      input.checked = get();
    };
    input.addEventListener("change", () => {
      set(input.checked);
      commit("env");
    });
    paints.push(paint);
    return paint();
  };

  // One row per species: a menu with every fish you can keep, minus, count, plus.
  // The box above the rows narrows the list; it never touches the tank.
  const box = $("species");
  let rowPaints = [];
  speciesFind = $("species-find");
  if (speciesFind) {
    speciesFind.value = findText;
    speciesFind.addEventListener("input", () => {
      findText = speciesFind.value;
      renderSpecies();
    });
  }

  // Decorations: pick a kind, add it, then drag it around in the tank.
  const decorPick = $("decor-pick");
  const decorList = $("decor-list");
  function renderDecor() {
    decorPick.textContent = "";
    for (const key of decorKindsFor(eco())) {
      const option = document.createElement("option");
      option.value = key;
      option.textContent = decorLabel(key, eco());
      decorPick.append(option);
    }
    decorList.textContent = "";
    if (!settings.decor.length) return;

    settings.decor.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "decor-row";

      const dot = document.createElement("span");
      dot.className = "decor-dot";
      dot.style.background = item.color;

      const name = document.createElement("span");
      name.className = "decor-name";
      name.textContent = decorLabel(item.kind, eco());

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "step";
      remove.textContent = "×";
      remove.setAttribute("aria-label", `Remove ${decorLabel(item.kind, eco())}`);
      remove.addEventListener("click", () => {
        settings.decor.splice(index, 1);
        renderDecor();
        commit("decor");
      });

      row.append(dot, name, remove);
      decorList.append(row);
    });
  }

  $("decor-add").addEventListener("click", () => {
    if (settings.decor.length >= MAX_DECOR) return;
    settings.decor.push(createDecor(decorPick.value, pickSpot(settings.decor)));
    renderDecor();
    commit("decor");
  });

  // Clean-up crew: the small residents, with a count each and no menu —
  // they are not swapped out, the tank just holds a few or none.
  const crewBox = $("crew");
  const crewPaints = [];
  const crewCount = (kind) => Number(settings.crew[kind]) || 0;

  const setCrew = (kind, value) => {
    settings.crew[kind] = Math.max(0, Math.min(CRITTERS[kind].max, value));
    for (const paint of crewPaints) paint();
    commit("crew", { kinds: [kind] });
  };

  function renderCrew() {
    crewBox.textContent = "";
    crewPaints.length = 0;

    for (const kind of crewKindsFor(eco())) {
      const spec = CRITTERS[kind];
      const row = document.createElement("div");
      row.className = "sp";

      const name = document.createElement("span");
      name.className = "crew-name";
      name.textContent = crewLabel(kind, eco());

      const dec = document.createElement("button");
      dec.type = "button";
      dec.className = "step";
      dec.textContent = "−";
      dec.setAttribute("aria-label", `One fewer ${spec.label}`);

      const out = document.createElement("output");

      const inc = document.createElement("button");
      inc.type = "button";
      inc.className = "step";
      inc.textContent = "+";
      inc.setAttribute("aria-label", `One more ${spec.label}`);

      const paint = () => {
        const n = crewCount(kind);
        out.textContent = String(n);
        inc.disabled = n >= spec.max;
        dec.disabled = n <= 0;
        row.classList.toggle("is-empty", n === 0);
      };

      dec.addEventListener("click", () => setCrew(kind, crewCount(kind) - 1));
      inc.addEventListener("click", () => setCrew(kind, crewCount(kind) + 1));

      row.append(name, dec, out, inc);
      crewBox.append(row);
      crewPaints.push(paint);
      paint();
    }
  }

  const countOf = (key) => Number(settings.fish.stock[key]) || 0;
  const stockTotal = () =>
    Object.keys(settings.fish.stock).reduce(
      (sum, key) => sum + (Number(settings.fish.stock[key]) || 0),
      0
    );

  const setCount = (key, value) => {
    const rest = stockTotal() - countOf(key);
    settings.fish.stock[key] = Math.max(
      0,
      Math.min(SPECIES[key].max, Math.max(0, TOTAL_LIMIT - rest), value)
    );
    for (const paint of rowPaints) paint();
    commit("populate", { species: [key] });
  };

  // Swapping a row is the whole customisation: the fish in that row change
  // species, and everything else in the tank keeps swimming where it is.
  const swap = (index, nextKey) => {
    const slots = settings.fish.slots;
    const prevKey = slots[index];
    if (!SPECIES[nextKey] || nextKey === prevKey) {
      renderSpecies();
      return;
    }

    const other = slots.indexOf(nextKey);
    if (other >= 0) {
      // Both species are already stocked: the two rows trade places.
      slots[other] = prevKey;
      slots[index] = nextKey;
      renderSpecies();
      commit("ui");
      return;
    }

    const carried = countOf(prevKey);
    const rest = stockTotal() - carried;
    settings.fish.stock[prevKey] = 0;
    settings.fish.stock[nextKey] = Math.max(
      countOf(nextKey),
      Math.min(SPECIES[nextKey].max, carried, Math.max(0, TOTAL_LIMIT - rest))
    );
    slots[index] = nextKey;
    renderSpecies();
    commit("populate", { species: [prevKey, nextKey] });
  };

  function renderSpecies() {
    box.textContent = "";
    rowPaints = [];
    const q = findText.trim().toLowerCase();
    // With more than a thousand species a flat menu is too long to scroll, so
    // the find box shortens every row's menu instead of hiding rows. Every row
    // keeps its own fish even while it is filtered, so nothing in the tank
    // changes just because you typed in the box.
    let matches = 0;
    if (q) {
      for (const optionKey of catalogueFor(eco())) {
        const name = SPECIES[optionKey] ? SPECIES[optionKey].label.toLowerCase() : "";
        if (name.includes(q) || optionKey.toLowerCase().includes(q)) matches++;
      }
    }

    settings.fish.slots.forEach((key, index) => {
      const species = SPECIES[key];
      if (!species) return;

      const row = document.createElement("div");
      row.className = "sp";

      const wrap = document.createElement("span");
      wrap.className = "sp-pick-wrap";

      const pick = document.createElement("select");
      pick.className = "sp-pick";
      pick.title = `${species.label} — pick another fish to swap it in`;
      pick.setAttribute("aria-label", `Fish ${index + 1}: ${species.label}`);
      for (const optionKey of catalogueFor(eco())) {
        const optionSpecies = SPECIES[optionKey];
        if (!optionSpecies) continue;
        const hit =
          optionKey === key ||
          !q ||
          optionSpecies.label.toLowerCase().includes(q) ||
          optionKey.toLowerCase().includes(q);
        if (!hit) continue;
        const option = document.createElement("option");
        option.value = optionKey;
        option.textContent = optionSpecies.label;
        if (optionKey === key) option.selected = true;
        pick.append(option);
      }
      pick.addEventListener("change", () => swap(index, pick.value));
      wrap.append(pick);

      const dec = document.createElement("button");
      dec.type = "button";
      dec.className = "step";
      dec.textContent = "−";
      dec.setAttribute("aria-label", `One fewer ${species.label}`);

      const out = document.createElement("output");

      const inc = document.createElement("button");
      inc.type = "button";
      inc.className = "step";
      inc.textContent = "+";
      inc.setAttribute("aria-label", `One more ${species.label}`);

      const paint = () => {
        const n = countOf(key);
        out.textContent = String(n);
        inc.disabled = n >= species.max || stockTotal() >= TOTAL_LIMIT;
        dec.disabled = n <= 0;
        row.classList.toggle("is-empty", n === 0);
      };

      dec.addEventListener("click", () => setCount(key, countOf(key) - 1));
      inc.addEventListener("click", () => setCount(key, countOf(key) + 1));

      row.append(wrap, dec, out, inc);
      box.append(row);
      rowPaints.push(paint);
      paint();
    });

    if (q && !matches) {
      const none = document.createElement("p");
      none.className = "tip species-none";
      none.textContent = `No species match “${findText.trim()}”.`;
      box.append(none);
    }
  }

  bindRange(
    "size",
    "size-out",
    () => settings.fish.size,
    (v) => (settings.fish.size = v),
    (v) => `${v.toFixed(2)}×`,
    "tune"
  );
  bindRange(
    "speed",
    "speed-out",
    () => settings.fish.speed,
    (v) => (settings.fish.speed = v),
    (v) => `${v.toFixed(2)}×`,
    "tune"
  );
  bindRange(
    "current",
    "current-out",
    () => settings.water.current,
    (v) => (settings.water.current = v),
    (v) => (v ? `${v.toFixed(2)}` : "still"),
    "env"
  );

  bindToggle("shafts", () => settings.effects.shafts, (v) => (settings.effects.shafts = v));
  bindToggle("bubbles", () => settings.effects.bubbles, (v) => (settings.effects.bubbles = v));
  bindToggle("snow", () => settings.effects.snow, (v) => (settings.effects.snow = v));
  bindToggle("grass", () => settings.effects.grass, (v) => (settings.effects.grass = v));
  bindToggle("shadows", () => settings.effects.shadows, (v) => (settings.effects.shadows = v));

  $("reset").addEventListener("click", () => {
    Object.assign(settings, copy(defaultsFor(eco())));
    for (const paint of paints) paint();
    renderAll();
    commit("all");
  });

  renderAll();
  openPanel(false);

  return {
    refresh() {
      renderAll();
      for (const paint of paints) paint();
    },
    refreshCare: renderCare,
    openPanel,
  };
}
