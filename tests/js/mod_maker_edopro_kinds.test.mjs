// The Maker's card list from EDOPro: Synchro and Xyz Monsters can be added by name, by ID and in deck files (PipeBomb and
// Farn Magi on Discord, Dec 28: none was found), and Pendulum and Link Monsters are refused with the reason.
import fs from "node:fs";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ROOT } from "./helpers/block_duel.mjs";
import { loadMaker } from "./helpers/maker_blocks.mjs";

const TIMEOUT = 60000;
const LANCEA = 96402918; // a Synchro Monster
const UTOPIA = 84013237; // Number 39: Utopia, an Xyz Monster
const DECODE_TALKER = 1861629; // a Link Monster
const ODD_EYES = 16178681; // Odd-Eyes Pendulum Dragon
const NOBODY = 999999999;
const NO_FIELD = "the duel field has no Pendulum Zones or Link Arrows yet";
const deckFile = (text) => ({ name: "test.ydk", text: async () => text });
let maker;
beforeAll(async () => {
  maker = await loadMaker();
  // The Maker's own data files; pictures and scripts are "offline", so the Maker does without them.
  vi.stubGlobal("fetch", async (url) => {
    if (!String(url).startsWith("data/")) throw Error("offline");
    const text = fs.readFileSync(path.join(ROOT, "mod-maker", url), "utf8");
    return new Response(text);
  });
}, TIMEOUT);
beforeEach(() => {
  maker.store.project.files["cards/cards.json"] = { add: [] };
});

describe("EDOPro's card list in the Maker", () => {
  it("has the Synchro and Xyz Monsters, and no Pendulum or Link Monster", async () => {
    const cards = await maker.edopro.edoproCards();
    expect(maker.edopro.edoproCard(cards.get(LANCEA))).toMatchObject({
      name: "Lancea, Ancestral Dragon of the Ice Mountain",
      type: "Synchro Monster",
      level: 10,
      atk: 3300,
    });
    expect(maker.edopro.edoproCard(cards.get(UTOPIA))).toMatchObject({
      type: "Xyz Monster",
      level: 4, // its Rank
    });
    expect(cards.has(DECODE_TALKER)).toBe(false);
    expect(cards.has(ODD_EYES)).toBe(false);
  });
  it("tells why Pendulum and Link Monsters are not there", () => {
    const kinds = JSON.parse(
      fs.readFileSync(
        path.join(ROOT, "mod-maker/data/edopro-unsupported.json"),
        "utf8",
      ),
    );
    expect(kinds.Link).toContainEqual([DECODE_TALKER, "Decode Talker"]);
    expect(kinds.Pendulum.map(([id]) => id)).toContain(ODD_EYES);
    const words = maker.edopro.deckImportText({
      decks: [{}],
      added: 0,
      got: { pics: 0, scripts: 0, failed: [] },
      unknown: [],
      missing: [],
      refused: [{ id: DECODE_TALKER, name: "Decode Talker", kind: "Link" }],
    });
    expect(words).toContain(
      `Decode Talker (Link) cannot be added: ${NO_FIELD}.`,
    );
  });
});

describe("refused cards in a deck file", () => {
  it("are told apart from cards nobody knows", async () => {
    const result = await maker.edopro.readDeckFiles([
      deckFile(`#main\n${DECODE_TALKER}\n${ODD_EYES}\n${NOBODY}\n`),
    ]);
    expect(result.refused.map((card) => card.kind).sort()).toEqual([
      "Link",
      "Pendulum",
    ]);
    expect(result.unknown).toEqual([NOBODY]);
    expect(result.decks[0].main).toEqual([]);
  });
});
