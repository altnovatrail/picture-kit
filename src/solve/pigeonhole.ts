import { type GroupsScene, isEmpty, mostEmpty } from "../kinds/groups.ts";
import type { LineScene } from "../kinds/line.ts";
import { int, isObj, largestNumber, list, type Obj, only, type Problems } from "../read.ts";
import { type ColorName, colorNames, colors, isColor } from "../style.ts";
import { checkThing, sameThing, type Thing, wordOf } from "../things.ts";
import {
  checkTold,
  isTold,
  lineFacts,
  type PigeonholeToldGivens,
  type PigeonholeToldQuestion,
  solveTold,
  toldMembers,
} from "./pigeonhole-told.ts";
import { noScene, type Proof, type Solver, solved, type Value } from "./proof.ts";
import { askOf, groupsFacts, sceneless } from "./question.ts";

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
 * items, for sure-kinds. The givens of things shared out among boxes: things, how many there are, 2
 * to 10 000, for boxes-for from 3; boxes, how many boxes, 2 to 10 000; together, how many one box is
 * to hold, 2 to 100. And for count-from-sure things, 2 to 10 000, k, and take, from k to things.
 */
export type PigeonholeGivens = {
  k?: number;
  of?: Thing | Thing[];
  want?: Wanted[];
  kinds?: number;
  things?: number;
  boxes?: number;
  together?: number;
  take?: number;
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
 *
 * Four more questions, each with no members and a number for an answer. The first three are of things
 * shared out among boxes in any way, a box empty too: what is sure of some box, however they lie.
 *
 * - `sure-in-one`: the most things that some box is sure to hold, things / boxes rounded up. Givens
 *   things and boxes, both, and no scene; or no givens and a scene of groups: one group with no
 *   holder, whose things are of one kind, and 2 to 12 empty holders of one sort, the boxes. Every
 *   group is read. Refused: things not more than boxes; a given beside a scene; any other scene.
 *   37 things in 6 boxes: 7; 36 in 9: 4.
 * - `things-for`: the fewest things that make it sure that some box holds givens.together,
 *   boxes × (together - 1) + 1. Givens boxes and together, both, and no scene; or together alone and
 *   a scene of groups of 2 to 12 empty holders of one sort and nothing else, every one read. Refused:
 *   an answer above 10 000; boxes beside a scene; any other scene. 12 boxes, 3 together: 25.
 * - `boxes-for`: the most boxes for which givens.things, however they are shared out among them, are
 *   sure to put givens.together in some box, (things - 1) / (together - 1) rounded down. It reads no
 *   scene and refuses one. Refused: an answer below 2. 40 things, 6 together: 7.
 * - `count-from-sure`: of givens.things things in a container, how many are of one kind, when
 *   givens.take is the fewest to take, without looking, to be sure of givens.k of that kind,
 *   things - take + k. It reads no scene and refuses one. Refused: a take below k or above things.
 *   30 things, 12 to take, k 1: 19.
 */
export type PigeonholeQuestion = {
  ask:
    | "sure-k-of"
    | "sure-one-of-each"
    | "sure-set"
    | "sure-pair"
    | "sure-kinds"
    | "sure-in-one"
    | "things-for"
    | "boxes-for"
    | "count-from-sure";
};

const members = {
  "sure-k-of": [],
  "sure-one-of-each": [],
  "sure-set": [],
  "sure-pair": [],
  "sure-kinds": [],
  "sure-in-one": [],
  "things-for": [],
  "boxes-for": [],
  "count-from-sure": [],
} as const;

/** The givens each question takes. */
const takes: Record<PigeonholeQuestion["ask"], readonly string[]> = {
  "sure-k-of": ["k", "of"],
  "sure-one-of-each": ["of"],
  "sure-set": ["want"],
  "sure-pair": ["of"],
  "sure-kinds": ["kinds"],
  "sure-in-one": ["things", "boxes"],
  "things-for": ["boxes", "together"],
  "boxes-for": ["things", "together"],
  "count-from-sure": ["things", "take", "k"],
};

/** The questions of things shared out among boxes, and count-from-sure: those that need no scene. */
const sharing = ["sure-in-one", "things-for", "boxes-for", "count-from-sure"] as const;
type Sharing = (typeof sharing)[number];
const isSharing = (ask: PigeonholeQuestion["ask"]): ask is Sharing =>
  (sharing as readonly string[]).includes(ask);
/** The most things of one box, and the most alike, that a question wants. */
const togetherMost = 100;
const alikeMost = 24;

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

/** boxesOf reads the empty holders of a scene and its loose things: how many of each. */
const boxesOf = (scene: GroupsScene) => ({
  boxes: scene.groups.filter(isEmpty).length,
  things: sumOf(scene.groups.flatMap((g) => g.items.map((item) => item.count))),
});

/** checkBoxes refuses a scene that is not the empty boxes, with the things to share beside them or without. */
function checkBoxes(scene: GroupsScene, ask: "sure-in-one" | "things-for", problems: Problems) {
  const boxes = `2 to ${mostEmpty} empty holders of one sort`;
  const others = scene.groups.flatMap((g, i) => (isEmpty(g) ? [] : [i]));
  if (others.length === scene.groups.length)
    problems.push(`groups: ${ask} reads the boxes, ${boxes}, and the scene has none`);
  if (scene.groups.length - others.length === 1)
    problems.push(`groups: ${ask} reads ${boxes}, and the scene has 1`);
  if (ask === "things-for") {
    if (others.length > 0 && others.length < scene.groups.length)
      problems.push(`groups[${others[0]}]: things-for reads ${boxes} and nothing else`);
    return;
  }
  if (others.length === 0)
    problems.push("groups: sure-in-one reads the things too, a group with no holder");
  if (others.length > 1)
    problems.push(`groups[${others[1]}]: sure-in-one reads one group of things beside the boxes`);
  if (others.length !== 1) return;
  const { holder, items } = scene.groups[others[0]!]!;
  if ((holder ?? "none") !== "none")
    problems.push(`groups[${others[0]}].holder: the things to share stand with no holder`);
  const other = items.findIndex((item) => !sameThing(item.thing, items[0]!.thing));
  if (other > 0)
    problems.push(
      `groups[${others[0]}].items[${other}].thing: the things to share are of one kind`,
    );
}

/** answerOf works out a question of things shared out; what checkSharing refuses it does not see. */
function answerOf(ask: Sharing, g: PigeonholeGivens, scene: GroupsScene | undefined): number {
  const seen = scene && boxesOf(scene);
  const things = g.things ?? seen?.things ?? 0;
  const boxes = g.boxes ?? seen?.boxes ?? 0;
  if (ask === "sure-in-one") return Math.ceil(things / boxes);
  if (ask === "things-for") return boxes * (g.together! - 1) + 1;
  if (ask === "boxes-for") return Math.floor((things - 1) / (g.together! - 1));
  return things - g.take! + g.k!;
}

/** checkSharing reads the givens of a question of things shared out, and its scene, where it takes one. */
function checkSharing(
  ask: Sharing,
  g: Obj,
  scene: GroupsScene | undefined,
  problems: Problems,
): void {
  const before = problems.length;
  if (scene && (ask === "boxes-for" || ask === "count-from-sure"))
    problems.push(`scene: ${ask} reads no scene; the statement tells the numbers`);
  else if (scene) checkBoxes(scene, ask as "sure-in-one" | "things-for", problems);
  const drawn = scene !== undefined;
  for (const name of ["things", "boxes"] as const) {
    if (!takes[ask].includes(name)) continue;
    if (!drawn || ask === "boxes-for" || ask === "count-from-sure")
      int(g[name], `givens.${name}`, problems, ask === "boxes-for" ? 3 : 2, largestNumber);
    else if (g[name] !== undefined)
      problems.push(`givens.${name}: the scene shows the ${name}; leave the number out`);
  }
  if (takes[ask].includes("together"))
    int(g.together, "givens.together", problems, 2, togetherMost);
  if (ask === "count-from-sure") {
    const k = int(g.k, "givens.k", problems, 1, alikeMost);
    int(g.take, "givens.take", problems, 1, largestNumber);
    if (problems.length > before) return;
    const [take, things] = [g.take as number, g.things as number];
    if (take < k) problems.push(`givens.take: ${take} things never hold ${k} alike`);
    if (take > things)
      problems.push(`givens.take: the container holds ${things}, fewer than ${take}`);
    return;
  }
  if (problems.length > before) return;
  const answer = answerOf(ask, g, scene);
  if (ask === "sure-in-one" && answer < 2)
    problems.push(
      scene
        ? "groups: there are no more things than boxes, so no box is sure to hold two"
        : "givens.things: must be more than givens.boxes, or no box is sure to hold two",
    );
  if (ask === "things-for" && answer > largestNumber)
    problems.push(`givens.together: it takes ${answer} things, more than ${largestNumber}`);
  if (ask === "boxes-for" && answer < 2)
    problems.push(
      `givens.together: even in two boxes ${g.things} things may lie with fewer than ${g.together} in each`,
    );
}

type Scene = GroupsScene | LineScene;

function check(question: unknown, givens: unknown, drawn: Scene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, { ...members, ...toldMembers }, problems);
  if (!read) return problems;
  const { ask } = read;
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return problems;
  }
  const g: Obj = givens ?? {};
  if (isTold(read)) {
    checkTold(read, g, drawn, problems);
    return problems;
  }
  const own = ask as PigeonholeQuestion["ask"];
  if (drawn?.kind === "line") {
    problems.push(`scene.kind: ${own} reads a scene of groups`);
    return problems;
  }
  checkTaken(own, g, drawn, problems);
  return problems;
}

/** checkTaken reads the givens of a question of things taken or shared out, and its scene. */
function checkTaken(
  ask: PigeonholeQuestion["ask"],
  g: Obj,
  scene: GroupsScene | undefined,
  problems: Problems,
): void {
  only(g, takes[ask], "givens", problems, `the givens of ${ask}`);
  if (isSharing(ask)) {
    checkSharing(ask, g, scene, problems);
    return;
  }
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
    int(g.k, "givens.k", problems, 1, alikeMost);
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
      int(w.count, `${path}.count`, problems, 1, alikeMost);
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
}

function solve(
  drawn: Scene | undefined,
  question: PigeonholeQuestion | PigeonholeToldQuestion,
  told: PigeonholeGivens | PigeonholeToldGivens,
): Proof {
  if (isTold(question))
    return solveTold(question, told as PigeonholeToldGivens, drawn as LineScene | undefined);
  const scene = drawn as GroupsScene | undefined;
  const givens = told as PigeonholeGivens;
  if (isSharing(question.ask)) {
    const reads = scene?.groups.map((_, i) => `groups[${i}]`) ?? [];
    return solved({ number: answerOf(question.ask, givens ?? {}, scene) }, reads);
  }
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

/**
 * pigeonholeSolver finds what one is sure to get from a container, or to find in some box when
 * things are shared out: the questions of PigeonholeQuestion. Those of PigeonholeToldQuestion are of
 * promises, numbers, votes and rows that the statement tells.
 */
export const pigeonholeSolver: Solver<
  Scene,
  PigeonholeQuestion | PigeonholeToldQuestion,
  PigeonholeGivens | PigeonholeToldGivens
> = {
  name: "pigeonhole",
  kinds: ["groups", "line"],
  questions: [...Object.keys(members), ...Object.keys(toldMembers)],
  check,
  facts: (scene) => (scene.kind === "line" ? lineFacts(scene) : groupsFacts(scene)),
  solve,
};
