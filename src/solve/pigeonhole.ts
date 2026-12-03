import type { GroupsScene } from "../kinds/groups.ts";
import { int, isObj, list, type Obj, only, type Problems } from "../read.ts";
import { checkThing, sameThing, type Thing, wordOf } from "../things.ts";
import { noScene, type Proof, type Solver, solved, type Value } from "./proof.ts";
import { askOf, sceneless } from "./question.ts";

/**
 * The givens of what one is sure to get: k, how many alike are wanted, and
 * of, the thing wanted, for sure-k-of; of, the things wanted one of each,
 * for sure-one-of-each, every thing of the container when it is left out.
 */
export type PigeonholeGivens = { k?: number; of?: Thing | Thing[] };

/**
 * The questions of what one is sure to get, taking things without looking
 * from one container — the one group of a scene of groups, drawn or the
 * hidden scene of a statement in words —, each thing of the group (a ball of
 * a colour, say) with its count. Each answer is the fewest things to take,
 * a number: the unluckiest handful, every thing that does not help taken
 * first, and one more.
 *
 * - `sure-k-of`: to be sure of givens.k alike, of any thing, or of the
 *   thing givens.of.
 * - `sure-one-of-each`: to be sure of one of each thing, or of each of the
 *   things givens.of.
 *
 * A "sure" that cannot happen — two green balls from a jar with one — is
 * never sure, however many are taken: its answer is the text "never", a
 * definite answer, which an option {"text": "never"} names and "it cannot be
 * told" does not.
 */
export type PigeonholeQuestion = { ask: "sure-k-of" | "sure-one-of-each" };

const members = { "sure-k-of": [], "sure-one-of-each": [] } as const;

type Pile = { thing: Thing; count: number };

/** The answer of a "sure" that cannot happen. */
const never: Value = { text: "never" };

function pilesOf(scene: GroupsScene): Pile[] {
  return scene.groups[0]!.items.map((item) => ({ thing: item.thing, count: item.count }));
}

function check(question: unknown, givens: unknown, scene: GroupsScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { ask } = read;
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return problems;
  }
  const g: Obj = givens ?? {};
  only(g, ask === "sure-k-of" ? ["k", "of"] : ["of"], "givens", problems, `the givens of ${ask}`);
  const before = problems.length;
  if (!scene) sceneless(ask, "the container, a scene of groups drawn or hidden", problems);
  else {
    if (scene.groups.length !== 1)
      problems.push("groups: the things are taken from one container, one group");
    else if (scene.groups[0]!.holder === "fence")
      problems.push(
        "groups[0].holder: a fence hides what stands behind it; the things are taken from a container",
      );
    else
      scene.groups[0]!.items.forEach((item, j) => {
        const first = scene.groups[0]!.items.findIndex((o) => sameThing(o.thing, item.thing));
        if (first !== j)
          problems.push(`groups[0].items[${j}]: ${wordOf(item.thing, 2)} stand in two items`);
      });
  }
  const piles = scene && problems.length === before ? pilesOf(scene) : undefined;
  const inside = (t: unknown, path: string) => {
    const before = problems.length;
    checkThing(t, path, problems);
    if (problems.length === before && piles && !piles.some((p) => sameThing(p.thing, t as Thing)))
      problems.push(`${path}: the container holds no ${wordOf(t as Thing, 2)}`);
  };
  if (ask === "sure-k-of") {
    int(g.k, "givens.k", problems, 1, 24);
    if (g.of !== undefined) inside(g.of, "givens.of");
  } else if (g.of !== undefined)
    list(g.of, "givens.of", problems, 1, 4).forEach((t, i) => {
      inside(t, `givens.of[${i}]`);
    });
  if (piles && piles.length < 2 && g.of === undefined)
    problems.push("groups[0]: holds one thing only, so every handful is alike");
  return problems;
}

function solve(
  scene: GroupsScene | undefined,
  question: PigeonholeQuestion,
  givens: PigeonholeGivens,
): Proof {
  if (!scene) return noScene;
  const piles = pilesOf(scene);
  const reads = piles.map((_, j) => `groups[0].items[${j}]`);
  const total = piles.reduce((s, p) => s + p.count, 0);
  const isOf = (p: Pile, of: Thing) => sameThing(p.thing, of);
  if (question.ask === "sure-k-of") {
    const k = givens.k!;
    const of = givens.of as Thing | undefined;
    if (of !== undefined) {
      const wanted = piles.find((p) => isOf(p, of))!;
      if (wanted.count < k) return solved(never, reads);
      return solved({ number: total - wanted.count + k }, reads);
    }
    if (!piles.some((p) => p.count >= k)) return solved(never, reads);
    return solved({ number: piles.reduce((s, p) => s + Math.min(p.count, k - 1), 0) + 1 }, reads);
  }
  const of = (givens?.of as Thing[] | undefined) ?? piles.map((p) => p.thing);
  const fewest = Math.min(...of.map((t) => piles.find((p) => isOf(p, t))!.count));
  return solved({ number: total - fewest + 1 }, reads);
}

/** The facts of the container are its items, each a thing and its count. */
function facts(scene: GroupsScene): string[] {
  return scene.groups.flatMap((g, i) => g.items.map((_, j) => `groups[${i}].items[${j}]`));
}

/**
 * pigeonholeSolver finds what one is sure to get from a container: the
 * questions of PigeonholeQuestion.
 */
export const pigeonholeSolver: Solver<GroupsScene, PigeonholeQuestion, PigeonholeGivens> = {
  name: "pigeonhole",
  kinds: ["groups"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
