// The question how-many-fillings of the solver of grids: in how many ways digits fill the cells by
// rules of the rows, the columns and the blocks.

import type { GridScene } from "../kinds/grid.ts";
import { int, isObj, list, type Obj, only, type Problems } from "../read.ts";
import {
  checkAsks,
  checkBare,
  checkNumbers,
  type Held,
  heldIn,
  numbersRead,
} from "./grid-cells.ts";
import { type Proof, solved, unsolved } from "./proof.ts";

/** What the sum of some cells is: one number, or a number that shared by `by` leaves `left`. */
export type SumRule = { sum: number } | { by: number; left: number };

/** The givens of `how-many-fillings` of GridQuestion, which says what each is. */
export type FillingsGivens = {
  values?: [number, number];
  rows?: SumRule;
  cols?: SumRule;
  blocks?: { rows: number; cols: number } & SumRule;
  size?: [number, number];
};

/**
 * `how-many-fillings`: in how many ways whole numbers fill the cells, the same one in several cells or
 * not, so that the sums keep the rules; a number, which may be 0. It reads a grid of 1 to 6 rows and 2
 * to 7 columns, each cell empty, a number that is already there, or null where there is none; or no
 * scene at all, where the givens tell `size`, [rows, columns]. Refused: a "?", things, fills, walls,
 * doors, a path and labels.
 *
 * Givens: `values`, [least, most], 0 to 9, what may stand in a cell; and at least one rule: `rows`, of
 * the sum of every row, `cols`, of every column, and `blocks`, of every block of so many rows by so
 * many columns wherever it lies, {"rows": 2, "cols": 2, "by": 2, "left": 0}, of two cells or more. A
 * rule is {"sum": 12}, 0 to 378, or {"by": 2, "left": 0}, by 2 to 10. A row or a column is added up
 * over the cells it has, and a block that would hold a missing cell is none.
 *
 * Three by four with 0 and 1, every row and column even: 64. A row of seven, 1 to 9, every three side
 * by side making 12: 52. No answer where there are more than 1 000 000 ways, or where the rules leave
 * too many beginnings to count.
 */
export type FillingsQuestion = { ask: "how-many-fillings" };

const rowsMost = 6;
const colsLeast = 2;
const colsMost = 7;
const valueMost = 9;
const byMost = 10;
const waysMost = 1_000_000;
/** The most different beginnings of a filling that are counted side by side. */
const statesMost = 20_000;
const sumMost = rowsMost * colsMost * valueMost;
const ruled = ["rows", "cols", "blocks"] as const;

function checkRule(
  value: unknown,
  path: string,
  more: readonly string[],
  problems: Problems,
): void {
  if (!isObj(value)) {
    problems.push(`${path}: must be a rule, as {"sum": 12} or {"by": 2, "left": 0}`);
    return;
  }
  only(value, [...more, "sum", "by", "left"], path, problems, "a rule");
  if ((value.sum === undefined) === (value.by === undefined)) {
    problems.push(`${path}: must tell either sum, or by and left, one of the two`);
    return;
  }
  if (value.sum !== undefined) {
    int(value.sum, `${path}.sum`, problems, 0, sumMost);
    if (value.left !== undefined) problems.push(`${path}.left: goes with by, not with sum`);
    return;
  }
  const by = int(value.by, `${path}.by`, problems, 2, byMost);
  int(value.left, `${path}.left`, problems, 0, Math.max(1, by) - 1);
}

/** checkFillings checks the givens and, where there is one, the grid of how-many-fillings. */
export function checkFillings(g: Obj, scene: GridScene | undefined, problems: Problems): void {
  const ask = "how-many-fillings";
  only(g, ["values", ...ruled, "size"], "givens", problems, `the givens of ${ask}`);
  const before = problems.length;
  const values = list(g.values, "givens.values", problems, 2, 2).map((v, i) =>
    int(v, `givens.values[${i}]`, problems, 0, valueMost),
  );
  const [least, most] = problems.length > before ? [0, valueMost] : (values as [number, number]);
  if (least >= most)
    problems.push("givens.values: must be [least, most], the second above the first");
  const size = { rows: rowsMost, cols: colsMost };
  if (scene) {
    size.rows = scene.cells.length;
    size.cols = scene.cells[0]!.length;
    if (size.rows > rowsMost || size.cols < colsLeast || size.cols > colsMost)
      problems.push(
        `cells: ${ask} reads 1 to ${rowsMost} rows and ${colsLeast} to ${colsMost} columns`,
      );
    if (g.size !== undefined) problems.push("givens.size: the grid shows its size; leave it out");
    checkNumbers(ask, scene, problems, true);
    checkAsks(ask, scene, [0, 0], problems);
    checkBare(
      ask,
      scene,
      ["walls", "doors", "path", "rowLabels", "colLabels", "rightLabels", "bottomLabels"],
      problems,
    );
    heldIn(scene).forEach((row, r) => {
      row.forEach((held, c) => {
        const cell = scene.cells[r]![c];
        if (isObj(cell) && cell.fill !== undefined)
          problems.push(`cells[${r}][${c}].fill: ${ask} does not read colours; leave it out`);
        if (typeof held === "number" && (held < least || held > most))
          problems.push(`cells[${r}][${c}]: shows ${held}, which givens.values does not let stand`);
      });
    });
  } else {
    const told = list(g.size, "givens.size", problems, 2, 2);
    size.rows = int(told[0], "givens.size[0]", problems, 1, rowsMost);
    size.cols = int(told[1], "givens.size[1]", problems, colsLeast, colsMost);
  }
  if (ruled.every((m) => g[m] === undefined))
    problems.push("givens: no rule is told; give rows, cols or blocks");
  for (const m of ["rows", "cols"] as const)
    if (g[m] !== undefined) checkRule(g[m], `givens.${m}`, [], problems);
  if (g.blocks === undefined) return;
  checkRule(g.blocks, "givens.blocks", ["rows", "cols"], problems);
  if (!isObj(g.blocks)) return;
  const h = int(g.blocks.rows, "givens.blocks.rows", problems, 1, size.rows);
  const w = int(g.blocks.cols, "givens.blocks.cols", problems, 1, size.cols);
  if (h * w === 1) problems.push("givens.blocks: one cell is no block; a block has two or more");
}

/** A rule put on some cells, by their places in the order the cells are filled. */
type Ruled = { cells: number[]; rule: SumRule };

/** ruledIn lists the rows, columns and blocks that the givens put a rule on, of the cells there are. */
function ruledIn(
  held: readonly (readonly (Held | undefined)[])[],
  g: FillingsGivens,
  across: boolean,
) {
  const [rows, cols] = [held.length, held[0]!.length];
  const places = held.flatMap((row, r) =>
    row.flatMap((h, c) => (h === null ? [] : [{ r, c, held: h }])),
  );
  if (!across) places.sort((a, b) => a.c - b.c || a.r - b.r);
  const at = (r: number, c: number) => places.findIndex((p) => p.r === r && p.c === c);
  const block = (top: number, left: number, h: number, w: number) =>
    Array.from({ length: h * w }, (_, k) => at(top + Math.floor(k / w), left + (k % w)));
  const out: Ruled[] = [];
  const { blocks } = g;
  const put = (cells: number[], rule: SumRule) => {
    if (cells.length > 0) out.push({ cells: cells.sort((a, b) => a - b), rule });
  };
  const there = (k: number) => k >= 0;
  if (g.rows) for (let r = 0; r < rows; r++) put(block(r, 0, 1, cols).filter(there), g.rows);
  if (g.cols) for (let c = 0; c < cols; c++) put(block(0, c, rows, 1).filter(there), g.cols);
  if (blocks)
    for (let r = 0; r + blocks.rows <= rows; r++)
      for (let c = 0; c + blocks.cols <= cols; c++) {
        const cells = block(r, c, blocks.rows, blocks.cols);
        if (cells.every(there)) put(cells, blocks);
      }
  return { places, rules: out };
}

/** What a sum makes of a rule so far: itself, or what it leaves. */
const madeOf = (rule: SumRule, sum: number) => ("by" in rule ? sum % rule.by : sum);
/** How many different things a sum may make of a rule on the way. */
const beginningsOf = (rule: SumRule) => ("by" in rule ? rule.by : rule.sum + 1);

/**
 * count fills the cells in order and keeps, of each beginning, only what the rules begun by it have
 * made so far, so that beginnings that go on alike are counted together. It gives nothing where they
 * are too many.
 */
function count(
  { places, rules }: ReturnType<typeof ruledIn>,
  [least, most]: readonly [number, number],
): number | undefined {
  type State = { made: number[]; ways: number };
  let states = new Map<string | number, State>([["", { made: [], ways: 1 }]]);
  let open: Ruled[] = [];
  for (const [k, { held }] of places.entries()) {
    const now = [...open, ...rules.filter((r) => r.cells[0] === k)];
    const stays = now.map((r) => r.cells.at(-1)! > k);
    /** The rules the cell counts for; one that ends, ends with a cell of its own. */
    const on = now.flatMap((r, i) => (r.cells.includes(k) ? [i] : []));
    const values =
      typeof held === "number"
        ? [held]
        : Array.from({ length: most - least + 1 }, (_, i) => least + i);
    // Values that leave the same in every rule of the cell are tried once, for all of them.
    const alike = new Map<string, { value: number; many: number }>();
    for (const value of values) {
      const key = on.map((i) => madeOf(now[i]!.rule, value)).join(" ");
      alike.set(key, { value, many: (alike.get(key)?.many ?? 0) + 1 });
    }
    // What stays open makes one number, each rule a digit of its own, while a number can hold it.
    let all = 1;
    const weights = now.map(({ rule }, i) => {
      const weight = all;
      if (stays[i]) all *= beginningsOf(rule);
      return stays[i] ? weight : 0;
    });
    const next = new Map<string | number, State>();
    for (const { made, ways } of states.values())
      for (const { value, many } of alike.values()) {
        const sums = now.map((_, i) => made[i] ?? 0);
        const kept = on.every((i) => {
          const { rule } = now[i]!;
          const sum = madeOf(rule, sums[i]! + value);
          sums[i] = sum;
          if (stays[i]) return "by" in rule || sum <= rule.sum;
          return sum === ("by" in rule ? rule.left : rule.sum);
        });
        if (!kept) continue;
        const key =
          all <= Number.MAX_SAFE_INTEGER
            ? sums.reduce((n, sum, i) => n + sum * weights[i]!, 0)
            : sums.filter((_, i) => stays[i]).join(" ");
        const same = next.get(key);
        if (same) same.ways += ways * many;
        else if (next.size === statesMost) return undefined;
        else next.set(key, { made: sums.filter((_, i) => stays[i]), ways: ways * many });
      }
    states = next;
    open = now.filter((_, i) => stays[i]);
  }
  return [...states.values()].reduce((all, s) => all + s.ways, 0);
}

/** loadOf is how many beginnings an order of the cells may leave side by side at the most, as a logarithm. */
function loadOf({ places, rules }: ReturnType<typeof ruledIn>): number {
  const sizes = places.map((_, k) =>
    rules
      .filter(({ cells }) => cells[0]! <= k && cells.at(-1)! > k)
      .reduce((all, { rule }) => all + Math.log(beginningsOf(rule)), 0),
  );
  return Math.max(...sizes);
}

/** solveFillings counts the fillings along the rows or down the columns, first where fewer beginnings stand side by side. */
export function solveFillings(scene: GridScene | undefined, g: FillingsGivens): Proof {
  const reads = scene ? numbersRead(scene) : [];
  const held: (Held | undefined)[][] = scene
    ? heldIn(scene)
    : Array.from({ length: g.size![0] }, () => Array<Held>(g.size![1]).fill("empty"));
  const [one, two] = [true, false]
    .map((across) => ruledIn(held, g, across))
    .sort((a, b) => loadOf(a) - loadOf(b));
  const found = count(one!, g.values!) ?? count(two!, g.values!);
  if (found === undefined)
    return unsolved("the rules leave too many beginnings to count the ways", reads);
  if (found > waysMost) return unsolved(`there are more than ${waysMost} ways`, reads);
  return solved({ number: found }, reads);
}
