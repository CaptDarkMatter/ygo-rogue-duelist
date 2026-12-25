// Anime style cards (Cosmetics › Card Style, user 2026-12-25). While the setting is on, every card picture the game
// shows through mobile.js's image(id) (duels, hand, deck editor, packs, shop) becomes its anime-style picture, drawn
// once by anime-card-art.js and kept in Cache Storage, so a device draws each card once. Until a picture is ready the
// standard one shows and is swapped on screen when it lands. "Standard cards" (the default) does nothing here.
// Cost: one card at a time in idle time, like localized-cards.js; a phone takes ~20-40 ms per card.
// Imported by mobile.js: setupAnimeCards, animeImage, warmAnimeCards, refreshAnimeCards, animeCardPreview.
import { animeFrameKind, drawAnimeCard } from "./anime-card-art.js";

// The look is on while <html> has this class (display-options.js sets it from the saved setting).
const ON_CLASS = "anime-cards";
// The two Card Style previews in Cosmetics (mobile.js cardStyleSetting) keep their own pictures.
const PREVIEW_ATTRIBUTE = "data-card-style-preview";
const isOn = () => document.documentElement.classList.contains(ON_CLASS);
// Raise when the drawing changes, so cached pictures are drawn again (5: larger ATK/DEF, centred in their boxes).
const RENDER = 5;
const QUALITY = 0.85; // JPEG quality of the drawn pictures
const CACHE_NAME = "ygo-anime-cards";
const MAX_CACHED = 900; // pictures kept (~25 MB at most)
const MAX_URLS = 300; // blob URLs held in memory
const TRIM_EVERY_PUTS = 50; // the cache is trimmed after this many new pictures
const URGENT_WAIT_MS = 1200; // a card a screen shows waits at most this long for idle time
const IDLE_FALLBACK_MS = 60; // the wait where requestIdleCallback is missing
const FONT_SPEC = '20px "YGO Matrix SC"';
const FNV_OFFSET_BASIS = 0x811c9dc5; // FNV-1a 32-bit start value
const FNV_PRIME = 0x01000193; // FNV-1a 32-bit prime

let cardOf = () => null,
  sourceOf = (id) => `assets/cards/${id}.jpg`,
  standardOf = sourceOf,
  cache = null,
  puts = 0,
  running = false,
  scheduled = false;
const urls = new Map(), // id -> blob URL (insertion order = age)
  failed = new Set(), // cards that cannot be drawn (not retried)
  urgent = new Set(), // wanted by a screen now
  later = new Set(), // the run's deck, drawn in spare time
  frames = new Map(); // frame kind -> Promise of its loaded image

// mobile.js passes {card, source, standard}: the card record by id, the picture to take the art from (the scan, or a
// mod's) and the picture shown without this look (the translated one in another language).
export function setupAnimeCards({ card, source, standard }) {
  cardOf = card;
  sourceOf = source;
  standardOf = standard;
}

// The card's anime picture, or undefined (the caller shows the standard one); schedules it when it is missing.
export function animeImage(id) {
  if (!isOn()) return undefined;
  const url = urls.get(id);
  if (url) return url;
  if (eligible(id) && !urgent.has(id)) {
    later.delete(id);
    urgent.add(id);
    schedule();
  }
  return undefined;
}

// The run's cards, drawn in spare time so the deck editor and the duel find them ready.
export function warmAnimeCards(ids) {
  if (!isOn() || !ids) return;
  for (const raw of ids) {
    const id = Number(raw);
    if (eligible(id) && !urls.has(id) && !urgent.has(id)) later.add(id);
  }
  if (later.size) schedule();
}

// After the setting changes: pictures already on screen switch to the chosen style (drawn ones only; the rest change
// as screens redraw).
export function refreshAnimeCards() {
  if (isOn()) {
    for (const [id, url] of urls) swapOnScreen(id, sourceOf(id), url);
    return;
  }
  const idOf = new Map();
  for (const [id, url] of urls) idOf.set(url, id);
  for (const img of document.images) {
    const id = idOf.get(img.getAttribute("src"));
    if (id !== undefined && !img.hasAttribute(PREVIEW_ATTRIBUTE))
      img.src = standardOf(id);
  }
}

// A card's anime picture for the Cosmetics preview, drawn now whether or not the setting is on.
export async function animeCardPreview(id) {
  await make(id);
  return urls.get(id);
}

const eligible = (id) => id > 0 && !failed.has(id) && !!cardOf(id);

const idle = globalThis.requestIdleCallback
  ? (callback, timeout) =>
      requestIdleCallback(callback, timeout ? { timeout } : undefined)
  : (callback) => setTimeout(callback, IDLE_FALLBACK_MS);
// Starts the draw loop: cards a screen shows within URGENT_WAIT_MS, the deck's warm-up in true idle time.
function schedule() {
  if (scheduled || running) return;
  scheduled = true;
  idle(step, urgent.size ? URGENT_WAIT_MS : 0);
}
// Draws the next card a screen wants, else the next of the run's deck.
async function step() {
  scheduled = false;
  const from = urgent.size ? urgent : later,
    id = from.values().next().value;
  if (id === undefined || !isOn()) return;
  from.delete(id);
  running = true;
  try {
    await make(id);
  } catch (error) {
    failed.add(id);
    console.warn("Anime card picture", id, error?.message || error);
  } finally {
    running = false;
    if (urgent.size || later.size) schedule();
  }
}

// Loads an image and resolves with it once decoded.
const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(Error("Could not load " + src));
    image.src = src;
  });
const frameImage = (kind) => {
  if (!frames.has(kind))
    frames.set(kind, loadImage(`assets/anime-card-frames/${kind}.webp`));
  return frames.get(kind);
};
// FNV-1a over what the picture shows, so a changed card or art gets a new cache entry instead of the old picture.
function hash(text) {
  let hashValue = FNV_OFFSET_BASIS;
  for (let i = 0; i < text.length; i++) {
    hashValue ^= text.charCodeAt(i);
    hashValue = Math.imul(hashValue, FNV_PRIME);
  }
  return (hashValue >>> 0).toString(36);
}
// What the picture depends on: its art and the card's printed facts.
function signature(card, source) {
  const data = card.data || {};
  return [
    RENDER,
    source,
    data.type,
    data.level,
    data.attribute,
    data.attack ?? card.atk,
    data.defense,
  ].join("|");
}

// Produces one card's picture: from Cache Storage when present, else drawn and saved, then swapped on screen.
async function make(id) {
  if (urls.has(id)) return;
  const card = cardOf(id);
  if (!card) throw Error("no card");
  const source = sourceOf(id),
    // Mod pictures are blob: URLs that change every session; they are drawn again instead of cached.
    cacheable = !source.startsWith("blob:"),
    key = `anime-card/${id}-${hash(signature(card, source))}.jpg`;
  cache ??= globalThis.caches
    ? caches.open(CACHE_NAME).catch(() => null)
    : Promise.resolve(null);
  const store = cacheable ? await cache : null;
  let blob = store
    ? await store
        .match(key)
        .then((response) => response?.blob())
        .catch(() => null)
    : null;
  if (!blob) {
    blob = await drawBlob(card, source);
    if (store) await save(store, key, blob);
  }
  if (urls.has(id)) return;
  const url = URL.createObjectURL(blob);
  urls.set(id, url);
  forget(id);
  if (isOn()) swapOnScreen(id, source, url);
}
// Draws the picture and encodes it as a JPEG blob.
async function drawBlob(card, source) {
  const [scan, frame] = await Promise.all([
    loadImage(source),
    frameImage(animeFrameKind(card)),
    document.fonts?.load(FONT_SPEC).catch(() => {}),
  ]);
  const canvas = drawAnimeCard(document.createElement("canvas"), {
    card,
    scan,
    frame,
  });
  const blob = await new Promise((resolve, reject) =>
    canvas.toBlob(
      (encoded) => (encoded ? resolve(encoded) : reject(Error("encode"))),
      "image/jpeg",
      QUALITY,
    ),
  );
  canvas.width = canvas.height = 0;
  return blob;
}
// Stores a picture, trimming the oldest every TRIM_EVERY_PUTS new ones.
async function save(store, key, blob) {
  await store
    .put(key, new Response(blob, { headers: { "Content-Type": "image/jpeg" } }))
    .catch(() => {});
  if (++puts % TRIM_EVERY_PUTS) return;
  const keys = await store.keys().catch(() => []);
  for (const request of keys.slice(0, Math.max(0, keys.length - MAX_CACHED)))
    await store.delete(request).catch(() => {});
}
// Pictures already on screen change over now: the art's source and the standard picture of the card.
function swapOnScreen(id, source, url) {
  const standard = standardOf(id);
  for (const img of document.images) {
    const src = img.getAttribute("src");
    if (
      (src === source || src === standard) &&
      !img.hasAttribute(PREVIEW_ATTRIBUTE)
    )
      img.src = url;
  }
}
// Blob URLs beyond MAX_URLS are released unless a picture on screen still uses them (the cache keeps the bytes).
function forget(keep) {
  if (urls.size <= MAX_URLS) return;
  const shown = new Set();
  for (const img of document.images) shown.add(img.getAttribute("src"));
  for (const [id, url] of urls) {
    if (urls.size <= MAX_URLS) break;
    if (id === keep || shown.has(url)) continue;
    urls.delete(id);
    URL.revokeObjectURL(url);
  }
}
