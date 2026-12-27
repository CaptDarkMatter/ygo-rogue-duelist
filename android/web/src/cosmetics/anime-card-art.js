// Draws one card in the anime style (Cosmetics › Card Style, user 2026-12-25): the art alone, large, in the anime
// frame of its card type, with Level stars, the Attribute and ATK/DEF for monsters. Spells and Traps show their icon,
// which their frame already has, and the symbol of their kind (Continuous, Quick-Play, ...). A randomized card gets the
// standard style's rainbow, a Token the Normal frame in grey (2026-12-27). The frames are MOMMOS's (Discord, "Anime Style Card Art"), in
// assets/anime-card-frames/<kind>.webp at the drawn size.
// Used by anime-cards.js, which caches the pictures; drawAnimeCard, animeFrameKind, frameFile and tokenFrame are the exports.
import {
  ART_WASH,
  rainbowFrame,
  rainbowWash,
  randomMarker,
} from "../cards/randomized-card-art.js";
import { CARD_TYPE_SYMBOLS, SYMBOL_BOX } from "../cards/card-type-symbols.js";

// The picture's size (pixels): 1.5x the 288x420 scans, like the translated pictures (localized-cards.js).
const ANIME_WIDTH = 432;
const ANIME_HEIGHT = 630;
// Fractions of the frame (measured on MOMMOS's 742x1077 frames): the transparent art window [x0, y0, x1, y1].
const WINDOW = [17 / 742, 16 / 1077, 725 / 742, 725 / 1077];
// The art box of the game's scans (square, inside its thin border): left and side as fractions of the scan's width,
// top as a fraction of its height.
const SCAN_ART_LEFT = 0.123;
const SCAN_ART_TOP = 0.184;
const SCAN_ART_SIDE = 0.754;
// The art is drawn this many pixels past the window on each side, so no gap shows under the frame's edge.
const ART_BLEED = 2;
// Level stars: row centre (fraction of height), star diameter and step (fractions of width). The row is centred on the
// card, as the anime prints it (user, 2026-12-25, from a Tag Force card); a long row never passes STAR_RIGHT, just
// left of the Attribute.
const STAR_ROW_Y = 828 / 1077;
const STAR_SIZE = 44 / 742;
const STAR_STEP = 47 / 742;
const STAR_RIGHT = 590 / 742;
const MAX_STARS = 12;
// Attribute disc: centre and radius (fractions of width / height as named).
const ATTRIBUTE_X = 642 / 742;
const ATTRIBUTE_R = 36 / 742;
// ATK and DEF: centres of the two boxes' light insides (x 70-332 and 412-676, y 898-1013 of the 742x1077 frame).
const ATK_X = 201 / 742;
const DEF_X = 544 / 742;
const STAT_Y = 955.5 / 1077;
// Stat digits: font size and the widest they may be (fractions of width).
// Stat digits fill most of their box, as on the anime cards (user, 2026-12-25).
const STAT_SIZE = 128 / 742;
const STAT_MAX_WIDTH = 236 / 742;
// The card-name typeface (Matrix small caps, as on the card titles; user, 2026-12-25).
const STAT_FONT = '"YGO Matrix SC","Times New Roman",Georgia,serif';
const INK = "#1a120a";
// EDOPro TYPE_* flags.
const TYPE_SPELL = 0x2;
const TYPE_TRAP = 0x4;
const TYPE_EFFECT = 0x20;
const TYPE_FUSION = 0x40;
const TYPE_RITUAL = 0x80;
const TYPE_SYNCHRO = 0x2000;
const TYPE_TOKEN = 0x4000;
const TYPE_XYZ = 0x800000;
const TYPE_LINK = 0x4000000;
// The Spell and Trap kinds with a symbol of their own (card-type-symbols.js).
const TYPE_SYMBOLS = [
  [0x10000, "quick-play"],
  [0x20000, "continuous-spell"],
  [0x40000, "equip"],
  [0x80000, "field"],
  [0x100000, "counter"],
  [TYPE_RITUAL, "ritual-spell"],
];
// That symbol's disc, right of the frame's own Spell/Trap icon: centre and radius (fractions of width / height).
const SYMBOL_X = 0.7;
const SYMBOL_Y = 0.842;
const SYMBOL_R = 0.062;
// The symbol's size inside its disc, as a share of the disc's width.
const SYMBOL_FILL = 0.72;
// The "?" of a randomized card: its centre, in from the art window's top right corner (fraction of width).
const MARKER_INSET = 0.06;
const MARKER_FONT = "YGO Matrix SC";
// The colour a Token's frame takes: the grey of the printed Token cards.
const TOKEN_GREY = "#808080";
// Level is the low byte; Pendulum Scales sit in the higher bytes.
const LEVEL_MASK = 0xff;
// ATK/DEF below zero is "?" (Slifer, Ra).
const UNKNOWN_STAT = 0;
// Matrix SC draws "?" at small-caps height; this brings it to the digits' height.
const UNKNOWN_SCALE = 1.5;
// The Egyptian Gods (card ids) have their own frames.
const GOD_FRAMES = { 10000000: "obelisk", 10000010: "ra", 10000020: "slifer" };
// EDOPro ATTRIBUTE_* flags -> the anime's kanji and disc colours [light, dark].
const ATTRIBUTES = {
  0x1: ["地", "#a27a46", "#4d3519"], // EARTH
  0x2: ["水", "#5aa0ec", "#173f86"], // WATER
  0x4: ["炎", "#f0604a", "#7d1209"], // FIRE
  0x8: ["風", "#6cc57a", "#155e27"], // WIND
  0x10: ["光", "#f1d77c", "#8c6a12"], // LIGHT
  0x20: ["闇", "#a46ccc", "#3b1658"], // DARK
  0x40: ["神", "#7a7a7a", "#151515"], // DIVINE
};
const KANJI_FONT =
  '"Noto Sans CJK JP","Noto Sans JP","Yu Gothic","Meiryo","Hiragino Sans",serif';

// The frame a card uses: "token" (tokenFrame) or one of the files in assets/anime-card-frames.
export function animeFrameKind(card) {
  const type = Number(card?.data?.type) || 0;
  if (GOD_FRAMES[card?.id]) return GOD_FRAMES[card.id];
  if (type & TYPE_SPELL) return "spell";
  if (type & TYPE_TRAP) return "trap";
  if (type & TYPE_FUSION) return "fusion";
  if (type & TYPE_RITUAL) return "ritual";
  if (type & TYPE_SYNCHRO) return "synchro";
  if (type & TYPE_XYZ) return "xyz";
  if (type & TYPE_TOKEN) return "token";
  return type & (TYPE_EFFECT | TYPE_LINK) ? "effect" : "normal";
}

// The file a frame is loaded from; a Token's is made from the Normal one.
export const frameFile = (kind) => (kind === "token" ? "normal" : kind);

// The Token frame: the Normal Monster frame without its colour. Drawn once, then kept (anime-cards.js). Blend modes
// rather than ctx.filter, which the Linux app's WebKit lacks.
export function tokenFrame(normalFrame) {
  const canvas = document.createElement("canvas");
  canvas.width = ANIME_WIDTH;
  canvas.height = ANIME_HEIGHT;
  const ctx = canvas.getContext("2d");
  const drawFrame = () =>
    ctx.drawImage(normalFrame, 0, 0, ANIME_WIDTH, ANIME_HEIGHT);
  drawFrame();
  ctx.globalCompositeOperation = "saturation";
  ctx.fillStyle = TOKEN_GREY;
  ctx.fillRect(0, 0, ANIME_WIDTH, ANIME_HEIGHT);
  // The fill also covered the art window; only the frame's own pixels stay.
  ctx.globalCompositeOperation = "destination-in";
  drawFrame();
  return canvas;
}

// Draws the card on canvas from its scan (the art) and its frame picture, both loaded images; returns the canvas.
export function drawAnimeCard(canvas, { card, scan, frame }) {
  canvas.width = ANIME_WIDTH;
  canvas.height = ANIME_HEIGHT;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  drawArt(ctx, scan);
  if (card.randomized) rainbowWash(ctx, artWindow(), ART_WASH);
  ctx.drawImage(frame, 0, 0, ANIME_WIDTH, ANIME_HEIGHT);
  const type = Number(card.data?.type) || 0;
  if (type & (TYPE_SPELL | TYPE_TRAP)) drawTypeSymbol(ctx, type);
  else drawMonsterFacts(ctx, card, type);
  if (card.randomized) drawRandomLook(ctx);
  return canvas;
}

// The frame's art window in pixels, [x0, y0, x1, y1].
const artWindow = () => [
  WINDOW[0] * ANIME_WIDTH,
  WINDOW[1] * ANIME_HEIGHT,
  WINDOW[2] * ANIME_WIDTH,
  WINDOW[3] * ANIME_HEIGHT,
];

// Level, Attribute, ATK and DEF. A Token's record has them beside its data, not in it (content.tokenCards).
function drawMonsterFacts(ctx, card, type) {
  const { level, attribute, attack, defense } = card.data || {};
  if (!(type & TYPE_LINK)) drawStars(ctx, (level ?? card.level) & LEVEL_MASK);
  drawAttribute(ctx, Number(attribute) || 0);
  drawStat(ctx, ATK_X, attack ?? card.atk);
  // A Link Monster has no DEF.
  if (!(type & TYPE_LINK)) drawStat(ctx, DEF_X, defense ?? card.defense);
}

// A randomized card's rainbow edge and "?", as on the standard card.
function drawRandomLook(ctx) {
  const [, top, right] = artWindow(),
    inset = MARKER_INSET * ANIME_WIDTH;
  randomMarker(ctx, right - inset, top + inset, ANIME_WIDTH, MARKER_FONT);
  rainbowFrame(ctx, ANIME_WIDTH, ANIME_HEIGHT);
}

// The Spell or Trap's kind as a white symbol on a dark disc (Normal Spells and Traps have none).
function drawTypeSymbol(ctx, type) {
  const kind = TYPE_SYMBOLS.find(([flag]) => type & flag)?.[1],
    symbol = CARD_TYPE_SYMBOLS[kind];
  if (!symbol) return;
  const radius = SYMBOL_R * ANIME_WIDTH,
    scale = (2 * radius * SYMBOL_FILL) / SYMBOL_BOX,
    path = new Path2D(symbol.path);
  ctx.save();
  ctx.translate(SYMBOL_X * ANIME_WIDTH, SYMBOL_Y * ANIME_HEIGHT);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#f4ead0";
  ctx.stroke();
  ctx.scale(scale, scale);
  ctx.translate(-SYMBOL_BOX / 2, -SYMBOL_BOX / 2);
  ctx.fillStyle = ctx.strokeStyle = "#ffffff";
  if (symbol.stroke) {
    ctx.lineWidth = symbol.stroke;
    ctx.stroke(path);
  } else ctx.fill(path);
  ctx.restore();
}

// The scan's square art box, stretched over the frame's window.
function drawArt(ctx, scan) {
  const side = scan.naturalWidth * SCAN_ART_SIDE,
    x = WINDOW[0] * ANIME_WIDTH - ART_BLEED,
    y = WINDOW[1] * ANIME_HEIGHT - ART_BLEED,
    w = (WINDOW[2] - WINDOW[0]) * ANIME_WIDTH + 2 * ART_BLEED,
    h = (WINDOW[3] - WINDOW[1]) * ANIME_HEIGHT + 2 * ART_BLEED;
  ctx.drawImage(
    scan,
    scan.naturalWidth * SCAN_ART_LEFT,
    scan.naturalHeight * SCAN_ART_TOP,
    side,
    side,
    x,
    y,
    w,
    h,
  );
}

// The anime's round orange-red Level stars, centred above the ATK/DEF boxes.
function drawStars(ctx, level) {
  const count = Math.min(level, MAX_STARS),
    radius = (STAR_SIZE * ANIME_WIDTH) / 2,
    step = STAR_STEP * ANIME_WIDTH,
    y = STAR_ROW_Y * ANIME_HEIGHT,
    rowWidth = (count - 1) * step + 2 * radius,
    right = Math.min((ANIME_WIDTH + rowWidth) / 2, STAR_RIGHT * ANIME_WIDTH);
  for (let i = 0; i < count; i++) {
    const x = right - radius - (count - 1 - i) * step;
    const glow = ctx.createRadialGradient(
      x - radius * 0.3,
      y - radius * 0.35,
      radius * 0.1,
      x,
      y,
      radius,
    );
    glow.addColorStop(0, "#ffe7a0");
    glow.addColorStop(0.45, "#f26a1b");
    glow.addColorStop(1, "#8d1c05");
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = glow;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#4a1203";
    ctx.stroke();
  }
}

// The Attribute as a shaded disc with its kanji, as the anime prints it.
function drawAttribute(ctx, attribute) {
  const look = ATTRIBUTES[attribute];
  if (!look) return;
  const [kanji, light, dark] = look,
    radius = ATTRIBUTE_R * ANIME_WIDTH,
    x = ATTRIBUTE_X * ANIME_WIDTH,
    y = STAR_ROW_Y * ANIME_HEIGHT;
  const shade = ctx.createRadialGradient(
    x - radius * 0.35,
    y - radius * 0.4,
    radius * 0.1,
    x,
    y,
    radius,
  );
  shade.addColorStop(0, light);
  shade.addColorStop(1, dark);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#f4ead0";
  ctx.stroke();
  ctx.font = `700 ${Math.round(radius * 1.25)}px ${KANJI_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(0,0,0,.6)";
  ctx.strokeText(kanji, x, y + 1);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(kanji, x, y + 1);
}

// One ATK or DEF number centred in its box; "?" below zero.
function drawStat(ctx, centreX, value) {
  const number = Number(value),
    text =
      number < UNKNOWN_STAT
        ? "?"
        : String(Number.isFinite(number) ? number : 0),
    size = STAT_SIZE * ANIME_WIDTH * (text === "?" ? UNKNOWN_SCALE : 1),
    maxWidth = STAT_MAX_WIDTH * ANIME_WIDTH;
  ctx.font = `${Math.round(size)}px ${STAT_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = INK;
  // Centred on the drawn digits themselves: "middle" centres the font's em box, which sits the digits low.
  const ink = ctx.measureText(text),
    y =
      STAT_Y * ANIME_HEIGHT +
      (ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) / 2;
  ctx.fillText(text, centreX * ANIME_WIDTH, y, maxWidth);
}
