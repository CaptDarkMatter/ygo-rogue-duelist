// Spin to Win (shadow relic, game/relics/relics_dec25.py; user, 2026-12-25): the 3-reel slot machine on the victory
// window. Python has already rolled and applied the spin (run.slot_spin); this only shows it. Imported by mobile.js.
// Reel 1 shows the coins, Reel 2 the multiplier, Reel 3 the effect with its icon. Each reel scrolls a short strip of
// decoy faces and stops on its result, one after the other (CSS transitions only, cheap on low-end phones).

const STRIP_FACES = 9; // decoy faces above each result
const REEL_STOP_MS = [900, 1500, 2200]; // when each reel stops
const COIN_FACES = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const MULTIPLIER_FACES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const COIN_ICON = "assets/ui/coins.png";
const RELIC_ICON = "assets/ui/relics.png";

// Reel 3's label for each effect ("{0}" is the effect's value) and its icon kind (spin-to-win.scss draws the glyphs).
const EFFECTS = {
  nothing: ["Nothing", "blank"],
  bonus: ["+{0}% coins", "coin"],
  heal: ["Heal {0} LP", "heal"],
  hurt: ["Lose {0} LP", "hurt"],
  shiny: ["A Deck card turns shiny", "shiny"],
  curse: ["Curse your next opponent", "curse"],
  reroll: ["1 free shop reroll", "reroll"],
  copy: ["+1 copy of a Deck card", "card"],
  lose_coins: ["Lose {0} coins", "coin-lost"],
  lose_share: ["Lose {0}% of your coins", "coin-lost"],
  hand: ["+1 card in your next opening hand", "hand"],
  enemy_hand: ["+1 card in your next opponent's opening hand", "enemy-hand"],
  relic: ["Gain a random relic", "relic"],
  lose_relic: ["Lose a random relic", "relic-lost"],
  lose_run: ["Lose the run", "skull"],
};
const SHOP_LABELS = {
  cheaper: ["Shop {0}% cheaper", "shop-cheaper"],
  dearer: ["Shop {0}% more expensive", "shop-dearer"],
};
const DECOY_EFFECTS = [
  "bonus",
  "heal",
  "nothing",
  "relic",
  "curse",
  "hurt",
  "copy",
  "reroll",
  "hand",
];

// [label, icon kind] of a Reel 3 result.
function effectFace(effect, value) {
  if (effect === "shop") {
    const [label, icon] = SHOP_LABELS[value < 0 ? "cheaper" : "dearer"];
    return [label.replace("{0}", Math.abs(value)), icon];
  }
  const [label, icon] = EFFECTS[effect] || EFFECTS.nothing;
  return [label.replace("{0}", value), icon];
}

// A strip: decoy faces, then the result last (the reel scrolls down to it).
function strip(faces, result, face) {
  const decoys = Array.from(
    { length: STRIP_FACES },
    (_, i) => faces[(i * 7 + 3) % faces.length],
  );
  return [...decoys, result]
    .map(
      (x, i) =>
        `<div class="spin-face${i === STRIP_FACES ? " spin-result" : ""}">${face(x)}</div>`,
    )
    .join("");
}

// The icon of a Reel 3 effect: the game's coin, relic and curse pictures, CSS glyphs for the rest.
// A lost relic or lost coins: the icon greyed out and crossed out.
function effectIcon(kind, spin, helpers) {
  if (kind === "coin")
    return `<img class="spin-icon" src="${COIN_ICON}" alt="">`;
  if (kind === "relic")
    return `<img class="spin-icon" src="${RELIC_ICON}" alt="">`;
  if (kind === "coin-lost" || kind === "relic-lost")
    return `<span class="spin-lost"><img class="spin-icon" src="${kind === "coin-lost" ? COIN_ICON : RELIC_ICON}" alt=""></span>`;
  if (kind === "curse")
    return `<img class="spin-icon curse" src="${helpers.esc(helpers.curseIconFile(spin?.curse || "frailty"))}" alt="">`;
  return `<span class="spin-icon spin-glyph ${kind}" aria-hidden="true"></span>`;
}

// What the spin changed, named under the reels: the card, relic or curse Reel 3 picked, the coins it took.
function detail(spin, { content, esc, cardName }) {
  if (spin.relic)
    return `<p class="spin-detail"><b>${esc(content.artifacts[spin.relic]?.[0] || spin.relic)}</b></p>`;
  if (spin.card)
    return `<p class="spin-detail"><b>${esc(cardName(spin.card))}</b></p>`;
  if (spin.curse)
    return `<p class="spin-detail"><b>${esc(content.curses[spin.curse]?.[0] || "")}</b></p>`;
  if (spin.lost)
    return `<p class="spin-detail">−${Number(spin.lost).toLocaleString()}</p>`;
  return "";
}

// Markup of the slot machine for the victory window ('' when the run has no spin). helpers: {content, esc,
// curseIconFile, cardName(id)}.
export function spinToWinMarkup(run, helpers) {
  const spin = run?.slot_spin;
  if (!spin) return "";
  const { esc } = helpers;
  const coins = strip(
    COIN_FACES,
    spin.coins,
    (n) => `<img class="spin-icon coin" src="${COIN_ICON}" alt=""><b>${n}</b>`,
  );
  const multiplier = strip(
    MULTIPLIER_FACES,
    spin.multiplier,
    (n) => `<b>×${n}</b>`,
  );
  const effects = strip(
    DECOY_EFFECTS.map((e) => [
      e,
      e === "bonus" ? 10 : e === "heal" || e === "hurt" ? 500 : 0,
    ]),
    [spin.effect, spin.value],
    ([effect, value]) => {
      const [label, icon] = effectFace(effect, value);
      return `${effectIcon(icon, effect === spin.effect ? spin : null, helpers)}<small>${esc(label)}</small>`;
    },
  );
  return `<section class="spin-to-win" aria-label="Spin to Win"><h3>Spin to Win</h3><div class="spin-reels">${[
    coins,
    multiplier,
    effects,
  ]
    .map(
      (faces, i) =>
        `<div class="spin-reel spin-reel-${i + 1}"><div class="spin-strip">${faces}</div></div>`,
    )
    .join("")}</div>${detail(spin, helpers)}</section>`;
}

// Starts the reels (call once the markup is in the window). Reduced motion shows the results at once.
export function playSpinToWin(section) {
  if (!section) return;
  const reels = [...section.querySelectorAll(".spin-reel")];
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    section.classList.add("spin-done");
    return;
  }
  requestAnimationFrame(() =>
    reels.forEach((reel, i) => {
      reel.style.setProperty("--spin-ms", `${REEL_STOP_MS[i]}ms`);
      reel.classList.add("spin-go");
    }),
  );
  setTimeout(() => section.classList.add("spin-done"), REEL_STOP_MS.at(-1));
}
