import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, type Tongue } from "../lang.ts";
import type { Pen } from "../pen.ts";
import { int, isObj, list, type Obj, oneOf, only, type Problems, text } from "../read.ts";
import { counted, noun } from "../ru.ts";
import { type ColorName, colors, faint, ink, isColor, outline, soft, textOn } from "../style.ts";
import { n, poly } from "../svg.ts";
import { checkThing, drawThing, type Thing, wordOf } from "../things.ts";
import { article, capital, listOf } from "../words.ts";
import { type At, isStreet, keyOf, pieceOf, type Street, walksOf } from "./streets-parts.ts";

/**
 * Streets: a grid of streets round square blocks, as a town seen from above,
 * the streets meeting at crossings. A piece of street between two
 * neighbouring crossings may be missing, where blocks join into one (a
 * park); closed, with a barrier across it; or one way, with an arrow. Named
 * places stand at crossings (A, B, a house), things lie at crossings or on
 * pieces of street, and a route may be drawn along the streets. Or, in the
 * style letters, letters stand in rows that grow by one, a triangle, and may
 * shrink again, a diamond, each joined to the letters that touch it in the
 * row below, to be read from the top down.
 */
export type Place = { at: At; label: string; thing?: Thing; color?: ColorName };
export type Lying = { at: At | Street; thing: Thing };
export const styles = ["streets", "letters"] as const;
export type Style = (typeof styles)[number];
export type StreetsScene = {
  kind: "streets";
  style?: Style;
  cols?: number;
  rows?: number;
  missing?: Street[];
  closed?: Street[];
  oneway?: Street[];
  places?: Place[];
  things?: Lying[];
  route?: At[];
  letters?: string[];
};

export type { At, Street } from "./streets-parts.ts";

const block = 64;
const pad = 20;
const mostCols = 9;
const mostRows = 7;
const mostPlaces = 6;
const mostThings = 16;
const mostRoute = 40;
const mostLetterRows = 9;
const longestRow = 7;
const letterDx = 46;
const letterDy = 48;
const letterR = 18;

export function styleOf(scene: { style?: Style }): Style {
  return scene.style ?? "streets";
}

/** said names a crossing for the words: (column, row), each counted from 1. */
export function said(at: At): string {
  return `(${at[0] + 1}, ${at[1] + 1})`;
}

function saidStreet(s: Street): string {
  return `${said(s[0])} and ${said(s[1])}`;
}

// --- the check --------------------------------------------------------------------------------

function checkAt(
  value: unknown,
  path: string,
  cols: number,
  rows: number,
  problems: Problems,
): boolean {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be a crossing, [column, row] from 0, as [2, 1]`);
    return false;
  }
  const before = problems.length;
  int(value[0], `${path}[0]`, problems, 0, cols - 1);
  int(value[1], `${path}[1]`, problems, 0, rows - 1);
  return problems.length === before;
}

function checkStreet(
  value: unknown,
  path: string,
  cols: number,
  rows: number,
  problems: Problems,
): boolean {
  if (!Array.isArray(value) || value.length !== 2 || !Array.isArray(value[0])) {
    problems.push(`${path}: must be a piece of street, two crossings, as [[0, 0], [1, 0]]`);
    return false;
  }
  const ok =
    checkAt(value[0], `${path}[0]`, cols, rows, problems) &&
    checkAt(value[1], `${path}[1]`, cols, rows, problems);
  if (!ok) return false;
  const [a, b] = value as Street;
  if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) {
    problems.push(`${path}: ${said(a)} and ${said(b)} are not neighbouring crossings`);
    return false;
  }
  return true;
}

/**
 * checkStreets reads the lists of pieces: each a piece of the grid, none
 * named twice, none in two lists — a missing street is neither closed nor
 * one way, and a closed one is not one way.
 */
function checkStreets(
  scene: Obj,
  cols: number,
  rows: number,
  problems: Problems,
): { missing: Set<string>; marked: Set<string> } {
  const seen = new Map<string, string>();
  const missing = new Set<string>();
  const marked = new Set<string>();
  for (const member of ["missing", "closed", "oneway"] as const) {
    if (scene[member] === undefined) continue;
    list(scene[member], member, problems, 1, 2 * cols * rows).forEach((s, i) => {
      const path = `${member}[${i}]`;
      if (!checkStreet(s, path, cols, rows, problems)) return;
      const [a, b] = s as Street;
      const piece = pieceOf(a, b);
      const before = seen.get(piece);
      if (before !== undefined)
        problems.push(`${path}: the street between ${saidStreet([a, b])} is in ${before} too`);
      else seen.set(piece, path);
      (member === "missing" ? missing : marked).add(piece);
    });
  }
  return { missing, marked };
}

function checkPlaces(
  scene: Obj,
  cols: number,
  rows: number,
  taken: Map<string, string>,
  problems: Problems,
): void {
  if (scene.places === undefined) return;
  const labels = new Set<string>();
  list(scene.places, "places", problems, 1, mostPlaces).forEach((p, i) => {
    const path = `places[${i}]`;
    if (!isObj(p)) {
      problems.push(`${path}: must be a place, as {"at": [0, 3], "label": "A"}`);
      return;
    }
    only(p, ["at", "label", "thing", "color"], path, problems, "a place");
    const label = text(p.label, `${path}.label`, problems, 3);
    if (labels.has(label)) problems.push(`${path}.label: "${label}" names another place too`);
    labels.add(label);
    if (p.thing !== undefined) checkThing(p.thing, `${path}.thing`, problems);
    if (p.color !== undefined && !isColor(p.color))
      problems.push(`${path}.color: must be a colour`);
    if (p.thing !== undefined && p.color !== undefined)
      problems.push(`${path}.color: a place with a thing shows no colour`);
    if (!checkAt(p.at, `${path}.at`, cols, rows, problems)) return;
    const key = keyOf(p.at as At);
    if (taken.has(key)) problems.push(`${path}.at: ${taken.get(key)} stands there too`);
    taken.set(key, path);
  });
}

function checkThings(
  scene: Obj,
  cols: number,
  rows: number,
  streets: { missing: Set<string>; marked: Set<string> },
  taken: Map<string, string>,
  problems: Problems,
): void {
  if (scene.things === undefined) return;
  list(scene.things, "things", problems, 1, mostThings).forEach((t, i) => {
    const path = `things[${i}]`;
    if (!isObj(t)) {
      problems.push(
        `${path}: must be a thing lying somewhere, as {"at": [1, 0], "thing": "fruit.apple"}`,
      );
      return;
    }
    only(t, ["at", "thing"], path, problems, "a thing on the streets");
    checkThing(t.thing, `${path}.thing`, problems);
    const on = Array.isArray(t.at) && Array.isArray(t.at[0]);
    const ok = on
      ? checkStreet(t.at, `${path}.at`, cols, rows, problems)
      : checkAt(t.at, `${path}.at`, cols, rows, problems);
    if (!ok) return;
    const key = on ? pieceOf(...(t.at as Street)) : keyOf(t.at as At);
    if (on && streets.missing.has(key))
      problems.push(`${path}.at: no street runs between ${saidStreet(t.at as Street)}`);
    if (on && streets.marked.has(key))
      problems.push(`${path}.at: a thing would hide the barrier or the arrow of this street`);
    if (taken.has(key)) problems.push(`${path}.at: ${taken.get(key)} stands there too`);
    taken.set(key, path);
  });
}

function checkRoute(scene: Obj, cols: number, rows: number, problems: Problems): void {
  if (scene.route === undefined) return;
  const route = list(scene.route, "route", problems, 2, mostRoute);
  const walks = walksOf(scene as unknown as StreetsScene & { cols: number; rows: number });
  route.forEach((at, k) => {
    const path = `route[${k}]`;
    if (!checkAt(at, path, cols, rows, problems) || k === 0) return;
    const from = route[k - 1] as At;
    if (!Array.isArray(from) || from.length !== 2) return;
    const a = from[1] * cols + from[0];
    const b = (at as At)[1] * cols + (at as At)[0];
    if (!walks.next[a]?.includes(b))
      problems.push(
        `${path}: a walker cannot step from ${said(from)} to ${said(at as At)}: no open street leads there that way`,
      );
  });
}

/** The row lengths of letters: each row one longer than the row above, or one shorter. */
function checkLetters(scene: Obj, problems: Problems): void {
  const rows = list(scene.letters, "letters", problems, 2, mostLetterRows);
  rows.forEach((row, i) => {
    const path = `letters[${i}]`;
    if (typeof row !== "string" || !/^[A-Z0-9]+$/.test(row)) {
      problems.push(`${path}: must be a row of capital letters or digits, as "ABA"`);
      return;
    }
    if (row.length > longestRow) problems.push(`${path}: at most ${longestRow} letters`);
    if (i === 0 && row.length !== 1) problems.push(`${path}: the top row is one letter`);
    const above = rows[i - 1];
    if (i > 0 && typeof above === "string" && Math.abs(above.length - row.length) !== 1)
      problems.push(`${path}: a row is one letter longer or shorter than the row above`);
  });
}

// --- the drawing ------------------------------------------------------------------------------

function point(at: At): { x: number; y: number } {
  return { x: margin + pad + at[0] * block, y: margin + pad + at[1] * block };
}

function middle(s: Street): { x: number; y: number } {
  const a = point(s[0]);
  const b = point(s[1]);
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

const inset = 8;
// Two joined blocks overlap a little past the middle of the missing street, so that no hairline of
// the white ground shows between them when the picture is scaled.
const overlap = 1;

/** A corner of a block: rounded by a radius, or cut by a square notch. */
type Corner = { round: number } | { notch: number };

/** blockPath outlines a block with a corner of its own at each: top left, top right, bottom right, bottom left. */
function blockPath(l: number, t: number, r: number, b: number, corners: readonly Corner[]): string {
  const [tl, tr, br, bl] = corners as [Corner, Corner, Corner, Corner];
  const k = (c: Corner) => ("round" in c ? c.round : c.notch);
  // A corner leads from where one side ends to (x, y), where the next starts: by an arc, or by the
  // two steps of a notch.
  const turn = (c: Corner, x: number, y: number, notch: string) =>
    "notch" in c ? notch : c.round > 0 ? `A${c.round} ${c.round} 0 0 1 ${n(x)} ${n(y)}` : "";
  return [
    `M${n(l + k(tl))} ${n(t)}H${n(r - k(tr))}`,
    turn(tr, r, t + k(tr), `V${n(t + k(tr))}H${n(r)}`),
    `V${n(b - k(br))}`,
    turn(br, r - k(br), b, `H${n(r - k(br))}V${n(b)}`),
    `H${n(l + k(bl))}`,
    turn(bl, l, b - k(bl), `V${n(b - k(bl))}H${n(l)}`),
    `V${n(t + k(tl))}`,
    turn(tl, l + k(tl), t, `H${n(l + k(tl))}V${n(t)}`),
    "Z",
  ].join("");
}

/**
 * drawBlocks fills each block, inside the streets round it; where a street
 * between two blocks is missing, each reaches past the middle of it, so that
 * the two join into one, with no gap of street left between them. Where
 * the streets on two sides of a corner are missing and another street still
 * ends at its crossing, the corner is cut, so that the block keeps clear of
 * that street as everywhere else.
 */
function drawBlocks(pen: Pen, s: StreetsScene & { cols: number; rows: number }): void {
  const missing = new Set((s.missing ?? []).map(([a, b]) => pieceOf(a, b)));
  const gone = (a: At, b: At) => missing.has(pieceOf(a, b));
  const inside = ([x, y]: At) => x >= 0 && y >= 0 && x < s.cols && y < s.rows;
  /** meets tells whether a street that is there ends at a crossing. */
  const meets = ([x, y]: At) =>
    (
      [
        [x + 1, y],
        [x, y + 1],
        [x - 1, y],
        [x, y - 1],
      ] as At[]
    ).some((to) => inside(to) && !gone([x, y], to));
  for (let r = 0; r < s.rows - 1; r++)
    for (let c = 0; c < s.cols - 1; c++) {
      const tl = point([c, r]);
      // A side joins the next block when the street between them is missing and is no street of the edge.
      const left = c > 0 && gone([c, r], [c, r + 1]);
      const right = c < s.cols - 2 && gone([c + 1, r], [c + 1, r + 1]);
      const top = r > 0 && gone([c, r], [c + 1, r]);
      const bottom = r < s.rows - 2 && gone([c, r + 1], [c + 1, r + 1]);
      const corner = (a: boolean, b: boolean, at: At): Corner => {
        if (a && b) return meets(at) ? { notch: inset + overlap } : { round: 0 };
        return { round: a || b ? 0 : 6 };
      };
      pen.el("path", {
        d: blockPath(
          tl.x + (left ? -overlap : inset),
          tl.y + (top ? -overlap : inset),
          tl.x + block + (right ? overlap : -inset),
          tl.y + block + (bottom ? overlap : -inset),
          [
            corner(top, left, [c, r]),
            corner(top, right, [c + 1, r]),
            corner(bottom, right, [c + 1, r + 1]),
            corner(bottom, left, [c, r + 1]),
          ],
        ),
        fill: soft,
        class: "block",
      });
    }
}

function drawBarrier(pen: Pen, s: Street): void {
  const m = middle(s);
  const across = s[0][1] === s[1][1];
  const w = across ? 10 : 30;
  const h = across ? 30 : 10;
  pen.add('<g class="closed">');
  pen.el("rect", {
    x: m.x - w / 2,
    y: m.y - h / 2,
    width: w,
    height: h,
    rx: 2,
    fill: colors.red.fill,
    stroke: ink,
    "stroke-width": 2,
  });
  pen.el("rect", {
    x: m.x - (across ? w / 2 - 1 : 3),
    y: m.y - (across ? 3 : h / 2 - 1),
    width: across ? w - 2 : 6,
    height: across ? 6 : h - 2,
    fill: "#ffffff",
  });
  pen.add("</g>");
}

function drawArrow(pen: Pen, s: Street): void {
  const m = middle(s);
  const a = point(s[0]);
  const b = point(s[1]);
  const ux = Math.sign(b.x - a.x);
  const uy = Math.sign(b.y - a.y);
  const tip = { x: m.x + ux * 10, y: m.y + uy * 10 };
  const back = { x: m.x - ux * 8, y: m.y - uy * 8 };
  const side = { x: -uy * 8, y: ux * 8 };
  pen.el("circle", { cx: m.x, cy: m.y, r: 13, fill: "#ffffff", stroke: ink, "stroke-width": 2 });
  pen.el("path", {
    d: poly([
      tip,
      { x: back.x + side.x, y: back.y + side.y },
      { x: back.x - side.x, y: back.y - side.y },
    ]),
    fill: ink,
    class: "oneway",
  });
}

function drawPlace(pen: Pen, p: Place): void {
  const { x, y } = point(p.at);
  if (p.thing !== undefined) {
    pen.add('<g class="place">');
    drawThing(pen, p.thing, x, y, 36);
    pen.el("circle", {
      cx: x + 16,
      cy: y - 17,
      r: 11,
      fill: "#ffffff",
      stroke: ink,
      "stroke-width": 2,
    });
    pen.text(x + 16, y - 17, pen.tongue.own(p.label), { size: 14, weight: 600 });
    pen.add("</g>");
    return;
  }
  const color = p.color ?? "yellow";
  pen.el("circle", {
    cx: x,
    cy: y,
    r: 16,
    fill: colors[color].fill,
    stroke: ink,
    "stroke-width": outline,
    class: "place",
  });
  pen.text(x, y, pen.tongue.own(p.label), { size: 17, weight: 600, fill: textOn(color) });
}

function drawStreets(pen: Pen, s: StreetsScene & { cols: number; rows: number }): void {
  drawBlocks(pen, s);
  const walks = walksOf(s);
  for (const piece of walks.pieces) {
    const [a, b] = piece.split("-").map((k) => k.split(",").map((v) => Number(v)) as At) as [
      At,
      At,
    ];
    const p = point(a);
    const q = point(b);
    pen.el("line", {
      x1: p.x,
      y1: p.y,
      x2: q.x,
      y2: q.y,
      stroke: ink,
      "stroke-width": 3,
      "stroke-linecap": "round",
      class: "street",
    });
  }
  if (s.route) {
    const pts = s.route.map((at) => point(at));
    pen.el("path", {
      d: poly(pts, false),
      fill: "none",
      stroke: colors.blue.fill,
      "stroke-width": 7,
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
      "stroke-opacity": 0.85,
      class: "route",
    });
    // A dot where the route starts and an arrowhead where it ends, so that its way reads.
    const start = pts[0]!;
    pen.el("circle", {
      cx: start.x,
      cy: start.y,
      r: 8,
      fill: colors.blue.dark,
      stroke: "#ffffff",
      "stroke-width": 2,
    });
    const end = pts[pts.length - 1]!;
    const before = pts[pts.length - 2]!;
    const ux = Math.sign(end.x - before.x);
    const uy = Math.sign(end.y - before.y);
    const back = { x: end.x - ux * 16, y: end.y - uy * 16 };
    pen.el("path", {
      d: poly([
        { x: end.x + ux * 3, y: end.y + uy * 3 },
        { x: back.x - uy * 10, y: back.y + ux * 10 },
        { x: back.x + uy * 10, y: back.y - ux * 10 },
      ]),
      fill: colors.blue.dark,
      stroke: "#ffffff",
      "stroke-width": 1.5,
      "stroke-linejoin": "round",
    });
  }
  for (const c of s.closed ?? []) drawBarrier(pen, c);
  for (const o of s.oneway ?? []) drawArrow(pen, o);
  for (const t of s.things ?? []) {
    const { x, y } = isStreet(t.at) ? middle(t.at) : point(t.at);
    pen.add('<g class="thing">');
    drawThing(pen, t.thing, x, y, 30);
    pen.add("</g>");
  }
  for (const p of s.places ?? []) drawPlace(pen, p);
}

/** The place of each letter: its row, and its place in the row from the left. */
function letterPoint(rows: readonly string[], r: number, i: number): { x: number; y: number } {
  const widest = Math.max(...rows.map((row) => row.length));
  const left = margin + 4 + letterR + ((widest - rows[r]!.length) * letterDx) / 2;
  return { x: left + i * letterDx, y: margin + 4 + letterR + r * letterDy };
}

/** belowOf lists the letters of the next row that a letter touches. */
export function belowOf(rows: readonly string[], r: number, i: number): number[] {
  const next = rows[r + 1];
  if (next === undefined) return [];
  const grows = next.length > rows[r]!.length;
  return (grows ? [i, i + 1] : [i - 1, i]).filter((j) => j >= 0 && j < next.length);
}

function drawLetters(pen: Pen, rows: readonly string[]): void {
  rows.forEach((row, r) => {
    for (let i = 0; i < row.length; i++)
      for (const j of belowOf(rows, r, i)) {
        const a = letterPoint(rows, r, i);
        const b = letterPoint(rows, r + 1, j);
        pen.el("line", {
          x1: a.x,
          y1: a.y,
          x2: b.x,
          y2: b.y,
          stroke: faint,
          "stroke-width": 3,
          class: "join",
        });
      }
  });
  rows.forEach((row, r) => {
    [...row].forEach((letter, i) => {
      const { x, y } = letterPoint(rows, r, i);
      pen.el("circle", {
        cx: x,
        cy: y,
        r: letterR,
        fill: "#ffffff",
        stroke: ink,
        "stroke-width": 2,
        class: "letter",
      });
      pen.text(x, y, letter, { size: 19, weight: 600 });
    });
  });
}

// --- the words --------------------------------------------------------------------------------

function sayPlace(p: Place): string {
  return p.thing === undefined
    ? `${p.label} at ${said(p.at)}`
    : `${article(wordOf(p.thing))} labelled ${p.label} at ${said(p.at)}`;
}

function sayThing(t: Lying): string {
  const what = article(wordOf(t.thing));
  return isStreet(t.at)
    ? `${what} on the street between ${saidStreet(t.at)}`
    : `${what} at ${said(t.at)}`;
}

function describeStreets(s: StreetsScene & { cols: number; rows: number }): string {
  const out = [
    `A grid of streets round ${s.cols - 1} by ${s.rows - 1} square blocks, ${s.cols} crossings across and ${s.rows} down. A crossing is written (column, row), each counted from 1 at the top left.`,
  ];
  if (s.places)
    out.push(
      `${s.places.length === 1 ? "A named place" : "Named places"} at crossings: ${listOf(s.places.map((p) => sayPlace(p)))}.`,
    );
  if (s.missing)
    out.push(
      `There is no street between ${s.missing.map((m) => saidStreet(m)).join("; nor between ")}; the blocks there join.`,
    );
  if (s.closed)
    out.push(
      `${s.closed.length === 1 ? "The street" : "The streets"} between ${s.closed.map((c) => saidStreet(c)).join("; and between ")} ${s.closed.length === 1 ? "is" : "are"} closed, with a barrier.`,
    );
  if (s.oneway)
    out.push(
      `One way only, along the arrow: ${s.oneway.map((o) => `from ${said(o[0])} to ${said(o[1])}`).join("; ")}.`,
    );
  if (s.things) out.push(`${capital(s.things.map((t) => sayThing(t)).join("; "))}.`);
  if (s.route)
    out.push(
      `A route is drawn along the streets through ${s.route.map((at) => said(at)).join(", ")}.`,
    );
  return out.join(" ");
}

function describeLetters(rows: readonly string[]): string {
  const widest = Math.max(...rows.map((r) => r.length));
  const shape = rows[rows.length - 1]!.length === widest ? "a triangle" : "a diamond";
  return [
    `Letters in ${rows.length} rows, ${shape}, each letter in a circle and joined to the letters that touch it in the row below.`,
    ...rows.map((row, r) => `Row ${r + 1}: ${[...row].join(", ")}.`),
  ].join(" ");
}

const blockRu = noun("m", "квартал", "квартала", "кварталов", "кварталы");
const crossingRu = noun("m", "перекрёсток", "перекрёстка", "перекрёстков", "перекрёстки");

function saidStreetRu(s: Street): string {
  return `${said(s[0])} и ${said(s[1])}`;
}

function sayPlaceRu(p: Place, tongue: Tongue): string {
  const label = tongue.own(p.label);
  const what = p.thing === undefined ? label : `${wordOf(p.thing, 1, tongue)} с меткой ${label}`;
  return `${what} на перекрёстке ${said(p.at)}`;
}

function sayThingRu(t: Lying, tongue: Tongue): string {
  const what = wordOf(t.thing, 1, tongue);
  return isStreet(t.at)
    ? `${what} на улице между ${saidStreetRu(t.at)}`
    : `${what} на перекрёстке ${said(t.at)}`;
}

function describeStreetsRu(
  s: StreetsScene & { cols: number; rows: number },
  tongue: Tongue,
): string {
  const out = [
    `Сетка улиц вокруг квадратных кварталов, ${s.cols - 1} на ${counted(s.rows - 1, blockRu)}; ${counted(s.cols, crossingRu)} по горизонтали и ${s.rows} по вертикали. Перекрёсток обозначен как (столбец, строка), оба номера считаются от 1 с левого верхнего угла.`,
  ];
  if (s.places)
    out.push(
      `${s.places.length === 1 ? "Названное место" : "Названные места"}: ${s.places.map((p) => sayPlaceRu(p, tongue)).join("; ")}.`,
    );
  if (s.missing)
    out.push(
      `Улицы нет между ${s.missing.map((m) => saidStreetRu(m)).join("; между ")} — кварталы там сливаются.`,
    );
  if (s.closed)
    out.push(
      s.closed.length === 1
        ? `Улица между ${saidStreetRu(s.closed[0]!)} закрыта, на ней заграждение.`
        : `Улицы между ${s.closed.map((c) => saidStreetRu(c)).join("; между ")} закрыты, на них заграждения.`,
    );
  if (s.oneway)
    out.push(
      `Одностороннее движение, по стрелке: ${s.oneway.map((o) => `от ${said(o[0])} к ${said(o[1])}`).join("; ")}.`,
    );
  if (s.things) out.push(`${capital(s.things.map((t) => sayThingRu(t, tongue)).join("; "))}.`);
  if (s.route)
    out.push(`По улицам нарисован маршрут через ${s.route.map((at) => said(at)).join(", ")}.`);
  return out.join(" ");
}

function describeLettersRu(rows: readonly string[]): string {
  const widest = Math.max(...rows.map((r) => r.length));
  const shape = rows[rows.length - 1]!.length === widest ? "треугольником" : "ромбом";
  return [
    `Буквы в ${rows.length} рядах, ${shape}; каждая буква в кружке и соединена с буквами ряда ниже, которых она касается.`,
    ...rows.map((row, r) => `Ряд ${r + 1}: ${[...row].join(", ")}.`),
  ].join(" ");
}

const streetMembers = ["cols", "rows", "missing", "closed", "oneway", "places", "things", "route"];

export const streets: Kind = {
  kind: "streets",
  members: ["kind", "style", ...streetMembers, "letters"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    if (scene.style !== undefined) oneOf(scene.style, styles, "style", problems);
    if (scene.style === "letters") {
      for (const m of streetMembers)
        if (scene[m] !== undefined) problems.push(`${m}: letters stand in rows, with no streets`);
      checkLetters(scene, problems);
      return;
    }
    if (scene.letters !== undefined)
      problems.push('letters: only the style "letters" holds letters');
    const before = problems.length;
    const cols = int(scene.cols, "cols", problems, 2, mostCols);
    const rows = int(scene.rows, "rows", problems, 2, mostRows);
    if (problems.length > before) return;
    const marked = checkStreets(scene, cols, rows, problems);
    const taken = new Map<string, string>();
    checkPlaces(scene, cols, rows, taken, problems);
    checkThings(scene, cols, rows, marked, taken, problems);
    if (problems.length === before) checkRoute(scene, cols, rows, problems);
  },
  draw(scene: Obj, pen: Pen) {
    const s = scene as unknown as StreetsScene;
    if (styleOf(s) === "letters") {
      const rows = s.letters!;
      drawLetters(pen, rows);
      const widest = Math.max(...rows.map((r) => r.length));
      return {
        width: 2 * (margin + 4 + letterR) + (widest - 1) * letterDx,
        height: 2 * (margin + 4 + letterR) + (rows.length - 1) * letterDy,
      };
    }
    const grid = s as StreetsScene & { cols: number; rows: number };
    drawStreets(pen, grid);
    return {
      width: 2 * (margin + pad) + (grid.cols - 1) * block,
      height: 2 * (margin + pad) + (grid.rows - 1) * block,
    };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const s = scene as unknown as StreetsScene;
    const ru = tongue.lang === "ru";
    if (styleOf(s) === "letters")
      return ru ? describeLettersRu(s.letters!) : describeLetters(s.letters!);
    const grid = s as StreetsScene & { cols: number; rows: number };
    return ru ? describeStreetsRu(grid, tongue) : describeStreets(grid);
  },
};
