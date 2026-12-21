import {
  contentOf,
  type Item,
  itemsOf,
  latinOf,
  marksOf,
  type PuzzlegridScene,
  type Sym,
  symbolsOf,
  tourOf,
  valuesOf,
} from "../kinds/puzzlegrid.ts";
import { budget, searchLatin, searchMarks, searchTour } from "../kinds/puzzlegrid-parts.ts";
import { int, isObj, list, only, type Problems } from "../read.ts";
import { checkThing, sameThing, type Thing } from "../things.ts";
import { permutations } from "./order.ts";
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
 * - `whose`, `what-of`: on a table of rule match, which child has the item
 *   `of`, a text of the name, or which item the child `of` has, its thing
 *   or its word as a text. Every way of giving each child exactly one item,
 *   and each item to one child, that keeps the clues is tried: where they
 *   answer differently those are the candidates, so "it cannot be told"
 *   matches; where none keeps the clues, there is no answer. The table is
 *   empty: the kind draws it ticked and crossed for a solution's picture,
 *   which no question reads.
 *
 * Givens: for a grid of marks, `marks`, how many the whole grid holds, as a
 * statement may say; for a table of rule match, `clues`, one to four, each
 * `{"who": <name>, "has": <item>}`, `{"who": <name>, "not": <item>}` or
 * `{"who": <name>, "one-of": [<item>, …]}`, the child's item one of two or
 * more of the table but not every one, an item a thing of the table or its
 * word; no other. Every answer reads every
 * given of the grid — each place that holds something, the regions, cages,
 * signs and numbers outside, a table's names and items —, for a filling
 * keeps them all.
 */
export type PuzzlegridQuestion = {
  ask:
    | "in-cell"
    | "how-many-solutions"
    | "solvable"
    | "how-many-marks"
    | "most-marks"
    | "fewest-marks"
    | "whose"
    | "what-of";
  of?: string | Thing;
};

/** A clue of a table of rule match: a child has an item, has not, or has one of some. */
export type MatchClue = {
  who: string;
  has?: string | Thing;
  not?: string | Thing;
  "one-of"?: (string | Thing)[];
};

/** The givens of a grid of marks, how many marks it holds in all; of a table, its clues. */
export type PuzzlegridGivens = { marks?: number; clues?: MatchClue[] };

const members = {
  "in-cell": [],
  "how-many-solutions": [],
  solvable: [],
  "how-many-marks": [],
  "most-marks": [],
  "fewest-marks": [],
  whose: ["of"],
  "what-of": ["of"],
} as const;
type Ask = keyof typeof members;

/** The most fillings a search counts before it stops. */
const mostFound = 1000;
/** The most places a search for the most or fewest marks fills. */
const mostPlaces = 36;
const markAsks: readonly Ask[] = ["how-many-marks", "most-marks", "fewest-marks"];
const matchAsks: readonly Ask[] = ["whose", "what-of"];
const mostClues = 4;

/** itemAt finds the item a clue or a question names, by its word or its thing; -1 when none. */
function itemAt(items: readonly Item[], value: unknown): number {
  return items.findIndex((item) => {
    if ("text" in item) return value === item.text;
    const problems: Problems = [];
    checkThing(value, "", problems);
    return problems.length === 0 && sameThing(value as Thing, item.thing);
  });
}

/** checkMatch reads a question of a table of rule match and its clues against the table. */
function checkMatch(
  ask: Ask,
  of: unknown,
  givens: unknown,
  scene: PuzzlegridScene,
  problems: Problems,
): void {
  const names = scene.names ?? [];
  const items = itemsOf(scene);
  if (scene.cells.flat().some((cell) => contentOf(cell).is !== "open"))
    problems.push(
      "cells: the clues tell who has what, so the table is empty; ticks and crosses are a solution's picture",
    );
  if (ask === "whose" && itemAt(items, of) < 0)
    problems.push("question.of: must be an item above a column of the table");
  if (ask === "what-of" && !names.includes(of as string))
    problems.push(`question.of: must be a name of the table, one of ${names.join(", ")}`);
  if (!isObj(givens)) return;
  list(givens.clues, "givens.clues", problems, 1, mostClues).forEach((clue, i) => {
    const path = `givens.clues[${i}]`;
    if (!isObj(clue)) {
      problems.push(`${path}: must be {"who", "has"}, {"who", "not"} or {"who", "one-of"}`);
      return;
    }
    only(clue, ["who", "has", "not", "one-of"], path, problems, "a clue");
    if (!names.includes(clue.who as string))
      problems.push(`${path}.who: must be a name of the table, one of ${names.join(", ")}`);
    const said = (["has", "not", "one-of"] as const).filter((m) => clue[m] !== undefined);
    if (said.length !== 1) problems.push(`${path}: says one of has, not and one-of`);
    for (const m of said) {
      if (m !== "one-of") {
        if (itemAt(items, clue[m]) < 0)
          problems.push(`${path}.${m}: must be an item above a column of the table`);
        continue;
      }
      const some = list(clue[m], `${path}.one-of`, problems, 2, items.length - 1);
      const seen: number[] = [];
      some.forEach((item, j) => {
        const at = itemAt(items, item);
        if (at < 0)
          problems.push(`${path}.one-of[${j}]: must be an item above a column of the table`);
        else if (seen.includes(at)) problems.push(`${path}.one-of[${j}]: names an item twice`);
        seen.push(at);
      });
    }
  });
}

/** askedOf gives the index, row by row, of the places that hold a "?". */
function askedOf(scene: PuzzlegridScene): number[] {
  return scene.cells.flat().flatMap((cell, i) => (contentOf(cell).is === "ask" ? [i] : []));
}

function check(question: unknown, givens: unknown, scene: PuzzlegridScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { ask } = read;
  const matching = matchAsks.includes(ask);
  if (matching && !isObj(givens))
    problems.push(
      `givens: must be an object with clues, as {"clues": [{"who": "Ana", "has": "animal.cat"}]}`,
    );
  if (givens !== undefined) {
    if (!isObj(givens)) {
      if (!matching) problems.push("givens: must be an object");
    } else {
      only(
        givens,
        matching ? ["clues"] : ["marks"],
        "givens",
        problems,
        matching ? `the givens of ${ask}` : "the givens of a puzzle grid",
      );
      if (givens.marks !== undefined) int(givens.marks, "givens.marks", problems, 0, 64);
    }
  }
  if (!scene) {
    sceneless(ask, "a scene of puzzlegrid", problems);
    return problems;
  }
  if (matching !== (scene.rule === "match")) {
    problems.push(
      matching
        ? `question.ask: ${ask} reads a table of rule match, and the grid is of rule ${scene.rule}`
        : `question.ask: ${ask} fills a grid of rule latin, marks or tour; a table of rule match answers whose and what-of`,
    );
    return problems;
  }
  if (matching) {
    checkMatch(ask, read.q.of, givens, scene, problems);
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
  const whole = (["regions", "seen", "rowCounts", "colCounts", "names", "items"] as const).filter(
    (m) => scene[m] !== undefined,
  );
  return [...cells, ...whole, ...many("cages"), ...many("signs")];
}

/**
 * match tries every way of giving each child of a table one item, each item to one child, keeps
 * those its clues allow, and answers whose or what-of in each of them.
 */
function match(
  scene: PuzzlegridScene,
  question: PuzzlegridQuestion,
  clues: readonly MatchClue[],
  reads: string[],
): Proof {
  const names = scene.names ?? [];
  const items = itemsOf(scene);
  const answers: Value[] = [];
  let ways = 0;
  for (const way of permutations(items.map((_, i) => i))) {
    const keeps = clues.every((clue) => {
      const child = names.indexOf(clue.who);
      if (clue["one-of"] !== undefined)
        return clue["one-of"].some((item) => way[child] === itemAt(items, item));
      return clue.has !== undefined
        ? way[child] === itemAt(items, clue.has)
        : way[child] !== itemAt(items, clue.not);
    });
    if (!keeps) continue;
    ways++;
    let value: Value;
    if (question.ask === "whose") value = { text: names[way.indexOf(itemAt(items, question.of))]! };
    else {
      const item = items[way[names.indexOf(question.of as string)]!]!;
      value = "text" in item ? { text: item.text } : { thing: item.thing };
    }
    if (!answers.some((v) => sameValue(v, value))) answers.push(value);
  }
  if (ways === 0) return unsolved("no way of giving each child one item keeps every clue", reads);
  if (answers.length === 1) return solved(answers[0]!, reads);
  return unsolved(`${ways} ways keep the clues, and they answer differently`, reads, answers);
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
  if (ask === "whose" || ask === "what-of")
    return match(scene, question, givens.clues ?? [], reads);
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
