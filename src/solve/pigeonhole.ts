import type { GroupsScene } from "../kinds/groups.ts";
import { int, isObj, list, type Obj, only, type Problems } from "../read.ts";
import { type ColorName, colorNames, colors, isColor } from "../style.ts";
import { checkThing, sameThing, type Thing, wordOf } from "../things.ts";
import { noScene, type Proof, type Solver, solved, type Value } from "./proof.ts";
import { askOf, sceneless } from "./question.ts";

/** A thing of the container and how many of it are wanted, 1 to 24. */
export type Wanted = { thing: Thing; count: number };

/**
 * The givens of what one is sure to get: k, how many alike are wanted, 1 to
 * 24, and of, the thing wanted, for sure-k-of; of, the 1 to 4 things wanted
 * one of each, for sure-one-of-each, every thing of the container when it is
 * left out; want, 1 to 4 things of the container, none named twice, each
 * with its count, for sure-set; of, the colour of the pair as {"ball":
 * "black"}, no label, for sure-pair, any colour when it is left out; kinds,
 * how many different things are wanted, 2 to as many as the container has
 * items, for sure-kinds.
 */
export type PigeonholeGivens = {
  k?: number;
  of?: Thing | Thing[];
  want?: Wanted[];
  kinds?: number;
};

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
 * - `sure-set`: to be sure of everything givens.want lists at once, each
 *   thing as many times as its count.
 * - `sure-pair`: to be sure of a left and a right one of one colour, any
 *   colour, or the colour givens.of. Each item is a ball with the label "L"
 *   or "R", of one or two colours, each colour with both labels; anything
 *   else in the container is refused.
 * - `sure-kinds`: to be sure of givens.kinds different things, any of them.
 *   Two items that differ only in a label are different things.
 *
 * A thing stands in one item of the container; one in two items is refused,
 * and so is a container of one thing, unless the givens name what is wanted.
 * The questions take no members. Every item of the container is read. A
 * "sure" that cannot happen — two green balls from a jar with one — is
 * never sure, however many are taken: its answer is the text "never", a
 * definite answer, which an option {"text": "never"} names and "it cannot be
 * told" does not.
 */
export type PigeonholeQuestion = {
  ask: "sure-k-of" | "sure-one-of-each" | "sure-set" | "sure-pair" | "sure-kinds";
};

const members = {
  "sure-k-of": [],
  "sure-one-of-each": [],
  "sure-set": [],
  "sure-pair": [],
  "sure-kinds": [],
} as const;

/** The givens each question takes. */
const takes: Record<PigeonholeQuestion["ask"], readonly string[]> = {
  "sure-k-of": ["k", "of"],
  "sure-one-of-each": ["of"],
  "sure-set": ["want"],
  "sure-pair": ["of"],
  "sure-kinds": ["kinds"],
};

type Pile = { thing: Thing; count: number };

/** The answer of a "sure" that cannot happen. */
const never: Value = { text: "never" };

const sumOf = (counts: readonly number[]) => counts.reduce((s, c) => s + c, 0);

function pilesOf(scene: GroupsScene): Pile[] {
  return scene.groups[0]!.items.map((item) => ({ thing: item.thing, count: item.count }));
}

/** handOf is the label of a ball, which says the left or the right one of a pair. */
const handOf = (thing: Thing) =>
  typeof thing === "object" && "ball" in thing ? thing.label : undefined;
/** colourOf is the colour of a ball; the check of sure-pair has let nothing else through. */
const colourOf = (thing: Thing): ColorName => (thing as { ball: ColorName }).ball;

/** checkPair reads the container and the colour of sure-pair: left and right balls of a colour or two. */
function checkPair(piles: readonly Pile[] | undefined, of: unknown, problems: Problems): void {
  const before = problems.length;
  piles?.forEach(({ thing }, j) => {
    if (handOf(thing) !== "L" && handOf(thing) !== "R")
      problems.push(`groups[0].items[${j}].thing: sure-pair takes balls labelled L or R alone`);
  });
  const pairs = piles && problems.length === before;
  const found = pairs ? [...new Set(piles.map((p) => colourOf(p.thing)))] : [];
  if (found.length > 2) problems.push("groups[0]: sure-pair takes balls of at most two colours");
  for (const c of found) {
    const hands = piles!.filter((p) => colourOf(p.thing) === c).map((p) => handOf(p.thing));
    const word = colors[c].word;
    if (new Set(hands).size < 2)
      problems.push(
        `groups[0]: the ${word} balls all have the label ${hands[0]}, so none make a pair`,
      );
    else if (hands.length > 2)
      problems.push(`groups[0]: ${word} balls of one label stand in two items`);
  }
  if (of === undefined) return;
  if (!isObj(of)) {
    problems.push('givens.of: must be a ball of a colour, as {"ball": "black"}');
    return;
  }
  only(of, ["ball"], "givens.of", problems, "the colour of a pair");
  if (!isColor(of.ball))
    problems.push(`givens.of.ball: must be a colour: ${colorNames.join(", ")}`);
  else if (pairs && !found.includes(of.ball))
    problems.push(`givens.of: the container holds no ${colors[of.ball].word} balls`);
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
  only(g, takes[ask], "givens", problems, `the givens of ${ask}`);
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
  } else if (ask === "sure-one-of-each" && g.of !== undefined)
    list(g.of, "givens.of", problems, 1, 4).forEach((t, i) => {
      inside(t, `givens.of[${i}]`);
    });
  else if (ask === "sure-set") {
    const want = list(g.want, "givens.want", problems, 1, 4);
    want.forEach((w, i) => {
      const path = `givens.want[${i}]`;
      if (!isObj(w)) {
        problems.push(`${path}: must be a thing and a count`);
        return;
      }
      only(w, ["thing", "count"], path, problems, "a thing wanted");
      const before = problems.length;
      inside(w.thing, `${path}.thing`);
      int(w.count, `${path}.count`, problems, 1, 24);
      if (problems.length > before) return;
      const first = want.findIndex(
        (o) => isObj(o) && sameThing(o.thing as Thing, w.thing as Thing),
      );
      if (first !== i) problems.push(`${path}.thing: is the same as that of givens.want[${first}]`);
    });
  } else if (ask === "sure-pair") checkPair(piles, g.of, problems);
  else if (ask === "sure-kinds")
    int(g.kinds, "givens.kinds", problems, 2, Math.max(2, piles?.length ?? 4));
  const named = ask === "sure-set" || ask === "sure-pair" || g.of !== undefined;
  if (piles && piles.length < 2 && !named)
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
  if (question.ask === "sure-set") {
    const short = givens.want!.map((w) => ({
      count: w.count,
      held: piles.find((p) => isOf(p, w.thing))!.count,
    }));
    if (short.some((w) => w.held < w.count)) return solved(never, reads);
    const unlucky = Math.max(...short.map((w) => total - w.held + w.count - 1));
    return solved({ number: unlucky + 1 }, reads);
  }
  if (question.ask === "sure-pair") {
    const wanted = givens?.of === undefined ? undefined : colourOf(givens.of as Thing);
    const colours = [...new Set(piles.map((p) => colourOf(p.thing)))];
    const unlucky = colours.map((c) => {
      const hands = piles.filter((p) => colourOf(p.thing) === c).map((p) => p.count);
      return wanted === undefined || wanted === c ? Math.max(...hands) : sumOf(hands);
    });
    return solved({ number: sumOf(unlucky) + 1 }, reads);
  }
  if (question.ask === "sure-kinds") {
    const largest = piles.map((p) => p.count).sort((a, b) => b - a);
    return solved({ number: sumOf(largest.slice(0, givens.kinds! - 1)) + 1 }, reads);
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
