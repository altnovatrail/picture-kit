import { partsOf, type Region, type VennScene } from "../kinds/venn.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import type { Thing } from "../things.ts";
import { type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, flagOf, sceneless } from "./question.ts";
import {
  checkTest,
  fits,
  passes,
  type Sortable,
  type SortTest,
  sortableOf,
  testWords,
} from "./sorting.ts";

/** A part of a diagram the statement tells: the sets it is inside, and how many stand in it. */
export type ToldPart = { in: number[]; count: number };

/**
 * The givens of a diagram. For count-in, all optional: sets, the total of
 * each set in order, or null where the statement tells none; all, how many
 * stand in the box in all; parts, the counts of parts the statement tells and
 * the picture does not show. For misplaced, tests, the test of each set in
 * order.
 */
export type VennGivens = {
  sets?: (number | null)[];
  all?: number;
  parts?: ToldPart[];
  tests?: SortTest[];
};

/**
 * The questions of a Venn diagram, its sets named by their places in sets
 * from 1:
 *
 * - `count-in`: how many stand in the part named by in, the sets it is
 *   inside, and out, the sets it is outside; sets in neither may go either
 *   way, so in [1] is the whole of circle 1 and in [] with out [1, 2] the
 *   outside. With either, it is the part inside at least one set of in; with
 *   exactly, a number from 1 to as many as in names, the part inside just so
 *   many of the sets of in, whichever they are — in [1, 2] with exactly 1 is
 *   one of the two and not both —, and either is left out. A
 *   part's count is its region's count, or how many things or texts it
 *   holds; a region that asks, a part with no region and a part the givens
 *   do not tell are unknown, each a whole number from 0 to 10 000 that agrees
 *   with every total the givens tell — a set's total is the sum of the parts
 *   inside it, all the sum of every part —, and with no box the outside is
 *   none. It answers a number: the count when every way gives the same, or
 *   with bound "least" or "most" the least or the most of the counts; ways
 *   that differ with no bound are its candidates, so "it cannot be told"
 *   matches.
 * - `misplaced`: the one shape or number that stands in a part its signs do
 *   not put it in — a thing belongs inside exactly the sets whose tests it
 *   passes, each set's label the words of its test —, a thing, or a text of
 *   the number.
 */
export type VennQuestion =
  | {
      ask: "count-in";
      in: number[];
      out?: number[];
      either?: boolean;
      exactly?: number;
      bound?: "least" | "most";
    }
  | { ask: "misplaced" };

const members = {
  "count-in": ["in", "out", "either", "exactly", "bound"],
  misplaced: [],
} as const;
type Ask = keyof typeof members;

const takes: Record<Ask, readonly string[]> = {
  "count-in": ["sets", "all", "parts"],
  misplaced: ["tests"],
};

/** The largest count of an unknown part. */
const partMost = largestNumber;
/** The most ways the search of count-in tries before it gives up. */
const waysMost = 1_000_000;
const bounds = ["least", "most"] as const;

const maskOf = (sets: readonly number[]) => sets.reduce((m, s) => m | (1 << (s - 1)), 0);

/** A part of the diagram: its sets as a mask, and its count where the scene or givens tell it. */
type Part = { mask: number; count?: number; region?: number };

/** countOf is how many a region shows: its count, or its things or texts; undefined when it asks. */
function countOf(r: Region): number | undefined {
  if (r.ask) return undefined;
  return r.count ?? r.things?.length ?? r.texts?.length ?? 0;
}

/** setList reads a list of sets by their places, from 1. */
function setList(value: unknown, path: string, n: number, problems: Problems): number[] {
  const out: number[] = [];
  list(value, path, problems, 0, n).forEach((s, i) => {
    const before = problems.length;
    int(s, `${path}[${i}]`, problems, 1, n);
    if (problems.length > before) return;
    if (out.includes(s as number)) problems.push(`${path}[${i}]: names set ${s} twice`);
    out.push(s as number);
  });
  return out;
}

type Count = { parts: Part[]; totals: { mask: number; total: number }[]; asked: number[] };

/** readCount reads count-in: the parts and what is known of them, the totals, the parts asked. */
function readCount(q: Obj, g: Obj, scene: VennScene, problems: Problems): Count | undefined {
  const n = scene.sets.length;
  const before = problems.length;
  const inside = setList(q.in, "question.in", n, problems);
  const outside = q.out === undefined ? [] : setList(q.out, "question.out", n, problems);
  flagOf(q.either, "question.either", problems);
  if (q.bound !== undefined) oneOf(q.bound, bounds, "question.bound", problems);
  for (const s of inside)
    if (outside.includes(s)) problems.push(`question.out: set ${s} is in question.in too`);
  if (q.either === true && inside.length === 0)
    problems.push("question.either: names at least one set of question.in");
  if (q.exactly !== undefined) {
    if (q.either !== undefined)
      problems.push("question.exactly: goes without either; leave one of them out");
    if (inside.length === 0)
      problems.push("question.exactly: counts the sets of question.in; name at least one");
    else int(q.exactly, "question.exactly", problems, 1, inside.length);
  }
  const parts: Part[] = partsOf(scene).map((p) => ({ mask: maskOf(p) }));
  const at = (mask: number) => parts.findIndex((p) => p.mask === mask);
  (scene.regions ?? []).forEach((r, i) => {
    const part = parts[at(maskOf(r.in))]!;
    part.region = i;
    const count = countOf(r);
    if (count !== undefined) part.count = count;
  });
  const outer = parts[at(0)]!;
  if (scene.box === undefined) outer.count = 0;
  if (g.parts !== undefined)
    list(g.parts, "givens.parts", problems, 1, parts.length).forEach((p, i) => {
      const path = `givens.parts[${i}]`;
      if (!isObj(p)) {
        problems.push(`${path}: must be a part, as {"in": [1], "count": 4}`);
        return;
      }
      only(p, ["in", "count"], path, problems, "a part");
      const b = problems.length;
      const sets = setList(p.in, `${path}.in`, n, problems);
      const count = int(p.count, `${path}.count`, problems, 0, partMost);
      if (problems.length > b) return;
      const k = at(maskOf(sets));
      if (k < 0) problems.push(`${path}.in: the picture has no such part`);
      else if (parts[k]!.region !== undefined)
        problems.push(`${path}: the scene draws this part as regions[${parts[k]!.region}]`);
      else if (k === at(0) && scene.box === undefined)
        problems.push(`${path}: with no box, nothing stands outside the circles`);
      else if (parts[k]!.count !== undefined) problems.push(`${path}: tells a part told already`);
      else parts[k]!.count = count;
    });
  const totals: Count["totals"] = [];
  if (g.sets !== undefined) {
    const told = list(g.sets, "givens.sets", problems, n, n);
    told.forEach((t, i) => {
      if (t === null) return;
      totals.push({ mask: 1 << i, total: int(t, `givens.sets[${i}]`, problems, 0, largestNumber) });
    });
  }
  if (g.all !== undefined) {
    if (scene.box === undefined)
      problems.push("givens.all: how many in all are in the box; give box");
    totals.push({ mask: -1, total: int(g.all, "givens.all", problems, 0, largestNumber) });
  }
  if ((scene.regions ?? []).length === 0 && totals.length === 0 && g.parts === undefined)
    problems.push("regions: the diagram shows no part and the givens tell none");
  if (problems.length > before) return undefined;
  const inMask = maskOf(inside);
  const outMask = maskOf(outside);
  const asked = parts.flatMap((p, k) => {
    if ((p.mask & outMask) !== 0) return [];
    const keeps =
      q.exactly !== undefined
        ? inside.filter((s) => (p.mask & maskOf([s])) !== 0).length === q.exactly
        : q.either === true
          ? (p.mask & inMask) !== 0
          : (p.mask & inMask) === inMask;
    return keeps ? [k] : [];
  });
  return { parts, totals, asked };
}

/**
 * counts finds every count of the asked parts that a way of filling the unknown parts gives,
 * each unknown a whole number up to 10 000 that keeps every total; undefined when the search passes
 * its bound. An unknown part no total holds is free: it gives the asked count any value it adds.
 */
function counts(c: Count): Set<number> | undefined {
  const inTotal = (mask: number, t: { mask: number }) => t.mask === -1 || (mask & t.mask) !== 0;
  const unknown = c.parts.flatMap((p, k) => (p.count === undefined ? [k] : []));
  const bound = unknown.filter((k) => c.totals.some((t) => inTotal(c.parts[k]!.mask, t)));
  const free = unknown.filter((k) => !bound.includes(k) && c.asked.includes(k));
  const left = c.totals.map(
    (t) =>
      t.total -
      c.parts.reduce((s, p) => s + (p.count !== undefined && inTotal(p.mask, t) ? p.count : 0), 0),
  );
  const known = c.asked.reduce((s, k) => s + (c.parts[k]!.count ?? 0), 0);
  const found = new Set<number>();
  const value = new Map<number, number>();
  let steps = 0;
  const walk = (i: number): boolean => {
    if (++steps > waysMost) return false;
    if (i === bound.length) {
      if (left.some((l) => l !== 0)) return true;
      let sum = known;
      for (const k of bound) if (c.asked.includes(k)) sum += value.get(k)!;
      found.add(sum);
      if (free.length > 0) found.add(sum + free.length * partMost);
      return true;
    }
    const k = bound[i]!;
    const mask = c.parts[k]!.mask;
    const holds = c.totals.flatMap((t, j) => (inTotal(mask, t) ? [j] : []));
    let most = partMost;
    for (const j of holds) most = Math.min(most, left[j]!);
    // The last unknown a total holds is the rest of that total.
    const last = holds.find(
      (j) => !bound.slice(i + 1).some((o) => inTotal(c.parts[o]!.mask, c.totals[j]!)),
    );
    const least = last === undefined ? 0 : left[last]!;
    if (last !== undefined) most = Math.min(most, least);
    for (let x = least; x <= most; x++) {
      value.set(k, x);
      for (const j of holds) left[j]! -= x;
      const on = walk(i + 1);
      for (const j of holds) left[j]! += x;
      if (!on) return false;
    }
    return true;
  };
  return walk(0) ? found : undefined;
}

/** readMisplaced reads misplaced: a test for each set whose words are its label, and the items. */
function readMisplaced(g: Obj, scene: VennScene, problems: Problems): SortTest[] | undefined {
  const before = problems.length;
  const tests = list(g.tests, "givens.tests", problems, scene.sets.length, scene.sets.length);
  tests.forEach((t, i) => {
    const path = `givens.tests[${i}]`;
    if (!checkTest(t, path, problems)) return;
    const words = testWords(t as SortTest);
    if (scene.sets[i] && scene.sets[i]!.label !== words)
      problems.push(`sets[${i}].label: must be the words of its test, "${words}"`);
  });
  if (problems.length > before) return undefined;
  (scene.regions ?? []).forEach((r, i) => {
    if (r.count !== undefined || r.ask)
      problems.push(`regions[${i}]: misplaced reads the things or numbers a part holds`);
    const items: (Thing | string)[] = [...(r.things ?? []), ...((r.texts ?? []) as string[])];
    items.forEach((item, j) => {
      const at = `regions[${i}].${r.things ? "things" : "texts"}[${j}]`;
      const v = sortableOf(item);
      if (v === undefined || !tests.every((t) => fits(t as SortTest, v)))
        problems.push(`${at}: a test of the sets cannot read it`);
    });
  });
  if ((scene.regions ?? []).length === 0)
    problems.push("regions: the diagram holds nothing to sort");
  return problems.length > before ? undefined : (tests as SortTest[]);
}

function check(question: unknown, givens: unknown, scene: VennScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return problems;
  }
  const g: Obj = givens ?? {};
  only(g, takes[ask], "givens", problems, `the givens of ${ask}`);
  if (!scene) {
    sceneless(ask, "a scene of venn", problems);
    return problems;
  }
  if (problems.length > 0) return problems;
  if (ask === "misplaced") {
    readMisplaced(g, scene, problems);
    return problems;
  }
  const c = readCount(q, g, scene, problems);
  if (!c) return problems;
  const found = counts(c);
  if (!found) problems.push(`givens: the parts unknown leave more than ${waysMost} ways to try`);
  else if (found.size === 0)
    problems.push("givens: no way of filling the unknown parts agrees with them");
  return problems;
}

function solve(scene: VennScene | undefined, question: VennQuestion, givens?: VennGivens): Proof {
  if (!scene) return unsolved("the solver reads a scene, and there is none", []);
  const reads = facts(scene);
  const g = (givens ?? {}) as Obj;
  if (question.ask === "misplaced") {
    const tests = readMisplaced(g, scene, [])!;
    const wrong: Value[] = [];
    (scene.regions ?? []).forEach((r) => {
      const mask = maskOf(r.in);
      const items: (Thing | string)[] = [...(r.things ?? []), ...((r.texts ?? []) as string[])];
      for (const item of items) {
        const v = sortableOf(item) as Sortable;
        const want = tests.reduce((m, t, i) => (passes(t, v) ? m | (1 << i) : m), 0);
        if (want !== mask) wrong.push(typeof item === "string" ? { text: item } : { thing: item });
      }
    });
    if (wrong.length === 1) return solved(wrong[0]!, reads);
    return unsolved(
      wrong.length === 0
        ? "every thing stands where its signs put it"
        : `${wrong.length} things stand in a wrong part`,
      reads,
      wrong,
    );
  }
  const c = readCount(question as unknown as Obj, g, scene, [])!;
  const found = [...counts(c)!].sort((a, b) => a - b);
  if (question.bound === "least") return solved({ number: found[0]! }, reads);
  if (question.bound === "most") return solved({ number: found[found.length - 1]! }, reads);
  if (found.length === 1) return solved({ number: found[0]! }, reads);
  return unsolved(
    `the parts unknown can be filled in more than one way, giving ${found[0]} or ${found[found.length - 1]}`,
    reads,
    [{ number: found[0]! }, { number: found[found.length - 1]! }],
  );
}

/** The facts of a diagram are its sets, each part it draws, and the box. */
function facts(scene: VennScene): string[] {
  return [
    ...scene.sets.map((_, i) => `sets[${i}]`),
    ...(scene.regions ?? []).map((_, i) => `regions[${i}]`),
    ...(scene.box !== undefined ? ["box"] : []),
  ];
}

/** vennSolver counts and sorts the parts of a Venn diagram: the questions of VennQuestion. */
export const vennSolver: Solver<VennScene, VennQuestion, VennGivens> = {
  name: "venn",
  kinds: ["venn"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
