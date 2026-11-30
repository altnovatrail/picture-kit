import { int, isObj, list, type Obj, only, type Problems } from "../read.ts";

// The cells of an automaton and its rule, read from a scene, and the step that makes one
// generation from the one before: the kind draws the generations it makes, and the solver runs it.

/** A rule of a row: the neighbourhoods — left, self, right, as "#.#" — after which a cell is filled. */
export type RowRule = { row: string[] };
/**
 * A rule by counting: an empty cell is filled when the filled cells next to it are as many as
 * one of born, and a filled one stays filled when they are as many as one of stays. The cells
 * next to one are those to its left and right, in a row; those that share a side with it; or the
 * eight around it.
 */
export type CountRule = { near: Near; born: number[]; stays: number[] };
export const nears = ["row", "sides", "around"] as const;
export type Near = (typeof nears)[number];
export type Rule = RowRule | CountRule;

export type AutomatonScene = {
  kind: "automaton";
  /** Generation 0, row by row: "#" a filled cell, "." an empty one. */
  start: string[];
  rule?: Rule;
  /** A row whose two ends are next to each other, as round a ring. */
  ring?: boolean;
  /** How many generations are drawn, from 0. */
  show?: number;
  /** The generation drawn with a question mark, after those shown. */
  ask?: number;
  color?: string;
};

/** A state: a grid of cells, true where filled. */
export type State = boolean[][];

export const longestRow = 15;
export const mostRows = 8;
export const mostCols = 8;
export const mostShownRow = 8;
export const mostShownGrid = 4;
export const lastAsked = 99;

/** How many cells are next to one, by the kind of nearness. */
export const nearCount: Record<Near, number> = { row: 2, sides: 4, around: 8 };

/** runsOf puts counts in order and joins those that follow on into runs, from and to. */
export function runsOf(counts: readonly number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const k of [...counts].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && last[1] === k - 1) last[1] = k;
    else out.push([k, k]);
  }
  return out;
}

/** The most tiles of counts on a card, each a run of counts that follow on. */
export const mostTiles = 4;

export const isRowRule = (r: Rule): r is RowRule => "row" in r;

export function stateOf(rows: readonly string[]): State {
  return rows.map((r) => [...r].map((c) => c === "#"));
}

export function sameState(a: State, b: State): boolean {
  return a.length === b.length && a.every((row, i) => row.every((c, j) => c === b[i]![j]));
}

export const filledIn = (s: State): number =>
  s.reduce((k, row) => k + row.filter((c) => c).length, 0);

export const keyOf = (s: State): string =>
  s.map((row) => row.map((c) => (c ? "#" : ".")).join("")).join("/");

/**
 * step makes the next generation: every cell at once, from the cells of the one before; a cell
 * beyond the edge is empty, but for a ring, whose ends are next to each other.
 */
export function step(state: State, rule: Rule, ring = false): State {
  const rows = state.length;
  const cols = state[0]!.length;
  const at = (i: number, j: number): boolean => {
    if (ring && rows === 1) return state[0]![(j + cols) % cols]!;
    return i >= 0 && i < rows && j >= 0 && j < cols && state[i]![j]!;
  };
  return state.map((row, i) =>
    row.map((self, j) => {
      if (isRowRule(rule)) {
        const look = [at(i, j - 1), self, at(i, j + 1)].map((c) => (c ? "#" : ".")).join("");
        return rule.row.includes(look);
      }
      const around: [number, number][] =
        rule.near === "row"
          ? [
              [0, -1],
              [0, 1],
            ]
          : rule.near === "sides"
            ? [
                [-1, 0],
                [0, 1],
                [1, 0],
                [0, -1],
              ]
            : [
                [-1, -1],
                [-1, 0],
                [-1, 1],
                [0, 1],
                [1, 1],
                [1, 0],
                [1, -1],
                [0, -1],
              ];
      const k = around.filter(([di, dj]) => at(i + di, j + dj)).length;
      return self ? rule.stays.includes(k) : rule.born.includes(k);
    }),
  );
}

/** generation is the state after n steps from the start. */
export function generation(start: State, rule: Rule, n: number, ring = false): State {
  let s = start;
  for (let t = 0; t < n; t++) s = step(s, rule, ring);
  return s;
}

/** readStart reads generation 0: rows of "#" and ".", all as long, a row or a small grid. */
export function readStart(scene: Obj, problems: Problems): State | undefined {
  const before = problems.length;
  const rows = list(scene.start, "start", problems, 1, mostRows);
  rows.slice(0, mostRows).forEach((r, i) => {
    const path = `start[${i}]`;
    if (typeof r !== "string" || !/^[#.]+$/.test(r))
      problems.push(`${path}: must be a row of cells, "#" filled and "." empty, as "..##."`);
    else if (rows.length === 1 && (r.length < 3 || r.length > longestRow))
      problems.push(`${path}: a row holds from 3 to ${longestRow} cells`);
    else if (rows.length > 1 && (r.length < 2 || r.length > mostCols))
      problems.push(`${path}: a row of a grid holds from 2 to ${mostCols} cells`);
    else if (i > 0 && typeof rows[0] === "string" && r.length !== rows[0].length)
      problems.push(
        `${path}: holds ${r.length} cells, and start[0] ${rows[0].length}; a grid's rows are as long`,
      );
  });
  if (problems.length > before) return undefined;
  return stateOf(rows as string[]);
}

function readCounts(value: unknown, path: string, most: number, problems: Problems): void {
  const counts = list(value, path, problems, 0, most + 1);
  counts.forEach((k, i) => {
    int(k, `${path}[${i}]`, problems, 0, most);
    if (counts.indexOf(k) < i) problems.push(`${path}[${i}]: ${String(k)} is there already`);
  });
}

/** readRule reads a rule of a row, for a single row, or a rule by counting. */
export function readRule(value: unknown, rows: number, problems: Problems): Rule | undefined {
  const before = problems.length;
  if (!isObj(value)) {
    problems.push(
      'rule: must be a rule, as {"row": ["#..", ".#."]} or {"near": "sides", "born": [1], "stays": [0, 1]}',
    );
    return undefined;
  }
  if ("row" in value) {
    only(value, ["row"], "rule", problems, "a rule of a row");
    if (rows > 1) problems.push("rule.row: a rule of a row is for a single row; a grid counts");
    const looks = list(value.row, "rule.row", problems, 1, 7);
    looks.forEach((l, i) => {
      if (typeof l !== "string" || !/^[#.]{3}$/.test(l))
        problems.push(`rule.row[${i}]: must be three cells, left, self and right, as "#.#"`);
      else if (looks.indexOf(l) < i) problems.push(`rule.row[${i}]: ${l} is there already`);
    });
    return problems.length > before ? undefined : (value as RowRule);
  }
  only(value, ["near", "born", "stays"], "rule", problems, "a rule by counting");
  if (!(nears as readonly unknown[]).includes(value.near)) {
    problems.push(`rule.near: must be one of ${nears.join(", ")}`);
    return undefined;
  }
  const near = value.near as Near;
  if (near === "row" && rows > 1)
    problems.push('rule.near: "row" counts the two cells beside one in a single row');
  if (near !== "row" && rows === 1)
    problems.push(`rule.near: a single row counts its "row" neighbours`);
  readCounts(value.born, "rule.born", nearCount[near], problems);
  readCounts(value.stays, "rule.stays", nearCount[near], problems);
  if (problems.length > before) return undefined;
  const r = value as CountRule;
  if (r.born.length + r.stays.length === 0)
    problems.push("rule: a cell is never filled; give born or stays a count");
  else if (runsOf(r.born).length + runsOf(r.stays).length > mostTiles)
    problems.push(
      `rule: ${runsOf(r.born).length + runsOf(r.stays).length} tiles of counts that follow on; at most ${mostTiles}, so that the card stays readable`,
    );
  return problems.length > before ? undefined : r;
}
