import { SceneError } from "../error.ts";
import type { Kind } from "../kind.ts";
import { margin } from "../kind.ts";
import { english, nameOf, type Tongue } from "../lang.ts";
import { type Pen, textWidth } from "../pen.ts";
import { int, isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { colorsRu, plural } from "../ru.ts";
import { type ColorName, colorNames, colors, ink, isColor, outline, textOn } from "../style.ts";
import { checkThing, drawThing, type Thing, wordOf } from "../things.ts";
import { article } from "../words.ts";
import { box } from "./cubes.ts";
import { pips } from "./die.ts";

/**
 * Net: one to four nets of a cube side by side, each six squares that fold
 * into a cube. rows draw the net, "#" a square and "." none, from the top row
 * down; faces fill its squares in reading order, left to right, row by row.
 * A face is blank, or coloured, and may carry pips, a short text, a thing (a
 * sticker), or the "?" the question asks about. The check proves the six
 * squares fold into a cube; with standard, the pips are a standard die's,
 * opposite faces adding up to 7. With maybe, the six squares must hold
 * together edge to edge but need not fold into a cube, and the words say "a
 * shape of 6 squares", never whether it is a net: such a shape is what a task
 * asks about, as an option of "which of these folds into the cube?". maybe
 * does not go with standard.
 */
export type NetFace = {
  color?: ColorName;
  pips?: number;
  text?: string;
  thing?: Thing;
  ask?: true;
};
export type Net = {
  rows: string[];
  faces: NetFace[];
  standard?: boolean;
  maybe?: true;
  label?: string;
};
export type NetScene = { kind: "net"; nets: Net[] };

const biggest = 64;
const smallest = 34;
const room = 640 - 2 * margin;
const gap = 32;
/** The least size a face's text in another language is drawn at. */
const legible = 14;
const marks = ["pips", "text", "thing", "ask"] as const;

/** cellsOf lists the squares of a net's rows, in reading order, as column and row. */
export function cellsOf(rows: readonly string[]): { col: number; row: number }[] {
  return rows.flatMap((line, row) =>
    [...line].flatMap((c, col) => (c === "#" ? [{ col, row }] : [])),
  );
}

/** The faces of a cube on the page: up, down, and to the north (the page's top), south, east, west. */
export type Side = "U" | "D" | "N" | "S" | "E" | "W";
/** A cube that was rolled: which of its faces, named as it first lay, is now on each side. */
type Cube = Record<Side, Side>;

/**
 * rolled rolls a cube over the squares, from the first, and says how it lies
 * on each: D is the face on the square, and N, S, E and W are the faces that
 * stand along the square's sides once the squares are folded. The paper wraps
 * the cube with the side the page shows inside; seen from the other side of
 * the page, U and D change places and the side shown is outside. It gives
 * undefined when the squares do not hold together edge to edge.
 */
export function rolled(cells: readonly { col: number; row: number }[]): Cube[] | undefined {
  const at = new Map(cells.map((c, i) => [`${c.col},${c.row}`, i]));
  const got: (Cube | undefined)[] = cells.map(() => undefined);
  const start: Cube = { U: "U", D: "D", N: "N", S: "S", E: "E", W: "W" };
  const queue: { i: number; cube: Cube }[] = [{ i: 0, cube: start }];
  got[0] = start;
  const roll = (c: Cube, dir: "E" | "W" | "N" | "S"): Cube => {
    if (dir === "E") return { ...c, D: c.E, E: c.U, U: c.W, W: c.D };
    if (dir === "W") return { ...c, D: c.W, W: c.U, U: c.E, E: c.D };
    if (dir === "S") return { ...c, D: c.S, S: c.U, U: c.N, N: c.D };
    return { ...c, D: c.N, N: c.U, U: c.S, S: c.D };
  };
  const steps = [
    ["E", 1, 0],
    ["W", -1, 0],
    ["S", 0, 1],
    ["N", 0, -1],
  ] as const;
  while (queue.length > 0) {
    const { i, cube } = queue.shift()!;
    const c = cells[i]!;
    for (const [dir, dc, dr] of steps) {
      const j = at.get(`${c.col + dc},${c.row + dr}`);
      if (j === undefined || got[j] !== undefined) continue;
      const next = roll(cube, dir);
      got[j] = next;
      queue.push({ i: j, cube: next });
    }
  }
  return got.every((g) => g !== undefined) ? (got as Cube[]) : undefined;
}

/**
 * fold says which face of the cube lies on each square, by rolled: the squares
 * make a net of a cube exactly when the six faces are all different.
 */
export function fold(cells: readonly { col: number; row: number }[]): Side[] | undefined {
  return rolled(cells)?.map((cube) => cube.D);
}

export const opposite: Record<Side, Side> = { U: "D", D: "U", N: "S", S: "N", E: "W", W: "E" };

function checkFace(f: unknown, path: string, problems: Problems): void {
  if (!isObj(f)) {
    problems.push(`${path}: must be a face: {} for a blank one, or color, pips, text, thing, ask`);
    return;
  }
  only(f, ["color", ...marks], path, problems);
  if (f.color !== undefined && !isColor(f.color))
    problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
  const carried = marks.filter((m) => f[m] !== undefined);
  if (carried.length > 1)
    problems.push(
      `${path}: carries at most one of pips, text, thing, ask, not ${carried.join(" and ")}`,
    );
  if (f.pips !== undefined) int(f.pips, `${path}.pips`, problems, 1, 6);
  if (f.text !== undefined) text(f.text, `${path}.text`, problems, 3);
  if (f.thing !== undefined) checkThing(f.thing, `${path}.thing`, problems);
  if (f.ask !== undefined && f.ask !== true) problems.push(`${path}.ask: must be true`);
}

function checkNet(net: Obj, path: string, problems: Problems): void {
  only(net, ["rows", "faces", "standard", "maybe", "label"], path, problems);
  if (net.label !== undefined) text(net.label, `${path}.label`, problems, 10);
  if (net.standard !== undefined && typeof net.standard !== "boolean")
    problems.push(`${path}.standard: must be true or false`);
  if (net.maybe !== undefined && net.maybe !== true) problems.push(`${path}.maybe: must be true`);
  if (net.maybe === true && net.standard === true)
    problems.push(
      `${path}.maybe: does not go with standard, for a shape that may not fold has no opposite faces`,
    );
  const before = problems.length;
  const rows = list(net.rows, `${path}.rows`, problems, 1, 6);
  rows.forEach((line, r) => {
    if (typeof line !== "string" || !/^[#.]{1,6}$/.test(line))
      problems.push(`${path}.rows[${r}]: must be 1 to 6 of "#" (a square) and "." (none)`);
  });
  list(net.faces, `${path}.faces`, problems, 6, 6).forEach((f, j) => {
    checkFace(f, `${path}.faces[${j}]`, problems);
  });
  if (problems.length > before) return;
  const cells = cellsOf(rows as string[]);
  if (cells.length !== 6) {
    problems.push(`${path}.rows: must hold exactly 6 squares "#", not ${cells.length}`);
    return;
  }
  const sides = fold(cells);
  if (!sides) {
    problems.push(`${path}.rows: the squares must hold together edge to edge`);
    return;
  }
  if (net.maybe) return;
  if (new Set(sides).size < 6) {
    problems.push(
      `${path}.rows: these 6 squares do not fold into a cube; use one of the 11 nets of a cube`,
    );
    return;
  }
  if (net.standard !== true) return;
  const faces = net.faces as NetFace[];
  faces.forEach((f, j) => {
    if (f.pips === undefined && f.ask === undefined)
      problems.push(`${path}.faces[${j}]: with standard, every face has pips or ask`);
    faces.forEach((g, k) => {
      if (k >= j || f.pips === undefined || g.pips === undefined) return;
      if (f.pips === g.pips)
        problems.push(`${path}.faces[${j}].pips: ${f.pips} is on faces[${k}] too`);
      else if (sides[k] === opposite[sides[j]!] && f.pips + g.pips !== 7)
        problems.push(
          `${path}.faces[${j}].pips: it folds opposite faces[${k}], and ${g.pips} + ${f.pips} is not 7`,
        );
    });
  });
}

function spanOf(net: Net): { cols: number; rows: number } {
  const cells = cellsOf(net.rows);
  return {
    cols: Math.max(...cells.map((c) => c.col)) - Math.min(...cells.map((c) => c.col)) + 1,
    rows: Math.max(...cells.map((c) => c.row)) - Math.min(...cells.map((c) => c.row)) + 1,
  };
}

function sizeOf(nets: readonly Net[]): number {
  const cols = nets.reduce((sum, net) => sum + spanOf(net).cols, 0);
  return Math.min(biggest, (room - gap * (nets.length - 1)) / cols);
}

function drawFace(pen: Pen, f: NetFace, x: number, y: number, s: number): void {
  const color = f.color ?? "white";
  const words = f.text === undefined ? undefined : pen.tongue.own(f.text);
  pen.el("rect", {
    x,
    y,
    width: s,
    height: s,
    fill: colors[color].fill,
    stroke: ink,
    "stroke-width": outline,
    "stroke-linejoin": "round",
  });
  const [cx, cy] = [x + s / 2, y + s / 2];
  if (f.pips !== undefined) {
    const k = s / box;
    for (const [px, py] of pips[f.pips]!)
      pen.el("circle", {
        cx: x + px * k,
        cy: y + py * k,
        r: 6.8 * k,
        fill: textOn(color) === ink ? ink : "#ffffff",
      });
  } else if (words !== undefined) {
    const size = Math.min(s * 0.5, (s * 0.8) / Math.max(1, textWidth(words, 1)));
    // The check bounds the text a scene writes; its words in another language are measured here.
    if (words !== f.text && size < legible)
      throw new SceneError([
        `nets: "${words}", the words of "${f.text}" in ${pen.tongue.lang}, are too long for a square`,
      ]);
    pen.text(cx, cy, words, { size, fill: textOn(color) });
  } else if (f.thing !== undefined) drawThing(pen, f.thing, cx, cy, s * 0.72);
  else if (f.ask) drawThing(pen, { ask: true }, cx, cy, s * 0.8);
}

function sayFace(f: NetFace): string {
  const color = f.color ? colors[f.color].word : "white";
  if (f.pips !== undefined) return `${color} with ${f.pips} dot${f.pips === 1 ? "" : "s"}`;
  if (f.text !== undefined) return `${color} with "${f.text}"`;
  if (f.thing !== undefined) return `${color} with ${article(wordOf(f.thing))}`;
  if (f.ask) return `${color} with a question mark`;
  return `${color}, blank`;
}

/** placed gives a net's rows from the top, each the places of its squares from the net's left, from 1. */
function placed(net: Net): number[][] {
  const cells = cellsOf(net.rows);
  const top = Math.min(...cells.map((c) => c.row));
  const left = Math.min(...cells.map((c) => c.col));
  return Array.from({ length: spanOf(net).rows }, (_, y) =>
    cells.filter((c) => c.row === top + y).map((c) => c.col - left + 1),
  );
}

function sayNet(net: Net): string {
  const rows = placed(net).map(
    (cols, y) => `row ${y + 1}: column${cols.length === 1 ? "" : "s"} ${cols.join(", ")}`,
  );
  const faces = net.faces.map((f, i) => `${i + 1}) ${sayFace(f)}`);
  return `6 squares in ${rows.length} row${rows.length === 1 ? "" : "s"} (${rows.join("; ")}). The squares in reading order, left to right and row by row: ${faces.join("; ")}.${net.standard ? " The dots are those of a standard die: opposite faces add up to 7." : ""}`;
}

function describeEn(nets: readonly Net[]): string {
  const [first] = nets;
  if (nets.length === 1)
    return first!.maybe ? `A shape of ${sayNet(first!)}` : `A net of a cube: ${sayNet(first!)}`;
  const shapes = nets.some((one) => one.maybe);
  const head = (one: Net, i: number) => {
    const name = one.label ?? i + 1;
    if (!shapes) return `Net ${name}`;
    return one.maybe ? `Shape ${name}` : `Shape ${name}, a net of a cube`;
  };
  return `${nets.length} ${shapes ? "shapes of 6 squares" : "nets of a cube"}, side by side. ${nets
    .map((one, i) => `${head(one, i)}: ${sayNet(one)}`)
    .join(" ")}`;
}

// --- words in Russian ----------------------------------------------------------------------

function sayFaceRu(f: NetFace, tongue: Tongue): string {
  const color = colorsRu[f.color ?? "white"].m;
  if (f.pips !== undefined)
    return `${color}, на нём ${f.pips} ${plural(f.pips, "точка", "точки", "точек")}`;
  if (f.text !== undefined) return `${color}, на нём «${tongue.own(f.text)}»`;
  if (f.thing !== undefined) return `${color}, на нём ${wordOf(f.thing, 1, tongue)}`;
  if (f.ask) return `${color}, на нём знак вопроса`;
  return `${color}, пустой`;
}

/** sayNetRu says a net in Russian after what it is called, the same facts as sayNet, in its order. */
function sayNetRu(net: Net, tongue: Tongue): string {
  const rows = placed(net).map(
    (cols, y) => `ряд ${y + 1}: ${cols.length === 1 ? "место" : "места"} ${cols.join(", ")}`,
  );
  const faces = net.faces.map((f, i) => `${i + 1}) ${sayFaceRu(f, tongue)}`);
  return `6 квадратов в ${rows.length} ${plural(rows.length, "ряду", "рядах", "рядах")} (${rows.join("; ")}). Квадраты по порядку, слева направо и ряд за рядом: ${faces.join("; ")}.${net.standard ? " Кубик обычный: на противоположных гранях вместе 7 точек." : ""}`;
}

/**
 * headRu names a net in Russian: by its label when it holds words, a name or a caption, alone in
 * the nominative; else by what it is and its letter or its place — «Развёртка A», «Фигура 2».
 */
function headRu(one: Net, i: number, shapes: boolean, tongue: Tongue): string {
  const what = shapes ? "Фигура" : "Развёртка";
  const label = one.label === undefined ? `${i + 1}` : tongue.own(one.label);
  const words = one.label !== undefined && (nameOf(one.label) || /\p{L}{2}/u.test(label));
  const name = words ? `${label[0]!.toUpperCase()}${label.slice(1)}` : `${what} ${label}`;
  return shapes && !one.maybe ? `${name}, развёртка кубика` : name;
}

function describeRu(nets: readonly Net[], tongue: Tongue): string {
  const [first] = nets;
  if (nets.length === 1)
    return first!.maybe
      ? `Фигура из ${sayNetRu(first!, tongue)}`
      : `Развёртка кубика: ${sayNetRu(first!, tongue)}`;
  const shapes = nets.some((one) => one.maybe);
  const what = shapes ? "фигуры из 6 квадратов" : "развёртки кубика";
  return `${nets.length} ${what}, лежат рядом. ${nets
    .map((one, i) => `${headRu(one, i, shapes, tongue)}: ${sayNetRu(one, tongue)}`)
    .join(" ")}`;
}

export const net: Kind = {
  kind: "net",
  members: ["kind", "nets"],
  languages: ["en", "ru"],
  check(scene: Obj, problems: Problems) {
    only(scene, this.members, "scene", problems);
    list(scene.nets, "nets", problems, 1, 4).forEach((one, i) => {
      if (!isObj(one)) problems.push(`nets[${i}]: must be a net`);
      else checkNet(one, `nets[${i}]`, problems);
    });
    if (problems.length > 0) return;
    if (sizeOf((scene as unknown as NetScene).nets) < smallest)
      problems.push(
        `nets: too wide to draw side by side with squares of at least ${smallest} pixels; use fewer nets, or nets of fewer columns`,
      );
  },
  draw(scene: Obj, pen: Pen) {
    const nets = (scene as unknown as NetScene).nets;
    const s = sizeOf(nets);
    const high = Math.max(...nets.map((one) => spanOf(one).rows)) * s;
    const labelled = nets.some((one) => one.label);
    let x = margin;
    for (const one of nets) {
      const span = spanOf(one);
      const cells = cellsOf(one.rows);
      const top = Math.min(...cells.map((c) => c.row));
      const left = Math.min(...cells.map((c) => c.col));
      const w = span.cols * s;
      const label = one.label === undefined ? undefined : pen.tongue.own(one.label);
      const bw = Math.max(w, label ? textWidth(label, 18) : 0);
      const ox = x + (bw - w) / 2;
      const oy = margin + (high - span.rows * s) / 2;
      cells.forEach((c, i) => {
        drawFace(pen, one.faces[i]!, ox + (c.col - left) * s, oy + (c.row - top) * s, s);
      });
      if (label) pen.text(x + bw / 2, margin + high + 24, label, { size: 18 });
      x += bw + gap;
    }
    const width = x - gap + margin;
    // The check bounds the labels a scene writes; their words in another language are measured here.
    if (pen.tongue.lang !== "en" && width > room + 2 * margin)
      throw new SceneError([
        `nets: the labels in ${pen.tongue.lang} are too long to stand side by side; use shorter words`,
      ]);
    return { width, height: margin + high + (labelled ? 40 : 0) + margin };
  },
  describe(scene: Obj, tongue: Tongue = english) {
    const nets = (scene as unknown as NetScene).nets;
    return tongue.lang === "ru" ? describeRu(nets, tongue) : describeEn(nets);
  },
};
