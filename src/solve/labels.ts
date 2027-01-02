// Closed boxes, each with a wrong label: what each label names is in one of the others. Where to look,
// and how many looks tell for sure what is in each.

import type { GridScene } from "../kinds/grid.ts";
import { isObj, list, only, type Problems, text } from "../read.ts";
import { thingKey } from "../things.ts";
import { type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, flagOf } from "./question.ts";

/**
 * The givens of `labels`, left out where a scene shows the boxes: boxes, 3 to 5, each with its label, up
 * to 40 characters and no two the same, and what the label names, holds, one to four words of up to
 * 20 characters, one for each thing, as `{"label": "red and blue", "holds": ["red", "blue"]}`.
 */
export type LabelsGivens = { boxes: { label: string; holds: string[] }[] };

/**
 * The questions about closed boxes whose labels are all wrong. What each label names is in just one of
 * the boxes, no box holds what its own label names, and no two labels name the same. Every way to put
 * the contents in the boxes is tried. It reads givens.boxes, or a scene of grid, its cells and
 * colLabels alone: 3 to 5 columns, a box each, with its name above it, no two the same, and in the
 * cells of a column one to four coloured circles or balls, what its label shows, the other cells of it
 * empty or left out.
 *
 * - `where-to-look`: the label, or with a scene the name above the column, of the one box from which a
 *   single thing taken out without looking always tells what is in every box, whatever it is, a text. No
 *   answer where there is no such box, or there are several.
 * - `fewest-looks`: how many things must be taken out one after another, each from any box and not put
 *   back, the next box chosen by what has come, so that one surely knows what is in every box, a number;
 *   every box then holds as many things. Or with `open` true, how many boxes must be opened one after
 *   another so that one does. No answer where the search is longer than 100 000 steps.
 */
export type LabelsQuestion = { ask: "where-to-look" } | { ask: "fewest-looks"; open?: boolean };

const members = { "where-to-look": [], "fewest-looks": ["open"] } as const;
const [boxesLeast, boxesMost] = [3, 5];
const holdsMost = 4;
const stepsMost = 100_000;

/** Box is the name an answer gives a box, and what its label names, each thing by its key. */
type Box = { name: string; holds: string[] };

/** boxesOf reads the boxes of the givens, or of the columns of a checked grid. */
function boxesOf(g: LabelsGivens | undefined, scene: GridScene | undefined): Box[] {
  if (!scene) return g!.boxes.map(({ label, holds }) => ({ name: label, holds }));
  return scene.colLabels!.map((name, c) => ({
    name,
    holds: scene.cells.flatMap((row) => {
      const cell = row[c];
      return typeof cell === "object" && cell?.thing !== undefined ? [thingKey(cell.thing)] : [];
    }),
  }));
}

// --- the check ---------------------------------------------------------------

function checkGivens(givens: unknown, problems: Problems): void {
  if (!isObj(givens)) {
    problems.push(
      'givens: must hold the boxes, as {"boxes": [{"label": "red and blue", "holds": ["red", "blue"]}]}',
    );
    return;
  }
  only(givens, ["boxes"], "givens", problems, "the givens of labels");
  list(givens.boxes, "givens.boxes", problems, boxesLeast, boxesMost).forEach((b, i) => {
    const path = `givens.boxes[${i}]`;
    if (!isObj(b)) {
      problems.push(`${path}: must be a box, as {"label": "two red", "holds": ["red", "red"]}`);
      return;
    }
    only(b, ["label", "holds"], path, problems, "a box");
    text(b.label, `${path}.label`, problems, 40);
    list(b.holds, `${path}.holds`, problems, 1, holdsMost).forEach((word, k) => {
      text(word, `${path}.holds[${k}]`, problems, 20);
    });
  });
}

function checkGrid(scene: GridScene, problems: Problems): void {
  for (const m of Object.keys(scene))
    if (!["kind", "cells", "colLabels"].includes(m))
      problems.push(`${m}: labels reads the columns, their names and their cells alone`);
  const columns = scene.cells[0]!.length;
  if (columns < boxesLeast || columns > boxesMost)
    problems.push(`cells: labels reads ${boxesLeast} to ${boxesMost} columns, a box each`);
  if (scene.cells.length > holdsMost)
    problems.push(`cells: labels reads at most ${holdsMost} rows, a thing of each box in each`);
  if (!scene.colLabels || scene.colLabels.includes(""))
    problems.push("colLabels: must name the box of each column");
  scene.cells.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (cell === null || cell === "") return;
      const thing = typeof cell === "object" && cell.fill === undefined ? cell.thing : undefined;
      const round =
        typeof thing === "object" &&
        ("ball" in thing || ("shape" in thing && thing.shape === "circle"));
      if (!round)
        problems.push(
          `cells[${r}][${c}]: must be a coloured circle or ball, as {"thing": {"ball": "red"}}, or empty`,
        );
    });
  });
}

function check(question: unknown, givens: unknown, scene: GridScene | undefined): string[] {
  const problems: Problems = [];
  const asked = askOf(question, members, problems);
  if (!asked) return problems;
  const { q, ask } = asked;
  flagOf(q.open, "question.open", problems);
  if (scene) {
    if (givens !== undefined && !(isObj(givens) && Object.keys(givens).length === 0))
      problems.push("givens: the scene shows the boxes, and labels takes no more");
    checkGrid(scene, problems);
  } else checkGivens(givens, problems);
  if (problems.length > 0) return problems;
  const boxes = boxesOf(givens as LabelsGivens, scene);
  const at = (i: number) => (scene ? `cells: the column ${boxes[i]!.name}` : `givens.boxes[${i}]:`);
  const names = boxes.map((b) => b.name);
  const contents = boxes.map((b) => b.holds.toSorted().join("\n"));
  boxes.forEach((b, i) => {
    if (names.indexOf(b.name) !== i) problems.push(`${at(i)} has the name of another box`);
    if (b.holds.length === 0) problems.push(`${at(i)} holds nothing`);
    else if (contents.indexOf(contents[i]!) !== i)
      problems.push(`${at(i)} names the same things as another label`);
    if (ask === "fewest-looks" && q.open !== true && b.holds.length !== boxes[0]!.holds.length)
      problems.push(
        `${at(i)} names ${b.holds.length} things, and the first ${boxes[0]!.holds.length}; fewest-looks takes things out of boxes that hold as many`,
      );
  });
  return problems;
}

// --- the answers -------------------------------------------------------------

/** Way is which label names what is in each box, by the place of the label. */
type Way = readonly number[];

/** waysOf lists the ways in which every label is wrong. */
function waysOf(boxes: number): Way[] {
  let out: number[][] = [[]];
  for (let box = 0; box < boxes; box++)
    out = out.flatMap((way) =>
      Array.from({ length: boxes }, (_, label) => label)
        .filter((label) => label !== box && !way.includes(label))
        .map((label) => [...way, label]),
    );
  return out;
}

/** tellingBoxes are the boxes from which any one thing tells all. */
function tellingBoxes(boxes: readonly Box[]): string[] {
  const ways = waysOf(boxes.length);
  const things = new Set(boxes.flatMap((b) => b.holds));
  return boxes
    .filter((_, i) =>
      [...things].every(
        (thing) => ways.filter((way) => boxes[way[i]!]!.holds.includes(thing)).length <= 1,
      ),
    )
    .map((b) => b.name);
}

/** opened tells whether so many boxes opened, each chosen by what was in those before, tell all. */
function opened(ways: readonly Way[], looks: number): boolean {
  if (ways.length <= 1) return true;
  if (looks === 0) return false;
  return ways[0]!.some((_, box) =>
    [...new Set(ways.map((way) => way[box]!))].every((label) =>
      opened(
        ways.filter((way) => way[box] === label),
        looks - 1,
      ),
    ),
  );
}

/** Stopped is thrown where a search is longer than it may be. */
class Stopped extends Error {}

/** taker tells whether so many things taken out, each from a box chosen by what has come, tell all. */
function taker(boxes: readonly Box[]): (looks: number) => boolean {
  const things = [...new Set(boxes.flatMap((b) => b.holds))];
  const counts = boxes.map((b) => things.map((t) => b.holds.filter((h) => h === t).length));
  const known = new Map<string, boolean>();
  let steps = 0;
  /** out[box][thing] is how many of a thing have come out of a box; ways are those that allow it. */
  const sure = (ways: readonly Way[], out: readonly (readonly number[])[], looks: number) => {
    if (ways.length <= 1) return true;
    if (looks === 0) return false;
    const key = `${looks}:${out.join(";")}`;
    const before = known.get(key);
    if (before !== undefined) return before;
    if (++steps > stepsMost) throw new Stopped();
    const tells = boxes.some((_, box) => {
      const comes = things.flatMap((_t, t) => {
        const left = ways.filter((way) => counts[way[box]!]![t]! > out[box]![t]!);
        return left.length === 0 ? [] : [{ t, left }];
      });
      return (
        comes.length > 0 &&
        comes.every(({ t, left }) => {
          const next = out.map((of, b) => (b === box ? of.with(t, of[t]! + 1) : of));
          return sure(left, next, looks - 1);
        })
      );
    });
    known.set(key, tells);
    return tells;
  };
  const none = boxes.map(() => things.map(() => 0));
  return (looks) => sure(waysOf(boxes.length), none, looks);
}

function solve(
  scene: GridScene | undefined,
  question: LabelsQuestion,
  givens: LabelsGivens | undefined,
): Proof {
  const boxes = boxesOf(givens, scene);
  const reads = scene ? facts(scene) : [];
  if (question.ask === "where-to-look") {
    const telling = tellingBoxes(boxes);
    if (telling.length === 1) return solved({ text: telling[0]! }, reads);
    return unsolved(
      telling.length === 0
        ? "from no box one thing always tells all"
        : `one thing tells all from several boxes: ${telling.join(", ")}`,
      reads,
    );
  }
  const ways = waysOf(boxes.length);
  const enough = question.open ? (looks: number) => opened(ways, looks) : taker(boxes);
  // Every box opened, or everything taken out, tells all, for no two labels name the same.
  let looks = 1;
  try {
    while (!enough(looks)) looks++;
  } catch (error) {
    if (!(error instanceof Stopped)) throw error;
    return unsolved(`the search for the fewest looks is longer than ${stepsMost} steps`, reads);
  }
  return solved({ number: looks }, reads);
}

/** The facts of a grid of boxes are the things in its cells. */
function facts(scene: GridScene): string[] {
  return scene.cells.flatMap((row, r) =>
    row.flatMap((cell, c) => (cell === null || cell === "" ? [] : [`cells[${r}][${c}]`])),
  );
}

/** labelsSolver answers the questions of LabelsQuestion about boxes whose labels are all wrong. */
export const labelsSolver: Solver<GridScene, LabelsQuestion, LabelsGivens | undefined> = {
  name: "labels",
  kinds: ["grid"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
