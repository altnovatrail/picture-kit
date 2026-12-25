// kinds-by-fact, a question about a scene of groups: how many there are of one of a few kinds, from
// the parts of all and the facts that tie their numbers.

import { equation, fixedBy, type Rat, rat, reduce, type Solved } from "../kinds/exact.ts";
import type { GroupsScene } from "../kinds/groups.ts";
import { int, isObj, largestNumber, list, type Obj, only, type Problems } from "../read.ts";
import { checkThing, sameThing, type Thing, wordOf } from "../things.ts";
import type { HolderRef, Parts } from "./groups.ts";
import { type Proof, several, solved, unsolved } from "./proof.ts";
import { namedGroups, refOf } from "./question.ts";

/** A kind of kinds-by-fact: a thing of givens.parts, or a holder where the kinds are the holders. */
export type KindRef = Thing | HolderRef;

/**
 * A fact that ties the numbers of kinds: there are more of `of` than of `than`, by 0 to 1000, 0 for
 * as many; or 2 to 9 times as many; or there are count of `of`, 1 to 10 000.
 */
export type KindFact =
  | { of: KindRef; than: KindRef; more: number }
  | { of: KindRef; than: KindRef; times: number }
  | { of: KindRef; count: number };

const mostKinds = 4;
const mostHolders = 3;
const mostFacts = 3;
/** The least parts a thing has, below 0 what it takes away, and the most more of a fact. */
const leastParts = -1000;
const mostMore = 1000;
/** The most numbers tried before the search stops. */
const tries = 5_000_000;

/** What stands in sight, each different thing with its count. */
type Seen = readonly { thing: Thing; count: number }[];

/** A kind: how many parts each of it has, and how many there are when they stand in sight. */
type Kind = { parts: number; seen: number | undefined; word: string };

const byHolders = (scene: GroupsScene) => scene.groups.every((g) => g.holder !== "fence");

function kindsOf(scene: GroupsScene, parts: Parts | undefined, seen: Seen): Kind[] {
  if (byHolders(scene))
    return scene.groups.map((g) => ({
      parts: g.items.reduce((sum, item) => sum + item.count, 0),
      seen: undefined,
      word: `groups like ${g.label}`,
    }));
  return parts!.map((p) => ({
    parts: p.count,
    seen: seen.find((s) => sameThing(s.thing, p.thing))?.count,
    word: wordOf(p.thing, 2),
  }));
}

/** kindAt is the index of a kind that check has passed. */
function kindAt(scene: GroupsScene, parts: Parts | undefined, ref: KindRef): number {
  if (!byHolders(scene)) return parts!.findIndex((p) => sameThing(p.thing, ref as Thing));
  return typeof ref === "number" ? ref : scene.groups.findIndex((g) => g.label === ref);
}

/** readKind reads a kind the question or a fact names, and gives its index among the kinds. */
function readKind(
  scene: GroupsScene,
  parts: Parts | undefined,
  ref: unknown,
  path: string,
  problems: Problems,
): number | undefined {
  if (byHolders(scene))
    return refOf(
      ref,
      scene.groups.map((g) => g.label),
      "groups",
      path,
      problems,
    );
  const before = problems.length;
  checkThing(ref, path, problems);
  if (problems.length > before) return undefined;
  const at = kindAt(scene, parts, ref as Thing);
  if (at >= 0) return at;
  problems.push(`${path}: givens.parts names no ${wordOf(ref as Thing, 2)}`);
  return undefined;
}

/** checkFact reads the numbers of a fact, which need no scene. */
function checkFact(f: unknown, path: string, problems: Problems): void {
  const told = isObj(f) ? ["more", "times", "count"].filter((m) => f[m] !== undefined) : [];
  if (!isObj(f) || told.length !== 1) {
    problems.push(
      `${path}: must be a fact, as {"of": "A", "than": "B", "more": 6}, {"of": "A", "than": "B", "times": 2} or {"of": "A", "count": 6}`,
    );
    return;
  }
  only(
    f,
    told[0] === "count" ? ["of", "count"] : ["of", "than", told[0]!],
    path,
    problems,
    "a fact",
  );
  if (f.more !== undefined) int(f.more, `${path}.more`, problems, 0, mostMore);
  if (f.times !== undefined) int(f.times, `${path}.times`, problems, 2, 9);
  if (f.count !== undefined) int(f.count, `${path}.count`, problems, 1, largestNumber);
}

/** checkParts reads the parts of the kinds of a scene with a fence, those in sight among them. */
function checkParts(value: unknown, seen: Seen, problems: Problems): void {
  const before = problems.length;
  const parts = list(value, "givens.parts", problems, 2, mostKinds);
  parts.forEach((p, k) => {
    const path = `givens.parts[${k}]`;
    if (!isObj(p)) {
      problems.push(
        `${path}: must be a thing and its parts, as {"thing": "animal.duck", "count": 2}`,
      );
      return;
    }
    only(p, ["thing", "count"], path, problems, "the parts of a thing");
    checkThing(p.thing, `${path}.thing`, problems);
    int(p.count, `${path}.count`, problems, leastParts, largestNumber);
  });
  if (problems.length > before) return;
  const typed = parts as Parts;
  typed.forEach((p, k) => {
    if (typed.findIndex((o) => sameThing(o.thing, p.thing)) < k)
      problems.push(
        `givens.parts[${k}].thing: the parts of ${wordOf(p.thing, 2)} are given already`,
      );
  });
  for (const s of seen)
    if (!typed.some((p) => sameThing(p.thing, s.thing)))
      problems.push(`givens.parts: does not say how many parts ${wordOf(s.thing, 2)} have`);
}

/** checkScene checks that a scene shows the kinds: one fence, or two or three holders with labels. */
function checkScene(scene: GroupsScene, givens: Obj, seen: Seen, problems: Problems): void {
  const fences = scene.groups.filter((g) => g.holder === "fence").length;
  if (fences > 1)
    problems.push(
      `question.ask: kinds-by-fact counts the things behind one fence, and the scene has ${fences}`,
    );
  if (fences > 0) {
    checkParts(givens.parts, seen, problems);
    return;
  }
  if (givens.parts !== undefined)
    problems.push(
      "givens.parts: with no fence the kinds are the holders, each worth the things it shows",
    );
  if (scene.groups.length > mostHolders)
    problems.push(`question.ask: kinds-by-fact reads two or three holders, one of each kind`);
  namedGroups(
    scene.groups.map((g) => g.label),
    "kinds-by-fact",
    problems,
  );
}

/** checkFacts lists what is wrong with a question kinds-by-fact, its givens and its scene. */
export function checkFacts(
  q: Obj,
  givens: unknown,
  scene: GroupsScene | undefined,
  seen: Seen,
  problems: Problems,
): void {
  int(q["parts-in-all"], "question.parts-in-all", problems, 1, largestNumber);
  if (q.heads !== undefined) int(q.heads, "question.heads", problems, 2, largestNumber);
  if (!isObj(givens)) {
    problems.push(
      'givens: must be an object with facts, as {"facts": [{"of": "A", "than": "B", "more": 6}]}',
    );
    return;
  }
  only(givens, ["parts", "facts"], "givens", problems, "the givens of kinds-by-fact");
  const facts = list(givens.facts, "givens.facts", problems, 1, mostFacts);
  facts.forEach((f, k) => {
    checkFact(f, `givens.facts[${k}]`, problems);
  });
  if (!scene) return;
  checkScene(scene, givens, seen, problems);
  if (problems.length > 0) return;
  const parts = givens.parts as Parts | undefined;
  const of = readKind(scene, parts, q.of, "question.of", problems);
  (facts as KindFact[]).forEach((f, k) => {
    const path = `givens.facts[${k}]`;
    const one = readKind(scene, parts, f.of, `${path}.of`, problems);
    if ("count" in f) {
      if (one !== undefined && one === of)
        problems.push(`${path}: tells the number that the question asks`);
      return;
    }
    const other = readKind(scene, parts, f.than, `${path}.than`, problems);
    if (one !== undefined && one === other)
      problems.push(`${path}.than: is the same kind as ${path}.of`);
  });
  const kinds = kindsOf(scene, parts, seen);
  if (of !== undefined && kinds[of]!.seen !== undefined)
    problems.push(
      `question.of: ${kinds[of]!.word} stand in sight, and kinds-by-fact counts those behind the fence`,
    );
  if (kinds.every((k) => k.parts <= 0))
    problems.push("givens.parts: no thing has parts above 0, so they make no total");
  else if (q.heads === undefined)
    kinds.forEach((k, i) => {
      if (k.parts <= 0 && k.seen === undefined)
        problems.push(
          `givens.parts[${i}].count: ${k.word} add nothing to the parts, so without question.heads there could be any number of them`,
        );
    });
}

/** Row is a kind's number told by those of the free kinds: by × it is value less the terms' sum. */
type Row = { by: number; value: number; terms: [number, number][] };

/** rowsOf writes reduced equations in whole numbers, their terms by the index of a free kind. */
function rowsOf({ rows, pivots }: Solved, free: readonly string[]): Row[] {
  return rows.map((row, i) => {
    const terms = [...row.terms].filter(([name]) => name !== pivots[i]);
    // The least number that every denominator of the row divides.
    const by = [row.value, ...terms.map(([, c]) => c)].reduce(
      (all, c) => all * rat(all, c.d).d,
      1n,
    );
    const whole = (c: Rat) => Number((c.n * by) / c.d);
    return {
      by: Number(by),
      value: whole(row.value),
      terms: terms.map(([name, c]) => [free.indexOf(name), whole(c)]),
    };
  });
}

/** holds tells whether numbers of the free kinds give every other kind a whole number from 1. */
const holds = (rows: readonly Row[], numbers: readonly number[]) =>
  rows.every((row) => {
    let sum = row.value;
    for (const [k, c] of row.terms) sum -= c * numbers[k]!;
    return sum >= row.by && sum % row.by === 0;
  });

/**
 * solveFacts answers kinds-by-fact. The totals, the facts and the numbers in sight are equations;
 * reduced, they tell every kind's number by those of the few they leave free, and every number of
 * those is tried. The kind asked is the last to be reduced, so it is either fixed or free itself.
 */
export function solveFacts(
  scene: GroupsScene,
  q: { of: KindRef; "parts-in-all": number; heads?: number },
  givens: { parts?: Parts; facts?: KindFact[] },
  seen: Seen,
  reads: string[],
): Proof {
  const kinds = kindsOf(scene, givens.parts, seen);
  const at = (ref: KindRef) => kindAt(scene, givens.parts, ref);
  const name = (ref: KindRef) => String(at(ref));
  const each = (by: (k: Kind) => number) =>
    kinds.map((k, i): [string, Rat] => [`${i}`, rat(by(k))]);
  const of = name(q.of);
  const equations = [
    equation(
      each((k) => k.parts),
      rat(q["parts-in-all"]),
    ),
    ...(q.heads === undefined
      ? []
      : [
          equation(
            each(() => 1),
            rat(q.heads),
          ),
        ]),
    ...kinds.flatMap((k, i) =>
      k.seen === undefined ? [] : [equation([[`${i}`, rat(1)]], rat(k.seen))],
    ),
    ...givens.facts!.map((f) => {
      if ("count" in f) return equation([[name(f.of), rat(1)]], rat(f.count));
      const times = "times" in f ? f.times : 1;
      const terms: [string, Rat][] = [
        [name(f.of), rat(1)],
        [name(f.than), rat(-times)],
      ];
      return equation(terms, rat("more" in f ? f.more : 0));
    }),
  ];
  const others = kinds.map((_, i) => `${i}`).filter((k) => k !== of);
  const settled = reduce(equations, [...others, of]);
  const none = "no whole numbers of the kinds, at least 1 of each, keep the totals and every fact";
  if (settled.clash) return unsolved(none, reads);
  const free = [of, ...others].filter((k) => !settled.pivots.includes(k));
  const rows = rowsOf(settled, free);
  // The most there can be of a free kind, at least 1 of every other that is not in sight.
  const less = (by: (k: Kind) => number) =>
    kinds.reduce((sum, k) => sum + by(k) * (k.seen ?? 1), 0);
  const tops = free.map((k) => {
    const { parts } = kinds[Number(k)]!;
    if (q.heads !== undefined) return q.heads - less(() => 1) + 1;
    return Math.floor((q["parts-in-all"] - less((o) => o.parts)) / parts) + 1;
  });
  let tried = 0;
  const numbers: number[] = [];
  /** some tells whether numbers of the free kinds from the i-th on keep everything, or stops. */
  const some = (i: number): boolean => {
    if (i === free.length) {
      tried++;
      return holds(rows, numbers);
    }
    for (let n = 1; n <= tops[i]! && tried <= tries; n++) {
      numbers[i] = n;
      if (some(i + 1)) return true;
    }
    return false;
  };
  const found: number[] = [];
  const fixed = fixedBy(settled, [[of, rat(1)]]);
  if (fixed) {
    if (some(0)) found.push(Number(fixed.n));
  } else
    for (let n = 1; n <= tops[0]! && tried <= tries; n++) {
      numbers[0] = n;
      if (some(1)) found.push(n);
    }
  if (tried > tries) return unsolved(`the search stopped after ${tries} tries`, reads);
  if (found.length === 0) return unsolved(none, reads);
  if (found.length === 1) return solved({ number: found[0]! }, reads);
  return several(
    found,
    `the totals and the facts leave the number of ${kinds[at(q.of)]!.word} open`,
    reads,
  );
}
