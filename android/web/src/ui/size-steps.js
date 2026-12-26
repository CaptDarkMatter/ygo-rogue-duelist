// Text Size and UI Scale as five buttons instead of a slider, and the example that shows what they do (user, 2026-12-25,
// UI ideas 80.1 and 80.2). Used by Settings › Display and the duel's settings window (mobile.js).

// settings.uiScale 0: the game picks the scale from the window (display-options.js autoUiScale).
const AUTO_SCALE = 0;
// Setting -> its label, the id of its row (kept from the sliders) and its five steps in percent.
export const SIZE_STEPS = {
  textSize: {
    title: "Text Size",
    id: "text-size",
    steps: [80, 90, 100, 110, 125],
  },
  uiScale: {
    title: "UI Scale",
    id: "ui-scale",
    steps: [AUTO_SCALE, 80, 90, 100, 115],
  },
};
// Values between two steps, set with the old slider: shown as a sixth button, and kept there until the game is closed,
// so trying another size does not lose the old one.
const extraSteps = { textSize: new Set(), uiScale: new Set() };

const stepLabel = (step) => (step === AUTO_SCALE ? "Auto" : `${step}%`);

// The steps to draw for a setting that is at `value` now, smallest first (Auto counts as smallest).
export function stepsFor(setting, value) {
  const { steps } = SIZE_STEPS[setting],
    extra = extraSteps[setting];
  if (!steps.includes(value)) extra.add(value);
  return [...steps, ...extra].sort((a, b) => a - b);
}

// The settings row of one size.
export function sizeRowMarkup(setting, value) {
  const { title, id } = SIZE_STEPS[setting];
  return `<div class="set-row set-steps"><span class="set-text"><b>${title}</b></span><div class="set-control size-steps" id="${id}" role="group" aria-label="${title}" data-value="${value}">${stepsFor(
    setting,
    value,
  )
    .map(
      (step) =>
        `<button type="button" data-do="size-step" data-setting="${setting}" data-step="${step}" aria-pressed="${step === value}">${stepLabel(step)}</button>`,
    )
    .join("")}</div></div>`;
}

// Shows the chosen step in every row of that setting inside root (Settings, and the duel's settings window over it).
export function drawSizeSteps(root, setting, value) {
  for (const row of root.querySelectorAll(`#${SIZE_STEPS[setting].id}`)) {
    row.dataset.value = value;
    for (const button of row.children)
      button.setAttribute(
        "aria-pressed",
        String(Number(button.dataset.step) === value),
      );
  }
}

// What the two sizes do, drawn with real cards: Text Size and UI Scale already apply to the whole page, so the example
// needs no scaling of its own. cards: picture addresses; name and text: a card's, in the player's language.
export const sizeExampleMarkup = ({ cards, name, text }) =>
  `<section class="size-example" aria-label="Example"><span class="size-example-cards">${cards
    .map((src) => `<img src="${src}" alt="">`)
    .join(
      "",
    )}</span><div class="size-example-text"><small class="size-example-tag">Example</small><b>${name}</b><p>${text}</p><span class="size-example-button">Activate</span></div></section>`;
