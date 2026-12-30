// The Mod Maker's merged blocks (block-families.js): every effect block can still be reached from the one block its
// family shows, and saves exactly what it saved as a block of its own. Loose blocks are found and put in an Effect block.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { loadMaker } from "./helpers/maker_blocks.mjs";
import {
  familyEntries,
  familyOf,
  replaceBlock,
} from "../../mod-maker/block-families.js";
import { looseBlocks, wrapLooseBlocks } from "../../mod-maker/loose-blocks.js";

const TIMEOUT = 120000;
const MOST_BLOCKS = 130;
// Where a block of each category goes: [editor, Effect block, slot].
const SLOTS = {
  acts: ["card", "ygo_effect", "acts"],
  conds: ["card", "ygo_effect", "conds"],
  costs: ["card", "ygo_effect", "costs"],
  limits: ["card", "ygo_effect", "limits"],
  relic_when: ["relic", "ygo_relic_effect", "when"],
  relic_if: ["relic", "ygo_relic_effect", "if"],
  relic_do: ["relic", "ygo_relic_effect", "do"],
};
const data = JSON.parse(
  readFileSync("mod-maker/data/block-families.json", "utf8"),
);
const game = JSON.parse(readFileSync("mod-maker/data/game-data.json", "utf8"));
const rowsOf = (category) =>
  category.startsWith("relic_")
    ? game.relicBlocks[category.slice("relic_".length)]
    : game.blocks[category];
const keysOf = (family) => Object.values(family.menus).flat();

let maker, blockly;
beforeAll(async () => {
  maker = await loadMaker();
  blockly = globalThis.Blockly;
  maker.editor.roundTrip("card", { effects: [] });
}, TIMEOUT);

// An Effect block with one block in its slot; returns that block.
function open(workspace, category, entry) {
  const [, type, slot] = SLOTS[category];
  const effect = blockly.serialization.blocks.append(
    { type, inputs: { [slot]: { block: entry } } },
    workspace,
  );
  return effect.getInputTargetBlock(slot);
}
const saved = (category, workspace) =>
  JSON.stringify(maker.editor.readWorkspace(SLOTS[category][0], workspace));
const plainEntry = (category, key) => {
  const { type, fields, inputs } = maker.editor.blockEntry(
    category,
    rowsOf(category).find((row) => row.key === key),
  );
  return { type, fields, inputs };
};

describe("block families", () => {
  it("hold every block exactly once", () => {
    for (const category of Object.keys(SLOTS)) {
      const placed = [
        ...data.families[category].flatMap(keysOf),
        ...data.alone[category],
      ];
      expect(placed.toSorted()).toEqual(
        rowsOf(category)
          .map((row) => row.key)
          .toSorted(),
      );
    }
  });

  it("leave a short list", () => {
    const shown = Object.keys(SLOTS).flatMap((category) =>
      familyEntries(category, rowsOf(category), (row) => row).filter(
        (entry) => entry.key,
      ),
    );
    expect(shown.length).toBeLessThan(MOST_BLOCKS);
  });

  it("never name two choices of a menu the same", () => {
    const twice = [];
    for (const category of Object.keys(SLOTS))
      for (const family of data.families[category])
        for (const [group, keys] of Object.entries(family.menus)) {
          const names = keys.map((key) =>
            maker.families.choiceText(category, key),
          );
          names.forEach((name, i) => {
            if (!name || names.indexOf(name) !== i)
              twice.push(`${family.id} / ${group}: ${name}`);
          });
        }
    expect(twice).toEqual([]);
  });

  it.each(Object.keys(SLOTS))(
    "reach every %s block, which saves as before",
    (category) => {
      const wrong = [];
      for (const family of data.families[category]) {
        const start = family.start || keysOf(family)[0];
        for (const key of keysOf(family)) {
          const alone = new blockly.Workspace(),
            merged = new blockly.Workspace();
          open(alone, category, plainEntry(category, key));
          const block = open(merged, category, plainEntry(category, start));
          replaceBlock(blockly, block, key, plainEntry);
          let before, after;
          try {
            before = saved(category, alone);
          } catch (error) {
            before = error.message;
          }
          try {
            after = saved(category, merged);
          } catch (error) {
            after = error.message;
          }
          if (before !== after || !before.includes(key))
            wrong.push({ key, before, after });
          alone.dispose();
          merged.dispose();
        }
      }
      expect(wrong).toEqual([]);
    },
    TIMEOUT,
  );

  it("keep the blocks around it and the settings you changed", () => {
    const workspace = new blockly.Workspace();
    const first = open(workspace, "acts", {
      ...plainEntry("acts", "damage"),
      next: { block: plainEntry("acts", "draw") },
    });
    first.setFieldValue("700", "P_n");
    replaceBlock(blockly, first, "damage_self", plainEntry);
    const [effect] = maker.editor.readWorkspace("card", workspace);
    expect(effect.acts.map((act) => act.k)).toEqual(["damage_self", "draw"]);
    expect(effect.acts[0].n).toBe(700);
    workspace.dispose();
  });

  // Brogrammist (Discord, Dec 30): "a relic that lets you Tribute a WATER monster to discard a specific card". Built
  // from the blocks the lists show; mod_block_relic_cases.mjs plays the same relic.
  it("build the WATER Tribute relic", () => {
    const workspace = new blockly.Workspace();
    const effect = blockly.serialization.blocks.append(
      {
        type: "ygo_relic_effect",
        inputs: {
          when: {
            block: { type: "ygo_relic_when__main_phase" },
          },
          if: {
            block: {
              type: "ygo_relic_if__you_choose",
              next: { block: plainEntry("costs", "tribute_sel") },
            },
          },
          do: { block: plainEntry("acts", "discard_opp_n") },
        },
      },
      workspace,
    );
    const cost = effect.getInputTargetBlock("if").getNextBlock();
    // The "more about the cards" window writes both: the choice and its words.
    cost.setFieldValue('{"attr":"WATER"}', "SEL");
    cost.setFieldValue("WATER monster", "P_filter");
    replaceBlock(
      blockly,
      effect.getInputTargetBlock("do"),
      "discard_from_opp_hand",
      plainEntry,
    );
    const [relic] = maker.editor.readWorkspace("relic", workspace);
    expect(relic.if.map((block) => block.k)).toEqual([
      "you_choose",
      "c:tribute_sel",
    ]);
    expect(relic.if[1].attr).toBe("WATER");
    expect(relic.do.map((block) => block.k)).toEqual([
      "c:discard_from_opp_hand",
    ]);
    expect(maker.editor.relicText([relic])).toMatch(
      /Tribute 1 .*WATER.*discard 1 card from it/,
    );
    workspace.dispose();
  });

  it("know a block of a mod made before", () => {
    expect(familyOf("acts", "destroy_target_opp").label).toBe("Destroy");
  });
});

describe("blocks outside an Effect block", () => {
  it("are found, and go into a new one by their kind", () => {
    const workspace = new blockly.Workspace();
    for (const [category, key] of [
      ["acts", "draw"],
      ["costs", "lp"],
      ["acts", "damage"],
    ])
      blockly.serialization.blocks.append(plainEntry(category, key), workspace);
    expect(looseBlocks(workspace)).toHaveLength(3);
    wrapLooseBlocks(blockly, workspace, "card");
    expect(looseBlocks(workspace)).toHaveLength(0);
    const [effect] = maker.editor.readWorkspace("card", workspace);
    expect(effect.acts.map((act) => act.k).toSorted()).toEqual([
      "damage",
      "draw",
    ]);
    expect(effect.costs.map((cost) => cost.k)).toEqual(["lp"]);
    workspace.dispose();
  });
});
