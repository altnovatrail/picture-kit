import { partsOf, type Region, type VennScene } from "../kinds/venn.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import type { Thing } from "../things.ts";
import { listOf } from "../words.ts";
import { type Extremes, extremes } from "./extremes.ts";
import { type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, flagOf, sceneless } from "./question.ts";
import {
  checkSaidTest,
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
 * A total the statement tells over some parts of a diagram, named as count-in
 * names them — by in and out, and by either, exactly or at-least —, and how
 * many stand in them together, 0 to 10 000: in [1, 2] is all who are in both
 * circles, the middle of three circles too, in [1, 2, 3] with exactly 2 those
 * in just two of them, with at-least 2 those in two or in all three, in []
 * with out [1] those outside circle 1.
 */
export type ToldTotal = {
  in: number[];
  out?: number[];
  either?: boolean;
  exactly?: number;
  "at-least"?: number;
  count: number;
};

/**
 * The givens of a diagram. For count-in, all optional: sets, the total of
 * each set in order, or null where the statement tells none; all, how many
 * stand in the box in all; parts, the counts of parts the statement tells and
 * the picture does not show; totals, 1 to 6 totals over several parts. A total
 * is refused that names no part of the picture — with no box nothing stands
 * outside the circles —, that names the very parts of another one, a total of
 * sets or all too, or whose parts are all told already. For misplaced, tests,
 * the test of each set in order, `leaves` with `left` 0 alone.
 */
export type VennGivens = {
  sets?: (number | null)[];
  all?: number;
  parts?: ToldPart[];
  totals?: ToldTotal[];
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
 *   one of the two and not both —; with at-least, a number of the same range,
 *   the part inside so many of them or more — in [1, 2, 3] with at-least 2 is
 *   whoever is inside two circles or all three. At most one of either,
 *   exactly and at-least is given, and none with an empty in. A
 *   part's count is its region's count, or how many things or texts it
 *   holds; a region that asks, a part with no region and a part the givens
 *   do not tell are unknown, each a whole number from 0 to 10 000 that agrees
 *   with every total the givens tell — a set's total is the sum of the parts
 *   inside it, all the sum of every part, one of totals that of the parts it
 *   names —, and with no box the outside is none; totals that no whole numbers
 *   agree with are refused. It answers a number, found by solving for the
 *   parts whatever their size: the count when every way gives the same, or
 *   with bound "least" or "most" the least or the most of the counts; ways
 *   that differ with no bound are its candidates, so "it cannot be told"
 *   matches. bound "most" is refused where a part asked is unknown and no
 *   total holds it, for nothing tells the most that stand there.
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
      "at-least"?: number;
      bound?: "least" | "most";
    }
  | { ask: "misplaced" };

const members = {
  "count-in": ["in", "out", "either", "exactly", "at-least", "bound"],
  misplaced: [],
} as const;
type Ask = keyof typeof members;

const takes: Record<Ask, readonly string[]> = {
  "count-in": ["sets", "all", "parts", "totals"],
  misplaced: ["tests"],
};

/** The largest count of an unknown part. */
const partMost = largestNumber;
const totalsMost = 6;
const bounds = ["least", "most"] as const;

const maskOf = (sets: readonly number[]) => sets.reduce((m, s) => m | (1 << (s - 1)), 0);

/** placeOf names a part, its sets as a mask, by where it stands: "inside sets 1 and 2 alone". */
function placeOf(mask: number): string {
  const sets = [1, 2, 3].filter((s) => (mask & maskOf([s])) !== 0).map(String);
  if (sets.length === 0) return "outside every circle";
  return `inside set${sets.length === 1 ? "" : "s"} ${listOf(sets)} alone`;
}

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

/** A total told, the parts it adds by their places among the parts. */
type Total = { of: number[]; total: number };
type Count = { parts: Part[]; totals: Total[]; asked: number[] };

/**
 * readNamed reads the members that name parts, in and out, and either, exactly or at-least, and tells
 * whether a part, its sets as a mask, is one of them.
 */
function readNamed(q: Obj, path: string, n: number, problems: Problems): (mask: number) => boolean {
  const inside = setList(q.in, `${path}.in`, n, problems);
  const outside = q.out === undefined ? [] : setList(q.out, `${path}.out`, n, problems);
  flagOf(q.either, `${path}.either`, problems);
  for (const s of inside)
    if (outside.includes(s)) problems.push(`${path}.out: set ${s} is in ${path}.in too`);
  if (q.either === true && inside.length === 0)
    problems.push(`${path}.either: names at least one set of ${path}.in`);
  if (q.exactly !== undefined) {
    if (q.either !== undefined)
      problems.push(`${path}.exactly: goes without either; leave one of them out`);
    if (inside.length === 0)
      problems.push(`${path}.exactly: counts the sets of ${path}.in; name at least one`);
    else int(q.exactly, `${path}.exactly`, problems, 1, inside.length);
  }
  const least = q["at-least"];
  if (least !== undefined) {
    if (q.either !== undefined || q.exactly !== undefined)
      problems.push(`${path}.at-least: goes without either and exactly; give one of the three`);
    if (inside.length === 0)
      problems.push(`${path}.at-least: counts the sets of ${path}.in; name at least one`);
    else int(least, `${path}.at-least`, problems, 1, inside.length);
  }
  const inMask = maskOf(inside);
  const outMask = maskOf(outside);
  return (mask) => {
    if ((mask & outMask) !== 0) return false;
    const many = inside.filter((s) => (mask & maskOf([s])) !== 0).length;
    if (q.exactly !== undefined) return many === q.exactly;
    if (least !== undefined) return many >= (least as number);
    return q.either === true ? (mask & inMask) !== 0 : (mask & inMask) === inMask;
  };
}

/** readCount reads count-in: the parts and what is known of them, the totals, the parts asked. */
function readCount(q: Obj, g: Obj, scene: VennScene, problems: Problems): Count | undefined {
  const n = scene.sets.length;
  const before = problems.length;
  const isAsked = readNamed(q, "question", n, problems);
  if (q.bound !== undefined) oneOf(q.bound, bounds, "question.bound", problems);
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
  const totals: (Total & { path: string })[] = [];
  const named = (is: (mask: number) => boolean) => parts.flatMap((p, k) => (is(p.mask) ? [k] : []));
  if (g.sets !== undefined) {
    const told = list(g.sets, "givens.sets", problems, n, n);
    told.forEach((t, i) => {
      if (t === null) return;
      const path = `givens.sets[${i}]`;
      totals.push({
        path,
        of: named((mask) => (mask & (1 << i)) !== 0),
        total: int(t, path, problems, 0, largestNumber),
      });
    });
  }
  if (g.all !== undefined) {
    if (scene.box === undefined)
      problems.push("givens.all: how many in all are in the box; give box");
    totals.push({
      path: "givens.all",
      of: named(() => true),
      total: int(g.all, "givens.all", problems, 0, largestNumber),
    });
  }
  if (g.totals !== undefined)
    list(g.totals, "givens.totals", problems, 1, totalsMost).forEach((t, i) => {
      const path = `givens.totals[${i}]`;
      if (!isObj(t)) {
        problems.push(`${path}: must be a total, as {"in": [1, 2], "count": 12}`);
        return;
      }
      only(t, ["in", "out", "either", "exactly", "at-least", "count"], path, problems, "a total");
      const b = problems.length;
      const is = readNamed(t, path, n, problems);
      const total = int(t.count, `${path}.count`, problems, 0, largestNumber);
      if (problems.length > b) return;
      // With no box the outside is no part: a total with it and one without are the same.
      const of = named((mask) => is(mask) && (mask !== 0 || scene.box !== undefined));
      const same = totals.find((o) => o.of.join() === of.join());
      if (of.length === 0) problems.push(`${path}: names no part of the picture`);
      else if (same) problems.push(`${path}: adds the very parts of ${same.path}`);
      else if (of.every((k) => parts[k]!.count !== undefined))
        problems.push(`${path}: adds parts told already, one by one`);
      totals.push({ path, of, total });
    });
  const told = totals.length > 0 || g.parts !== undefined || g.totals !== undefined;
  if ((scene.regions ?? []).length === 0 && !told)
    problems.push("regions: the diagram shows no part and the givens tell none");
  if (problems.length > before) return undefined;
  return { parts, totals, asked: named(isAsked) };
}

/**
 * extremesOf finds the least and the most of the counts of the asked parts, over every way of
 * filling the unknown parts, each with a whole number up to 10 000, that keeps every total.
 */
function extremesOf({ parts, totals, asked }: Count): Extremes | undefined {
  const unknown = parts.flatMap((p, k) => (p.count === undefined ? [k] : []));
  const known = (of: readonly number[]) => of.reduce((sum, k) => sum + (parts[k]!.count ?? 0), 0);
  const placesIn = (of: readonly number[]) =>
    unknown.flatMap((k, i) => (of.includes(k) ? [i] : []));
  const found = extremes(
    unknown.length,
    totals.map(({ of, total }) => ({ of: placesIn(of), total: total - known(of) })),
    placesIn(asked),
    partMost,
  );
  if (found === undefined || found === "none") return found;
  return { least: found.least + known(asked), most: found.most + known(asked) };
}

/** readMisplaced reads misplaced: a test for each set whose words are its label, and the items. */
function readMisplaced(g: Obj, scene: VennScene, problems: Problems): SortTest[] | undefined {
  const before = problems.length;
  const tests = list(g.tests, "givens.tests", problems, scene.sets.length, scene.sets.length);
  tests.forEach((t, i) => {
    const path = `givens.tests[${i}]`;
    if (!checkSaidTest(t, path, problems)) return;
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
  // The most an unknown part may hold is a limit of the search, never an answer.
  const loose = c.asked.find(
    (k) => c.parts[k]!.count === undefined && !c.totals.some((t) => t.of.includes(k)),
  );
  if (q.bound === "most" && loose !== undefined)
    problems.push(
      `question.bound: no total holds the part ${placeOf(c.parts[loose]!.mask)}, so nothing tells the most that stand there`,
    );
  const found = extremesOf(c);
  if (found === undefined) problems.push("givens: the parts unknown leave too many ways to try");
  else if (found === "none")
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
  const { least, most } = extremesOf(c) as { least: number; most: number };
  if (question.bound === "least") return solved({ number: least }, reads);
  if (question.bound === "most") return solved({ number: most }, reads);
  if (least === most) return solved({ number: least }, reads);
  return unsolved(
    `the parts unknown can be filled in more than one way, giving ${least} or ${most}`,
    reads,
    [{ number: least }, { number: most }],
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
