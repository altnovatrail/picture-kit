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
 * the same number. The whole wall comes from its bottom row, so the solver
 * tries every whole number for each bottom brick that shows none — from 0,
 * or from 1 for a product — up to the largest number the wall shows, and
 * builds the wall up from it: no brick is less than one it rests under, so
 * a bottom brick under a number is never larger than it, and one under none
 * is one the wall does not decide. Each wall it finds passes the kind's own
 * check of facts; the search stops after 1000000 tries. The answer is proved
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
 * walls tries the bottom row brick by brick from the left: once a bottom
 * brick has its number, every brick whose last support it is gets its own,
 * and the wall is pruned where a brick differs from its shown number or from
 * a brick tied to it. It gives each number of the asked brick with a wall.
 */
function walls(scene: PyramidScene, asked: [number, number]): Found {
  const rows = scene.rows;
  const k = rows.length;
  const n = rows[k - 1]!.length;
  const product = scene.rule === "product";
  const shown = rows.map((row) => row.map(numberOf));
  const ties = rows.map((row) => row.map(tieOf));
  const top = Math.max(...shown.flat().map((v) => v ?? 0));
  const value: number[][] = rows.map((row) => row.map(() => 0));
  const tied = new Map<string, number[]>();
  const out: Found = { answers: new Map(), stopped: false };
  let left = tries;
  // The brick j of row i rests, at last, on bottom brick j + (k - 1 - i).
  const settle = (p: number): string[] | undefined => {
    const set: string[] = [];
    for (let i = k - 1; i >= 0; i--) {
      const j = p - (k - 1 - i);
      if (j < 0 || j >= rows[i]!.length) continue;
      if (i < k - 1) {
        const a = value[i + 1]![j]!;
        const b = value[i + 1]![j + 1]!;
        value[i]![j] = product ? a * b : a + b;
      }
      const v = value[i]![j]!;
      const s = shown[i]![j];
      if (s !== undefined && s !== v) return unset(set);
      const tie = ties[i]![j];
      if (tie === undefined) continue;
      const held = tied.get(tie);
      if (held && held[0] !== v) return unset(set);
      if (held) held[1]!++;
      else tied.set(tie, [v, 1]);
      set.push(tie);
    }
    return set;
  };
  const unset = (set: string[]): undefined => {
    for (const tie of set) {
      const held = tied.get(tie)!;
      if (--held[1]! === 0) tied.delete(tie);
    }
    return undefined;
  };
  const go = (p: number): void => {
    if (p === n) {
      const answer = value[asked[0]]![asked[1]]!;
      if (!out.answers.has(answer))
        out.answers.set(
          answer,
          value.map((row) => [...row]),
        );
      return;
    }
    const s = shown[k - 1]![p];
    const from = s ?? (product ? 1 : 0);
    const to = s ?? top;
    for (let v = from; v <= to && !out.stopped; v++) {
      if (--left < 0) {
        out.stopped = true;
        return;
      }
      value[k - 1]![p] = v;
      const set = settle(p);
      if (!set) continue;
      go(p + 1);
      unset(set);
    }
  };
  go(0);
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
