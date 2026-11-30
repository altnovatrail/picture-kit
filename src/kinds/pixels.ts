import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { type ColorName, colors, ink, isColor, soft } from "../style.ts";
import { poly } from "../svg.ts";
import { capital, listOf } from "../words.ts";
import {
  type Change,
  type Code,
  change,
  changes,
  codeOf,
  codes,
  type Grid,
  gridOf,
  type Join,
  join,
  joinCell,
  joins,
} from "./pixels-parts.ts";

/**
 * Pixels: one or two cards of square cells, each cell one colour of the
 * palette — white and black unless the scene names two to four colours —,
 * given row by row from the top as texts of digits, each digit the index of
 * the cell's colour in the palette: with white and black, "0110" is white,
 * black, black, white. A card shows its colours, or a digit in each cell
 * with a key of the colours below the cards, or nothing — a blank grid with
 * a question mark, whose picture its code must tell. Beside a card of white
 * and black may stand its code, one line for each row: the runs of one
 * colour, white first, or the row read as a binary number, black for 1; a
 * line may be hidden as "?". One card may go through one to three changes,
 * in order, written over an arrow; two cards may be laid together cell by
 * cell by a rule a small table shows. What comes out is a question mark in a
 * dashed box. A cell is [row, column], counted from 1 at the top left.
 */
export type PixelCard = {
  rows: string[];
  show?: Show;
  code?: Code;
  hide?: number[];
  label?: string;
};
export type PixelsScene = {
  kind: "pixels";
  palette?: ColorName[];
  cards: PixelCard[];
  ops?: Change[];
  join?: Join;
};

export const shows = ["picture", "digits", "blank"] as const;
export type Show = (typeof shows)[number];

export {
  type Change,
  type Code,
  change,
  changes,
  codeOf,
  type Grid,
  gridOf,
  type Join,
  join,
  joins,
} from "./pixels-parts.ts";

const plainPalette: ColorName[] = ["white", "black"];
const mostCells = 12;
const mostOps = 3;
const room = 640 - 2 * margin;
const labelSize = 15;
const codeSize = 15;
const askBox = 64;
const gap = 24;
const mini = 14;

/** paletteOf is a scene's colours: its own, or white and black. */
export function paletteOf(scene: PixelsScene): ColorName[] {
  return scene.palette ?? plainPalette;
}

/** resultOf works out the card that comes out of a scene's changes or rule, if it has any. */
export function resultOf(scene: PixelsScene): Grid | undefined {
  if (scene.join)
    return join(scene.join, gridOf(scene.cards[0]!.rows), gridOf(scene.cards[1]!.rows));
  if (!scene.ops) return undefined;
  return scene.ops.reduce((g, op) => change(op, g), gridOf(scene.cards[0]!.rows));
}

// --- the layout --------------------------------------------------------------------------------

const opWords: Record<Change, string> = {
  "delete-even-rows": "delete even rows",
  "delete-even-columns": "delete even columns",
  "turn-right": "turn 90° clockwise",
  "turn-left": "turn 90° anticlockwise",
  "half-turn": "turn 180°",
  mirror: "mirror left to right",
  flip: "flip upside down",
  swap: "swap the colours",
};

/** The lines written over the arrow of changes: each change, the second and third with "then". */
function opLines(ops: readonly Change[]): string[] {
  return ops.map((op, i) => `${i === 0 ? "" : "then "}${opWords[op]}`);
}

type Placed = { card: PixelCard; x: number; top: number; codeX: number; width: number };
type Laid = {
  cell: number;
  cards: Placed[];
  arrow: { x: number; length: number; y: number } | undefined;
  ask: { x: number } | undefined;
  legend: number | undefined;
  width: number;
  height: number;
};

const codeWidth = (card: PixelCard) => {
  if (!card.code) return 0;
  const g = gridOf(card.rows);
  return 10 + Math.max(...g.map((row) => textWidth(codeOf(card.code!, row), codeSize)));
};

/** leastCell is the smallest a cell may be drawn: a digit in it or a code beside it must be read. */
function leastCell(scene: PixelsScene): number {
  if (scene.cards.some((c) => c.show === "digits")) return 23;
  if (scene.cards.some((c) => c.code)) return 16;
  return 12;
}

function layoutAt(scene: PixelsScene, cell: number): Laid | undefined {
  const heights = scene.cards.map((c) => c.rows.length * cell);
  const tallest = Math.max(...heights);
  const labelled = scene.cards.some((c) => c.label);
  const above = labelled ? 24 : 0;
  // The arrow runs level with the middle of the cards; what is written over it must fit above.
  const over = scene.join ? 4 * (mini + 4) + 10 : (scene.ops?.length ?? 0) * 19 + 8;
  const top = Math.max(margin + above, margin + over - tallest / 2);
  let x = margin;
  const cards = scene.cards.map((card): Placed => {
    const grid = card.rows[0]!.length * cell;
    const placed = { card, x, top, codeX: x + grid + 10, width: grid + codeWidth(card) };
    x += placed.width + gap;
    return placed;
  });
  let arrow: Laid["arrow"];
  let ask: Laid["ask"];
  if (scene.join || scene.ops) {
    const length = scene.join
      ? 3 * mini + 2 * 4 + 40
      : Math.max(60, ...opLines(scene.ops!).map((l) => textWidth(l, 14))) + 16;
    arrow = { x: x - gap + 12, length, y: top + tallest / 2 };
    ask = { x: arrow.x + length + 12 };
    x = ask.x + askBox + gap;
  }
  const width = x - gap + margin;
  const bottom = Math.max(top + tallest, arrow ? arrow.y + askBox / 2 : 0);
  const legend = scene.cards.some((c) => c.show === "digits") ? bottom + 26 : undefined;
  const height = (legend ?? bottom) + (legend ? 18 : 0) + margin;
  if (width - 2 * margin > room) return undefined;
  return { cell, cards, arrow, ask, legend, width, height };
}

function layout(scene: PixelsScene): Laid | undefined {
  for (let cell = 28; cell >= leastCell(scene); cell -= 1) {
    const laid = layoutAt(scene, cell);
    if (laid) return laid;
  }
  return undefined;
}

// --- the check ---------------------------------------------------------------------------------

function checkPalette(scene: Obj, problems: Problems): ColorName[] | undefined {
  if (scene.palette === undefined) return plainPalette;
  const before = problems.length;
  const palette = list(scene.palette, "palette", problems, 2, 4);
  palette.forEach((c, i) => {
    if (!isColor(c)) problems.push(`palette[${i}]: must be a colour`);
    else if (palette.indexOf(c) < i)
      problems.push(`palette[${i}]: ${c} is palette[${palette.indexOf(c)}] already`);
  });
  return problems.length > before ? undefined : (palette as ColorName[]);
}

function checkCard(
  value: unknown,
  path: string,
  palette: readonly ColorName[],
  problems: Problems,
): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be a card, as {"rows": ["0110", "1001"]}`);
    return;
  }
  only(value, ["rows", "show", "code", "hide", "label"], path, problems, "a card");
  const rows = list(value.rows, `${path}.rows`, problems, 2, mostCells);
  const across = typeof rows[0] === "string" ? rows[0].length : 0;
  rows.forEach((r, i) => {
    const at = `${path}.rows[${i}]`;
    if (typeof r !== "string" || !/^[0-9]+$/.test(r))
      problems.push(`${at}: must be a text of digits, one for each cell, as "0110"`);
    else if (r.length !== across)
      problems.push(`${at}: has ${r.length} cells, and the first row ${across}`);
    else if (r.length < 2 || r.length > mostCells)
      problems.push(`${at}: must have 2 to ${mostCells} cells`);
    else if ([...r].some((c) => Number(c) >= palette.length))
      problems.push(
        `${at}: a digit must be the index of a colour of the palette, 0 to ${palette.length - 1}`,
      );
  });
  const show =
    value.show === undefined ? "picture" : oneOf(value.show, shows, `${path}.show`, problems);
  if (value.code !== undefined) {
    oneOf(value.code, codes, `${path}.code`, problems);
    if (palette.length !== 2)
      problems.push(
        `${path}.code: a code says rows of two colours, and the palette has ${palette.length}`,
      );
    if (show === "digits") problems.push(`${path}.code: the digits are the card's code already`);
  } else if (show === "blank")
    problems.push(`${path}.code: a blank card needs its code beside it, to tell its picture`);
  if (value.hide !== undefined) {
    if (value.code === undefined)
      problems.push(`${path}.hide: only a line of a code can be hidden`);
    else if (show === "blank")
      problems.push(`${path}.hide: a blank card's code tells its picture; hide no line of it`);
    const hide = list(value.hide, `${path}.hide`, problems, 1, rows.length);
    hide.forEach((v, i) => {
      int(v, `${path}.hide[${i}]`, problems, 1, rows.length);
      if (hide.indexOf(v) < i) problems.push(`${path}.hide[${i}]: row ${v} is hidden already`);
    });
  }
  if (value.label !== undefined) text(value.label, `${path}.label`, problems, 3);
}

function checkSteps(
  scene: Obj,
  cards: readonly unknown[],
  palette: readonly ColorName[],
  problems: Problems,
): void {
  if (cards.length === 2) {
    if (scene.join === undefined)
      problems.push("join: two cards are laid together by a rule: both, either or one");
    else oneOf(scene.join, joins, "join", problems);
    if (scene.ops !== undefined) problems.push("ops: two cards are laid together, not changed");
    const [a, b] = cards as { rows?: unknown[] }[];
    const size = (c: { rows?: unknown[] } | undefined) =>
      `${c?.rows?.length}x${typeof c?.rows?.[0] === "string" ? c.rows[0].length : 0}`;
    if (size(a) !== size(b))
      problems.push("cards[1].rows: two cards laid together are of one size");
  } else {
    if (scene.join !== undefined) problems.push("join: one card has nothing to be laid on");
    if (scene.ops !== undefined)
      list(scene.ops, "ops", problems, 1, mostOps).forEach((op, i) => {
        oneOf(op, changes, `ops[${i}]`, problems);
      });
  }
  const twoColours = palette.length === 2;
  if (
    (scene.join !== undefined || (scene.ops as unknown[] | undefined)?.includes("swap")) &&
    !twoColours
  )
    problems.push(
      `${scene.join !== undefined ? "join" : "ops"}: only cards of two colours are laid together or swapped`,
    );
}

// --- the drawing -------------------------------------------------------------------------------

function drawCard(pen: Pen, scene: PixelsScene, lay: Laid, placed: Placed): void {
  const { card, x, top } = placed;
  const palette = paletteOf(scene);
  const g = gridOf(card.rows);
  const c = lay.cell;
  const show = card.show ?? "picture";
  if (card.label) pen.text(x + (g[0]!.length * c) / 2, top - 14, card.label, { size: labelSize });
  g.forEach((row, r) => {
    row.forEach((v, k) => {
      pen.el("rect", {
        x: x + k * c,
        y: top + r * c,
        width: c,
        height: c,
        fill: show === "picture" ? colors[palette[v]!].fill : show === "blank" ? soft : "#ffffff",
        stroke: ink,
        "stroke-width": 1,
        class: show === "picture" ? "cell" : `cell ${show}`,
      });
      if (show === "digits")
        pen.text(x + (k + 0.5) * c, top + (r + 0.5) * c, String(v), {
          size: Math.round(c * 0.62),
          weight: 600,
        });
    });
    if (card.code) {
      const hidden = card.hide?.includes(r + 1);
      pen.text(placed.codeX, top + (r + 0.5) * c, hidden ? "?" : codeOf(card.code, row), {
        size: codeSize,
        weight: hidden ? 700 : 500,
        anchor: "start",
      });
    }
  });
  pen.el("rect", {
    x,
    y: top,
    width: g[0]!.length * c,
    height: g.length * c,
    fill: "none",
    stroke: ink,
    "stroke-width": 2.5,
    class: "card",
  });
  if (show === "blank") {
    // The question mark stands on a disc of its own, clear of the lines between the cells.
    const cx = x + (g[0]!.length * c) / 2;
    const cy = top + (g.length * c) / 2;
    const r = Math.min(18, (Math.min(g.length, g[0]!.length) * c) / 2 - 3);
    pen.el("circle", { cx, cy, r, fill: "#ffffff", stroke: ink, "stroke-width": 1.5 });
    pen.text(cx, cy, "?", { size: Math.round(Math.min(26, 1.5 * r)), weight: 700 });
  }
}

function drawArrow(pen: Pen, scene: PixelsScene, lay: Laid): void {
  const { x, length, y } = lay.arrow!;
  const end = x + length;
  pen.el("path", {
    d: poly(
      [
        { x, y },
        { x: end - 2, y },
      ],
      false,
    ),
    stroke: ink,
    "stroke-width": 2.5,
    "stroke-linecap": "round",
    class: "arrow",
  });
  pen.el("path", {
    d: poly([
      { x: end, y },
      { x: end - 11, y: y - 6 },
      { x: end - 11, y: y + 6 },
    ]),
    fill: ink,
  });
  if (scene.join) drawRule(pen, scene.join, paletteOf(scene), x + length / 2, y - 10);
  else
    opLines(scene.ops!).forEach((line, i, all) => {
      pen.text(x + length / 2, y - 14 - (all.length - 1 - i) * 19, line, { size: 14, weight: 600 });
    });
  const ax = lay.ask!.x;
  pen.el("rect", {
    x: ax,
    y: y - askBox / 2,
    width: askBox,
    height: askBox,
    rx: 10,
    fill: "#ffffff",
    stroke: ink,
    "stroke-width": 2,
    "stroke-dasharray": "6 4",
    class: "ask",
  });
  pen.text(ax + askBox / 2, y, "?", { size: 30 });
}

/** drawRule draws the table of the rule two cards are laid together by, its bottom at y. */
function drawRule(pen: Pen, how: Join, palette: readonly ColorName[], cx: number, y: number): void {
  const pairs = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ] as const;
  const width = 3 * mini + 2 * 4 + 22;
  const left = cx - width / 2;
  const square = (x: number, top: number, v: number) =>
    pen.el("rect", {
      x,
      y: top,
      width: mini,
      height: mini,
      fill: colors[palette[v]!].fill,
      stroke: ink,
      "stroke-width": 1.2,
      class: "rule",
    });
  pairs.forEach(([a, b], i) => {
    const top = y - (4 - i) * (mini + 4);
    square(left, top, a);
    square(left + mini + 4, top, b);
    const ay = top + mini / 2;
    const ax = left + 2 * mini + 8;
    pen.el("path", {
      d: poly(
        [
          { x: ax + 2, y: ay },
          { x: ax + 14, y: ay },
        ],
        false,
      ),
      stroke: ink,
      "stroke-width": 1.5,
    });
    pen.el("path", {
      d: poly([
        { x: ax + 18, y: ay },
        { x: ax + 12, y: ay - 3.5 },
        { x: ax + 12, y: ay + 3.5 },
      ]),
      fill: ink,
    });
    square(ax + 22, top, joinCell(how, a, b));
  });
}

function drawLegend(pen: Pen, scene: PixelsScene, lay: Laid): void {
  let x = margin;
  paletteOf(scene).forEach((name, i) => {
    const y = lay.legend!;
    pen.text(x + 5, y, String(i), { size: 15, weight: 700 });
    pen.el("rect", {
      x: x + 14,
      y: y - 9,
      width: 18,
      height: 18,
      fill: colors[name].fill,
      stroke: ink,
      "stroke-width": 1.5,
      class: "key",
    });
    pen.text(x + 38, y, colors[name].word, { size: 14, weight: 500, anchor: "start" });
    x += 48 + textWidth(colors[name].word, 14) + 16;
  });
}

// --- the words ---------------------------------------------------------------------------------

const ordinals = ["first", "second", "third"];

const opSaid: Record<Change, string> = {
  "delete-even-rows":
    "every even row — the 2nd, the 4th and so on — is deleted and the rows left close up",
  "delete-even-columns":
    "every even column — the 2nd, the 4th and so on — is deleted and the columns left close up",
  "turn-right": "it is turned a quarter turn clockwise",
  "turn-left": "it is turned a quarter turn anticlockwise",
  "half-turn": "it is turned a half turn",
  mirror: "it is mirrored, left and right swapped",
  flip: "it is flipped upside down, top and bottom swapped",
  swap: "the colours are swapped, each white cell turned black and each black one white",
};

const joinSaid: Record<Join, string> = {
  both: "black where the cells of both cards are black, and white elsewhere",
  either: "black where the cell of either card is black, and white where both are white",
  one: "black where exactly one of the two cells is black, and white where they are alike",
};

function nameOf(card: PixelCard, i: number, count: number): string {
  if (card.label) return `Card ${card.label}`;
  return count === 1 ? "The card" : `The ${ordinals[i]} card`;
}

function cardWords(scene: PixelsScene, card: PixelCard, i: number): string {
  const palette = paletteOf(scene);
  const g = gridOf(card.rows);
  const name = nameOf(card, i, scene.cards.length);
  const size = `${g[0]!.length} cells across and ${g.length} down`;
  const show = card.show ?? "picture";
  const out: string[] = [];
  if (show === "blank")
    out.push(
      `${name} is blank: a grid ${size}, its colours not shown, with a question mark on it.`,
    );
  else if (show === "digits") {
    out.push(`${name} is a grid ${size}, a digit in each cell.`);
    g.forEach((row, r) => {
      out.push(`Row ${r + 1}: ${row.join(" ")}.`);
    });
  } else {
    out.push(
      `${name} is a grid ${size}, each cell ${listOf(palette.map((p) => colors[p].word)).replace(/ and /, " or ")}.`,
    );
    g.forEach((row, r) => {
      out.push(`Row ${r + 1}: ${row.map((v) => colors[palette[v]!].word).join(", ")}.`);
    });
  }
  if (card.code) {
    const how =
      card.code === "runs"
        ? `the lengths of its runs of one colour, the first run ${colors[palette[0]!].word}, 0 when the row starts ${colors[palette[1]!].word}`
        : `the row read as a number in binary, ${colors[palette[1]!].word} for 1 and ${colors[palette[0]!].word} for 0`;
    const lines = g.map(
      (row, r) =>
        `row ${r + 1}: ${card.hide?.includes(r + 1) ? "a question mark" : codeOf(card.code!, row)}`,
    );
    out.push(`Beside each row is its code, ${how}: ${lines.join("; ")}.`);
  }
  return out.join(" ");
}

function describePixels(scene: PixelsScene): string {
  const out = scene.cards.map((card, i) => cardWords(scene, card, i));
  if (scene.cards.some((c) => c.show === "digits"))
    out.push(
      `A key below says the colour of each digit: ${listOf(paletteOf(scene).map((p, i) => `${i} for ${colors[p].word}`))}.`,
    );
  if (scene.ops) {
    const name = nameOf(scene.cards[0]!, 0, 1);
    const steps = scene.ops.map((op, i, all) => {
      const when = all.length === 1 ? "" : i === 0 ? "first " : "then ";
      return `${when}${opSaid[op]}`;
    });
    out.push(
      `${name} is changed, as written over an arrow: ${steps.join("; ")}. A question mark in a dashed box stands for the card that comes out.`,
    );
  }
  if (scene.join) {
    const [a, b] = scene.cards.map((c, i) => nameOf(c, i, 2).replace(/^The/, "the"));
    out.push(
      `${capital(a!)} and ${b} are laid together cell by cell into a new card, each of its cells ${joinSaid[scene.join]}, as a table over an arrow shows. A question mark in a dashed box stands for the new card.`,
    );
  }
  return out.join(" ");
}

export const pixels: Kind = {
  kind: "pixels",
  members: ["kind", "palette", "cards", "ops", "join"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    const palette = checkPalette(scene, problems);
    if (!palette) return;
    const cards = list(scene.cards, "cards", problems, 1, 2);
    cards.forEach((c, i) => {
      checkCard(c, `cards[${i}]`, palette, problems);
    });
    const labels = cards.map((c) => (isObj(c) ? c.label : undefined));
    labels.forEach((l, i) => {
      if (l !== undefined && labels.indexOf(l) < i)
        problems.push(`cards[${i}].label: "${l}" names cards[${labels.indexOf(l)}] too`);
    });
    if (problems.length > 0) return;
    checkSteps(scene, cards, palette, problems);
    if (problems.length > 0) return;
    if (!layout(scene as unknown as PixelsScene))
      problems.push(
        "cards: too wide to draw side by side; give fewer cells, changes or lines of code",
      );
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as PixelsScene;
    const lay = layout(s)!;
    for (const placed of lay.cards) drawCard(pen, s, lay, placed);
    if (lay.arrow) drawArrow(pen, s, lay);
    if (lay.legend !== undefined) drawLegend(pen, s, lay);
    return { width: lay.width, height: lay.height };
  },
  describe(scene: Obj) {
    return describePixels(scene as unknown as PixelsScene);
  },
};
