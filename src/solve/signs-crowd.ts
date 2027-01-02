// The question told-crowd of signs: each of a crowd says how many of all are knights, or liars.

import { int, isObj, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { type Proof, several, solved, unsolved } from "./proof.ts";
import { flagOf } from "./question.ts";
import type { SignsAsking, SignsRead } from "./signs-scenes.ts";

/**
 * A group of `told-crowd`: people, 1 to 1000, each of whom says one sentence of all the people of all
 * the groups together, himself too, or, with others true, of all but himself. The sentence is of the
 * knights or of the liars, of, and is:
 *
 * - `most`, `least`, `exactly`: that they are at most, at least or exactly a number. The first speaker
 *   names number, 0 to 1000, and each after him step more, 0 to 10, 0 when left out: the k-th
 *   names number + step × (k - 1);
 * - `more`: that they are more than those of the other kind, or with times, 2 to 5, at least so many
 *   times as many.
 */
export type Crowd = { people: number; of: "knights" | "liars"; others?: boolean } & (
  | { is: "most" | "least" | "exactly"; number: number; step?: number }
  | { is: "more"; times?: number }
);

/** The givens of `told-crowd`: groups, one to three; mixed, true where there is a knight and a liar at least. */
export type ToldCrowdGivens = { groups: Crowd[]; mixed?: boolean };

/**
 * `told-crowd`: a crowd of knights, who always tell the truth, and liars, who always lie; each says how
 * many there are. It reads no scene. Every number of knights, from none to all, is tried. want is:
 *
 * - `knights`, `liars`: how many there are in all, a number. Not proved where several numbers fit.
 * - `can`: whether any number fits, so that all of it can be said, a truth.
 * - `first-true`: of givens.groups of one group, without others: the place, from 1, of the first
 *   speaker who tells the truth, a number. No answer where nobody does.
 *
 * All but can have no answer where no number fits.
 */
export type ToldCrowdQuestion = {
  ask: "told-crowd";
  want: "knights" | "liars" | "can" | "first-true";
};

const wants = ["knights", "liars", "can", "first-true"] as const;
const sayings = ["most", "least", "exactly", "more"] as const;
const most = { people: 1000, number: 1000, step: 10, times: 5 };

function checkCrowd(value: unknown, path: string, problems: Problems): void {
  if (!isObj(value)) {
    problems.push(
      `${path}: must be a group, as {"people": 28, "of": "knights", "is": "most", "number": 2, "step": 2}`,
    );
    return;
  }
  const before = problems.length;
  const is = oneOf(value.is, sayings, `${path}.is`, problems);
  if (problems.length > before) return;
  const own = is === "more" ? ["times"] : ["number", "step"];
  only(value, ["people", "of", "is", "others", ...own], path, problems, `a group that says ${is}`);
  int(value.people, `${path}.people`, problems, 1, most.people);
  oneOf(value.of, ["knights", "liars"], `${path}.of`, problems);
  flagOf(value.others, `${path}.others`, problems);
  if (is !== "more") int(value.number, `${path}.number`, problems, 0, most.number);
  if (value.step !== undefined) int(value.step, `${path}.step`, problems, 0, most.step);
  if (value.times !== undefined) int(value.times, `${path}.times`, problems, 2, most.times);
}

function check(q: Obj, g: Obj, _scene: SignsRead | undefined, problems: Problems): void {
  const want = oneOf(q.want, wants, "question.want", problems);
  flagOf(g.mixed, "givens.mixed", problems);
  const groups = list(g.groups, "givens.groups", problems, 1, 3);
  groups.forEach((c, i) => {
    checkCrowd(c, `givens.groups[${i}]`, problems);
  });
  if (want !== "first-true") return;
  if (groups.length > 1)
    problems.push("givens.groups: first-true asks of the speakers of one group alone");
  if (groups.some((c) => isObj(c) && c.others === true))
    problems.push("givens.groups[0].others: first-true asks of sentences that count the speaker");
}

/** isTrue tells whether what the k-th speaker of a group says, from 0, holds of so many knights and liars. */
function isTrue(c: Crowd, k: number, knights: number, liars: number): boolean {
  const [these, other] = c.of === "knights" ? [knights, liars] : [liars, knights];
  if (c.is === "more") return c.times === undefined ? these > other : these >= c.times * other;
  const told = c.number + (c.step ?? 0) * k;
  if (c.is === "most") return these <= told;
  return c.is === "least" ? these >= told : these === told;
}

/**
 * fits tells whether so many knights and liars can be there and say all of it. A speaker who leaves
 * himself out sees one knight fewer if he is a knight, and one liar fewer if he is a liar, so he may be
 * sure to be one of the two, or either, or neither; the knights of all are then between those who must
 * be knights and those who may be.
 */
function fits(groups: readonly Crowd[], knights: number, liars: number): boolean {
  let [must, may] = [0, 0];
  for (const c of groups) {
    const self = c.others ? 1 : 0;
    for (let k = 0; k < c.people; k++) {
      const knight = isTrue(c, k, knights - self, liars);
      const liar = !isTrue(c, k, knights, liars - self);
      if (!knight && !liar) return false;
      if (knight) may++;
      if (!liar) must++;
    }
  }
  return must <= knights && knights <= may;
}

function solve({ want }: ToldCrowdQuestion, g: ToldCrowdGivens): Proof {
  const all = g.groups.reduce((sum, c) => sum + c.people, 0);
  const counts = Array.from({ length: all + 1 }, (_, n) => n).filter(
    (n) => !(g.mixed && (n === 0 || n === all)) && fits(g.groups, n, all - n),
  );
  if (want === "can") return solved({ truth: counts.length > 0 }, []);
  if (counts.length === 0) return unsolved("no number of knights fits what is said", []);
  let found = want === "liars" ? counts.map((n) => all - n) : counts;
  if (want === "first-true") {
    const c = g.groups[0]!;
    const first = (n: number) =>
      Array.from({ length: all }, (_, k) => k + 1).find((k) => isTrue(c, k - 1, n, all - n));
    found = [...new Set(counts.flatMap((n) => first(n) ?? []))];
    if (found.length === 0) return unsolved("nobody tells the truth", []);
    if (counts.some((n) => first(n) === undefined))
      return unsolved("it may be that nobody tells the truth", []);
  }
  if (found.length === 1) return solved({ number: found[0]! }, []);
  return several(
    found.sort((a, b) => a - b),
    `${found.length} numbers fit what is said`,
    [],
  );
}

export const toldCrowd: SignsAsking<ToldCrowdQuestion, ToldCrowdGivens> = {
  members: ["want"],
  takes: ["groups", "mixed"],
  reads: [],
  check,
  solve,
};
