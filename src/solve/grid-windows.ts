// The question from-windows of the solver of grids: cells whose sums are told for every window of a
// size, and what follows for some of them.

import {
  type Equation,
  equation,
  fixedBy,
  one,
  type Rat,
  rat,
  reduce,
  toNumber,
} from "../kinds/exact.ts";
import type { At, GridScene } from "../kinds/grid.ts";
import {
  int,
  isObj,
  largestNumber,
  list,
  type Obj,
  oneOf,
  only,
  type Problems,
  wholeOf,
} from "../read.ts";
import { checkAsks, checkBare, checkNumbers, heldIn, numbersRead } from "./grid-cells.ts";
import { type Proof, solved, unsolved } from "./proof.ts";
import { fill, type Sum } from "./whole-fill.ts";

/** A block of cells, `size` [rows, columns], wherever it lies, and what its cells make, `sum`. */
export type CellWindow = { size: [number, number]; turned?: true; sum?: number };

/** A rectangle of cells between two corners, [row, column] from 1, and what its cells make. */
export type GridPart = { from: At; to: At; sum: number };

/** The givens of `from-windows` of GridQuestion, which says what each is. */
export type FromWindowsGivens = {
  windows?: CellWindow[];
  diagonals?: number;
  parts?: GridPart[];
  all?: number;
};

/**
 * `from-windows`: whole numbers from 0 stand in the cells, most of them not shown, and the sums of
 * some are told; a number. `want` is
 *
 * - "asked", what the cells with "?", one to six of them, make together, or the number of the one;
 * - "window", what the cells of a window make that givens.windows names without its sum, one such
 *   entry; no "?" in the grid;
 * - "all", what all the cells make; no "?" in the grid.
 *
 * It reads a grid of 1 to 10 rows and 2 to 10 columns, each cell a whole number 0 to 10 000, empty or
 * "?", and the labels on the right and at the bottom as the sums of the rows and of the columns.
 * Refused: a cell left out, things, walls, doors and a path. A fill, and the labels on the left and on
 * top, are not read.
 *
 * Givens, at least one of them unless the grid has such labels, every sum 0 to 10 000: `windows`, 1
 * to 3 blocks of cells, {"size": [rows, columns], "sum": 12}, of two cells or more, every place of
 * the grid where the block fits; with "turned": true the block turned the other way too, which must
 * fit as well and is refused for a square one; without sum all windows of the entry make one sum that
 * is not told; `diagonals`, what each of the two diagonals of a square grid makes; `parts`, 1 to 8
 * rectangles {"from": [row, column], "to": [row, column], "sum": 35}, counted from 1 at the top left,
 * from above and left of to or the same cell; `all`, what all the cells make, refused with want
 * "all". Refused too: two sums told of the very same cells, the labels' among them, and a sum of just
 * the cells that the question asks of.
 *
 * 7, two cells, 2, four cells, 5 in a row of eight, and every three side by side make the same: 14 is
 * that sum. Proved where the sums fix what is asked and whole numbers from 0 make every one of them;
 * no answer where they contradict one another or no whole numbers from 0 do. Not proved where
 * two fillings differ in what is asked, two such values its candidates; and where the sums alone do
 * not fix it, or the search for a filling is too long, with none.
 */
export type FromWindowsQuestion = { ask: "from-windows"; want: "asked" | "window" | "all" };

const wants = ["asked", "window", "all"] as const;
const windowsMost = 3;
const partsMost = 8;
const asksMost = 6;

/** The sums of a row or a column beside it. */
const labels = ["rightLabels", "bottomLabels"] as const;

const nameOf = (r: number, c: number) => `${r},${c}`;

function checkWindows(value: unknown, scene: GridScene, problems: Problems): void {
  const [rows, cols] = [scene.cells.length, scene.cells[0]!.length];
  list(value, "givens.windows", problems, 1, windowsMost).forEach((w, i) => {
    const path = `givens.windows[${i}]`;
    if (!isObj(w)) {
      problems.push(`${path}: must be a window, as {"size": [1, 3], "sum": 12}`);
      return;
    }
    only(w, ["size", "turned", "sum"], path, problems, "a window");
    if (w.sum !== undefined) int(w.sum, `${path}.sum`, problems, 0, largestNumber);
    if (w.turned !== undefined && w.turned !== true)
      problems.push(`${path}.turned: must be true, or left out`);
    const before = problems.length;
    const size = list(w.size, `${path}.size`, problems, 2, 2).map((n, k) =>
      int(n, `${path}.size[${k}]`, problems, 1, 10),
    );
    if (problems.length > before) return;
    const [h, v] = size as [number, number];
    if (h * v === 1) problems.push(`${path}.size: one cell is no window; a window has two or more`);
    if (h > rows || v > cols)
      problems.push(`${path}.size: a window of ${h} by ${v} fits nowhere in ${rows} by ${cols}`);
    if (w.turned === true && h === v)
      problems.push(`${path}.turned: a square window is the same turned`);
    else if (w.turned === true && (v > rows || h > cols))
      problems.push(`${path}.turned: the window turned, ${v} by ${h}, fits nowhere`);
  });
}

function checkParts(value: unknown, scene: GridScene, problems: Problems): void {
  const most = [scene.cells.length, scene.cells[0]!.length];
  list(value, "givens.parts", problems, 1, partsMost).forEach((p, i) => {
    const path = `givens.parts[${i}]`;
    if (!isObj(p)) {
      problems.push(`${path}: must be a part, as {"from": [3, 1], "to": [3, 5], "sum": 35}`);
      return;
    }
    only(p, ["from", "to", "sum"], path, problems, "a part");
    int(p.sum, `${path}.sum`, problems, 0, largestNumber);
    const before = problems.length;
    const [from, to] = (["from", "to"] as const).map((m) =>
      list(p[m], `${path}.${m}`, problems, 2, 2).map((n, k) =>
        int(n, `${path}.${m}[${k}]`, problems, 1, most[k] ?? 1),
      ),
    ) as [number[], number[]];
    if (problems.length === before && (from[0]! > to[0]! || from[1]! > to[1]!))
      problems.push(`${path}.to: must be below and right of from, or in its row or column`);
  });
}

/** checkFromWindows checks the member, the givens and the grid of from-windows. */
export function checkFromWindows(q: Obj, g: Obj, scene: GridScene, problems: Problems): void {
  const want = oneOf(q.want, wants, "question.want", problems);
  only(
    g,
    ["windows", "diagonals", "parts", "all"],
    "givens",
    problems,
    "the givens of from-windows",
  );
  const [rows, cols] = [scene.cells.length, scene.cells[0]!.length];
  if (cols < 2) problems.push("cells: from-windows reads 2 to 10 columns");
  checkNumbers("from-windows", scene, problems);
  checkAsks(`from-windows "${want}"`, scene, want === "asked" ? [1, asksMost] : [0, 0], problems);
  checkBare("from-windows", scene, ["walls", "doors", "path"], problems);
  for (const side of labels)
    scene[side]?.forEach((label, i) => {
      if (wholeOf(label) === undefined)
        problems.push(`${side}[${i}]: must be the sum, a whole number from 0 to ${largestNumber}`);
    });
  const told = Object.keys(g).length > 0 || labels.some((side) => scene[side] !== undefined);
  if (!told) problems.push("givens: no sum is told; give windows, diagonals, parts or all");
  if (g.windows !== undefined) checkWindows(g.windows, scene, problems);
  if (g.parts !== undefined) checkParts(g.parts, scene, problems);
  if (g.diagonals !== undefined) {
    int(g.diagonals, "givens.diagonals", problems, 0, largestNumber);
    if (rows !== cols) problems.push("givens.diagonals: only a square grid has two diagonals");
  }
  if (g.all !== undefined) {
    int(g.all, "givens.all", problems, 0, largestNumber);
    if (want === "all") problems.push("givens.all: tells what the question asks");
  }
  if (problems.length === 0) checkTold(want, g as FromWindowsGivens, scene, problems);
  if (want !== "window") return;
  const untold = Array.isArray(g.windows)
    ? g.windows.filter((w) => isObj(w) && w.sum === undefined).length
    : 0;
  if (untold !== 1)
    problems.push(
      `givens.windows: "window" asks the sum of the one entry that has none, and there are ${untold}`,
    );
}

/** One told sum: its path, its cells, by their names, and the number, or the name of the untold sum of a window. */
type Told = { path: string; cells: string[]; sum: number | string };

/** toldBy lists every sum that the givens and the labels of the grid tell. */
function toldBy(scene: GridScene, g: FromWindowsGivens): Told[] {
  const [rows, cols] = [scene.cells.length, scene.cells[0]!.length];
  const out: Told[] = [];
  const block = ([top, left]: At, [h, w]: readonly [number, number]) =>
    Array.from({ length: h * w }, (_, k) => nameOf(top + Math.floor(k / w), left + (k % w)));
  (g.windows ?? []).forEach(({ size, turned, sum }, i) => {
    for (const [h, w] of turned ? [size, [size[1], size[0]] as const] : [size])
      for (let r = 0; r + h <= rows; r++)
        for (let c = 0; c + w <= cols; c++)
          out.push({
            path: `givens.windows[${i}]`,
            cells: block([r, c], [h, w]),
            sum: sum ?? `window ${i}`,
          });
  });
  for (const [i, { from, to, sum }] of (g.parts ?? []).entries())
    out.push({
      path: `givens.parts[${i}]`,
      cells: block([from[0] - 1, from[1] - 1], [to[0] - from[0] + 1, to[1] - from[1] + 1]),
      sum,
    });
  if (g.diagonals !== undefined)
    for (const at of [(r: number) => r, (r: number) => cols - 1 - r])
      out.push({
        path: "givens.diagonals",
        cells: scene.cells.map((_, r) => nameOf(r, at(r))),
        sum: g.diagonals,
      });
  if (g.all !== undefined)
    out.push({ path: "givens.all", cells: block([0, 0], [rows, cols]), sum: g.all });
  scene.rightLabels?.forEach((label, r) => {
    out.push({ path: "rightLabels", cells: block([r, 0], [1, cols]), sum: Number(label) });
  });
  scene.bottomLabels?.forEach((label, c) => {
    out.push({ path: "bottomLabels", cells: block([0, c], [rows, 1]), sum: Number(label) });
  });
  return out;
}

/** checkTold refuses a sum that tells again what another does, or tells what the question asks. */
function checkTold(want: string, g: FromWindowsGivens, scene: GridScene, problems: Problems): void {
  const names = heldIn(scene).flatMap((row, r) =>
    row.flatMap((h, c) => (want === "all" || h === "ask" ? [nameOf(r, c)] : [])),
  );
  const asked = want === "window" ? undefined : names.join(" ");
  const before = new Map<string, string>();
  const found = new Set<string>();
  for (const { path, cells, sum } of toldBy(scene, g)) {
    const key = cells.toSorted().join(" ");
    const first = before.get(key);
    if (first !== undefined) found.add(`${path}: a sum of ${first} is of the very same cells`);
    else if (key === asked && typeof sum === "number")
      found.add(`${path}: tells what the question asks`);
    before.set(key, path);
  }
  problems.push(...found);
}

/** wholeSum writes an equation in whole coefficients, or nothing where they grow too large to add up. */
function wholeSum({ terms, value }: Equation, names: readonly string[]): Sum[] {
  const by = [...terms.values(), value].reduce((all, c) => {
    const more = rat(all, c.d);
    return all * more.d;
  }, 1n);
  const read = (c: Rat) => Number((c.n * by) / c.d);
  const out = {
    terms: [...terms].map(([k, c]) => [names.indexOf(k), read(c)] as const),
    value: read(value),
  };
  return [out.value, ...out.terms.map(([, c]) => c)].every((n) => Math.abs(n) < 1e9) ? [out] : [];
}

/**
 * solveFromWindows works out what the sums fix by elimination, and proves it by whole numbers from 0
 * that make every sum; where they fix nothing it looks for two fillings that differ.
 */
export function solveFromWindows(
  scene: GridScene,
  { want }: FromWindowsQuestion,
  g: FromWindowsGivens,
): Proof {
  const reads = [...numbersRead(scene), ...labels.filter((side) => scene[side] !== undefined)];
  const held = heldIn(scene);
  const all = held.flatMap((row, r) => row.map((h, c) => ({ h, name: nameOf(r, c) })));
  const shown = new Map(
    all.flatMap(({ h, name }) => (typeof h === "number" ? [[name, rat(h)] as const] : [])),
  );
  const target = {
    asked: all.filter(({ h }) => h === "ask").map(({ name }) => name),
    window: (g.windows ?? []).flatMap((w, i) => (w.sum === undefined ? [`window ${i}`] : [])),
    all: all.map(({ name }) => name),
  }[want];
  const sums = toldBy(scene, g);
  const windows = [...new Set(sums.flatMap(({ sum }) => (typeof sum === "string" ? [sum] : [])))];
  const names = [...all.map(({ name }) => name), ...windows, "asked"];
  const minus = rat(-1);
  const told = [
    ...sums.map(({ cells, sum }) =>
      equation(
        [
          ...cells.map((c): [string, Rat] => [c, one]),
          ...(typeof sum === "string" ? [[sum, minus] as [string, Rat]] : []),
        ],
        typeof sum === "string" ? rat(0) : rat(sum),
      ),
    ),
    equation([...target.map((t): [string, Rat] => [t, one]), ["asked", minus]], rat(0)),
    ...[...shown].map(([name, v]) => equation([[name, one]], v)),
  ];
  // The shown cells go first, so that the rows kept hold the cells that are not shown alone.
  const order = [...shown.keys(), ...names.filter((name) => !shown.has(name))];
  const found = reduce(told, order);
  if (found.clash) return unsolved("the sums contradict one another", reads);
  const fixed = fixedBy(found, [["asked", one]]);
  const lines = [...told, ...found.rows].flatMap((e) => wholeSum(e, names));
  const fillings = (least: number, most: number) =>
    fill(lines, {
      least: names.map((name) => (name === "asked" ? least : 0)),
      most: names.map((name) =>
        name === "asked" ? most : name.startsWith("window") ? cellsMost : largestNumber,
      ),
    });
  const first = fillings(0, cellsMost);
  const unsure = unsolved("no filling was found in reach that would settle it", reads);
  if (first === "none") return unsolved("no whole numbers from 0 make every sum", reads);
  if (first === "unsure") return unsure;
  const value = first.at(-1)!;
  if (fixed) return solved({ number: toNumber(fixed) }, reads);
  for (const [least, most] of [
    [0, value - 1],
    [value + 1, cellsMost],
  ] as const) {
    const other = least > most ? "none" : fillings(least, most);
    if (typeof other === "string") continue;
    const two = [value, other.at(-1)!].sort((a, b) => a - b);
    return unsolved(
      `the sums leave it open: ${two.join(" and ")} both fit`,
      reads,
      two.map((number) => ({ number })),
    );
  }
  return unsolved("the sums alone do not fix it", reads);
}

/** The most that all the cells of a grid make, and a window of them. */
const cellsMost = 100 * largestNumber;
