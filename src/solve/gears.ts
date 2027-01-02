import { div, mul, type Rat, rat, sayRat } from "../kinds/exact.ts";
import { type GearsScene, type Trains, trains, type Wheel } from "../kinds/gears.ts";
import { int, isObj, largestNumber, list, type Obj, only, type Problems, text } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions of which way the wheels of a picture of gears turn, and how
 * often. Two
 * gears that mesh turn opposite ways, an open belt turns its two wheels the
 * same way and a crossed one opposite ways; a wheel joined to none of the
 * wheels an arrow pushes does not turn, nor does any wheel of a train with a
 * ring that locks. A gear is named by its id.
 *
 * - `turn-of`: which way the gear `of` turns — the one that shows "?", if of
 *   is left out —, a text: "clockwise", "anticlockwise" or "not at all".
 * - `same-way-as`: which other gears turn the way the gear `of` turns — the
 *   one that shows the arrow, if of is left out —, a text of their labels in
 *   the order of the scene, "C", "B and C", "B, C and D", or "none"; every
 *   gear needs a label of its own.
 * - `how-many-same-way`: how many other gears turn the way the gear `of`
 *   turns, as for same-way-as, a number.
 * - `how-many-turn`: how many wheels of the picture turn at all, a number, 0
 *   where every train locks: those an arrow pushes, and every wheel joined to
 *   one by teeth or a belt; not a wheel joined to none that is pushed, nor
 *   any wheel of a train that locks, the pushed one too. It takes no members,
 *   reads every wheel and belt, and is refused with no arrow or with a "?".
 *
 * For these four each train shows one arrow at most, the way it is pushed, and
 * the gear asked about shows none: a second arrow would show what the question
 * asks. They take no givens.
 *
 * The others ask how often wheels turn, whichever way: as many teeth of every
 * gear of a train go past, and as much of the edge of every smooth wheel, whose
 * size stands for its teeth; two gears on one axle turn alike. They read a
 * scene, or givens.train with no scene, never both, and answer with a number.
 *
 * - `turns`: how many turns the gear `of` makes — the one that shows "?", if
 *   of is left out — when givens.gear makes givens.turns; by givens.train, the
 *   last gear, and of is left out. Refused where the answer is not whole, where
 *   no teeth and belts join the two, and where their train locks.
 * - `teeth`: how many teeth the gear "?" of givens.train has, its first or its
 *   last, when the first gear makes givens.turns and the last givens.makes. It
 *   reads no scene. Refused where they come to no whole number from 4 to 200.
 * - `back-together`: after how many turns of the first gear — the first of
 *   `gears` or of givens.train — all stand as at the start for the first time,
 *   each after whole turns. Refused where a wheel of the scene is not joined to
 *   the first, and where the train locks. With a scene it takes no givens.
 *
 * turns and back-together refuse a scene where a belt joins a gear to a smooth
 * wheel, for teeth and a size do not compare.
 */
export type GearsQuestion =
  | { ask: "turn-of"; of?: string }
  | { ask: "same-way-as" | "how-many-same-way"; of?: string }
  | { ask: "how-many-turn" }
  | { ask: "turns"; of?: string }
  | { ask: "teeth" | "back-together" };

/**
 * A train of gears told in words, in the order they push one another, 2 to 6: a
 * gear by its teeth, 4 to 200, or two on one axle as [the gear pushed, the one
 * beside it that pushes the next]. "?" is the gear that teeth asks.
 */
export type GearTrain = (number | [number, number] | "?")[];

/**
 * What the statement adds, for `turns`, `teeth` and `back-together`: gear, the
 * id of the gear that is turned, and turns, how often, whole, 1 to 10 000; or,
 * with no scene, train, with turns of its first gear, and, for `teeth`, makes,
 * how many turns the last one makes, 1 to 10 000.
 */
export type GearsGivens = { gear?: string; turns?: number; train?: GearTrain; makes?: number };

const members = {
  "turn-of": ["of"],
  "same-way-as": ["of"],
  "how-many-same-way": ["of"],
  "how-many-turn": [],
  turns: ["of"],
  teeth: [],
  "back-together": [],
} as const;
type Ask = keyof typeof members;
const counted: readonly Ask[] = ["turns", "teeth", "back-together"];

/** Which way a wheel turns. */
export type Spin = "clockwise" | "anticlockwise" | "not at all";

/** spins is which way each wheel turns: by the arrow of its train, or not at all. */
function spins(scene: GearsScene, train: Trains): Spin[] {
  return scene.gears.map((_, i) => {
    const root = train.root[i]!;
    const pushed = scene.gears.findIndex((w, k) => w.turn !== undefined && train.root[k] === root);
    if (pushed < 0 || train.locked.has(root)) return "not at all";
    const turn = scene.gears[pushed]!.turn!;
    if (train.side[i] === train.side[pushed]) return turn;
    return turn === "clockwise" ? "anticlockwise" : "clockwise";
  });
}

/** labelsOf words the labels of wheels as a list: "C", "B and C", "B, C and D". */
function labelsOf(wheels: readonly Wheel[]): string {
  const labels = wheels.map((w) => w.label!);
  if (labels.length === 0) return "none";
  if (labels.length === 1) return labels[0]!;
  return `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`;
}

/** One gear of a train told in words: the teeth that are pushed, and those that push the next gear. */
type Axle = { pushed: number | "?"; pushes: number | "?" };

/** trainOf reads givens.train, in which "?" may stand first or last, once, where asks is true. */
function trainOf(value: unknown, asks: boolean, problems: Problems): Axle[] {
  const entries = list(value, "givens.train", problems, 2, 6);
  const teeth = (v: unknown, path: string) => int(v, path, problems, 4, 200);
  const axles = entries.map((entry, i): Axle => {
    const path = `givens.train[${i}]`;
    if (asks && entry === "?") {
      if (i > 0 && i < entries.length - 1)
        problems.push(`${path}: "?" stands on the first gear or on the last`);
      return { pushed: "?", pushes: "?" };
    }
    if (!Array.isArray(entry)) {
      const all = teeth(entry, path);
      return { pushed: all, pushes: all };
    }
    if (entry.length !== 2)
      problems.push(`${path}: two gears on one axle are [pushed, pushes], as [36, 10]`);
    return { pushed: teeth(entry[0], `${path}[0]`), pushes: teeth(entry[1], `${path}[1]`) };
  });
  if (asks && axles.filter((a) => a.pushed === "?").length !== 1)
    problems.push('givens.train: teeth asks of one gear, the first or the last, written "?"');
  return axles;
}

/** ratesOf is how often each axle of a train turns for one turn of the first, a "?" taken as one tooth. */
function ratesOf(train: readonly Axle[]): Rat[] {
  const size = (v: number | "?") => rat(v === "?" ? 1 : v);
  const rates = [rat(1)];
  for (let i = 1; i < train.length; i++)
    rates.push(div(mul(rates[i - 1]!, size(train[i - 1]!.pushes)), size(train[i]!.pushed)));
  return rates;
}

const sizeOf = (w: Wheel): number => w.teeth ?? w.size!;

/** joined refuses a train of the scene whose wheels' turns do not compare, or that does not turn. */
function joined(scene: GearsScene, train: Trains, first: number, problems: Problems): void {
  if (train.locked.has(train.root[first]!))
    problems.push(`gears: the train of ${scene.gears[first]!.id} locks, so no wheel of it turns`);
  const kindOf = (id: string) => scene.gears.find((w) => w.id === id)!.teeth === undefined;
  (scene.belts ?? []).forEach((belt, k) => {
    if (
      train.root[scene.gears.findIndex((w) => w.id === belt.from)] === train.root[first] &&
      kindOf(belt.from) !== kindOf(belt.to)
    )
      problems.push(
        `belts[${k}]: joins a gear to a smooth wheel, and teeth and a size do not compare`,
      );
  });
}

/** wholeOr is a number of turns or teeth when it is whole, else a problem. */
function wholeOr(x: Rat, what: string, problems: Problems): number | undefined {
  if (x.d === 1n) return Number(x.n);
  problems.push(`givens: ${what} comes to ${sayRat(x)}, no whole number`);
  return undefined;
}

/** backAfter is the fewest turns after which wheels of such rates have all made whole turns. */
const backAfter = (rates: readonly Rat[]): number => {
  const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));
  return Number(rates.reduce((all, { d }) => (all * d) / gcd(all, d), 1n));
};

/** counts answers the questions of how often wheels turn, recording why one cannot be asked. */
function counts(
  ask: Ask,
  q: Obj,
  givens: unknown,
  scene: GearsScene | undefined,
  problems: Problems,
): number | undefined {
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return undefined;
  }
  const g: Obj = givens ?? {};
  const before = problems.length;
  if (scene && ask === "teeth") {
    problems.push("scene: teeth reads no scene; givens.train tells the gears");
    return undefined;
  }
  if (!scene && ask !== "teeth" && g.train === undefined) {
    sceneless(ask, "a scene of gears, or givens.train", problems);
    return undefined;
  }
  const taken = scene
    ? ask === "turns"
      ? ["gear", "turns"]
      : []
    : ({ turns: ["train", "turns"], teeth: ["train", "turns", "makes"] }[ask as string] ?? [
        "train",
      ]);
  only(g, taken, "givens", problems, `the givens of ${ask} ${scene ? "with" : "without"} a scene`);
  const whole = (name: "turns" | "makes") =>
    rat(taken.includes(name) ? int(g[name], `givens.${name}`, problems, 1, largestNumber) : 1);
  const [turns, makes] = [whole("turns"), whole("makes")];
  if (!scene) {
    if (q.of !== undefined)
      problems.push(
        "question.of: with no scene the last gear of givens.train is asked; leave it out",
      );
    const train = trainOf(g.train, ask === "teeth", problems);
    if (problems.length > before) return undefined;
    const rates = ratesOf(train);
    const last = mul(turns, rates.at(-1)!);
    if (ask === "back-together") return backAfter(rates);
    if (ask === "turns") return wholeOr(last, "the number of turns", problems);
    // With one tooth for "?" the last gear makes last turns: with x teeth, last / x, or last · x.
    const teeth = wholeOr(
      train[0]!.pushed === "?" ? div(makes, last) : div(last, makes),
      "the number of teeth",
      problems,
    );
    if (teeth === undefined || (teeth >= 4 && teeth <= 200)) return teeth;
    problems.push(`givens: the gear would have ${teeth} teeth, and one has from 4 to 200`);
    return undefined;
  }
  const gears = scene.gears;
  const train = trains(scene);
  const rateOf = (from: number, to: number) => rat(sizeOf(gears[from]!), sizeOf(gears[to]!));
  if (ask === "back-together") {
    joined(scene, train, 0, problems);
    const apart = gears.findIndex((_, i) => train.root[i] !== train.root[0]);
    if (apart >= 0)
      problems.push(`gears[${apart}]: ${gears[apart]!.id} is not joined to ${gears[0]!.id}`);
    return problems.length > before ? undefined : backAfter(gears.map((_, i) => rateOf(0, i)));
  }
  const pushed = gears.findIndex((w) => w.id === g.gear);
  if (pushed < 0) problems.push("givens.gear: must be the id of the gear that is turned");
  const asked = gears.findIndex((w) => w.ask === true);
  const of = q.of === undefined ? asked : gears.findIndex((w) => w.id === q.of);
  if (of < 0)
    problems.push(
      q.of === undefined
        ? "question.of: name the gear by its id, for no gear shows a question mark"
        : `question.of: no wheel has the id ${String(q.of)}`,
    );
  else if (asked >= 0 && asked !== of)
    problems.push(`question.of: the question mark stands on ${gears[asked]!.id}`);
  if (problems.length > before) return undefined;
  if (of === pushed)
    problems.push(`question.of: givens.turns tells how often ${gears[of]!.id} turns`);
  else if (train.root[of] !== train.root[pushed])
    problems.push(
      `question.of: no teeth and no belts join ${gears[of]!.id} to ${gears[pushed]!.id}`,
    );
  joined(scene, train, pushed, problems);
  if (problems.length > before) return undefined;
  return wholeOr(mul(turns, rateOf(pushed, of)), "the number of turns", problems);
}

function check(question: unknown, givens: unknown, scene: GearsScene | undefined): string[] {
  const problems: Problems = [];
  const asks = isObj(question) ? question.ask : undefined;
  if (counted.includes(asks as Ask)) {
    const read = askOf(question, members, problems);
    if (read) counts(read.ask, read.q, givens, scene, problems);
    return problems;
  }
  noGivens(givens, problems);
  const start = problems.length;
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (q.of !== undefined) text(q.of, "question.of", problems, 3);
  if (problems.length > start) return problems;
  if (!scene) {
    sceneless(ask, "a scene of gears", problems);
    return problems;
  }
  const gears = scene.gears;
  const asked = gears.findIndex((w) => w.ask === true);
  const arrows = gears.flatMap((w, i) => (w.turn !== undefined ? [i] : []));
  if (arrows.length === 0)
    problems.push("gears: no wheel shows an arrow, so nothing tells which way the train is pushed");
  const train = trains(scene);
  for (const i of arrows) {
    const first = arrows.find((k) => train.root[k] === train.root[i])!;
    if (first !== i)
      problems.push(
        `gears[${i}].turn: ${gears[i]!.id} shows the turn of its train again, after ${gears[first]!.id}, which is what a question asks; leave it out`,
      );
  }
  if (ask === "how-many-turn") {
    if (asked >= 0)
      problems.push(
        `gears[${asked}].ask: a question mark asks of one gear, and how-many-turn of all; leave it out`,
      );
    return problems;
  }
  let of: number;
  if (q.of !== undefined) of = gears.findIndex((w) => w.id === q.of);
  else if (ask === "turn-of") of = asked;
  else of = arrows.length === 1 ? arrows[0]! : -1;
  if (q.of !== undefined && of < 0)
    problems.push(`question.of: no wheel has the id ${String(q.of)}`);
  else if (of < 0)
    problems.push(
      ask === "turn-of"
        ? "question.of: name the gear by its id, for no gear shows a question mark"
        : "question.of: name the gear by its id, for the arrow is not on one gear alone",
    );
  if (problems.length > start) return problems;
  if (ask === "turn-of") {
    if (gears[of]!.turn !== undefined)
      problems.push(`question.of: ${gears[of]!.id} shows its arrow, so the picture answers`);
    if (asked >= 0 && asked !== of)
      problems.push(`question.of: the question mark stands on ${gears[asked]!.id}`);
    return problems;
  }
  if (asked >= 0)
    problems.push(
      `gears[${asked}].ask: a question mark asks of one gear, as turn-of does; leave it out`,
    );
  if (spins(scene, train)[of] === "not at all")
    problems.push(
      `question.of: ${gears[of]!.id} does not turn, so no gear turns the way it turns; ask turn-of`,
    );
  if (ask === "same-way-as") {
    const bare = gears.findIndex((w) => w.label === undefined);
    if (bare >= 0)
      problems.push(
        `question.ask: same-way-as names gears by their labels, and gears[${bare}] has none`,
      );
    else if (new Set(gears.map((w) => w.label)).size < gears.length)
      problems.push("question.ask: same-way-as names gears by their labels, and two share one");
  }
  return problems;
}

function solve(
  scene: GearsScene | undefined,
  question: GearsQuestion,
  givens: GearsGivens | undefined,
): Proof {
  if (counted.includes(question.ask)) {
    const number = counts(question.ask, question, givens, scene, []);
    const reads = scene ? facts(scene) : [];
    if (number !== undefined) return solved({ number }, reads);
    return scene ? unsolved("the question does not fit the scene", reads) : noScene;
  }
  if (!scene) return noScene;
  const gears = scene.gears;
  const reads = [
    ...gears.map((_, i) => `gears[${i}]`),
    ...(scene.belts ?? []).map((_, k) => `belts[${k}]`),
  ];
  const turns = spins(scene, trains(scene));
  if (question.ask === "how-many-turn")
    return solved({ number: turns.filter((t) => t !== "not at all").length }, reads);
  const named = "of" in question ? question.of : undefined;
  const of =
    named !== undefined
      ? gears.findIndex((w) => w.id === named)
      : question.ask === "turn-of"
        ? gears.findIndex((w) => w.ask === true)
        : gears.findIndex((w) => w.turn !== undefined);
  if (question.ask === "turn-of") return solved({ text: turns[of]! }, reads);
  const same = gears.filter((_, i) => i !== of && turns[i] === turns[of]);
  if (question.ask === "how-many-same-way") return solved({ number: same.length }, reads);
  return solved({ text: labelsOf(same) }, reads);
}

/** The facts of a picture of gears are its wheels, each where it stands, and its belts. */
function facts(scene: GearsScene): string[] {
  return [
    ...scene.gears.map((_, i) => `gears[${i}]`),
    ...(scene.belts ?? []).map((_, k) => `belts[${k}]`),
  ];
}

/** gearsSolver tells which way the wheels of a picture of gears turn and how often: the questions of GearsQuestion. */
export const gearsSolver: Solver<GearsScene, GearsQuestion, GearsGivens | undefined> = {
  name: "gears",
  kinds: ["gears"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
