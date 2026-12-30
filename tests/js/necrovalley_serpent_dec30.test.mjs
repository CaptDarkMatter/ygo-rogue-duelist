// Necrovalley negates Sinister Serpent's own effect, as the current ruling says (flag 64, user 2026-12-30), in the real
// duel engine: the effect activates, but the card stays in the Graveyard. Other cards that move themselves still can.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import {
  MobileDuel,
  M,
  R,
  I,
  B,
  L,
} from "../../android/web/src/engine/duel.js";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const read = (p) =>
  fs.readFileSync(path.join(ROOT, p), "utf8").replace(/^\uFEFF/, "");
const json = (p) => JSON.parse(read(p));
const meta = json("android/web/public/content.json");
const id = (name) => meta.cards.find((c) => c.name === name).id;
const ELF = id("Mystical Elf");
const SERPENT = id("Sinister Serpent");
const BEHEMOTH = id("Twin-Headed Behemoth");
const NECROVALLEY = id("Necrovalley");
const DECK = 40;
const LP = 8000;
const START_HAND = 3; // below the hand limit, so nothing is discarded in the End Phase

const duel = await new MobileDuel([
  ...meta.cards,
  ...(meta.tokenCards || []),
]).init([
  json("android/web/public/engine-data.json"),
  {
    ...json("android/web/public/scripts.json"),
    [`c${NECROVALLEY}.lua`]: read("card-scripts/pre-errata/c511002998.lua"),
  },
]);
const holds = (loc, code) =>
  duel.query(0, loc).filter((c) => c?.code === code).length;

/** Plays turn 1 with every optional effect used. setup: Lua run as the duel starts. Returns the activated cards. */
function playTurn(setup) {
  duel.start(
    Array(DECK).fill(ELF),
    Array(DECK).fill(ELF),
    LP,
    LP,
    START_HAND,
    START_HAND,
    [],
    [],
    `local s=Effect.GlobalEffect() s:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) s:SetCode(EVENT_PHASE_START|PHASE_DRAW) s:SetOperation(function(e) e:Reset() ${setup} end) Duel.RegisterEffect(s,0)`,
  );
  const activated = [];
  for (let i = 0; i < 300 && duel.pending && duel.turn <= 1; i++) {
    const m = duel.pending;
    if (m.type === M.SELECT_EFFECTYN) {
      activated.push(m.code);
      duel.respond({ type: R.SELECT_EFFECTYN, yes: true });
    } else if (m.type === M.SELECT_CHAIN && m.selects.length) {
      activated.push(m.selects[0].code);
      duel.respond({ type: R.SELECT_CHAIN, index: 0 });
    } else if (m.type === M.SELECT_IDLECMD)
      duel.respond({ type: R.SELECT_IDLECMD, action: I.TO_EP, index: null });
    else if (m.type === M.SELECT_BATTLECMD)
      duel.respond({ type: R.SELECT_BATTLECMD, action: B.TO_EP, index: null });
    else duel.respond(duel.auto());
  }
  expect(duel.errors.filter((x) => String(x).trim())).toEqual([]);
  return activated;
}
const serpentInGrave = `Duel.SendtoGrave(Duel.CreateToken(0,${SERPENT}),REASON_RULE)`;
const behemothDestroyed = `local b=Duel.CreateToken(0,${BEHEMOTH}) Duel.MoveToField(b,0,0,LOCATION_MZONE,POS_FACEUP_ATTACK,true) Duel.Destroy(b,REASON_EFFECT)`;
const necrovalleyOf = (player) =>
  `Duel.MoveToField(Duel.CreateToken(${player},${NECROVALLEY}),${player},${player},LOCATION_FZONE,POS_FACEUP,true)`;

it("Sinister Serpent returns to the hand without Necrovalley", () => {
  expect(playTurn(serpentInGrave)).toContain(SERPENT);
  expect(holds(L.HAND, SERPENT)).toBe(1);
});

it.each([
  ["your", 0],
  ["the opponent's", 1],
])("under %s Necrovalley it activates but stays in the GY", (_, player) => {
  const activated = playTurn(`${serpentInGrave} ${necrovalleyOf(player)}`);
  expect(activated).toContain(SERPENT);
  expect(holds(L.HAND, SERPENT)).toBe(0);
  expect(holds(L.GRAVE, SERPENT)).toBe(1);
});

it("Twin-Headed Behemoth still returns itself under Necrovalley", () => {
  playTurn(`${behemothDestroyed} ${necrovalleyOf(1)}`);
  expect(holds(L.MZONE, BEHEMOTH)).toBe(1);
});
