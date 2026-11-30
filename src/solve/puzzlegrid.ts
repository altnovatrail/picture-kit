import {
  contentOf,
  latinOf,
  marksOf,
  type PuzzlegridScene,
  type Sym,
  symbolsOf,
  tourOf,
  valuesOf,
} from "../kinds/puzzlegrid.ts";
import { budget, searchLatin, searchMarks, searchTour } from "../kinds/puzzlegrid-parts.ts";
import { int, isObj, only, type Problems } from "../read.ts";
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
 * The questions about a puzzle grid, by its rule: a Latin square with its
 * regions, cages, signs and towers seen; marks with their counts, windows
 * and noTouch; a numbered tour. Each fills the grid every way its rule and
 * its clues allow, by the searches of the kind, and stops after 2 000 000
 * steps or 1000 fillings: a question the search does not finish proves no
 * answer.
 *
 * - `in-cell`: what stands at the one "?" in every filling: a symbol of a
 *   Latin square — a number for digits, a text for letters, a thing —; for
 *   marks, whether it holds a mark, a truth; for a tour, its number. When the
 *   fillings put different things there, those are the candidates; with no
 *   filling at all, there is no answer.
 * - `how-many-solutions`: how many fillings the grid has, a number, 0 too.
 * - `solvable`: whether the grid has a filling, a truth.
 * - `how-many-marks`: how many marks every filling of a grid of marks holds,
 *   a number.
 * - `most-marks`, `fewest-marks`: the most, or the fewest, marks a filling
 *   of a grid of marks can hold, a number; for a grid of at most 36 places.
 *
 * Givens: for a grid of marks, `marks`, how many the whole grid holds, as a
 * statement may say; no other. Every answer reads every given of the grid —
 * each place that holds something, the regions, cages, signs and numbers
 * outside —, for a filling keeps them all.
 */
export type PuzzlegridQuestion = {
  ask:
    | "in-cell"
    | "how-many-solutions"
    | "solvable"
    | "how-many-marks"
    | "most-marks"
    | "fewest-marks";
};

/** The givens of a grid of marks: how many marks it holds in all. */
export type PuzzlegridGivens = { marks?: number };

const members = {
  "in-cell": [],
  "how-many-solutions": [],
  solvable: [],
  "how-many-marks": [],
  "most-marks": [],
  "fewest-marks": [],
} as const;
type Ask = keyof typeof members;

/** The most fillings a search counts before it stops. */
const mostFound = 1000;
/** The most places a search for the most or fewest marks fills. */
const mostPlaces = 36;
const markAsks: readonly Ask[] = ["how-many-marks", "most-marks", "fewest-marks"];

/** askedOf gives the index, row by row, of the places that hold a "?". */
function askedOf(scene: PuzzlegridScene): number[] {
  return scene.cells.flat().flatMap((cell, i) => (contentOf(cell).is === "ask" ? [i] : []));
}

function check(question: unknown, givens: unknown, scene: PuzzlegridScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { ask } = read;
  if (givens !== undefined) {
    if (!isObj(givens)) problems.push("givens: must be an object");
    else {
      only(givens, ["marks"], "givens", problems, "the givens of a puzzle grid");
      if (givens.marks !== undefined) int(givens.marks, "givens.marks", problems, 0, 64);
    }
  }
  if (!scene) {
    sceneless(ask, "a scene of puzzlegrid", problems);
    return problems;
  }
  const g = isObj(givens) ? givens : {};
  if (g.marks !== undefined && scene.rule !== "marks")
    problems.push("givens.marks: only a grid of marks holds marks");
  if (g.marks !== undefined && (ask === "most-marks" || ask === "fewest-marks"))
    problems.push(`givens.marks: ${ask} seeks the number of marks; the givens cannot tell it`);
  if (markAsks.includes(ask) && scene.rule !== "marks")
    problems.push(`question.ask: ${ask} counts the marks of a grid of rule marks`);
  const places = scene.cells.length * scene.cells[0]!.length;
  if ((ask === "most-marks" || ask === "fewest-marks") && places > mostPlaces)
    problems.push(
      `question.ask: ${ask} searches a grid of at most ${mostPlaces} places; this one has ${places}`,
    );
  const asked = askedOf(scene).length;
  if (ask === "in-cell" && asked !== 1)
    problems.push(
      `question.ask: in-cell asks about one place with a "?", and the grid has ${asked}`,
    );
  if (ask !== "in-cell" && asked > 0)
    problems.push(
      `question.ask: ${ask} asks about the whole grid; a "?" would ask about one place`,
    );
  return problems;
}

/** valueOf is the answer a filling puts at a place, as a question gives it. */
function symbolValue(sym: Sym, numbers: readonly number[] | undefined, i: number): Value {
  if (numbers) return { number: numbers[i]! };
  return "text" in sym ? { text: sym.text } : { thing: sym.thing };
}

type Run = { complete: boolean; count: number; values: Value[]; marks: number[] };

/** run fills a scene's grid every way, keeping what a question reads of each filling. */
function run(scene: PuzzlegridScene, at: number | undefined, givens: PuzzlegridGivens): Run {
  const out: Run = { complete: true, count: 0, values: [], marks: [] };
  const keep = (value: Value | undefined, marks?: number) => {
    out.count++;
    if (value !== undefined && !out.values.some((v) => sameValue(v, value))) out.values.push(value);
    if (marks !== undefined && !out.marks.includes(marks)) out.marks.push(marks);
    return out.count < mostFound;
  };
  let ran: boolean;
  if (scene.rule === "latin") {
    const symbols = symbolsOf(scene);
    const numbers = valuesOf(symbols);
    ran = searchLatin(latinOf(scene), (grid) =>
      keep(at === undefined ? undefined : symbolValue(symbols[grid[at]!]!, numbers, grid[at]!)),
    );
  } else if (scene.rule === "marks")
    ran = searchMarks(marksOf(scene, givens.marks), (marks) =>
      keep(at === undefined ? undefined : { truth: marks[at]! }, marks.filter((v) => v).length),
    );
  else
    ran = searchTour(tourOf(scene), (numbers) =>
      keep(at === undefined ? undefined : { number: numbers[at]! }),
    );
  out.complete = ran;
  return out;
}

/**
 * best seeks the most or the fewest marks a filling of a grid of marks holds: undefined when the
 * grid has no filling, and whether the search ran to its end.
 */
function best(
  scene: PuzzlegridScene,
  ask: "most-marks" | "fewest-marks",
): { ran: boolean; found: number | undefined } {
  let found: number | undefined;
  const ran = searchMarks(
    marksOf(scene),
    (marks) => {
      found = marks.filter((v) => v).length;
      return true;
    },
    ask === "most-marks" ? "most" : "fewest",
  );
  return { ran, found };
}

/** The facts of a puzzle grid: each place that holds something, and every clue round them. */
function facts(scene: PuzzlegridScene): string[] {
  const cells = scene.cells.flatMap((row, r) =>
    row.flatMap((cell, c) => {
      const is = contentOf(cell).is;
      return is === "open" || is === "ask" ? [] : [`cells[${r}][${c}]`];
    }),
  );
  const many = (m: "cages" | "signs") => (scene[m] ?? []).map((_, i) => `${m}[${i}]`);
  const whole = (["regions", "seen", "rowCounts", "colCounts"] as const).filter(
    (m) => scene[m] !== undefined,
  );
  return [...cells, ...whole, ...many("cages"), ...many("signs")];
}

const stopped = `the search stopped after ${budget} steps or ${mostFound} fillings`;
const none = "no filling keeps the rule and the clues";

function solve(
  scene: PuzzlegridScene | undefined,
  question: PuzzlegridQuestion,
  givens: PuzzlegridGivens = {},
): Proof {
  if (!scene) return noScene;
  const reads = facts(scene);
  const ask = question.ask;
  if (ask === "most-marks" || ask === "fewest-marks") {
    const { ran, found } = best(scene, ask);
    if (!ran) return unsolved(stopped, reads);
    if (found === undefined) return unsolved(none, reads);
    return solved({ number: found }, reads);
  }
  const at = ask === "in-cell" ? askedOf(scene)[0] : undefined;
  const r = run(scene, at, givens);
  if (ask === "solvable") {
    if (r.count > 0) return solved({ truth: true }, reads);
    return r.complete ? solved({ truth: false }, reads) : unsolved(stopped, reads);
  }
  if (!r.complete) return unsolved(stopped, reads);
  if (ask === "how-many-solutions") return solved({ number: r.count }, reads);
  if (r.count === 0) return unsolved(none, reads);
  const answers = ask === "in-cell" ? r.values : r.marks.map((number) => ({ number }));
  if (answers.length === 1) return solved(answers[0]!, reads);
  return unsolved(`the grid has ${r.count} fillings, and they answer differently`, reads, answers);
}

/** puzzlegridSolver fills puzzle grids: the questions of PuzzlegridQuestion. */
export const puzzlegridSolver: Solver<PuzzlegridScene, PuzzlegridQuestion, PuzzlegridGivens> = {
  name: "puzzlegrid",
  kinds: ["puzzlegrid"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
