// The questions of the one different thing among things alike, which the solver of balances
// answers: what the weighings drawn say of each thing, and how many weighings are sure to find it.

import type { BalanceScene, Scale } from "../kinds/balance.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { checkThing, sameThing, type Thing, thingKey, wordOf } from "../things.ts";
import { checkColours, ofColours } from "./balance-colours.ts";
import {
  type Aim,
  aims,
  fewestSure,
  firstPans,
  type Left,
  mostSure,
  settled,
} from "./balance-either.ts";
import { type Proof, solved, unsolved } from "./proof.ts";
import { sceneless } from "./question.ts";

/**
 * The questions of one different thing: all the things look alike and weigh the same but one, which
 * is lighter or heavier, as `odd` of the givens says, or either, when nobody knows which, and a
 * balance with no weights finds it. A tilted weighing leaves the things of the pan where such a one
 * would be — with "either" those of the lower pan, as the heavier one, and those of the higher, as
 * the lighter —, a level one those not on the balance.
 *
 * `find` is a member of the last three questions, needed with odd "either" and refused with
 * "lighter" and "heavier": what the weighings must settle — "thing", which it is, though its kind
 * may stay unknown; "kind", whether it is lighter or heavier, though the thing may stay unknown;
 * "both". The other two questions have no member.
 *
 * - `odd-one`: which thing is the different one, a thing, though it could be the lighter one or the
 *   heavier one. Givens odd and beside, left out when every thing has been on a pan. When several
 *   things can be the one it cannot be told, and each of them is a candidate.
 * - `suspects`: how many things can still be the different one after the weighings drawn, a number
 *   from 1; with "either" as the lighter one or as the heavier. Givens odd and things, 2 to 100, with
 *   "either" 3 to 100, those on no pan lying beside.
 * - `fewest-weighings`: the fewest weighings that are sure to find the different one, whatever the
 *   balance shows, a number from 1. Givens odd and things, 2 to 10 000, with "either" 3 to 40. With
 *   no scene it starts from the beginning: the least w for which 3 to the power w is at least things;
 *   with "either" every plan of weighings is tried: 12 things take 3 to find the thing, 2 for its
 *   kind and 3 for both, and 13 take 3, 2 and 4. With a scene the weighings drawn are made, and it is
 *   how many more. Refused: weighings that leave nothing to find, as one thing.
 * - `most-things`: the largest number of things among which so many weighings are sure to find the
 *   different one, a number. Givens odd and weighings, 1 to 8, with "either" 2 to 4. With no scene 3
 *   to that power, and with "either" 4, 13 and 40 to find the thing, 3, 12 and 39 for both. With a
 *   scene of one level weighing, weighings counts those still to come, with "either" 1 to 3, and the
 *   things on both pans are added, which with "either" are true ones to weigh against. Refused: a
 *   tilted weighing, and two or more; find "kind", which two weighings tell of any number of things.
 * - `first-weighing`: how many things go on each pan in the first weighing so that the fewest
 *   weighings are sure to be enough, a number. Givens odd and things, 2 to 10 000, with "either" 3 to
 *   40; no scene. Refused when more than one number does it: of "lighter" and "heavier" only 2, 3,
 *   8, 9, 26, 27, 80, 81 and so on, a power of 3 or one less, have one; and find "kind".
 *
 * odd-one and suspects need a scene, and every question reads all its balances, one to three. The
 * things of the scene are alike but for their labels — a ball's or a shape's label, or what a card
 * holds —, and each has a label of its own; in a single weighing, but for odd-one, all may be alike
 * with no label. Refused: a weight, an empty place or a "?" on a pan; pans of one weighing with
 * different numbers of things; a thing twice in one weighing; things of two sorts; givens.things
 * fewer than stand on the pans. Weighings that no single different thing explains prove nothing, and
 * have no candidates.
 *
 * suspects and fewest-weighings take things of a few colours too, each colour false in its own way:
 * ColoursGivens in the place of OddGivens, as ColoursQuestion tells.
 */
export type OddQuestion =
  | { ask: "odd-one" }
  | { ask: "suspects" }
  | { ask: "fewest-weighings"; find?: Aim }
  | { ask: "most-things"; find?: "thing" | "both" }
  | { ask: "first-weighing"; find?: "thing" | "both" };

/** The givens of the questions of one different thing; each question takes those its text names. */
export type OddGivens = {
  /** Whether the different thing is lighter or heavier; "either", nobody knows. */
  odd: "lighter" | "heavier" | "either";
  /** odd-one: 1 to 8 things with labels that were never weighed; 3 to 16 with those on the pans. */
  beside?: Thing[];
  /** How many things there are in all, those on the pans among them. */
  things?: number;
  /** most-things: how many weighings there are, with a scene those still to come. */
  weighings?: number;
};

export const oddAsks = {
  "odd-one": [],
  suspects: [],
  "fewest-weighings": ["find"],
  "most-things": ["find"],
  "first-weighing": ["find"],
} as const;
type OddAsk = keyof typeof oddAsks;

export const isOdd = (ask: string): ask is OddAsk => Object.hasOwn(oddAsks, ask);

/** The givens each question takes beside odd, those in brackets of its text among them. */
const givensOf: Record<OddAsk, readonly string[]> = {
  "odd-one": ["odd", "beside"],
  suspects: ["odd", "things"],
  "fewest-weighings": ["odd", "things"],
  "most-things": ["odd", "weighings"],
  "first-weighing": ["odd", "things"],
};

/** The most balances the questions read, the things of odd-one, and the things suspects counts among. */
const mostScales = 3;
const leastThings = 3;
const mostThings = 16;
const mostSuspects = 100;
const mostWeighings = 8;
/** The most things a plan is tried for when nobody knows the kind. */
const mostEither = 40;

/** labelOf is what tells a thing from others alike: its label, or what a card holds. */
function labelOf(thing: Thing): string | undefined {
  if (typeof thing === "string") return undefined;
  if ("card" in thing) return thing.card;
  return "label" in thing ? thing.label : undefined;
}

/** sortOf names a thing without its label: things of one sort look alike but for it. */
function sortOf(thing: Thing): string {
  if (typeof thing === "string") return thing;
  return thingKey({ ...thing, ...("card" in thing ? { card: "" } : { label: "" }) });
}

/** onPans lists the different things of the balances, in order. */
function onPans(scene: BalanceScene): Thing[] {
  const seen = new Map<string, Thing>();
  for (const s of scene.scales)
    for (const t of [...s.left, ...s.right]) if (!seen.has(thingKey(t))) seen.set(thingKey(t), t);
  return [...seen.values()];
}

const named = (scene: BalanceScene) => labelOf(scene.scales[0]!.left[0]!) !== undefined;

/** checkPans refuses the balances of a scene that the rule of one different thing cannot read. */
function checkPans(scene: BalanceScene, ask: OddAsk, problems: Problems): void {
  const { scales } = scene;
  if (scales.length > mostScales)
    problems.push(`scales: ${ask} reads at most ${mostScales} balances`);
  const placed = scales.flatMap((s, i) =>
    (["left", "right"] as const).flatMap((side) =>
      s[side].map((thing, j) => ({ thing, path: `scales[${i}].${side}[${j}]` })),
    ),
  );
  const strange = placed.filter(
    ({ thing }) =>
      typeof thing === "object" && ("weight" in thing || "empty" in thing || "ask" in thing),
  );
  for (const { path } of strange)
    problems.push(`${path}: ${ask} reads things alike, no weight, empty place or "?"`);
  if (strange.length > 0) return;
  scales.forEach((s, i) => {
    if (s.left.length !== s.right.length)
      problems.push(
        `scales[${i}]: ${s.left.length} things against ${s.right.length}; a weighing tells of one different thing only with as many on both pans`,
      );
  });
  const first = placed[0]!;
  const other = placed.find(({ thing }) => sortOf(thing) !== sortOf(first.thing));
  if (other)
    problems.push(
      `${other.path}: ${wordOf(other.thing)} is of another sort than ${wordOf(first.thing)}; things of ${ask} are alike but for their labels`,
    );
  const bare = placed.filter(({ thing }) => labelOf(thing) === undefined);
  if (bare.length > 0) {
    if (ask === "odd-one" || scales.length > 1 || bare.length < placed.length)
      problems.push(
        `${bare[0]!.path}: has no label; ${ask === "odd-one" ? "odd-one names a thing by it" : "things with no label stand in a single weighing, all of them with none"}`,
      );
    return;
  }
  scales.forEach((_, i) => {
    const here = placed.filter(({ path }) => path.startsWith(`scales[${i}]`));
    here.forEach(({ thing, path }, k) => {
      if (here.findIndex((o) => sameThing(o.thing, thing)) < k)
        problems.push(`${path}: ${wordOf(thing)} is in this weighing twice`);
    });
  });
}

/** checkBeside reads the things never weighed: each with a label, of the scene's sort and on no pan. */
function checkBeside(value: unknown, scene: BalanceScene | undefined, problems: Problems): void {
  const beside = value === undefined ? [] : list(value, "givens.beside", problems, 1, 8);
  const before = problems.length;
  beside.forEach((t, i) => {
    checkThing(t, `givens.beside[${i}]`, problems);
  });
  if (problems.length > before || !scene) return;
  const on = onPans(scene);
  (beside as Thing[]).forEach((t, i) => {
    const path = `givens.beside[${i}]`;
    if (labelOf(t) === undefined)
      problems.push(`${path}: has no label; odd-one names a thing by it`);
    else if (sortOf(t) !== sortOf(on[0]!))
      problems.push(`${path}: ${wordOf(t)} is of another sort than ${wordOf(on[0]!)} on the pans`);
    else if (on.some((o) => sameThing(o, t)))
      problems.push(`${path}: ${wordOf(t)} is on a pan; beside holds things never weighed`);
    else if ((beside as Thing[]).findIndex((o) => sameThing(o, t)) < i)
      problems.push(`${path}: is named twice`);
  });
  const all = on.length + beside.length;
  if (all < leastThings || all > mostThings)
    problems.push(
      `question.ask: odd-one is asked of ${leastThings} to ${mostThings} things, and there are ${all}`,
    );
}

/** checkOdd lists what is wrong with a question of one different thing, its givens and its scene. */
export function checkOdd(
  ask: OddAsk,
  question: Obj,
  givens: unknown,
  scene: BalanceScene | undefined,
  problems: Problems,
): void {
  if (!scene && (ask === "odd-one" || ask === "suspects"))
    sceneless(ask, "a scene of balances", problems);
  if (ofColours(givens) && (ask === "suspects" || ask === "fewest-weighings")) {
    checkColours(ask, question, givens, scene, problems);
    return;
  }
  if (scene && ask === "first-weighing")
    problems.push("scene: first-weighing asks before anything is weighed; it takes no scene");
  else if (scene) checkPans(scene, ask, problems);
  if (!isObj(givens)) {
    problems.push(
      `givens: must be an object, as {"odd": "heavier"${ask === "odd-one" ? "" : ask === "most-things" ? ', "weighings": 2' : ', "things": 9'}}`,
    );
    return;
  }
  only(givens, givensOf[ask], "givens", problems, `the givens of ${ask}`);
  oneOf(givens.odd, ["lighter", "heavier", "either"], "givens.odd", problems);
  const either = givens.odd === "either";
  checkFind(ask, question.find, either, problems);
  if (ask === "most-things") {
    const [least, most] = !either ? [1, mostWeighings] : scene ? [1, 3] : [2, 4];
    int(givens.weighings, "givens.weighings", problems, least, most);
  } else if (ask !== "odd-one") {
    const top = ask === "suspects" ? mostSuspects : either ? mostEither : largestNumber;
    int(givens.things, "givens.things", problems, either ? leastThings : 2, top);
  }
  if (problems.length > 0) return;
  if (ask === "odd-one") checkBeside(givens.beside, scene, problems);
  else checkCounts(ask, givens, question.find as Aim | undefined, scene, problems);
}

/** checkFind reads what the weighings must settle: asked only where nobody knows the kind. */
function checkFind(ask: OddAsk, find: unknown, either: boolean, problems: Problems): void {
  if (ask === "odd-one" || ask === "suspects") return;
  if (!either) {
    if (find !== undefined)
      problems.push(
        'question.find: only where givens.odd is "either"; else the kind is known, and the thing is found',
      );
    return;
  }
  if (find === "kind" && ask !== "fewest-weighings")
    problems.push(
      `question.find: must be thing or both; ${ask === "most-things" ? "two weighings tell the kind of one thing among any number" : "many first weighings tell the kind"}`,
    );
  else oneOf(find, aims, "question.find", problems);
}

/** checkCounts checks what a question of a number needs of its scene and its number of things. */
function checkCounts(
  ask: OddAsk,
  givens: Obj,
  find: Aim | undefined,
  scene: BalanceScene | undefined,
  problems: Problems,
): void {
  if (ask === "first-weighing") {
    const things = givens.things as number;
    const ways = find ? firstPans(things, find) : firstWays(things);
    if (ways.length > 1)
      problems.push(
        `givens.things: with ${givens.things} things ${ways.length} numbers on each pan do it, ${ways[0]} and ${ways[1]} among them; exactly one must`,
      );
  }
  if (!scene) return;
  if (ask === "most-things") {
    if (scene.scales.length > 1)
      problems.push("scales: most-things reads one weighing, a level one");
    else if (scene.scales[0]!.tilt !== "level")
      problems.push(
        "scales[0].tilt: a tilted weighing leaves the things of one pan, however many lie beside; most-things reads a level one",
      );
    return;
  }
  const things = givens.things as number;
  const stand = standing(scene);
  if (things < stand) {
    problems.push(`givens.things: ${things} is fewer than the ${stand} things on the pans`);
    return;
  }
  if (ask !== "fewest-weighings") return;
  if (find) {
    const left = eitherLeft(scene, things);
    if (suspectsOf(left) > 0 && settled(left, find))
      problems.push(`question.ask: the weighings drawn tell ${told[find]}; no more are needed`);
  } else if (leftOf(scene, givens.odd as Odd, things) === 1)
    problems.push("question.ask: the weighings drawn leave one thing; no more are needed");
}

const told: Record<Aim, string> = {
  thing: "which thing it is",
  kind: "whether it is lighter or heavier",
  both: "which thing it is and its kind",
};

/** standing is how many different things stand on the pans. */
const standing = (scene: BalanceScene) =>
  named(scene) ? onPans(scene).length : scene.scales[0]!.left.length * 2;

type Odd = "lighter" | "heavier";

/** tips is the side a weighing tips to when the things that where tells of hold the different one. */
function tips(where: "left" | "right" | "off", odd: Odd): Scale["tilt"] {
  if (where === "off") return "level";
  return (where === "left") === (odd === "heavier") ? "left" : "right";
}

/** fits tells whether a thing, or one on no pan, explains every balance as the different one. */
const fits = (scene: BalanceScene, thing: Thing | undefined, odd: Odd) =>
  scene.scales.every((s) => {
    const on = (pan: readonly Thing[]) =>
      thing !== undefined && pan.some((t) => sameThing(t, thing));
    return s.tilt === tips(on(s.left) ? "left" : on(s.right) ? "right" : "off", odd);
  });

/** leftOf is how many of the things can still be the different one after the weighings drawn. */
function leftOf(scene: BalanceScene, odd: Odd, things: number): number {
  const beside = fits(scene, undefined, odd) ? things - standing(scene) : 0;
  if (named(scene)) return beside + onPans(scene).filter((t) => fits(scene, t, odd)).length;
  const [s] = scene.scales;
  // Things with no label stand in one weighing alone, and a tilted one leaves a whole pan of them.
  return s!.tilt === "level" ? beside : s!.left.length;
}

/** eitherLeft is what the weighings drawn leave of each thing when nobody knows the kind. */
function eitherLeft(scene: BalanceScene, things: number): Left {
  const stand = standing(scene);
  const level = scene.scales.every((s) => s.tilt === "level");
  if (level) return { open: things - stand, heavy: 0, light: 0, cleared: stand };
  const heavy = leftOf(scene, "heavier", things);
  const light = leftOf(scene, "lighter", things);
  return { open: 0, heavy, light, cleared: things - heavy - light };
}

/** suspectsOf is how many things can still be the different one. */
const suspectsOf = ({ open, heavy, light }: Left) => open + heavy + light;

/** sure is the fewest weighings that are sure to find one different thing among things. */
function sure(things: number): number {
  let weighings = 0;
  for (let most = 1; most < things; most *= 3) weighings++;
  return weighings;
}

/**
 * firstWays lists how many things may go on each pan first, so that whatever the balance shows the
 * fewest weighings still are enough: the pans and what lies beside each hold no more than one
 * weighing fewer serves.
 */
function firstWays(things: number): number[] {
  const rest = 3 ** (sure(things) - 1);
  const ways: number[] = [];
  for (let pan = 1; 2 * pan <= things && pan <= rest; pan++)
    if (things - 2 * pan <= rest) ways.push(pan);
  return ways;
}

const noneFits = "no single different thing explains the weighings";

/** solveOdd answers a question of one different thing. */
export function solveOdd(
  scene: BalanceScene | undefined,
  question: OddQuestion,
  givens: OddGivens,
): Proof {
  const { ask } = question;
  const find = "find" in question ? question.find : undefined;
  const reads = scene ? scene.scales.map((_, i) => `scales[${i}]`) : [];
  if (ask === "odd-one") {
    const ways: Odd[] = givens.odd === "either" ? ["lighter", "heavier"] : [givens.odd];
    const all = [...onPans(scene!), ...(givens.beside ?? [])];
    const left = all.filter((t) => ways.some((odd) => fits(scene!, t, odd)));
    if (left.length === 1) return solved({ thing: left[0]! }, reads);
    if (left.length === 0) return unsolved(noneFits, reads);
    return unsolved(
      `each of ${left.length} things can be the different one`,
      reads,
      left.map((thing) => ({ thing })),
    );
  }
  if (ask === "most-things") {
    const stand = scene ? standing(scene) : 0;
    const beside = find
      ? mostSure(givens.weighings!, stand, find as "thing" | "both")
      : 3 ** givens.weighings!;
    return solved({ number: beside + stand }, reads);
  }
  if (ask === "first-weighing") {
    const [pan] = find ? firstPans(givens.things!, find) : firstWays(givens.things!);
    return solved({ number: pan! }, reads);
  }
  if (givens.odd === "either") {
    const things = givens.things!;
    const state = scene
      ? eitherLeft(scene, things)
      : { open: things, heavy: 0, light: 0, cleared: 0 };
    const number = suspectsOf(state);
    if (number === 0) return unsolved(noneFits, reads);
    return solved({ number: ask === "suspects" ? number : fewestSure(state, find!) }, reads);
  }
  const left = scene ? leftOf(scene, givens.odd as Odd, givens.things!) : givens.things!;
  if (left === 0) return unsolved(noneFits, reads);
  return solved({ number: ask === "suspects" ? left : sure(left) }, reads);
}
