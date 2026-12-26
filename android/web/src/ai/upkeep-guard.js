// Sacrifices Must Be Made (shadow relic, relics_dec26, 2026-12-26): during each End Phase the turn player sends 1 card they
// control to the GY, or loses. The CPU never ends its turn with an empty field while it can still put a card there,
// even a weak one (the user: "even if it means doing something like summoning an exodia piece or setting a normal
// spell"). duel.js auto() runs this after the CPU picked its move, so it only changes a move that would lose.
import { L, M, R, I, B } from "../engine/engine.js";

export const SACRIFICE_RELIC = "cursed_sacrifices_must_be_made";

// What puts a card on the field, cheapest first: a Set monster or Set Spell/Trap keeps the rest of the hand.
const IDLE_PLACES = [
  ["monster_sets", I.SELECT_MONSTER_SET],
  ["spell_sets", I.SELECT_SPELL_SET],
  ["summons", I.SELECT_SUMMON],
  ["special_summons", I.SELECT_SPECIAL_SUMMON],
];

const relicOn = (duel) =>
  [0, 1].some((side) =>
    (duel.aiModifiers?.activeRelics?.[side] || []).includes(SACRIFICE_RELIC),
  );

const fieldCount = (duel, side) =>
  [L.MZONE, L.SZONE].reduce(
    (total, location) =>
      total + duel.query(side, location).filter((c) => c && c.code).length,
    0,
  );

/** The CPU's move under Sacrifices Must Be Made: `decision` itself, or a move that keeps a card on its field. */
export function keepSacrifice(duel, m, decision) {
  // From Main Phase 1 the Battle Phase may end the turn too: when the opponent goes first, its first Battle Phase is
  // skipped (the coin toss in passives.script) and the turn goes straight to the End Phase (relic stress sim 2026-12-26).
  const idleEnding =
    m?.type === M.SELECT_IDLECMD &&
    (decision?.action === I.TO_EP || decision?.action === I.TO_BP);
  const ending =
    idleEnding ||
    (m?.type === M.SELECT_BATTLECMD && decision?.action === B.TO_EP);
  if (!ending || !relicOn(duel) || fieldCount(duel, m.player) > 0)
    return decision;
  if (idleEnding) {
    const place = IDLE_PLACES.find(([list]) => m[list]?.length);
    return place
      ? { type: R.SELECT_IDLECMD, action: place[1], index: 0 }
      : decision;
  }
  // From the Battle Phase, Main Phase 2 still lets it Set or Summon something.
  if (m.type === M.SELECT_BATTLECMD && decision?.action === B.TO_EP && m.to_m2)
    return { type: R.SELECT_BATTLECMD, action: B.TO_M2, index: null };
  return decision;
}
