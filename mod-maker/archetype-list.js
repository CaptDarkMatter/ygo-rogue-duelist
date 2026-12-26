// The Cards page's "Archetypes" list: the mod's own archetypes with their set codes (a modder saw the code only inside the
// "New archetype…" dialog), and a window for each with its cards. Real cards of the game join an archetype there too
// (user, Dec 26), on top of the archetypes they are in already. Used by card-studio.js.
import {
  addedToCard,
  allChanges,
  cardArchetypes,
  isCode,
  ownArchetypes,
  ownArchetypeCode,
} from "./archetypes.js";
import { cardPicker } from "./card-picker.js";
import { el, markChanged } from "./form.js";
import { icon } from "./icons.js";
import { game, newArchetype } from "./schemas.js";
import { file } from "./store.js";
import { ask, toast } from "./ui.js";

const cardsFile = () => file("cards/cards.json");
const hex = (code) => "0x" + code.toString(16);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const modCard = (id) =>
  (cardsFile().add || []).find((card) => Number(card.id) === Number(id));
const gameCardName = (id) =>
  game.cards.find((row) => row[0] === Number(id))?.[1] || `Card ${id}`;
// A card's own list of picked archetypes holds this one (by name, or by its set code).
const picks = (holder, name) =>
  (Array.isArray(holder?.archetypes) ? holder.archetypes : []).filter(
    (picked) =>
      (isCode(picked) ? Number(picked) : ownArchetypeCode(picked)) ===
      ownArchetypeCode(name),
  );
function take(holder, name) {
  const gone = picks(holder, name);
  holder.archetypes = holder.archetypes.filter((x) => !gone.includes(x));
  if (!holder.archetypes.length) delete holder.archetypes;
}

// The cards put in the archetype, the mod's and the game's: [card ID].
export function pickedCards(name) {
  return [
    ...(cardsFile().add || []).filter((card) => picks(card, name).length),
    ...allChanges()
      .filter(([, change]) => picks(change, name).length)
      .map(([id]) => ({ id })),
  ].map((card) => Number(card.id));
}
// The mod's cards that are in it by their name alone.
const namedCards = (name) =>
  (cardsFile().add || []).filter(
    (card) =>
      !picks(card, name).length &&
      cardArchetypes(card).some(
        (entry) => entry.code === ownArchetypeCode(name) && !entry.dropped,
      ),
  );
// Puts a card in the archetype; false when a game card has no room for one more (EDOPro keeps 4 set codes).
export function putIn(name, id) {
  const own = modCard(id);
  if (own) {
    own.archetypes = [...(own.archetypes || []), name];
    return true;
  }
  const change = cardsFile().change?.[id] || {},
    archetypes = [...(change.archetypes || []), name];
  if (addedToCard(id, { ...change, archetypes }).left.length) return false;
  (cardsFile().change ??= {})[id] = { ...change, archetypes };
  return true;
}
export function takeOut(name, id) {
  const own = modCard(id);
  if (own) return take(own, name);
  const changes = cardsFile().change,
    change = changes?.[id];
  if (!change) return;
  take(change, name);
  if (!Object.keys(change).length) delete changes[id]; // nothing else was changed on it
}
// Takes the archetype out of the mod: its name, its set code and every card's pick of it.
export function removeArchetype(name) {
  for (const id of pickedCards(name)) takeOut(name, id);
  const data = cardsFile(),
    key = name.toLowerCase();
  if (Array.isArray(data.archetypes))
    data.archetypes = data.archetypes.filter(
      (entry) =>
        String(typeof entry === "string" ? entry : (entry?.name ?? ""))
          .trim()
          .toLowerCase() !== key,
    );
  if (!data.archetypes?.length) delete data.archetypes;
}
// Keeps an archetype no card has yet: its name goes in the mod's list.
function keep(name) {
  if (ownArchetypes().some(([, own]) => own === name)) return;
  const data = cardsFile();
  data.archetypes = [...(data.archetypes || []), name];
}

async function copyCode(code) {
  try {
    await navigator.clipboard.writeText(hex(code));
    toast(`Copied ${hex(code)}.`, { level: "ok" });
  } catch {
    toast(`The set code is ${hex(code)}.`);
  }
}

// One archetype's window: its set code, and its cards to add or take out.
async function openArchetype(name, rerender) {
  const code = ownArchetypeCode(name),
    named = namedCards(name);
  const group = {
    label: `Cards in "${name}"`,
    short: "",
    ids: () => pickedCards(name),
    add: (id) => {
      if (!putIn(name, id))
        toast(
          `"${gameCardName(id)}" is in 4 archetypes already, the most a card can have.`,
          { level: "error" },
        );
    },
    remove: (id) => takeOut(name, id),
  };
  const choice = await ask({
    title: `"${name}"`,
    text: [
      el(
        "div",
        { class: "archetype-code" },
        el("span", { text: "Set code" }),
        el("code", { text: hex(code) }),
        el(
          "button",
          {
            type: "button",
            title: "Copy the set code",
            onclick: () => copyCode(code),
          },
          icon("copy"),
          el("span", { text: "Copy" }),
        ),
        el("small", {
          class: "hint",
          text: `In a Lua script: c:IsSetCard(${hex(code)})`,
        }),
      ),
      "Add any card, the game's too: a game card keeps the archetypes it has and is in this one as well while your mod is on.",
      named.length
        ? `In it by their name: ${named.map((card) => card.name).join(", ")}.`
        : null,
      cardPicker({
        groups: [group],
        onChange: markChanged,
        empty: "No cards picked yet: add some from All cards.",
      }),
    ],
    buttons: [
      { label: "Remove it", value: "remove", kind: "danger" },
      { label: "Change its set code…", value: "code" },
      { label: "Done", value: "done", kind: "primary" },
    ],
  });
  if (choice === "code" && (await newArchetype(name))) markChanged();
  if (choice === "remove") {
    const sure = await ask({
      title: `Remove "${name}"?`,
      text: "Its cards stay in the mod but are no longer in it. Cards whose name holds it leave it too. Effects and relics that name it are not changed.",
      buttons: [
        { label: "Cancel", value: false },
        { label: "Remove it", value: true, kind: "danger" },
      ],
    });
    if (sure) {
      removeArchetype(name);
      markChanged();
    }
  }
  rerender();
}

async function addArchetype(rerender) {
  const made = await newArchetype();
  if (made == null) return;
  if (typeof made === "number") {
    toast(
      "That is one of EDOPro's archetypes: put a game card in it under Changed game cards → Archetypes.",
    );
    return;
  }
  keep(made);
  markChanged();
  rerender();
  await openArchetype(made, rerender);
}

// The list's rows, for the Cards page's left column.
export function archetypeRows(rerender) {
  const own = ownArchetypes();
  return [
    el(
      "div",
      { class: "card-list-head" },
      icon("deck"),
      el("strong", { text: "Archetypes" }),
      el("span", { class: "count", text: String(own.length || "") }),
    ),
    ...own.map(([code, name]) => {
      const count = pickedCards(name).length + namedCards(name).length;
      return el(
        "button",
        {
          type: "button",
          class: "card-row archetype-row",
          title: "Its set code and its cards",
          onclick: () => openArchetype(name, rerender),
        },
        el(
          "span",
          { class: "card-row-text" },
          el("strong", { text: name }),
          el("small", { text: `${hex(code)} · ${plural(count, "card")}` }),
        ),
      );
    }),
    el(
      "button",
      {
        type: "button",
        class: "add",
        onclick: () => addArchetype(rerender),
      },
      icon("plus"),
      el("span", { text: "New archetype" }),
    ),
  ];
}
