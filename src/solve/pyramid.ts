import { contentOf, type Entry, numberOf } from "../kinds/magic-parts.ts";
import type { PyramidScene } from "../kinds/pyramid.ts";
import type { Problems } from "../read.ts";
import { check as checkScene } from "../render.ts";
import { thingKey } from "../things.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The question about a wall of bricks, a number pyramid, where every brick
 * above the bottom row is the sum — or, with the rule product, the product —
 * of the two bricks it rests on.
 *
 * - `brick`: the number of the asked brick, the one {"ask": true}, a number.
 *
 * A brick that shows a number gives it; an empty brick, a text or a thing
 * is a number to find, and bricks with the same text or the same thing hold
 * the same number. The solver first works out every brick that the shown
 * numbers fix. The whole wall comes from its bottom row, so it then tries
 * every whole number for each bottom brick still open — from 0, or from 1
 * for a product — up to the largest number the wall shows, and works on from
 * it: no brick is less than one it rests under, so a bottom brick under a
 * number is never larger than it, and one under none is one the wall does
 * not decide. Each wall it finds passes the kind's own check of facts; the
 * search stops after 1000000 tries. The answer is proved
 * when every wall that agrees with the picture gives the asked brick one
 * number; when they give it more, those are the candidates. A product wall
 * that shows 0 is refused: any number may stand under a 0. It reads every
 * row, and takes no givens.
 */
export type PyramidQuestion = { ask: "brick" };

const members = { brick: [] } as const;

/** The search stops after so many tries. */
const tries = 1000000;

/** asksOf lists the place [row, brick] of every brick the question asks. */
function asksOf(scene: PyramidScene): [number, number][] {
  return scene.rows.flatMap((row, i) =>
    row.flatMap((e, j): [number, number][] => (contentOf(e).ask ? [[i, j]] : [])),
  );
}

/** tieOf is what makes two bricks hold one number: the same text, or the same thing. */
function tieOf(e: Entry): string | undefined {
  if (numberOf(e) !== undefined) return undefined;
  const c = contentOf(e);
  if (c.text !== undefined) return `text ${c.text}`;
  if (c.thing !== undefined) return `thing ${thingKey(c.thing)}`;
  return undefined;
}

function check(question: unknown, givens: unknown, scene: PyramidScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  if (!scene) {
    sceneless(read.ask, "a scene of pyramid, the wall", problems);
    return problems;
  }
  if (scene.rule === undefined)
    problems.push("rule: brick needs the rule the bricks follow, sum or product");
  const asks = asksOf(scene).length;
  if (asks !== 1)
    problems.push(
      `rows: brick needs exactly one {"ask": true}, the brick it asks; the wall has ${asks}`,
    );
  const shown = scene.rows.flat().flatMap((e) => {
    const v = numberOf(e);
    return v === undefined ? [] : [v];
  });
  if (shown.length === 0) problems.push("rows: the wall shows no number to start from");
  if (scene.rule === "product" && shown.includes(0))
    problems.push("rows: a product wall that shows 0 may hold any number under the 0");
  return problems;
}

type Found = { answers: Map<number, number[][]>; stopped: boolean };

/**
 * walls puts the shown numbers in and works out every brick they fix: two bricks of a brick and
 * the two under it give the third, and tied bricks give each other. Where that leaves a bottom
 * brick open it tries each number for the first such brick from the left and works on from it. It
 * gives each number of the asked brick with a wall that holds it.
 */
function walls(scene: PyramidScene, asked: [number, number]): Found {
  const rows = scene.rows;
  const cells = rows.flat();
  const starts = rows.map((_, i) => rows.slice(0, i).reduce((all, row) => all + row.length, 0));
  const bottom = starts[rows.length - 1]!;
  const product = scene.rule === "product";
  const least = product ? 1 : 0;
  const shown = cells.map(numberOf);
  const top = Math.max(...shown.map((v) => v ?? 0));
  const ties = cells.map(tieOf);
  const mates = ties.map((tie, c) =>
    tie === undefined ? [] : ties.flatMap((other, o) => (other === tie && o !== c ? [o] : [])),
  );
  /** triples are each brick with the two it rests on; near are the triples a brick stands in. */
  const triples = rows.slice(0, -1).flatMap((row, i) =>
    row.map((_, j) => {
      const under = starts[i + 1]! + j;
      return { up: starts[i]! + j, a: under, b: under + 1 };
    }),
  );
  const near = cells.map((_, c) => triples.filter((t) => t.up === c || t.a === c || t.b === c));
  const value: (number | undefined)[] = cells.map(() => undefined);
  const trail: number[] = [];
  /** rest is the other of two bricks under one, no whole number told apart as one below 0. */
  const rest = (up: number, one: number) => {
    if (!product) return up - one;
    return up % one === 0 ? up / one : -1;
  };
  /** put gives a brick its number and every brick that follows from it theirs, or tells they clash. */
  const put = (cell: number, number: number): boolean => {
    const next: [number, number][] = [[cell, number]];
    for (let step = next.pop(); step; step = next.pop()) {
      const [c, v] = step;
      if (value[c] === v) continue;
      if (value[c] !== undefined || v < least || (c >= bottom && v > top)) return false;
      value[c] = v;
      trail.push(c);
      for (const m of mates[c]!) next.push([m, v]);
      for (const { up, a, b } of near[c]!) {
        const [u, x, y] = [value[up], value[a], value[b]];
        if (x !== undefined && y !== undefined) next.push([up, product ? x * y : x + y]);
        else if (u !== undefined && x !== undefined) next.push([b, rest(u, x)]);
        else if (u !== undefined && y !== undefined) next.push([a, rest(u, y)]);
      }
    }
    return true;
  };
  const back = (to: number) => {
    while (trail.length > to) value[trail.pop()!] = undefined;
  };
  const at = starts[asked[0]]! + asked[1];
  const out: Found = { answers: new Map(), stopped: false };
  let left = tries;
  const go = (): void => {
    const answer = value[at];
    if (answer !== undefined && out.answers.has(answer)) return;
    const open = value.indexOf(undefined, bottom);
    if (open < 0) {
      out.answers.set(
        answer!,
        rows.map((row, i) => row.map((_, j) => value[starts[i]! + j]!)),
      );
      return;
    }
    const from = trail.length;
    for (let v = least; v <= top && !out.stopped; v++) {
      if (--left < 0) {
        out.stopped = true;
        return;
      }
      if (put(open, v)) go();
      back(from);
    }
  };
  if (shown.every((v, c) => v === undefined || put(c, v))) go();
  return out;
}

function solve(scene: PyramidScene | undefined, _question: PyramidQuestion): Proof {
  if (!scene) return noScene;
  const reads = scene.rows.map((_, i) => `rows[${i}]`);
  const found = walls(scene, asksOf(scene)[0]!);
  if (found.stopped) return unsolved(`the search stopped after ${tries} tries`, reads);
  // Every wall found holds by the kind's own check of facts, as a check of the solver itself.
  const told = [...found.answers]
    .filter(([, values]) => checkScene({ ...scene, facts: { values } }).length === 0)
    .map(([answer]) => answer)
    .sort((a, b) => a - b);
  const rule = scene.rule === "product" ? "product" : "sum";
  if (told.length === 0)
    return unsolved(`no whole numbers make every brick the ${rule} of the two under it`, reads);
  if (told.length > 1)
    return unsolved(
      `the wall allows each of ${told.join(", ")} for the brick asked`,
      reads,
      told.map((number) => ({ number })),
    );
  return solved({ number: told[0]! }, reads);
}

/** The facts of a wall are its bricks that show a number. */
function facts(scene: PyramidScene): string[] {
  return scene.rows.flatMap((row, i) =>
    row.flatMap((e, j) => (numberOf(e) === undefined ? [] : [`rows[${i}][${j}]`])),
  );
}

/** pyramidSolver finds a brick of a wall: the question of PyramidQuestion. */
export const pyramidSolver: Solver<PyramidScene, PyramidQuestion, Record<string, never>> = {
  name: "pyramid",
  kinds: ["pyramid"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
