// CPU rules learned from the last 10,000 player replays (Dec 25, human-rules.js): each kept rule with a control case.
//   runtime/ai/node.exe node_modules/vitest/vitest.mjs run tests/js/human_rules.test.mjs
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { MobileDuel, M, L } from "../../android/web/src/engine/duel.js";
import { smartContext } from "../../android/web/src/ai/smart_policy.js";
import {
  HUMAN_RULES,
  drawbackLast,
  heartHold,
  humanRule,
  humanTimingHold,
  probeOrderPick,
  trunadeHold,
} from "../../android/web/src/ai/human-rules.js";

const publicJson = (file) =>
  JSON.parse(
    fs.readFileSync(
      new URL(`../../android/web/public/${file}`, import.meta.url),
      "utf8",
    ),
  );
const { cards } = publicJson("content.json"),
  data = publicJson("engine-data.json");
const cardId = (name) => cards.find((c) => c.name === name).id;
const DRAW = 0x1,
  MAIN1 = 0x4,
  END = 0x200;
const SET = 10,
  FACE_UP = 5,
  ATTACK = 1;

// A duel in our Main Phase 1 with the given cards; what the CPU makes of activating the first card in hand.
function handValue(seat, { hand, enemy = [], rules }) {
  const e = new MobileDuel(cards);
  const card = (name, controller, location, sequence) => {
    const { attack, defense, level } = data[cardId(name)];
    return {
      code: cardId(name),
      controller,
      owner: controller,
      location,
      sequence,
      position: location === L.MZONE ? ATTACK : 0,
      attack,
      defense,
      level,
      status: 0,
    };
  };
  const zones = [seat, 1 - seat].map((side) => ({
    [L.HAND]: side === seat ? hand.map((n, i) => card(n, side, L.HAND, i)) : [],
    [L.MZONE]:
      side === seat ? [] : enemy.map((n, i) => card(n, side, L.MZONE, i)),
    [L.DECK]: Array.from({ length: 20 }, (_, i) =>
      card("Kuriboh", side, L.DECK, i),
    ),
  }));
  Object.assign(e, {
    data,
    lp: [8000, 8000],
    turn: 5,
    player: seat,
    phase: MAIN1,
    events: [],
    visuals: [],
    activeChain: [],
    cpuReviewRules: rules,
    query: (side, location) => zones[side === seat ? 0 : 1][location] || [],
    aiModifiers: { activeRelics: [[], []], statRelics: [[], []] },
  });
  const activates = [zones[0][L.HAND][0]];
  const prompt = {
    type: M.SELECT_IDLECMD,
    player: seat,
    summons: [],
    monster_sets: [],
    activates,
    spell_sets: [],
    special_summons: [],
    pos_changes: [],
    to_bp: true,
    to_ep: true,
  };
  return smartContext(e, seat, L, prompt).activation(activates[0]);
}

for (const seat of [0, 1]) {
  describe(`human replay rules Dec 25 (seat ${seat})`, () => {
    const duel = (more) => ({ player: seat, phase: DRAW, ...more });
    const holds = (name, more) =>
      humanTimingHold(duel(more), seat, { location: L.SZONE }, name, false, L);

    it("a Set Mystical Space Typhoon or Dust Tornado waits for our Main Phase 1", () => {
      expect(holds("Mystical Space Typhoon")).toBe(true);
      expect(holds("Dust Tornado")).toBe(true);
      expect(holds("Dust Tornado", { phase: MAIN1 })).toBe(false);
      // Controls: their turn, an answer to a chain link, another card.
      expect(holds("Dust Tornado", { player: 1 - seat })).toBe(false);
      expect(holds("Dust Tornado", { player: 1 - seat, phase: END })).toBe(
        false,
      );
      expect(
        holds("Mystical Space Typhoon", { activeChain: [{ code: 1 }] }),
      ).toBe(false);
      expect(holds("Jar of Greed")).toBe(false);
    });

    it("the weakest attacker goes first into an empty field with a Set card", () => {
      const pick = (more) =>
        probeOrderPick({}, seat, {
          attackers: [
            { i: 0, power: 2500 },
            { i: 1, power: 1200 },
            { i: 2, power: 1900 },
          ],
          theirBack: [null, { position: SET }],
          chosen: 0,
          ...more,
        });
      expect(pick()).toBe(1);
      // Controls: no Set card, already the weakest, a lone attacker.
      expect(pick({ theirBack: [{ position: FACE_UP }] })).toBe(-1);
      expect(pick({ chosen: 1 })).toBe(-1);
      expect(pick({ attackers: [{ i: 0, power: 2500 }] })).toBe(-1);
    });

    it("an attacker that pays to attack stays in hand while another one wins its battle", () => {
      const e = { cards: new Map(cards.map((c) => [c.id, c])), data };
      const smart = { projectedAttack: (c) => data[c.code].attack };
      const option = (name) => ({ c: { code: cardId(name) }, name });
      const force = option("Goblin Attack Force"),
        elf = option("Gemini Elf");
      const pick = (chosen, threat) =>
        drawbackLast(e, seat, smart, {
          options: () => [force, elf],
          chosen,
          threat,
        });
      expect(pick(force, 1500)).toBe(elf);
      expect(pick(force, 2000)).toBe(force); // control: Gemini Elf (1900) would lose
      expect(pick(elf, 1500)).toBe(elf);
      expect(pick(undefined, 0)).toBe(undefined);
    });

    it("Giant Trunade waits until we lead on ATK", () => {
      const holds = (ours, theirs) =>
        trunadeHold(
          {
            player: seat,
            query: (side) => [
              null,
              { position: ATTACK, attack: side === seat ? ours : theirs },
            ],
          },
          seat,
          L,
        );
      expect(holds(1500, 2400)).toBe(true);
      expect(holds(0, 0)).toBe(true);
      expect(holds(2400, 1500)).toBe(false);
    });

    it("Change of Heart waits for an attacker of ours", () => {
      const attacker = { position: ATTACK, attack: 1800 };
      expect(heartHold({}, seat, [], false)).toBe(true);
      expect(heartHold({}, seat, [{ position: SET, attack: 0 }], false)).toBe(
        true,
      );
      expect(heartHold({}, seat, [attacker], false)).toBe(false);
      expect(heartHold({}, seat, [], true)).toBe(false); // it wins the Duel or pays a Tribute
    });

    it("Swords of Revealing Light is cast in Main Phase 1", () => {
      const value = (more) =>
        handValue(seat, {
          hand: ["Swords of Revealing Light", "Kuriboh"],
          enemy: ["Kuriboh"],
          ...more,
        });
      expect(value()).toBeGreaterThan(0);
      expect(value({ rules: { swordsFirst: false } })).toBeLessThan(0);
      expect(value({ enemy: [] })).toBeLessThan(0);
    });

    it("Reload redraws a hand without a monster to Normal Summon", () => {
      const value = (...rest) => handValue(seat, { hand: ["Reload", ...rest] });
      expect(value("Raigeki", "Dark Hole", "Blue-Eyes White Dragon")).toBe(70);
      expect(value("Raigeki", "Dark Hole", "Gemini Elf")).toBeLessThan(0);
    });

    it("a sim can switch a rule per seat; otherwise the default applies", () => {
      const cpuReviewRules = {
        probeOrder: seat ? [true, false] : [false, true],
      };
      expect(humanRule({ cpuReviewRules }, seat, "probeOrder")).toBe(false);
      expect(humanRule({}, seat, "probeOrder")).toBe(HUMAN_RULES.probeOrder);
    });
  });
}
