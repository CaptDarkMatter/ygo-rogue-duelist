// The filter row over the duelists on the character screen (user, 2026-12-25, UI ideas 9.3).
import { describe, expect, it } from "vitest";
import {
  applyRosterFilter,
  duelistStanding,
  rosterFilterMarkup,
} from "../../android/web/src/campaign/roster-filter.js";

const RELIC_FREE_WIN = {
  character: 3,
  challenge_level: -1,
  result: "complete",
  round: 9,
};
const profile = {
  unlocked: [0, 1, 2, 3],
  character_levels: { 0: 0, 1: 4 },
  run_history: [RELIC_FREE_WIN],
};

describe("roster filter", () => {
  it("sorts duelists into cleared, not cleared and locked", () => {
    const standings = [0, 1, 2, 3, 4].map((id) => duelistStanding(profile, id));
    expect(standings).toEqual([
      "cleared",
      "cleared",
      "open",
      "cleared",
      "locked",
    ]);
  });

  it("shows how many duelists each filter keeps, and starts on All", () => {
    const markup = rosterFilterMarkup(profile, [0, 1, 2, 3, 4]);
    expect(markup).toMatch(/aria-pressed="true">All <small>5</);
    expect(markup).toMatch(/aria-pressed="false">Not cleared <small>1</);
    expect(markup).toMatch(/aria-pressed="false">Cleared <small>3</);
    expect(markup).toMatch(/aria-pressed="false">Locked <small>1</);
  });

  it("marks the pressed button and tells the roster", () => {
    // Just enough of an element for the function: attributes, data and the layout around it.
    const button = (filter) => ({
      dataset: { filter },
      pressed: null,
      setAttribute(name, value) {
        this.pressed = value;
      },
    });
    const buttons = [button("all"), button("locked")],
      roster = { dataset: {} },
      layout = {
        querySelectorAll: () => buttons,
        querySelector: () => roster,
      };
    buttons[1].closest = () => layout;
    applyRosterFilter(buttons[1]);
    expect(roster.dataset.filter).toBe("locked");
    expect(buttons.map((each) => each.pressed)).toEqual(["false", "true"]);
  });
});
