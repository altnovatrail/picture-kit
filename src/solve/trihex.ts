import { budget, searchMarks } from "../kinds/puzzlegrid-parts.ts";
import {
  boardOfScene,
  entriesOf,
  marksOfScene,
  pyramidOf,
  type TrihexCell,
  type TrihexScene,
  wallSetOf,
} from "../kinds/trihex.ts";
import {
  type Board,
  mostTries,
  partsOf,
  perimeterOf,
  shapeKey,
  solvePyramid,
  stepsOf,
  trianglesOf,
} from "../kinds/trihex-parts.ts";
import { int, isObj, only, type Problems, text } from "../read.ts";
import { type ColorName, colors, isColor } from "../style.ts";
import { checkThing, sameThing, type Thing, wordOf } from "../things.ts";
import { article } from "../words.ts";
import {
  noScene,
  type Proof,
  type Solver,
  sameValue,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, sceneless } from "./question.ts";

/**
 * The questions about a board of triangle or hexagon cells. A cell is
 * "of" a fill, a thing or a text when it has that fill or holds it.
 *
 * - `how-many-cells`: how many cells the board has, or how many are of the
 *   question's `fill`, `thing` or `text`, a number.
 * - `how-many-triangles`: how many triangles of whole cells a board of the
 *   triangle lattice holds, of every size or of side `size`, every cell of
 *   each of the `fill` when the question names one: a number. Each triangle
 *   of side k, pointing up or down, is tried at every point of the lattice.
 * - `touching`: how many cells share a side with a cell of the question's
 *   `fill` or `thing` and are not of it themselves, a number.
 * - `fewest-steps`: the fewest steps from the cell holding the thing `from`
 *   to the one holding `to`, each step to a cell that shares a side, never
 *   across a wall nor into a cell holding the thing `avoid` or of the fill
 *   `avoidFill`: a number, found by a search of the board breadth first.
 * - `most-dominoes`: the most pieces of two cells that share a side and lie on
 *   the board at once, each cell under one of them at most: a number. A cell
 *   with a fill or a thing is left out. It reads every listed cell, and refuses
 *   a rule, a text, a mark, a "?" and walls. A triangle of side 4 takes 6.
 * - `perimeter`: how many sides of small cells bound the cells of the
 *   question's `fill`, or the whole board, a number.
 * - `how-many-parts`: how many parts the walls cut the board into, a number.
 * - `same-parts`: whether every part has the same shape, a turn, a flip
 *   and a move of the board carrying one onto another: a truth.
 * - `in-cell`: what stands at the one "?" of a board with a rule. In a
 *   pyramid of sums or colours, the cells given are equations in the bottom
 *   row, solved exactly — in the fractions, or numbering the colours modulo
 *   3 —, and a pyramid of sums then tries every bottom row of whole numbers
 *   from 0 that keeps them, its free cells from 0 to the largest number
 *   given, at most 100 000 rows; a pyramid of differences builds up from
 *   the cells given. The answer is a number, or the colour's name as a
 *   text. On a board of counts, whether the "?" holds a mark in every
 *   filling, a truth: the search of puzzlegrid's marks fills the board
 *   every way, and stops after 2 000 000 steps or 1000 fillings.
 * - `how-many-marks`: how many marks every filling of a board of counts
 *   holds, by the same search, a number.
 *
 * Givens: for a board of counts, `marks`, how many it holds in all, as a
 * statement may say; no other. The answers read the cells a question looks
 * at — all of them, when it seeks some of them —, and the walls a way or a
 * cut crosses.
 */
export type TrihexQuestion =
  | { ask: "how-many-cells"; fill?: ColorName; thing?: Thing; text?: string }
  | { ask: "how-many-triangles"; size?: number; fill?: ColorName }
  | { ask: "touching"; fill?: ColorName; thing?: Thing }
  | { ask: "fewest-steps"; from: Thing; to: Thing; avoid?: Thing; avoidFill?: ColorName }
  | { ask: "most-dominoes" }
  | { ask: "perimeter"; fill?: ColorName }
  | { ask: "how-many-parts" }
  | { ask: "same-parts" }
  | { ask: "in-cell" }
  | { ask: "how-many-marks" };

/** The givens of a board of counts: how many marks it holds in all. */
export type TrihexGivens = { marks?: number };

const members = {
  "how-many-cells": ["fill", "thing", "text"],
  "how-many-triangles": ["size", "fill"],
  touching: ["fill", "thing"],
  "fewest-steps": ["from", "to", "avoid", "avoidFill"],
  "most-dominoes": [],
  perimeter: ["fill"],
  "how-many-parts": [],
  "same-parts": [],
  "in-cell": [],
  "how-many-marks": [],
} as const;
type Ask = keyof typeof members;

/** The most fillings a search of marks counts before it stops. */
const mostFound = 1000;
const stopped = `the search stopped after ${budget} steps or ${mostFound} fillings`;
const none = "no filling keeps the rule and the cells given";

function checkFill(value: unknown, path: string, problems: Problems): void {
  if (!isColor(value) || value === "white")
    problems.push(`${path}: must be a colour other than white, as a cell's fill`);
}

/** isOf tells whether a cell's entry is of a fill, a thing or a text. */
function isOf(
  e: TrihexCell | undefined,
  of: { fill?: unknown; thing?: unknown; text?: unknown },
): boolean {
  if (!e) return false;
  if (of.fill !== undefined) return e.fill === of.fill;
  if (of.thing !== undefined) return e.thing !== undefined && sameThing(e.thing, of.thing as Thing);
  return e.text !== undefined && e.text === of.text;
}

/** checkPlain refuses a board that shows more than cells and those left out to most-dominoes; a "?" is refused before. */
function checkPlain(scene: TrihexScene, problems: Problems): void {
  for (const m of ["rule", "walls"] as const)
    if (scene[m] !== undefined)
      problems.push(`${m}: most-dominoes covers a board of cells alone; leave ${m} out`);
  (scene.cells ?? []).forEach((c, i) => {
    for (const m of ["text", "mark"] as const)
      if (c[m] !== undefined)
        problems.push(
          `cells[${i}].${m}: most-dominoes leaves out a cell with a fill or a thing; leave ${m} out`,
        );
  });
}

function check(question: unknown, givens: unknown, scene: TrihexScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  for (const m of ["fill", "avoidFill"])
    if (q[m] !== undefined) checkFill(q[m], `question.${m}`, problems);
  for (const m of ["thing", "from", "to", "avoid"])
    if (q[m] !== undefined) checkThing(q[m], `question.${m}`, problems);
  if (q.text !== undefined) text(q.text, "question.text", problems, 3);
  if (q.size !== undefined) int(q.size, "question.size", problems, 1, 8);
  const named = ["fill", "thing", "text"].filter((m) => q[m] !== undefined);
  if (ask !== "touching" && named.length > 1)
    problems.push(`question: ${ask} counts the cells of one fill, thing or text`);
  if (ask === "touching" && named.length !== 1)
    problems.push("question: touching names the cells it looks round, by one fill or thing");
  if (ask === "fewest-steps")
    for (const m of ["from", "to"])
      if (q[m] === undefined)
        problems.push(`question.${m}: fewest-steps needs the things it goes ${m}`);
  if (givens !== undefined) {
    if (!isObj(givens)) problems.push("givens: must be an object");
    else {
      only(givens, ["marks"], "givens", problems, "the givens of a board of cells");
      if (givens.marks !== undefined) int(givens.marks, "givens.marks", problems, 0, 200);
    }
  }
  if (!scene) {
    sceneless(ask, "a scene of trihex", problems);
    return problems;
  }
  if (problems.length > 0) return problems;
  const board = boardOfScene(scene);
  const entries = entriesOf(scene, board);
  const asked = entries.filter((e) => e?.ask).length;
  const g = isObj(givens) ? givens : {};
  if (
    g.marks !== undefined &&
    (scene.rule !== "counts" || !["in-cell", "how-many-marks"].includes(ask))
  )
    problems.push("givens.marks: only a question of the marks of a board of counts takes them");
  if (ask === "in-cell") {
    if (scene.rule === undefined) problems.push("question.ask: in-cell reads a board with a rule");
    if (asked !== 1)
      problems.push(
        `question.ask: in-cell asks about one cell with a "?", and the board has ${asked}`,
      );
  } else if (asked > 0)
    problems.push(
      `question.ask: ${ask} asks about the whole board; a "?" would ask about one cell`,
    );
  if (ask === "how-many-marks" && scene.rule !== "counts")
    problems.push("question.ask: how-many-marks counts the marks of a board of rule counts");
  if (ask === "most-dominoes") checkPlain(scene, problems);
  if (ask === "how-many-triangles" && scene.lattice !== "triangle")
    problems.push(
      "question.ask: how-many-triangles counts the triangles of a board of the triangle lattice",
    );
  if (q.size !== undefined && (q.size as number) > board.rows.length)
    problems.push(
      `question.size: the board has ${board.rows.length} rows, so no triangle is larger`,
    );
  if ((ask === "how-many-parts" || ask === "same-parts") && (scene.walls ?? []).length === 0)
    problems.push(`question.ask: ${ask} cuts the board along its walls, and it has none`);
  const say = (m: string) =>
    m === "fill" || m === "avoidFill"
      ? colors[q[m] as ColorName].word
      : article(wordOf(q[m] as Thing));
  // A cell named that no cell is of asks about nothing, but for a count, which may be 0.
  for (const [m, by] of [
    ["fill", "fill"],
    ["thing", "thing"],
    ["avoid", "thing"],
    ["avoidFill", "fill"],
  ] as const)
    if (
      q[m] !== undefined &&
      ask !== "how-many-cells" &&
      !entries.some((e) => isOf(e, { [by]: q[m] }))
    )
      problems.push(
        `question.${m}: no cell of the board ${by === "fill" ? `is ${say(m)}` : `holds ${say(m)}`}`,
      );
  for (const m of ["from", "to"])
    if (q[m] !== undefined) {
      const k = entries.filter((e) => isOf(e, { thing: q[m] })).length;
      if (k !== 1)
        problems.push(`question.${m}: one cell holds ${say(m)} to go ${m}, and the board has ${k}`);
    }
  return problems;
}

/**
 * mostDominoes goes over the cells in order, each left bare or covered with a later one beside it,
 * and keeps for each set of later cells already covered the most pieces laid: so few cells lie
 * beside earlier ones that every way fits in a thousand or so.
 */
function mostDominoes(board: Board, out: ReadonlySet<number>): number {
  let ways = new Map<string, { covered: number[]; laid: number }>([["", { covered: [], laid: 0 }]]);
  board.cells.forEach((_, i) => {
    const next: typeof ways = new Map();
    const keep = (covered: number[], laid: number) => {
      const key = covered.join();
      if ((next.get(key)?.laid ?? -1) < laid) next.set(key, { covered, laid });
    };
    for (const { covered, laid } of ways.values()) {
      const later = covered.filter((j) => j !== i);
      keep(later, laid);
      if (out.has(i) || later.length < covered.length) continue;
      for (const j of board.next[i]!)
        if (j > i && !out.has(j) && !covered.includes(j))
          keep(
            [...covered, j].sort((a, b) => a - b),
            laid + 1,
          );
    }
    ways = next;
  });
  return Math.max(...[...ways.values()].map((w) => w.laid));
}

/** The facts of a board: each cell that holds something, and each wall. */
function facts(scene: TrihexScene): string[] {
  return [
    ...(scene.cells ?? []).map((_, i) => `cells[${i}]`),
    ...(scene.walls ?? []).map((_, i) => `walls[${i}]`),
  ];
}

const cellsOf = (scene: TrihexScene) => (scene.cells ?? []).map((_, i) => `cells[${i}]`);
const wallsRead = (scene: TrihexScene) => (scene.walls ?? []).map((_, i) => `walls[${i}]`);

/** marksRun fills a board of counts every way, keeping the "?" and the count of each filling. */
function marksRun(
  scene: TrihexScene,
  board: Board,
  at: number | undefined,
  total: number | undefined,
) {
  const out = { count: 0, values: [] as Value[] };
  const ran = searchMarks(marksOfScene(scene, board, total), (marks) => {
    out.count++;
    const value: Value =
      at === undefined ? { number: marks.filter((v) => v).length } : { truth: marks[at]! };
    if (!out.values.some((v) => sameValue(v, value))) out.values.push(value);
    return out.count < mostFound;
  });
  return { ...out, complete: ran };
}

function solve(
  scene: TrihexScene | undefined,
  question: TrihexQuestion,
  givens: TrihexGivens = {},
): Proof {
  if (!scene) return noScene;
  const board = boardOfScene(scene);
  const entries = entriesOf(scene, board);
  const q = question as { ask: Ask } & Record<string, unknown>;
  const ask = q.ask;
  const cells = cellsOf(scene);
  const of = (i: number) => isOf(entries[i], { fill: q.fill, thing: q.thing, text: q.text });
  const seeks = q.fill !== undefined || q.thing !== undefined || q.text !== undefined;
  const all = board.cells.map((_, i) => i);
  if (ask === "how-many-cells")
    return solved(
      { number: seeks ? all.filter((i) => of(i)).length : all.length },
      seeks ? cells : [],
    );
  if (ask === "how-many-triangles")
    return solved(
      { number: trianglesOf(board, (i) => !seeks || of(i), q.size as number | undefined) },
      seeks ? cells : [],
    );
  if (ask === "most-dominoes") {
    const out = new Set(all.filter((i) => entries[i]?.fill ?? entries[i]?.thing));
    return solved({ number: mostDominoes(board, out) }, cells);
  }
  if (ask === "perimeter")
    return solved(
      { number: perimeterOf(board, new Set(all.filter((i) => !seeks || of(i)))) },
      seeks ? cells : [],
    );
  if (ask === "touching") {
    const near = all.filter((i) => !of(i) && board.next[i]!.some((j) => of(j)));
    return solved({ number: near.length }, cells);
  }
  const walls = wallSetOf(scene, board);
  if (ask === "fewest-steps") {
    const at = (thing: unknown) => all.find((i) => isOf(entries[i], { thing }))!;
    const blocked = new Set(
      all.filter(
        (i) =>
          (q.avoid !== undefined && isOf(entries[i], { thing: q.avoid })) ||
          (q.avoidFill !== undefined && isOf(entries[i], { fill: q.avoidFill })),
      ),
    );
    const steps = stepsOf(board, at(q.from), at(q.to), walls, blocked);
    const reads = [...cells, ...wallsRead(scene)];
    if (steps === undefined) return unsolved("no way leads there", reads);
    return solved({ number: steps }, reads);
  }
  if (ask === "how-many-parts")
    return solved({ number: partsOf(board, walls).length }, wallsRead(scene));
  if (ask === "same-parts") {
    const keys = partsOf(board, walls).map((part) => shapeKey(board, part));
    return solved({ truth: keys.every((k) => k === keys[0]) }, wallsRead(scene));
  }
  const at = all.find((i) => entries[i]?.ask);
  if (scene.rule === "counts") {
    const r = marksRun(scene, board, ask === "in-cell" ? at : undefined, givens.marks);
    if (!r.complete) return unsolved(stopped, cells);
    if (r.count === 0) return unsolved(none, cells);
    if (r.values.length === 1) return solved(r.values[0]!, cells);
    return unsolved(
      `the board has ${r.count} fillings, and they answer differently`,
      cells,
      r.values,
    );
  }
  const c = board.cells[at!]!;
  const found = solvePyramid(scene.rule!, pyramidOf(scene, board), c.row, c.place);
  if (found.is === "none") return unsolved(none, cells);
  if (found.is === "open") return unsolved("the cells given leave it open", cells);
  if (found.is === "stopped")
    return unsolved(
      `the fillings of whole numbers were sought among more than ${mostTries} bottom rows`,
      cells,
    );
  if (scene.rule === "colour") return solved({ text: scene.colours![found.value]! }, cells);
  return solved({ number: found.value }, cells);
}

/** trihexSolver answers boards of triangle and hexagon cells: the questions of TrihexQuestion. */
export const trihexSolver: Solver<TrihexScene, TrihexQuestion, TrihexGivens> = {
  name: "trihex",
  kinds: ["trihex"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
