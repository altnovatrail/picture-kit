// Who can know what, when each sees a part and everybody hears what is said. Every way the hidden
// things may stand is a case, and each sentence leaves the cases in which it is true.

import type { GridScene } from "../kinds/grid.ts";
import type { LineScene } from "../kinds/line.ts";
import {
  int,
  isObj,
  largestNumber,
  list,
  type Obj,
  oneOf,
  only,
  type Problems,
  text,
} from "../read.ts";
import type { ShapeName, Thing } from "../things.ts";
import { checkShown, type Hidden, hiddenIn, shownFacts } from "./enumerate-answers.ts";
import { notTwice } from "./enumerate-scenes.ts";
import { type Proof, type Solver, say, several, solved, unsolved, type Value } from "./proof.ts";
import { askOf } from "./question.ts";

/** Who or what a question of `knows` asks about: see KnowsQuestion. */
export type KnowsOf = number | "first" | "second" | "sum" | "product" | "chosen";

/**
 * What one person sees: the places whose things he sees, each from 1 and none twice, his own by its
 * number, none as []; or of a pair "sum" or "product"; or of the one chosen shape "color" or "shape".
 */
export type Sees = number[] | "sum" | "product" | "color" | "shape";

/**
 * One sentence, heard by everybody: by, the person who says it, by the number, and knows, whether he
 * knows what givens.about names, true, or does not, false. With of, another person, he says that he is
 * sure that this one knows it, true, or does not know it, false.
 */
export type KnowsSaid = { by: number; knows: boolean; of?: number };

/**
 * The givens of `knows`. The hidden things are one of:
 *
 * - deal, 2 to 4 people, each of whom has another one of 3 to 12 things, no fewer than there are
 *   people: those of the scene, or with no scene of things, numbers from 0 to 10 000 alone or words of
 *   up to 20 characters alone. Two of them may be alike. Place k is the thing of person k;
 * - one, true: one thing of the scene is chosen, a coloured shape. There are no places;
 * - pair, two whole numbers from from to to, 0 to 10 000, the first not larger than the second; or with
 *   apart, 1 or more, in any order and just so far from each other. They are places 1 and 2.
 *
 * sees is what each person sees, in their order, one for each of the deal, or one to four people.
 * about is what the sentences are about: "larger", which of two different numbers is the larger one,
 * of a deal of two or a pair with apart; "own", the speaker's own thing, of a deal, or of a pair and
 * two people at the most; "all", everything that is hidden. says are one to six sentences in order.
 */
export type KnowsGivens = {
  deal?: number;
  things?: (number | string)[];
  one?: true;
  pair?: { from: number; to: number; apart?: number };
  sees: Sees[];
  about: "larger" | "own" | "all";
  says: KnowsSaid[];
};

/**
 * The questions about who knows what. Everybody reasons without a mistake, knows how the things were
 * hidden and what each of the others sees, and hears every sentence. Every case is listed, at most
 * 10 000, and each sentence leaves those in which it is true, judged by what has been heard before it.
 * They read a scene of line, style row, its things alone, or of grid, its cells alone: number cards
 * from 0 to 10 000 alone, or coloured shapes with no label alone; for givens.one 4 to 12 different
 * shapes; or no scene, for a pair and for givens.things.
 *
 * - `who-has`: what it is, of being: in a deal, the number of a person, his thing; of a pair
 *   "first", "second", "sum" or "product"; "chosen" of the one thing. A number, a coloured shape as a
 *   thing, or a word of givens.things as a text. Not proved where several are left, they the candidates,
 *   the ten first at the most.
 * - `cards-left`: how many different things of, as above, can still be or have, a number.
 *
 * Refused: what is the same in every case before anybody speaks, and a sentence that one person says
 * twice with nobody in between. Neither has an answer where no case is left. Where one person says two
 * sentences in a row, "I do not know, and I am sure that you do not either", he may have said them at
 * once or one after the other; if that gives two answers, it is not proved.
 */
export type KnowsQuestion = { ask: "who-has" | "cards-left"; of: KnowsOf };

const members = { "who-has": ["of"], "cards-left": ["of"] } as const;
const abouts = ["larger", "own", "all"] as const;
const sources = ["deal", "one", "pair"] as const;
type Source = (typeof sources)[number];
const casesMost = 10_000;
const wordMost = 20;
type KnowsScene = LineScene | GridScene;

// --- the cases ---------------------------------------------------------------

/** Case is one way it may be: the numbers of a pair, or the kinds of the things dealt, or the one chosen. */
type Case = readonly number[];

/** kindsOf lists the things that are dealt or one of which is chosen, each as an answer names it. */
function kindsOf(g: KnowsGivens, scene: KnowsScene | undefined): Value[] {
  if (!scene)
    return (g.things ?? []).map((t) => (typeof t === "number" ? { number: t } : { text: t }));
  return hiddenIn(scene).map((h: Hidden) =>
    h.thing === undefined ? { number: h.value as number } : { thing: h.thing },
  );
}

/** dealt lists what so many people can have of the things, each kind by its place among the first alike. */
function dealt(things: readonly Value[], people: number): Case[] {
  const names = things.map((t) => say(t));
  const kind = names.map((name) => names.indexOf(name));
  let ways: number[][] = [[]];
  for (let k = 0; k < people; k++)
    ways = ways.flatMap((way) => things.flatMap((_, i) => (way.includes(i) ? [] : [[...way, i]])));
  const out = new Map(ways.map((way) => way.map((i) => kind[i]!)).map((c) => [c.join(), c]));
  return [...out.values()];
}

function pairsOf({ from, to, apart }: NonNullable<KnowsGivens["pair"]>): Case[] {
  const all = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (apart === undefined) return all.flatMap((a) => all.filter((b) => b >= a).map((b) => [a, b]));
  return all.flatMap((a) =>
    [a - apart, a + apart].filter((b) => b >= from && b <= to).map((b) => [a, b]),
  );
}

/** casesOf lists every way the hidden things may stand. */
function casesOf(g: KnowsGivens, kinds: readonly Value[]): Case[] {
  if (g.pair) return pairsOf(g.pair);
  return g.deal === undefined ? kinds.map((_, i) => [i]) : dealt(kinds, g.deal);
}

// --- the check ---------------------------------------------------------------

/** checkSource reads what is hidden, and gives its sort and whether its things are numbers. */
function checkSource(
  g: Obj,
  scene: KnowsScene | undefined,
  problems: Problems,
): { source: Source; numbers: boolean } | undefined {
  const before = problems.length;
  const given = sources.filter((s) => g[s] !== undefined);
  if (given.length !== 1) {
    problems.push(
      'givens: must hold one of deal, one and pair, as {"deal": 2}, {"one": true} or {"pair": {"from": 1, "to": 9}}',
    );
    return undefined;
  }
  const source = given[0]!;
  if (source !== "deal" && g.things !== undefined)
    problems.push("givens.things: are what is dealt, and go with givens.deal alone");
  if (source === "pair") {
    if (scene) problems.push("scene: the statement tells the numbers of a pair, and no scene does");
    checkPair(g.pair, problems);
    return problems.length > before ? undefined : { source, numbers: true };
  }
  if (source === "one") {
    if (g.one !== true) problems.push("givens.one: must be true");
    if (!scene)
      problems.push(
        "scene: knows with one reads the shapes of a line or a grid, and the task has none",
      );
    else if (checkShown(scene, "knows with one", problems) === "shapes")
      return problems.length > before ? undefined : { source, numbers: false };
    else if (problems.length === before)
      problems.push("givens.one: one coloured shape is chosen, and the scene shows numbers");
    return undefined;
  }
  const people = int(g.deal, "givens.deal", problems, 2, 4);
  let numbers: boolean;
  let size: number;
  if (scene) {
    if (g.things !== undefined) problems.push("givens.things: the scene shows what is dealt");
    numbers =
      checkShown(scene, "knows with deal", problems, { least: 3, alike: true }) !== "shapes";
    size = hiddenIn(scene).length;
  } else {
    const things = list(g.things, "givens.things", problems, 3, 12);
    numbers = typeof things[0] === "number";
    things.forEach((t, i) => {
      if (numbers) int(t, `givens.things[${i}]`, problems, 0, largestNumber);
      else text(t, `givens.things[${i}]`, problems, wordMost);
    });
    size = things.length;
  }
  if (problems.length > before) return undefined;
  let cases = 1;
  for (let k = 0; k < people; k++) cases *= size - k;
  if (cases === 0) problems.push(`givens.deal: ${people} people cannot share ${size} things`);
  if (cases > casesMost)
    problems.push(`givens.deal: ${cases} ways to deal; knows tries at most ${casesMost}`);
  return problems.length > before ? undefined : { source, numbers };
}

function checkPair(value: unknown, problems: Problems): void {
  const path = "givens.pair";
  if (!isObj(value)) {
    problems.push(`${path}: must be two numbers, as {"from": 1, "to": 9}`);
    return;
  }
  only(value, ["from", "to", "apart"], path, problems, "a pair");
  const before = problems.length;
  const from = int(value.from, `${path}.from`, problems, 0, largestNumber);
  const to = int(value.to, `${path}.to`, problems, 0, largestNumber);
  if (problems.length > before) return;
  if (to <= from) {
    problems.push(`${path}.to: must be above ${path}.from, ${from}`);
    return;
  }
  const size = to - from + 1;
  if (value.apart !== undefined) int(value.apart, `${path}.apart`, problems, 1, to - from);
  const cases =
    value.apart === undefined ? (size * (size + 1)) / 2 : 2 * (size - Number(value.apart));
  if (problems.length === before && cases > casesMost)
    problems.push(`${path}: ${cases} pairs; knows tries at most ${casesMost}`);
}

/** The words that say what one sees of each sort of hidden things. */
const seen: Record<Source, readonly string[]> = {
  deal: [],
  pair: ["sum", "product"],
  one: ["color", "shape"],
};

function checkSees(g: Obj, source: Source, problems: Problems): number {
  const [least, most] = source === "deal" ? [g.deal as number, g.deal as number] : [1, 4];
  const places = { deal: most, pair: 2, one: 0 }[source];
  const sees = list(g.sees, "givens.sees", problems, least, most);
  sees.forEach((s, i) => {
    const path = `givens.sees[${i}]`;
    if (typeof s === "string" && seen[source].includes(s)) return;
    if (!Array.isArray(s) || source === "one") {
      const words = seen[source].map((w) => `"${w}"`);
      const of = [...(source === "one" ? [] : ["a list of places, as [1]"]), ...words];
      problems.push(`${path}: must be ${of.join(" or ")}`);
      return;
    }
    s.forEach((place, k) => {
      int(place, `${path}[${k}]`, problems, 1, places);
      if (s.indexOf(place) !== k) problems.push(`${path}[${k}]: ${String(place)} stands twice`);
    });
  });
  return sees.length;
}

function checkSays(g: Obj, people: number, problems: Problems): void {
  list(g.says, "givens.says", problems, 1, 6).forEach((s, i) => {
    const path = `givens.says[${i}]`;
    if (!isObj(s)) {
      problems.push(`${path}: must be a sentence, as {"by": 1, "knows": false}`);
      return;
    }
    only(s, ["by", "knows", "of"], path, problems, "a sentence");
    int(s.by, `${path}.by`, problems, 1, people);
    if (typeof s.knows !== "boolean") problems.push(`${path}.knows: must be true or false`);
    if (s.of === undefined) return;
    int(s.of, `${path}.of`, problems, 1, people);
    if (s.of === s.by) problems.push(`${path}.of: must be another person than by`);
  });
}

/** checkBreaths refuses a sentence that one person says twice with nobody in between. */
function checkBreaths(says: readonly KnowsSaid[], problems: Problems): void {
  let breath = 0;
  const written = says.map((s, i) => {
    if (i > 0 && says[i - 1]!.by !== s.by) breath++;
    return [breath, s.knows, s.of ?? 0];
  });
  notTwice(written, "givens.says", problems);
}

function checkAbout(
  g: Obj,
  { source, numbers }: { source: Source; numbers: boolean },
  people: number,
  scene: KnowsScene | undefined,
  problems: Problems,
): void {
  const before = problems.length;
  const about = oneOf(g.about, abouts, "givens.about", problems);
  if (problems.length > before) return;
  const pair = g.pair as KnowsGivens["pair"];
  if (about === "own" && (source === "one" || (source === "pair" && people > 2)))
    problems.push("givens.about: own needs a thing of each person's own");
  if (about !== "larger") return;
  const two = source === "deal" ? g.deal === 2 && numbers : pair?.apart !== undefined;
  if (!two) {
    problems.push("givens.about: larger needs two numbers, a deal of two or a pair with apart");
    return;
  }
  const names = kindsOf(g as unknown as KnowsGivens, scene).map((t) => say(t));
  if (new Set(names).size < names.length)
    problems.push("givens.about: larger needs different numbers, and two of the things are alike");
}

function check(question: unknown, givens: unknown, scene: KnowsScene | undefined): string[] {
  const problems: Problems = [];
  const asked = askOf(question, members, problems);
  if (!asked) return problems;
  if (!isObj(givens)) {
    problems.push(
      'givens: must say what is hidden, who sees what and what is said, as {"deal": 2, "sees": [[1], [2]], "about": "larger", "says": [{"by": 1, "knows": false}]}',
    );
    return problems;
  }
  const own = ["deal", "things", "one", "pair", "sees", "about", "says"];
  only(givens, own, "givens", problems, "the givens of knows");
  const hidden = checkSource(givens, scene, problems);
  if (!hidden) return problems;
  const people = checkSees(givens, hidden.source, problems);
  checkSays(givens, people, problems);
  checkAbout(givens, hidden, people, scene, problems);
  const { of } = asked.q;
  if (hidden.source === "deal") int(of, "question.of", problems, 1, people);
  else {
    const names = hidden.source === "one" ? ["chosen"] : ["first", "second", "sum", "product"];
    oneOf(of, names, "question.of", problems);
  }
  if (problems.length > 0) return problems;
  const g = givens as unknown as KnowsGivens;
  checkBreaths(g.says, problems);
  const kinds = kindsOf(g, scene);
  const values = casesOf(g, kinds).map((c) => say(askedOf(of as KnowsOf, c, g, kinds)));
  if (new Set(values).size === 1)
    problems.push("question.of: is the same in every case, before anybody speaks");
  return problems;
}

// --- the answer --------------------------------------------------------------

/** Mind is what the sentences are about, and who sees what: each as a name that tells two cases apart. */
type Mind = {
  seen(person: number, c: Case): string;
  about(person: number, c: Case): string;
};

function mindOf(g: KnowsGivens, kinds: readonly Value[]): Mind {
  const shape = (c: Case) =>
    (kinds[c[0]!] as { thing: Extract<Thing, { shape: ShapeName }> }).thing;
  const numberOf = (i: number) => (g.pair ? i : (kinds[i] as { number: number }).number);
  return {
    seen(person, c) {
      const sees = g.sees[person - 1]!;
      if (typeof sees !== "string") return sees.map((place) => c[place - 1]).join();
      if (sees === "sum") return String(c[0]! + c[1]!);
      if (sees === "product") return String(c[0]! * c[1]!);
      return shape(c)[sees];
    },
    about(person, c) {
      if (g.about === "own") return String(c[person - 1]);
      if (g.about === "all") return c.join();
      return String(numberOf(c[0]!) > numberOf(c[1]!));
    },
  };
}

/** knower tells for each of the cases that are left whether a person knows in it what it is about. */
function knower(cases: readonly Case[], person: number, mind: Mind): (c: Case) => boolean {
  const abouts = new Map<string, Set<string>>();
  for (const c of cases) {
    const seen = mind.seen(person, c);
    abouts.set(seen, (abouts.get(seen) ?? new Set()).add(mind.about(person, c)));
  }
  return (c) => abouts.get(mind.seen(person, c))!.size === 1;
}

/** saidIn tells in which of the cases that are left a sentence is true. */
function saidIn(cases: readonly Case[], s: KnowsSaid, mind: Mind): (c: Case) => boolean {
  const knows = knower(cases, s.of ?? s.by, mind);
  if (s.of === undefined) return (c) => knows(c) === s.knows;
  const unsure = new Set(cases.filter((c) => knows(c) !== s.knows).map((c) => mind.seen(s.by, c)));
  return (c) => !unsure.has(mind.seen(s.by, c));
}

/** heard are the cases that the sentences leave; those one person says in a row are said at once, or not. */
function heard(all: readonly Case[], says: readonly KnowsSaid[], mind: Mind, atOnce: boolean) {
  let left = all;
  let judged = all;
  says.forEach((s, i) => {
    if (!atOnce || says[i - 1]?.by !== s.by) judged = left;
    const true_ = saidIn(judged, s, mind);
    left = left.filter(true_);
  });
  return left;
}

/** askedOf gives what is asked about in a case. */
function askedOf(of: KnowsOf, c: Case, g: KnowsGivens, kinds: readonly Value[]): Value {
  if (!g.pair) return kinds[c[typeof of === "number" ? of - 1 : 0]!]!;
  const [a, b] = c as readonly [number, number];
  return { number: { first: a, second: b, sum: a + b, product: a * b }[of as "first"] };
}

function solve(scene: KnowsScene | undefined, { ask, of }: KnowsQuestion, g: KnowsGivens): Proof {
  const reads = scene ? shownFacts(scene) : [];
  const kinds = kindsOf(g, scene);
  const all = casesOf(g, kinds);
  const mind = mindOf(g, kinds);
  const leaves = (atOnce: boolean) => {
    const values = new Map<string, Value>();
    for (const c of heard(all, g.says, mind, atOnce)) {
      const v = askedOf(of, c, g, kinds);
      values.set(say(v), v);
    }
    return values;
  };
  const found = leaves(false);
  const atOnce = leaves(true);
  const answer = (v: Map<string, Value>) =>
    ask === "cards-left" ? String(v.size) : [...v.keys()].sort().join();
  if (answer(found) !== answer(atOnce))
    return unsolved(
      "the sentences that one person says in a row leave other cases if they are said at once than if one is heard before the other",
      reads,
    );
  if (found.size === 0) return unsolved("in no case can all of it be said", reads);
  if (ask === "cards-left") return solved({ number: found.size }, reads);
  const values = [...found.values()];
  if (values.length === 1) return solved(values[0]!, reads);
  const numbers = values.flatMap((v) => ("number" in v ? [v.number] : []));
  if (numbers.length > 0)
    return several(
      numbers.sort((a, b) => a - b),
      `${numbers.length} numbers are left`,
      reads,
    );
  return unsolved(
    `${values.length} things are left: ${values.map(say).join(", ")}`,
    reads,
    values.slice(0, 10),
  );
}

/** knowsSolver answers the questions of KnowsQuestion about who can know what. */
export const knowsSolver: Solver<KnowsScene, KnowsQuestion, KnowsGivens> = {
  name: "knows",
  kinds: ["line", "grid"],
  questions: Object.keys(members),
  check,
  facts: (scene) => shownFacts(scene),
  solve,
};
