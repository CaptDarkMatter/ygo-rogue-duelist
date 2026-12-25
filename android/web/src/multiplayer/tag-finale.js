// The optional final duel between the two Tag players: which of its steps a room view is in, and its deck step.
// The host's Python (game/run/tag_campaign.py) owns the steps: available, choosing, resolving, drafting, decks, playing,
// finished or skipped. "decks" (Kietkat on itch.io, user 2026-12-25) lets both players change their deck once they know
// which relics the duel uses. Used by tag-ui.js and mobile.js. No imports, so the tests can use it alone.

// Steps between "both want to duel" and the duel itself.
const SETUP_STEPS = ["choosing", "resolving", "drafting", "decks"];
// The relic rule's line on the deck step, by finale mode.
const MODE_LINES = {
  none: "No relics in this duel.",
  draft: "Each player uses the relics they drafted.",
  all: "Both players use every relic of the team.",
};

const finaleStatus = (view) =>
  view?.phase === "complete" ? view.finale?.status : undefined;
export const finaleInSetup = (view) => SETUP_STEPS.includes(finaleStatus(view));
export const finaleDecksOpen = (view) => finaleStatus(view) === "decks";
// Whether this player's Tag deck can be changed now (a locked-in deck unlocks first, see deckLocked).
export const tagDeckEditable = (view) =>
  ["draft", "shop"].includes(view?.phase) || finaleDecksOpen(view);
// Whether this player has locked in their deck: with an opponent, or for the final duel.
export const deckLocked = (view) =>
  !!(view?.phase === "draft"
    ? view.ready?.[view.seat]
    : finaleDecksOpen(view) && view.finale.ready?.[view.seat]);
// Where a room's unsent deck edits are kept on this device; a new pool or duel starts with a new key.
export const deckDraftKey = (view, code) =>
  [
    finaleDecksOpen(view) ? "tag-final-draft" : "tag-draft",
    code,
    view.seat,
    ...(finaleDecksOpen(view) ? [view.loop || 0] : []),
    view.run.round,
    JSON.stringify(view.run.pool),
  ].join(":");

// The deck step's body. deck: {count, minimum, legal, fixed}; button(text, action, attributes) draws a Tag button.
export function finaleDecksMarkup(view, deck, { button, disabled }) {
  const ready = deckLocked(view),
    partnerReady = !!view.finale.ready?.[1 - view.seat];
  const state = ready
    ? "You are ready. Waiting for your opponent…"
    : partnerReady
      ? "Your opponent is ready."
      : "The duel starts when both players are ready.";
  const readyButton = deck.fixed
    ? ""
    : button(
        ready ? "Cancel readiness" : "Ready to duel",
        ready ? "finale-unready" : "finale-ready",
        `class="primary" ${disabled || (!ready && !deck.legal) ? "disabled" : ""}`,
      );
  return `<h1>Prepare your deck</h1><p>${MODE_LINES[view.finale.mode] || ""}</p><p>8,000 LP each</p><div class="tag-finale-offer"><p>Main Deck: <strong>${deck.count}/${deck.minimum}+</strong></p><p role="status">${state}</p><div>${button(deck.fixed ? "View deck" : "Edit deck", "deck")}${readyButton}</div></div>`;
}
