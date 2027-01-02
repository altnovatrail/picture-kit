// The question place-signs of enumerate: a plus or a minus between the numbers of a row, or none, so
// that digits join into one number.

import { int, largestNumber, type Obj, oneOf, type Problems } from "../read.ts";
import {
  type AskedScene,
  type Asking,
  added,
  ascending,
  cardReads,
  cardsOf,
  checkCards,
} from "./enumerate-scenes.ts";
import { type Proof, several, solved, unsolved } from "./proof.ts";
import { flagOf } from "./question.ts";

/**
 * The givens of `place-signs`: row, 2 to 16 whole numbers from 0 to 1000 as they stand, or in its
 * place upto, 2 to 16, for the row 1, 2, 3 and on to it, both left out where a scene shows the row;
 * total, what the row comes to, −10 000 to 10 000; join, true when a sign may be left out between two
 * digits, which then make one number, the row 2 to 9 digits; first, true when a minus may stand before
 * the first number too; minuses, just how many minus signs there are, 0 to as many as the numbers,
 * left out where it is not told.
 */
export type PlaceSignsGivens = {
  row?: number[];
  upto?: number;
  total?: number;
  join?: boolean;
  first?: boolean;
  minuses?: number;
};

/**
 * `place-signs`: a plus or a minus stands between each two numbers of a row, or with givens.join no
 * sign, and the row comes to givens.total. want is ways, in how many ways, which may be 0, a sign
 * before a 0 placed in two; can, whether there is one, a truth; taken, what the numbers with a minus
 * add up to; or number, with join alone, the one number of long digits, 1 to 4, that stands in the
 * row; the others answer a number. 2, 4, 6, 8, 1, 3, 5 joined to 163 hold 81: 246 − 81 + 3 − 5. A
 * joined number begins with no 0. It reads a scene of line, style row, with 2 to 12 number cards and
 * nothing more, or the givens, never both. Every way is tried. taken and number have no answer where
 * no way comes to the total, and are not proved where ways give different values, the ten smallest at
 * most their candidates; number neither where some way has no number so long, or has two.
 */
export type PlaceSignsQuestion =
  | { ask: "place-signs"; want: "ways" | "can" | "taken" }
  | { ask: "place-signs"; want: "number"; long: number };

const rowMost = 16;
const joinedMost = 9;
const longMost = 4;

/** rowOf is the row the signs are placed in. */
function rowOf(g: PlaceSignsGivens, scene: AskedScene | undefined): number[] {
  if (scene?.kind === "line") return cardsOf(scene);
  return g.row ?? Array.from({ length: g.upto! }, (_, i) => i + 1);
}

/** waysOf gives every way to place the signs that comes to the total: its numbers, a minus on those taken away. */
function* waysOf(row: readonly number[], g: PlaceSignsGivens): Generator<Signed[]> {
  function* walk(at: number, left: number, set: Signed[]): Generator<Signed[]> {
    if (at === row.length) {
      const told = g.minuses === undefined || set.filter((s) => s.minus).length === g.minuses;
      if (left === 0 && told) yield set;
      return;
    }
    let number = 0;
    const longest = g.join && row[at] !== 0 ? row.length - at : 1;
    for (let digits = 1; digits <= longest; digits++) {
      number = number * 10 + row[at + digits - 1]!;
      for (const minus of at === 0 && !g.first ? [false] : [false, true])
        yield* walk(at + digits, left - (minus ? -number : number), [
          ...set,
          { number, minus, digits },
        ]);
    }
  }
  yield* walk(0, g.total!, []);
}
/** Signed is a number of a row with its sign, and how many cards it is made of. */
type Signed = { number: number; minus: boolean; digits: number };

function checkRow(g: Obj, scene: AskedScene | undefined, problems: Problems): number {
  const join = g.join === true;
  const range = [0, join ? 9 : 1000] as const;
  const size = [2, join ? joinedMost : rowMost] as const;
  if (g.upto === undefined)
    return checkCards("place-signs", g, "row", scene, size, range, problems).length;
  if (scene) problems.push("givens.upto: the scene draws the numbers");
  if (g.row !== undefined) problems.push("givens.upto: givens.row tells the numbers; leave it out");
  return int(g.upto, "givens.upto", problems, 2, size[1]);
}

function check(q: Obj, g: Obj, scene: AskedScene | undefined, problems: Problems): void {
  const want = oneOf(q.want, ["ways", "can", "taken", "number"], "question.want", problems);
  for (const m of ["join", "first"]) flagOf(g[m], `givens.${m}`, problems);
  const count = checkRow(g, scene, problems);
  int(g.total, "givens.total", problems, -largestNumber, largestNumber);
  if (g.minuses !== undefined)
    int(g.minuses, "givens.minuses", problems, 0, Math.max(0, count - (g.first === true ? 0 : 1)));
  if (want !== "number") {
    if (q.long !== undefined) problems.push("question.long: goes with want number alone");
    return;
  }
  int(q.long, "question.long", problems, 1, Math.min(longMost, Math.max(1, count)));
  if (g.join !== true)
    problems.push("question.want: number asks what digits join to; give givens.join, true");
}

function solve(q: PlaceSignsQuestion, g: PlaceSignsGivens, scene: AskedScene | undefined): Proof {
  const reads = cardReads(scene);
  const ways = [...waysOf(rowOf(g, scene), g)];
  if (q.want === "ways") return solved({ number: ways.length }, reads);
  if (q.want === "can") return solved({ truth: ways.length > 0 }, reads);
  if (ways.length === 0) return unsolved(`no way to place the signs comes to ${g.total}`, reads);
  const fits = ways.map((set) =>
    q.want === "number"
      ? set.filter((s) => s.digits === q.long).map((s) => s.number)
      : [added(set.flatMap((s) => (s.minus ? [s.number] : [])))],
  );
  const found = ascending(fits.flat());
  const many = `${ways.length} ways to place the signs come to ${g.total}`;
  if (q.want === "number" && fits.some((f) => f.length !== 1)) {
    const why = `${many}, and not each has just one number of ${q.long} digits`;
    return found.length > 1 ? several(found, why, reads) : unsolved(why, reads);
  }
  if (found.length === 1) return solved({ number: found[0]! }, reads);
  return several(found, `${many}, and their answers differ`, reads);
}

export const placeSigns: Asking<PlaceSignsQuestion, PlaceSignsGivens> = {
  members: ["want", "long"],
  takes: ["row", "upto", "total", "join", "first", "minuses"],
  reads: ["line"],
  check,
  solve,
};
