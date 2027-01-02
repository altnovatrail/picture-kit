import { type Lang, Tongue } from "./lang.ts";
import { isObject, objects } from "./objects.ts";
import { type Pen, textWidth } from "./pen.ts";
import { isObj, type Problems, text, wholeOf } from "./read.ts";
import { coloured, formOf, type Noun, noun, shapesRu, tail } from "./ru.ts";
import { objectsRu } from "./ru-objects.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, textOn } from "./style.ts";
import { byCodeUnit, n, type P, poly } from "./svg.ts";

/**
 * A thing is what stands in a place of a scene: an object of the list, drawn
 * as its emoji; or something the picture draws itself in the palette — a
 * ball, a shape, a card with a number or a letter —; or a "?" where the
 * question asks; or nothing, an empty place.
 */
export type Thing =
  | string
  | { ball: ColorName; label?: string }
  | { shape: ShapeName; color: ColorName; label?: string }
  | { card: string; color?: ColorName }
  | { weight: string }
  | { ask: true }
  | { empty: true };

export const shapeNames = [
  "circle",
  "square",
  "triangle",
  "star",
  "heart",
  "diamond",
  "hexagon",
  "pentagon",
  "oval",
  "cross",
  "moon",
] as const;
export type ShapeName = (typeof shapeNames)[number];

/** A number with a minus or a decimal point, of up to five characters: "-1.5", "0.25", "12.25". */
const signedNumber = /^(?=.{4,5}$)(?:-?(?:0|[1-9]\d*)\.\d+|-[1-9]\d*)$/;

/** isLong tells whether a card holds a number of four or five characters, which takes a wider card. */
export function isLong(card: unknown): boolean {
  if (typeof card !== "string" || card.length <= 3) return false;
  return wholeOf(card) !== undefined || signedNumber.test(card);
}

/**
 * checkThing records what is wrong with a thing at a path. A card holds up to three characters, or
 * a number of up to five: a whole one up to 10 000, or one with a minus or a decimal point.
 */
export function checkThing(value: unknown, path: string, problems: Problems): void {
  if (typeof value === "string") {
    if (!isObject(value)) problems.push(`${path}: "${value}" is not an object of the list`);
    return;
  }
  if (!isObj(value)) {
    problems.push(`${path}: must be an object id or a thing`);
    return;
  }
  if ("ball" in value) {
    if (!isColor(value.ball))
      problems.push(`${path}.ball: must be a colour: ${colorNames.join(", ")}`);
    if (value.label !== undefined) text(value.label, `${path}.label`, problems, 3);
    return;
  }
  if ("shape" in value) {
    if (!(shapeNames as readonly unknown[]).includes(value.shape))
      problems.push(`${path}.shape: must be one of ${shapeNames.join(", ")}`);
    if (!isColor(value.color)) problems.push(`${path}.color: must be a colour`);
    if (value.label !== undefined) text(value.label, `${path}.label`, problems, 3);
    return;
  }
  if ("card" in value) {
    if (!isLong(value.card)) text(value.card, `${path}.card`, problems, 3);
    if (value.color !== undefined && !isColor(value.color))
      problems.push(`${path}.color: must be a colour`);
    return;
  }
  if ("weight" in value) {
    text(value.weight, `${path}.weight`, problems, 8);
    return;
  }
  if (value.ask === true || value.empty === true) return;
  problems.push(`${path}: must be an object id, a ball, a shape, a card, a weight, ask or empty`);
}

/**
 * wordOf names a thing, one or many, for the text that reads a picture: in English the singular for
 * a count of 1 and the plural for any other; in Russian the form the count takes — 1 яблоко, 2
 * яблока, 5 яблок —, the nominative singular when no count is given. A label or a card that holds
 * a word takes its words in the language from the tongue, or from the table of names.
 */
export function wordOf(thing: Thing, count = 1, lang: Lang | Tongue = "en"): string {
  const tongue = typeof lang === "string" ? new Tongue(lang) : lang;
  if (tongue.lang === "ru") return formOf(nounOf(thing, tongue), count);
  const many = count !== 1;
  if (typeof thing === "string") {
    const entry = objects[thing];
    return entry ? (many ? entry.words : entry.word) : thing;
  }
  if ("ball" in thing)
    return `${colors[thing.ball].word} ball${many ? "s" : ""}${thing.label ? ` ${tongue.own(thing.label)}` : ""}`;
  if ("shape" in thing)
    return `${colors[thing.color].word} ${thing.shape}${many ? "s" : ""}${thing.label ? ` ${tongue.own(thing.label)}` : ""}`;
  if ("card" in thing) return `card${many ? "s" : ""} "${tongue.own(thing.card)}"`;
  if ("weight" in thing) return `weight${many ? "s" : ""} of ${tongue.own(thing.weight)}`;
  if ("ask" in thing) return "question mark";
  return "empty place";
}

const ball = noun("m", "шарик", "шарика", "шариков", "шарики");
const card = noun("f", "карточка", "карточки", "карточек", "карточки");
const weight = noun("f", "гиря", "гири", "гирь", "гири");
const ask = noun("m", "знак вопроса", "знака вопроса", "знаков вопроса", "знаки вопроса");
const empty = noun("n", "пустое место", "пустых места", "пустых мест", "пустые места");

/**
 * nounOf is a thing's Russian noun, with every form that a count or a list takes; its label, card
 * or weight in Russian by the tongue. With none given each call has its own, as a tongue holds the
 * names of one picture.
 */
export function nounOf(thing: Thing, tongue: Tongue = new Tongue("ru")): Noun {
  if (typeof thing === "string") return objectsRu[thing] ?? noun("m", thing, thing, thing, thing);
  const labelled = (of: Noun, words?: string) => (words ? tail(of, tongue.own(words)) : of);
  if ("ball" in thing) return labelled(coloured(thing.ball, ball), thing.label);
  if ("shape" in thing) return labelled(coloured(thing.color, shapesRu[thing.shape]), thing.label);
  if ("card" in thing) return tail(card, `«${tongue.own(thing.card)}»`);
  if ("weight" in thing) return tail(weight, tongue.own(thing.weight));
  if ("ask" in thing) return ask;
  return empty;
}

/** count says how many: "3 pears", "1 pear"; in Russian "3 груши", "1 груша". */
export function count(thing: Thing, how: number, lang: Lang | Tongue = "en"): string {
  return `${how} ${wordOf(thing, how, lang)}`;
}

function star(cx: number, cy: number, r: number, points = 5, inner = 0.45): P[] {
  const out: P[] = [];
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? r : r * inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / points;
    out.push({ x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
  }
  return out;
}

function regular(cx: number, cy: number, r: number, sides: number, turn = -Math.PI / 2): P[] {
  return Array.from({ length: sides }, (_, i) => ({
    x: cx + r * Math.cos(turn + (2 * Math.PI * i) / sides),
    y: cy + r * Math.sin(turn + (2 * Math.PI * i) / sides),
  }));
}

/** shapePath is the outline of a shape centred at cx, cy, about size across. */
export function shapePath(shape: ShapeName, cx: number, cy: number, size: number): string {
  const r = size / 2;
  switch (shape) {
    case "circle":
      return `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
    case "oval":
      return `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r * 0.66)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r * 0.66)} 0 1 0 ${n(-2 * r)} 0Z`;
    case "square":
      return poly([
        { x: cx - r * 0.86, y: cy - r * 0.86 },
        { x: cx + r * 0.86, y: cy - r * 0.86 },
        { x: cx + r * 0.86, y: cy + r * 0.86 },
        { x: cx - r * 0.86, y: cy + r * 0.86 },
      ]);
    case "triangle":
      return poly(regular(cx, cy + r * 0.18, r * 1.05, 3));
    case "diamond":
      return poly(regular(cx, cy, r, 4));
    case "pentagon":
      return poly(regular(cx, cy + r * 0.06, r, 5));
    case "hexagon":
      return poly(regular(cx, cy, r, 6, 0));
    case "star":
      return poly(star(cx, cy + r * 0.06, r * 1.04));
    case "cross": {
      const a = r * 0.34;
      return poly([
        { x: cx - a, y: cy - r },
        { x: cx + a, y: cy - r },
        { x: cx + a, y: cy - a },
        { x: cx + r, y: cy - a },
        { x: cx + r, y: cy + a },
        { x: cx + a, y: cy + a },
        { x: cx + a, y: cy + r },
        { x: cx - a, y: cy + r },
        { x: cx - a, y: cy + a },
        { x: cx - r, y: cy + a },
        { x: cx - r, y: cy - a },
        { x: cx - a, y: cy - a },
      ]);
    }
    case "heart": {
      const t = cy - r * 0.45;
      return `M${n(cx)} ${n(cy + r * 0.9)}C${n(cx - r * 1.25)} ${n(cy + r * 0.1)} ${n(cx - r * 0.95)} ${n(t - r * 0.75)} ${n(cx)} ${n(t)}C${n(cx + r * 0.95)} ${n(t - r * 0.75)} ${n(cx + r * 1.25)} ${n(cy + r * 0.1)} ${n(cx)} ${n(cy + r * 0.9)}Z`;
    }
    case "moon":
      // A crescent: the outer circle from tip to tip round the left, and back
      // along a wider, shallower arc whose centre lies to the right.
      return `M${n(cx + r * 0.5)} ${n(cy - r * 0.866)}A${n(r)} ${n(r)} 0 1 0 ${n(cx + r * 0.5)} ${n(cy + r * 0.866)}A${n(r * 0.9)} ${n(r * 0.9)} 0 0 1 ${n(cx + r * 0.5)} ${n(cy - r * 0.866)}Z`;
  }
}

/** lettersWidth is the width of bold words in ems, closer than textWidth for the widest and the narrowest letters. */
export function lettersWidth(words: string): number {
  let width = 0;
  for (const c of words)
    width += /[MWmwЖМШЩЫЮжмшщыюф]/.test(c)
      ? 0.95
      : c === "%"
        ? 0.85
        : /[Iijlt1]/.test(c)
          ? 0.36
          : textWidth(c, 1);
  return width;
}

/** roomyWidth is the width of bold words in ems by the larger of the two guesses, for a place with no room to spare. */
export const roomyWidth = (words: string): number =>
  Math.max(textWidth(words, 1), lettersWidth(words));

/** fitSize is the largest size, most at the largest, that keeps words within a width by both guesses of their width. */
export function fitSize(words: string, most: number, width: number): number {
  return Math.min(most, width / Math.max(roomyWidth(words), 0.1));
}

/** drawThing draws a thing centred at cx, cy, size pixels across. */
export function drawThing(pen: Pen, thing: Thing, cx: number, cy: number, size: number): void {
  if (typeof thing === "string") {
    const entry = objects[thing];
    if (entry) pen.emoji(entry.code, cx, cy, size);
    return;
  }
  if ("ball" in thing) {
    const r = size * 0.44;
    const c = colors[thing.ball];
    if (thing.ball === "white") {
      // A white ball on a white ground would read as an empty ring: its lower part is its darker
      // face, a crescent between the ball and the same circle raised a little, under the outline.
      const s = r * 0.5;
      const x = Math.sqrt(r * r - (s * s) / 4);
      const y = cy - s / 2;
      pen.el("circle", { cx, cy, r, fill: c.fill });
      pen.el("path", {
        d: `M${n(cx - x)} ${n(y)}A${n(r)} ${n(r)} 0 1 0 ${n(cx + x)} ${n(y)}A${n(r)} ${n(r)} 0 0 1 ${n(cx - x)} ${n(y)}Z`,
        fill: c.dark,
        class: "shade",
      });
      pen.el("circle", { cx, cy, r, fill: "none", stroke: ink, "stroke-width": outline });
    } else pen.el("circle", { cx, cy, r, fill: c.fill, stroke: ink, "stroke-width": outline });
    pen.el("ellipse", {
      cx: cx - r * 0.38,
      cy: cy - r * 0.42,
      rx: r * 0.26,
      ry: r * 0.16,
      fill: "#ffffff",
      "fill-opacity": 0.55,
      transform: `rotate(-35 ${n(cx - r * 0.38)} ${n(cy - r * 0.42)})`,
    });
    if (thing.label)
      pen.text(cx, cy + r * 0.06, pen.tongue.own(thing.label), {
        size: r * 0.95,
        fill: textOn(thing.ball),
      });
    return;
  }
  if ("shape" in thing) {
    pen.el("path", {
      d: shapePath(thing.shape, cx, cy, size * 0.9),
      fill: colors[thing.color].fill,
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
    });
    if (thing.label) {
      // A moon is hollow at its centre: its label goes in the thick of the crescent.
      const moon = thing.shape === "moon";
      pen.text(moon ? cx - size * 0.24 : cx, cy + size * 0.04, pen.tongue.own(thing.label), {
        size: size * (moon ? 0.26 : 0.36),
        fill: textOn(thing.color),
      });
    }
    return;
  }
  if ("card" in thing) {
    const color = thing.color ?? "white";
    const long = isLong(thing.card);
    const w = size * (long ? 1 : 0.74);
    const h = size * 0.92;
    pen.el("rect", {
      x: cx - w / 2,
      y: cy - h / 2,
      width: w,
      height: h,
      rx: size * 0.1,
      fill: colors[color].fill,
      stroke: ink,
      "stroke-width": outline,
    });
    const words = pen.tongue.own(thing.card);
    pen.text(cx, cy, words, {
      // A name with wide letters, "Ama", would touch the card's frame: it is written smaller, but
      // never under the 14 px a picture's text keeps to.
      size: Math.min(
        size * (words.length > 2 ? 0.32 : 0.46),
        long
          ? (size * 0.84) / lettersWidth(words)
          : Math.max(14, (size * 0.62) / lettersWidth(words)),
      ),
      fill: textOn(color),
    });
    return;
  }
  if ("weight" in thing) {
    const words = pen.tongue.own(thing.weight);
    // "600 g" is as wide as the body of "5 kg": a longer label takes a wider body, near upright. On a
    // phone's sheet the letters are larger, and "90 g" is long too.
    const long = words.length > (pen.tongue.phone ? 3 : 4);
    const longer = words.length > 6 || /^\d{4,}$/.test(words);
    const roomy = long && pen.tongue.phone;
    const w = size * (roomy ? 1.1 : 1) * (longer ? 1.08 : long ? 1 : 0.86);
    const topHalf = roomy ? 0.48 : long ? 0.45 : 0.36;
    const top = cy - size * 0.18;
    const bottom = cy + size * 0.42;
    pen.el("circle", {
      cx,
      cy: top - size * 0.1,
      r: size * 0.14,
      fill: "none",
      stroke: ink,
      "stroke-width": outline * 1.4,
    });
    pen.el("path", {
      d: poly([
        { x: cx - w * topHalf, y: top },
        { x: cx + w * topHalf, y: top },
        { x: cx + w / 2, y: bottom },
        { x: cx - w / 2, y: bottom },
      ]),
      fill: "#5d6676",
      stroke: ink,
      "stroke-width": outline,
      "stroke-linejoin": "round",
    });
    pen.text(cx, (top + bottom) / 2 + 1, words, {
      // "10000 g", or "1000" with no unit, is measured: its letters fill the widest body.
      size: longer
        ? Math.min(size * 0.38, size / textWidth(words, 1))
        : roomy
          ? // "630 g" is measured there too.
            Math.min(size * 0.38, (size * 0.89) / textWidth(words, 1))
          : Math.min(size * 0.38, (size * 0.86 * 1.7) / Math.max(2, words.length)),
      fill: "#ffffff",
    });
    return;
  }
  if ("ask" in thing) {
    const r = size * 0.42;
    pen.el("circle", {
      cx,
      cy,
      r,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": outline,
      "stroke-dasharray": "5 4",
    });
    pen.text(cx, cy, "?", { size: r * 1.3 });
    return;
  }
  pen.el("circle", {
    cx,
    cy,
    r: size * 0.36,
    fill: "none",
    stroke: "#c9d0dc",
    "stroke-width": outline,
    "stroke-dasharray": "4 4",
  });
}

/**
 * thingKey names a thing, or a value that holds one, for a map or a comparison: its JSON with the
 * members of every object in one order, so that a thing keeps its name whatever order a scene
 * writes them in.
 */
export function thingKey(value: unknown): string {
  return JSON.stringify(value, (_, part: unknown) =>
    isObj(part)
      ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => byCodeUnit(a, b)))
      : part,
  );
}

/** sameThing tells whether two things are the same, member by member, in whatever order. */
export function sameThing(a: Thing, b: Thing): boolean {
  if (typeof a === "string" || typeof b === "string") return a === b;
  return thingKey(a) === thingKey(b);
}
