// Filter row over the duelists on New Run's character screen (user, 2026-12-25, UI ideas 9.3): keeps the asked duelists
// bright and dims the others a little; every duelist stays where it is and can still be picked. Imported by mobile.js.
// CSS does the dimming: .roster[data-filter] against .portrait[data-standing] (styles/mobile/_04-character-select.scss).
import { hasReliclessClear } from "./difficulty-preference.js";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "open", label: "Not cleared" },
  { id: "cleared", label: "Cleared" },
  { id: "locked", label: "Locked" },
];

// Which filter a duelist belongs to: "locked", "cleared" (a full run won on any Challenge Level) or "open".
export function duelistStanding(profile, character) {
  if (!profile.unlocked.includes(character)) return "locked";
  const beaten = profile.character_levels?.[character] ?? -1;
  return beaten >= 0 || hasReliclessClear(profile, character)
    ? "cleared"
    : "open";
}

// The row of filters, each with how many duelists it keeps.
export function rosterFilterMarkup(profile, characters) {
  const standings = characters.map((id) => duelistStanding(profile, id)),
    count = (filter) =>
      filter === "all"
        ? standings.length
        : standings.filter((standing) => standing === filter).length;
  return `<div class="roster-filters" role="group" aria-label="Filter duelists">${FILTERS.map(
    ({ id, label }) =>
      `<button type="button" data-do="roster-filter" data-filter="${id}" aria-pressed="${id === "all"}">${label} <small>${count(id)}</small></button>`,
  ).join("")}</div>`;
}

// Shows the filter of the pressed button on its roster.
export function applyRosterFilter(button) {
  const { filter } = button.dataset,
    layout = button.closest(".char-layout");
  for (const other of layout.querySelectorAll(".roster-filters button"))
    other.setAttribute("aria-pressed", String(other === button));
  layout.querySelector(".roster").dataset.filter = filter;
}
