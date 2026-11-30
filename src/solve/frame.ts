import {
  edgeName,
  type FrameMark,
  type FrameScene,
  markOf,
  missingOf,
  placeOf,
  type Shape,
  shapeOf,
} from "../kinds/frame.ts";
import { measuresOf } from "../kinds/frame-parts.ts";
import { int, isObj, list, oneOf, only, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, flagOf, sceneless } from "./question.ts";

/**
 * The questions about the wire frame of a solid. A corner is named by its
 * letter, "A"; a face by the letters of its corners in any order, "ABFE"; an
 * edge by its two corners, "AB". A walk goes along the wires from corner to
 * corner; a missing wire is no wire. The length of a wire is the cuboid's
 * measure along it, when the cuboid has a size; else the number on it, when
 * every wire carries one; else 1, so that a length counts edges.
 *
 * Of numbers, at the corners or on the edges, never both:
 *
 * - `face-sum`: the numbers of the face `face` added — at its corners, or on
 *   its edges —, a number; every one of them shown.
 * - `largest-face-sum`, `smallest-face-sum`: the largest or the smallest such
 *   sum of a face, every face's numbers shown.
 * - `corner-sum`: the numbers on the wires that meet at the corner `at`
 *   added, a number.
 *
 * Of numbers placed by a rule, the givens: `numbers`, every number placed,
 * each once — those the picture shows among them —, and `same`, the rule:
 * "face", every face adds up to the same, or "corner", the numbers on the
 * wires at every corner add up to the same. They stand at the corners, or
 * on the edges, as the picture's numbers and "?" do, or as `on` says when
 * the picture shows none. Every way to place the numbers that are not shown
 * at the empty places and the "?" is tried, a sum checked as soon as its
 * places are full, at most 2 000 000 steps:
 *
 * - `fill`: the number at `at`, the "?", a number; "it cannot be told" when
 *   the ways disagree there.
 * - `common-sum`: the sum every face, or corner, has, a number.
 * - `can-fill`: whether a way exists, a truth.
 * - `count-fillings`: how many ways there are, turned and mirrored ones each
 *   counted, a number.
 *
 * Of walks along the wires:
 *
 * - `can-trace`: whether an ant can walk along every wire exactly once,
 *   from the corner `from` if the question names one, and back to where it
 *   started if `closed`, a truth.
 * - `trace-length`: the length of the shortest walk along every wire at
 *   least once, from `from` and back if `closed`, as asked, a number; it
 *   goes along a wire twice as little as it must, found by pairing the
 *   corners where an odd number of wires meet by their shortest walks.
 * - `fewest-pieces`: the fewest pieces of wire, each bent along a walk that
 *   uses no edge twice, that make the frame, a number.
 * - `fewest-removed`: the fewest wires to take away so that an ant can walk
 *   along the rest exactly once, back to its start if `closed`, the rest
 *   holding together, a number; at most 1 000 000 sets of wires are tried.
 * - `shortest`: the length of the shortest walk from `from` to `to`, a
 *   number; `count-shortest`: how many walks are that short.
 * - `count-walks`: how many walks of exactly `steps` edges lead from `from`
 *   to `to`, a wire walked again or back allowed, a number.
 * - `count-paths`: how many walks lead from `from` to `to` that never come
 *   to a corner twice — of exactly `steps` edges, if the question says —, a
 *   number; at most 2 000 000 steps are tried.
 * - `walk-length`: the length of the walk drawn, a number.
 * - `wire-length`: the length of all the wires together, a number.
 * - `fewest-colours`: the fewest colours for the corners so that no wire
 *   joins two corners of one colour, a number.
 */
export type FrameQuestion =
  | { ask: "face-sum"; face: string }
  | { ask: "largest-face-sum" | "smallest-face-sum" }
  | { ask: "corner-sum"; at: string }
  | { ask: "fill"; at: string }
  | { ask: "common-sum" | "can-fill" | "count-fillings" }
  | { ask: "can-trace" | "trace-length"; from?: string; closed?: boolean }
  | { ask: "fewest-pieces" | "walk-length" | "wire-length" | "fewest-colours" }
  | { ask: "fewest-removed"; closed?: boolean }
  | { ask: "shortest" | "count-shortest"; from: string; to: string }
  | { ask: "count-walks"; from: string; to: string; steps: number }
  | { ask: "count-paths"; from: string; to: string; steps?: number };

/** The givens of numbers placed by a rule. */
export type FrameGivens = {
  numbers?: number[];
  same?: "face" | "corner";
  on?: "corners" | "edges";
};

const members = {
  "face-sum": ["face"],
  "largest-face-sum": [],
  "smallest-face-sum": [],
  "corner-sum": ["at"],
  fill: ["at"],
  "common-sum": [],
  "can-fill": [],
  "count-fillings": [],
  "can-trace": ["from", "closed"],
  "trace-length": ["from", "closed"],
  "fewest-pieces": [],
  "fewest-removed": ["closed"],
  shortest: ["from", "to"],
  "count-shortest": ["from", "to"],
  "count-walks": ["from", "to", "steps"],
  "count-paths": ["from", "to", "steps"],
  "walk-length": [],
  "wire-length": [],
  "fewest-colours": [],
} as const;
type Ask = keyof typeof members;

const ruled: readonly Ask[] = ["fill", "common-sum", "can-fill", "count-fillings"];
const sums: readonly Ask[] = ["face-sum", "largest-face-sum", "smallest-face-sum", "corner-sum"];
const measured: readonly Ask[] = [
  "trace-length",
  "shortest",
  "count-shortest",
  "walk-length",
  "wire-length",
];

/** The most steps a search of placings, or of walks that never come back, takes. */
const bound = 2_000_000;
/** The most sets of wires the search of wires to take away tries. */
const setBound = 1_000_000;

// --- reading the scene -------------------------------------------------------------------------

type Frame = { scene: FrameScene; shape: Shape; gone: boolean[] };

/** markPath is the path of the mark at a place, or undefined. */
function markPath(f: Frame, at: { corner: number } | { edge: number }): string | undefined {
  const k = (f.scene.marks ?? []).findIndex((m) => {
    const p = placeOf(f.shape, m.at);
    return p !== undefined && JSON.stringify(p) === JSON.stringify(at);
  });
  return k < 0 ? undefined : `marks[${k}]`;
}

/** where the numbers stand: at corners, on edges, or nowhere; both is refused by the check. */
function numbersOn(f: Frame): "corners" | "edges" | undefined {
  const placed = (f.scene.marks ?? []).filter((m) => m.thing === undefined);
  if (placed.length === 0) return undefined;
  const p = placeOf(f.shape, placed[0]!.at)!;
  return "corner" in p ? "corners" : "edges";
}

/** lengthsOf gives each wire's length and the members read for it, or why there is none. */
function lengthsOf(f: Frame): { lengths: number[]; reads: string[] } | { why: string } {
  const measures = measuresOf(f.scene);
  if (measures) return { lengths: measures, reads: ["size"] };
  const numbered = f.shape.edges.map((_, e) => markOf(f.scene, f.shape, { edge: e }));
  const there = f.shape.edges.map((_, e) => e).filter((e) => !f.gone[e]);
  if (there.every((e) => numbered[e] === undefined))
    return { lengths: f.shape.edges.map(() => 1), reads: [] };
  if (there.some((e) => numbered[e]?.number === undefined))
    return {
      why: "some wires carry numbers and some not; a length is each wire's number, so give every wire one, or none",
    };
  if (there.some((e) => numbered[e]!.number! < 1))
    return { why: "a wire's length is its number, at least 1" };
  return {
    lengths: f.shape.edges.map((_, e) => numbered[e]?.number ?? 0),
    reads: there.map((e) => markPath(f, { edge: e })!),
  };
}

/** neighbours lists, for each corner, the wires there: the corner each leads to and the edge. */
function neighbours(f: Frame): { to: number; edge: number }[][] {
  const out: { to: number; edge: number }[][] = f.shape.names.map(() => []);
  f.shape.edges.forEach(([a, b], e) => {
    if (f.gone[e]) return;
    out[a]!.push({ to: b, edge: e });
    out[b]!.push({ to: a, edge: e });
  });
  return out;
}

function missingReads(f: Frame): string[] {
  return (f.scene.missing ?? []).map((_, i) => `missing[${i}]`);
}

// --- the check ---------------------------------------------------------------------------------

function cornerRef(value: unknown, path: string, shape: Shape, problems: Problems): number {
  const at = typeof value === "string" && value.length === 1 ? shape.names.indexOf(value) : -1;
  if (at < 0) problems.push(`${path}: must be a corner's letter: ${shape.names.join(", ")}`);
  return at;
}

function faceRef(value: unknown, shape: Shape, problems: Problems): number {
  const letters = typeof value === "string" ? [...value].sort((a, b) => a.localeCompare(b)) : [];
  const face = shape.faces.findIndex(
    (f) =>
      f.length === letters.length &&
      f
        .map((i) => shape.names[i]!)
        .sort((a, b) => a.localeCompare(b))
        .every((c, k) => c === letters[k]),
  );
  if (face < 0)
    problems.push(
      `question.face: must be a face, by the letters of its corners: ${shape.faces.map((_, g) => faceName(shape, g)).join(", ")}`,
    );
  return face;
}

function checkGivens(
  ask: Ask,
  givens: unknown,
  f: Frame,
  problems: Problems,
): FrameGivens | undefined {
  if (!ruled.includes(ask)) {
    if (givens !== undefined) {
      if (!isObj(givens)) problems.push("givens: must be an object");
      else only(givens, [], "givens", problems, `the givens of ${ask}, which takes none`);
    }
    return undefined;
  }
  if (!isObj(givens)) {
    problems.push(
      `givens: ${ask} places numbers by a rule: give numbers, every number placed, and same, "face" or "corner"`,
    );
    return undefined;
  }
  only(givens, ["numbers", "same", "on"], "givens", problems, "the givens of a frame");
  const before = problems.length;
  const numbers = list(givens.numbers, "givens.numbers", problems, 2, 18).map((v, i) =>
    int(v, `givens.numbers[${i}]`, problems, -99, 999),
  );
  const same = oneOf(givens.same, ["face", "corner"] as const, "givens.same", problems);
  const shown = numbersOn(f);
  let on = shown;
  if (givens.on !== undefined) {
    on = oneOf(givens.on, ["corners", "edges"] as const, "givens.on", problems);
    if (shown !== undefined && on !== shown)
      problems.push(`givens.on: the picture's numbers stand on the ${shown}`);
  }
  if (problems.length > before) return undefined;
  if (on === undefined) {
    problems.push(
      'givens.on: the picture shows no number; say where they stand, "corners" or "edges"',
    );
    return undefined;
  }
  if (same === "corner" && on === "corners")
    problems.push('givens.same: numbers at corners add up by faces; same "face"');
  return { numbers, same, on };
}

function check(question: unknown, givens: unknown, scene: FrameScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a wire frame", problems);
    return problems;
  }
  const shape = shapeOf(scene);
  const f: Frame = { scene, shape, gone: missingOf(scene, shape) };
  const numbered = (scene.marks ?? []).filter((m) => m.thing === undefined);
  const kinds = new Set(numbered.map((m) => ("corner" in placeOf(shape, m.at)! ? "c" : "e")));
  if (kinds.size > 1)
    problems.push(
      "marks: numbers stand at corners and on edges; a question reads one or the other",
    );
  const g = checkGivens(ask, givens, f, problems);
  // A "?" in the picture is the place a fill asks of, and nothing else asks of one.
  const asks = (scene.marks ?? []).flatMap((m, i) => (m.ask ? [{ m, i }] : []));
  if (ask !== "fill")
    for (const { m, i } of asks)
      problems.push(`marks[${i}]: a question mark stands at ${m.at}, and ${ask} asks of none`);
  if (ask === "fill") {
    const at = typeof q.at === "string" ? placeOf(shape, q.at) : undefined;
    if (!at) problems.push('question.at: must be a corner, as "G", or an edge, as "AB"');
    else {
      const mark = markOf(scene, shape, at);
      if (mark?.ask !== true)
        problems.push(`question.at: the picture shows no question mark at ${q.at}`);
      if (g && ("corner" in at ? "corners" : "edges") !== g.on)
        problems.push(`question.at: the numbers stand on the ${g.on}`);
      for (const { m, i } of asks)
        if (JSON.stringify(placeOf(shape, m.at)) !== JSON.stringify(at))
          problems.push(`marks[${i}]: a question mark stands at ${m.at}, and fill asks of ${q.at}`);
    }
  }
  if (g) checkPool(f, g, problems);
  if (sums.includes(ask)) checkSums(ask, q, f, problems);
  for (const m of ["from", "to"] as const)
    if (q[m] !== undefined) cornerRef(q[m], `question.${m}`, shape, problems);
  flagOf(q.closed, "question.closed", problems);
  if (q.from !== undefined && q.from === q.to)
    problems.push("question.to: a walk leads from one corner to another");
  if (ask === "count-walks") int(q.steps, "question.steps", problems, 1, 12);
  if (ask === "count-paths" && q.steps !== undefined)
    int(q.steps, "question.steps", problems, 1, shape.names.length - 1);
  if (ask === "walk-length" && !scene.walk)
    problems.push("walk: walk-length reads the walk drawn, and none is");
  if (measured.includes(ask)) {
    const lengths = lengthsOf(f);
    if ("why" in lengths) problems.push(`marks: ${lengths.why}`);
    for (const [i, m] of (scene.marks ?? []).entries())
      if (m.number !== undefined && "corner" in placeOf(shape, m.at)!)
        problems.push(`marks[${i}]: ${ask} reads no number at a corner; leave it out`);
  } else if (!sums.includes(ask) && !ruled.includes(ask)) {
    for (const [i, m] of (scene.marks ?? []).entries())
      if (m.number !== undefined)
        problems.push(`marks[${i}]: ${ask} reads no number; leave it out`);
  }
  return problems;
}

function checkSums(ask: Ask, q: Record<string, unknown>, f: Frame, problems: Problems): void {
  const on = numbersOn(f);
  if (on === undefined) {
    problems.push(`marks: ${ask} adds numbers, and the picture shows none`);
    return;
  }
  const numberAt = (p: { corner: number } | { edge: number }) =>
    markOf(f.scene, f.shape, p)?.number;
  const need = (places: ({ corner: number } | { edge: number })[], what: string) => {
    const blank = places.filter((p) => numberAt(p) === undefined);
    if (blank.length > 0)
      problems.push(
        `marks: ${what} has ${blank.length === 1 ? "a place" : `${blank.length} places`} with no number: ${blank.map((p) => ("corner" in p ? f.shape.names[p.corner] : edgeName(f.shape, p.edge))).join(", ")}`,
      );
  };
  if (ask === "corner-sum") {
    if (on !== "edges")
      problems.push("marks: corner-sum adds the numbers on edges, and they stand at corners");
    const at = cornerRef(q.at, "question.at", f.shape, problems);
    if (at >= 0 && on === "edges")
      need(
        neighbours(f)[at]!.map((w) => ({ edge: w.edge })),
        `the corner ${f.shape.names[at]}`,
      );
    return;
  }
  const faces =
    ask === "face-sum" ? [faceRef(q.face, f.shape, problems)] : f.shape.faces.map((_, i) => i);
  for (const face of faces) {
    if (face < 0) continue;
    need(facePlaces(f, face, on), `the face ${faceName(f.shape, face)}`);
  }
}

/** faceName names a face by its corners in order round it, from its first letter toward the nearer one. */
function faceName(shape: Shape, face: number): string {
  const ring = shape.faces[face]!.map((i) => shape.names[i]!);
  const first = ring.indexOf([...ring].sort((a, b) => a.localeCompare(b))[0]!);
  const turned = [...ring.slice(first), ...ring.slice(0, first)];
  const [head, ...rest] = turned;
  if (rest[rest.length - 1]!.localeCompare(rest[0]!) < 0) rest.reverse();
  return [head, ...rest].join("");
}

/** facePlaces lists the places of a face: its corners, or its edges that have wires. */
function facePlaces(
  f: Frame,
  face: number,
  on: "corners" | "edges",
): ({ corner: number } | { edge: number })[] {
  const ring = f.shape.faces[face]!;
  if (on === "corners") return ring.map((corner) => ({ corner }));
  return ring.flatMap((a, k) => {
    const b = ring[(k + 1) % ring.length]!;
    const edge = f.shape.edges.findIndex(([u, v]) => (u === a && v === b) || (u === b && v === a));
    return f.gone[edge] ? [] : [{ edge }];
  });
}

/** placesOf lists every place numbers stand at: every corner, or every edge with a wire. */
function placesOf(f: Frame, on: "corners" | "edges"): ({ corner: number } | { edge: number })[] {
  return on === "corners"
    ? f.shape.names.map((_, corner) => ({ corner }))
    : f.shape.edges.flatMap((_, edge) => (f.gone[edge] ? [] : [{ edge }]));
}

function checkPool(f: Frame, g: FrameGivens, problems: Problems): void {
  const places = placesOf(f, g.on!);
  if (g.numbers!.length !== places.length)
    problems.push(
      `givens.numbers: ${g.numbers!.length} numbers for ${places.length} ${g.on === "corners" ? "corners" : "wires"}; give one for each`,
    );
  const pool = [...g.numbers!];
  (f.scene.marks ?? []).forEach((m: FrameMark, i) => {
    if (m.number === undefined) return;
    const k = pool.indexOf(m.number);
    if (k < 0)
      problems.push(`marks[${i}]: ${m.number} is shown, and it is not among givens.numbers`);
    else pool.splice(k, 1);
  });
}

// --- the numbers placed by a rule --------------------------------------------------------------

type Placings = { found: true; values: number[][]; sums: number[] } | { found: false };

/**
 * placings tries every way to put the numbers not shown at the places left,
 * keeping those where every group of the rule adds up to the same, and gives
 * the number at each place and the common sum of each way.
 */
function placings(f: Frame, g: FrameGivens): Placings {
  const on = g.on!;
  const places = placesOf(f, on);
  const keyOf = (p: { corner: number } | { edge: number }) => JSON.stringify(p);
  const index = new Map(places.map((p, i) => [keyOf(p), i]));
  const groups =
    g.same === "face"
      ? f.shape.faces.map((_, face) => facePlaces(f, face, on).map((p) => index.get(keyOf(p))!))
      : neighbours(f)
          .filter((ws) => ws.length > 0)
          .map((ws) => ws.map((w) => index.get(keyOf({ edge: w.edge }))!));
  const value: (number | undefined)[] = places.map((p) => markOf(f.scene, f.shape, p)?.number);
  const pool = [...g.numbers!];
  for (const v of value) if (v !== undefined) pool.splice(pool.indexOf(v), 1);
  const groupsAt = places.map((_, i) => groups.filter((grp) => grp.includes(i)));
  const out: { values: number[][]; sums: number[] } = { values: [], sums: [] };
  let steps = 0;
  let target: number | undefined;
  // When every place lies in as many groups, the groups' sums together count every number so
  // many times, which fixes the sum of each.
  const r = groupsAt[0]!.length;
  if (groupsAt.every((gs) => gs.length === r)) {
    const each = (r * g.numbers!.reduce((m, v) => m + v, 0)) / groups.length;
    if (!Number.isInteger(each)) return { found: true, ...out };
    target = each;
  }
  const open = (grp: readonly number[]) => grp.filter((i) => value[i] === undefined).length;
  const total = (grp: readonly number[]) => grp.reduce((m, i) => m + (value[i] ?? 0), 0);
  // Groups full before any blank is filled hold the rule already.
  for (const grp of groups)
    if (open(grp) === 0) {
      if (target === undefined) target = total(grp);
      else if (total(grp) !== target) return { found: true, ...out };
    }
  // The blanks in the order that fills groups soonest: those of the group with fewest left first.
  const blanks: number[] = [];
  const queued = places.map((_, i) => value[i] !== undefined);
  const left = (grp: readonly number[]) => grp.filter((i) => !queued[i]).length;
  while (queued.includes(false)) {
    const next = groups
      .filter((grp) => left(grp) > 0)
      .sort((x, y) => left(x) - left(y) || groups.indexOf(x) - groups.indexOf(y))[0];
    for (const i of next ?? [queued.indexOf(false)])
      if (!queued[i]) {
        queued[i] = true;
        blanks.push(i);
      }
  }
  /** holds says whether the groups at a place still keep the rule once it is filled. */
  const holds = (at: number): boolean =>
    groupsAt[at]!.every((grp) => {
      const empty = open(grp);
      if (empty === 0) {
        if (target === undefined) target = total(grp);
        return total(grp) === target;
      }
      // A group with one place left needs the one number that makes its sum.
      return empty > 1 || target === undefined || pool.includes(target - total(grp));
    });
  const go = (k: number): boolean => {
    if (++steps > bound) return false;
    if (k === blanks.length) {
      out.values.push(value.map((v) => v!));
      out.sums.push(target ?? total(groups[0]!));
      return true;
    }
    const at = blanks[k]!;
    const tried = new Set<number>();
    for (let j = 0; j < pool.length; j++) {
      const v = pool[j]!;
      if (tried.has(v)) continue;
      tried.add(v);
      pool.splice(j, 1);
      value[at] = v;
      const before = target;
      const ok = !holds(at) || go(k + 1);
      target = before;
      value[at] = undefined;
      pool.splice(j, 0, v);
      if (!ok) return false;
    }
    return true;
  };
  if (!go(0)) return { found: false };
  return { found: true, ...out };
}

function solveRuled(f: Frame, q: FrameQuestion, g: FrameGivens): Proof {
  const on = g.on!;
  const reads = [
    ...(f.scene.marks ?? []).flatMap((m, i) => (m.thing === undefined ? [`marks[${i}]`] : [])),
    ...(on === "edges" ? missingReads(f) : []),
  ];
  const found = placings(f, g);
  if (!found.found) return unsolved(`the search stops at ${bound} steps`, reads);
  const rule =
    g.same === "face" ? "every face adds up to the same" : "every corner adds up to the same";
  if (q.ask === "can-fill") return solved({ truth: found.values.length > 0 }, reads);
  if (q.ask === "count-fillings") return solved({ number: found.values.length }, reads);
  if (found.values.length === 0)
    return unsolved(`no way to place the numbers so that ${rule}`, reads);
  let seen: number[];
  if (q.ask === "common-sum") seen = found.sums;
  else {
    const at = placeOf(f.shape, (q as { at: string }).at)!;
    const k = placesOf(f, on).findIndex((p) => JSON.stringify(p) === JSON.stringify(at));
    seen = found.values.map((v) => v[k]!);
  }
  const distinct = [...new Set(seen)].sort((a, b) => a - b);
  if (distinct.length === 1) return solved({ number: distinct[0]! }, reads);
  return unsolved(
    `the ways to place the numbers give ${distinct.join(", ")}`,
    reads,
    distinct.map((number): Value => ({ number })),
  );
}

// --- sums --------------------------------------------------------------------------------------

function solveSums(f: Frame, q: FrameQuestion): Proof {
  const on = numbersOn(f)!;
  const add = (places: ({ corner: number } | { edge: number })[]) => ({
    sum: places.reduce((s, p) => s + markOf(f.scene, f.shape, p)!.number!, 0),
    reads: places.map((p) => markPath(f, p)!),
  });
  if (q.ask === "corner-sum") {
    const at = f.shape.names.indexOf(q.at);
    const { sum, reads } = add(neighbours(f)[at]!.map((w) => ({ edge: w.edge })));
    return solved({ number: sum }, [...reads, ...missingReads(f)]);
  }
  if (q.ask === "face-sum") {
    const face = faceRef(q.face, f.shape, []);
    const { sum, reads } = add(facePlaces(f, face, on));
    return solved({ number: sum }, [...reads, ...(on === "edges" ? missingReads(f) : [])]);
  }
  const all = f.shape.faces.map((_, face) => add(facePlaces(f, face, on)).sum);
  const reads = [
    ...(f.scene.marks ?? []).map((_, i) => `marks[${i}]`),
    ...(on === "edges" ? missingReads(f) : []),
  ];
  return solved(
    { number: q.ask === "largest-face-sum" ? Math.max(...all) : Math.min(...all) },
    reads,
  );
}

// --- walks -------------------------------------------------------------------------------------

/** distancesOf gives the length of the shortest walk between every two corners, Infinity for none. */
function distancesOf(f: Frame, lengths: readonly number[]): number[][] {
  const k = f.shape.names.length;
  const d = Array.from({ length: k }, (_, i) =>
    Array.from({ length: k }, (_, j) => (i === j ? 0 : Number.POSITIVE_INFINITY)),
  );
  f.shape.edges.forEach(([a, b], e) => {
    if (f.gone[e]) return;
    d[a]![b] = Math.min(d[a]![b]!, lengths[e]!);
    d[b]![a] = Math.min(d[b]![a]!, lengths[e]!);
  });
  for (let m = 0; m < k; m++)
    for (let i = 0; i < k; i++)
      for (let j = 0; j < k; j++) d[i]![j] = Math.min(d[i]![j]!, d[i]![m]! + d[m]![j]!);
  return d;
}

/** degreesOf counts the wires at each corner. */
function degreesOf(f: Frame): number[] {
  return neighbours(f).map((ws) => ws.length);
}

/** pieces lists the corners of each part of the frame that hangs together, corners with no wire left out. */
function piecesOf(f: Frame): number[][] {
  const next = neighbours(f);
  const seen = next.map(() => false);
  const out: number[][] = [];
  next.forEach((ws, start) => {
    if (seen[start] || ws.length === 0) return;
    const part: number[] = [];
    const stack = [start];
    seen[start] = true;
    while (stack.length > 0) {
      const u = stack.pop()!;
      part.push(u);
      for (const w of next[u]!)
        if (!seen[w.to]) {
          seen[w.to] = true;
          stack.push(w.to);
        }
    }
    out.push(part.sort((a, b) => a - b));
  });
  return out;
}

/** pairing is the least total of shortest walks that pair up an even set of corners. */
function pairing(set: readonly number[], d: readonly number[][]): number {
  const k = set.length;
  const best = new Map<number, number>();
  const go = (mask: number): number => {
    if (mask === 0) return 0;
    const known = best.get(mask);
    if (known !== undefined) return known;
    let i = 0;
    while (!(mask & (1 << i))) i++;
    let least = Number.POSITIVE_INFINITY;
    for (let j = i + 1; j < k; j++)
      if (mask & (1 << j))
        least = Math.min(least, d[set[i]!]![set[j]!]! + go(mask & ~(1 << i) & ~(1 << j)));
    best.set(mask, least);
    return least;
  };
  return go((1 << k) - 1);
}

/** toggled is a set of corners with two corners each put in it or taken out of it. */
function toggled(set: readonly number[], a: number, b: number): number[] {
  const out = new Set(set);
  for (const c of a === b ? [] : [a, b]) {
    if (out.has(c)) out.delete(c);
    else out.add(c);
  }
  return [...out].sort((x, y) => x - y);
}

function solveTrace(f: Frame, q: FrameQuestion, reads: string[]): Proof {
  const parts = piecesOf(f);
  const degrees = degreesOf(f);
  const odd = degrees.flatMap((dg, i) => (dg % 2 === 1 ? [i] : []));
  const closed = "closed" in q && q.closed === true;
  const from = "from" in q && q.from !== undefined ? f.shape.names.indexOf(q.from) : undefined;
  if (q.ask === "fewest-pieces")
    return solved(
      {
        number: parts.reduce(
          (s, part) => s + Math.max(1, part.filter((c) => degrees[c]! % 2 === 1).length / 2),
          0,
        ),
      },
      reads,
    );
  const together = parts.length === 1 && (from === undefined || degrees[from]! > 0);
  if (q.ask === "can-trace") {
    const ends = closed ? odd.length === 0 : odd.length <= 2;
    const start = from === undefined || odd.length === 0 || odd.includes(from);
    return solved({ truth: together && ends && start }, reads);
  }
  if (!together)
    return unsolved("the wires do not hang together, so no walk goes along them all", reads);
  const lengths = lengthsOf(f) as { lengths: number[] };
  const d = distancesOf(f, lengths.lengths);
  const total = f.shape.edges.reduce((s, _, e) => s + (f.gone[e] ? 0 : lengths.lengths[e]!), 0);
  const corners = f.shape.names.map((_, i) => i);
  let extra: number;
  if (closed) extra = pairing(odd, d);
  else if (from !== undefined)
    extra = Math.min(...corners.map((t) => pairing(toggled(odd, from, t), d)));
  else
    extra = Math.min(
      ...corners.flatMap((s) =>
        corners.filter((t) => t >= s).map((t) => pairing(toggled(odd, s, t), d)),
      ),
    );
  return solved({ number: total + extra }, reads);
}

/** combinations calls visit with every set of k of n indices, in order, until it says stop. */
function combinations(n: number, k: number, visit: (set: number[]) => boolean): boolean {
  const set: number[] = [];
  const go = (start: number): boolean => {
    if (set.length === k) return visit(set);
    for (let i = start; i <= n - (k - set.length); i++) {
      set.push(i);
      if (!go(i + 1)) return false;
      set.pop();
    }
    return true;
  };
  return go(0);
}

function solveRemoved(f: Frame, closed: boolean, reads: string[]): Proof {
  const there = f.shape.edges.map((_, e) => e).filter((e) => !f.gone[e]);
  let tried = 0;
  // One wire left is always a walk, so a number of wires to take away is found.
  for (let k = 0; ; k++) {
    let found = false;
    const done = combinations(there.length, k, (set) => {
      if (++tried > setBound) return false;
      const gone = [...f.gone];
      for (const i of set) gone[there[i]!] = true;
      const left: Frame = { ...f, gone };
      const odd = degreesOf(left).filter((dg) => dg % 2 === 1).length;
      if (piecesOf(left).length === 1 && odd <= (closed ? 0 : 2)) {
        found = true;
        return false;
      }
      return true;
    });
    if (found) return solved({ number: k }, reads);
    if (!done) return unsolved(`the search stops at ${setBound} sets of wires`, reads);
  }
}

function solveShortest(f: Frame, q: FrameQuestion, reads: string[]): Proof {
  const { from, to } = q as { from: string; to: string };
  const a = f.shape.names.indexOf(from);
  const b = f.shape.names.indexOf(to);
  const lengths = (lengthsOf(f) as { lengths: number[] }).lengths;
  const d = distancesOf(f, lengths);
  if (d[a]![b] === Number.POSITIVE_INFINITY)
    return unsolved(`no walk along the wires leads from ${from} to ${to}`, reads);
  if (q.ask === "shortest") return solved({ number: d[a]![b]! }, reads);
  // Count the shortest walks corner by corner, nearest to the start first.
  const next = neighbours(f);
  const order = f.shape.names.map((_, i) => i).sort((x, y) => d[a]![x]! - d[a]![y]! || x - y);
  const ways = f.shape.names.map((_, i) => (i === a ? 1 : 0));
  for (const u of order)
    for (const w of next[u]!)
      if (d[a]![u]! + lengths[w.edge]! === d[a]![w.to]! && d[a]![u]! < d[a]![w.to]!)
        ways[w.to]! += ways[u]!;
  return solved({ number: ways[b]! }, reads);
}

function solveCount(f: Frame, q: FrameQuestion, reads: string[]): Proof {
  const { from, to } = q as { from: string; to: string };
  const a = f.shape.names.indexOf(from);
  const b = f.shape.names.indexOf(to);
  const next = neighbours(f);
  if (q.ask === "count-walks") {
    let ways: number[] = f.shape.names.map((_, i) => (i === a ? 1 : 0));
    for (let s = 0; s < q.steps; s++) {
      const step = ways.map(() => 0);
      ways.forEach((w, u) => {
        for (const x of next[u]!) step[x.to]! += w;
      });
      ways = step;
    }
    return solved({ number: ways[b]! }, reads);
  }
  const steps = (q as { steps?: number }).steps;
  const seen = f.shape.names.map(() => false);
  let count = 0;
  let tries = 0;
  const go = (u: number, length: number): boolean => {
    if (++tries > bound) return false;
    if (u === b) {
      if (steps === undefined || length === steps) count++;
      return true;
    }
    seen[u] = true;
    for (const w of next[u]!) if (!seen[w.to] && !go(w.to, length + 1)) return false;
    seen[u] = false;
    return true;
  };
  if (!go(a, 0)) return unsolved(`the search stops at ${bound} steps`, reads);
  return solved({ number: count }, reads);
}

/** colours finds the fewest colours for the corners so that no wire joins two of one colour. */
function colours(f: Frame): number {
  const next = neighbours(f);
  const colour = f.shape.names.map(() => -1);
  const paint = (u: number, k: number): boolean => {
    if (u === colour.length) return true;
    for (let c = 0; c < k; c++) {
      if (next[u]!.some((w) => colour[w.to] === c)) continue;
      colour[u] = c;
      if (paint(u + 1, k)) return true;
      colour[u] = -1;
    }
    return false;
  };
  let k = 1;
  while (!paint(0, k)) k++;
  return k;
}

function solveWalks(f: Frame, q: FrameQuestion): Proof {
  const corners = (["from", "to"] as const).flatMap((m) => {
    const c = (q as { from?: string; to?: string })[m];
    const path = c === undefined ? undefined : markPath(f, { corner: f.shape.names.indexOf(c) });
    return path === undefined ? [] : [path];
  });
  const lengthReads = measured.includes(q.ask) ? (lengthsOf(f) as { reads: string[] }).reads : [];
  const reads = [...missingReads(f), ...lengthReads, ...corners];
  switch (q.ask) {
    case "can-trace":
    case "trace-length":
    case "fewest-pieces":
      return solveTrace(f, q, reads);
    case "fewest-removed":
      return solveRemoved(f, q.closed === true, reads);
    case "shortest":
    case "count-shortest":
      return solveShortest(f, q, reads);
    case "count-walks":
    case "count-paths":
      return solveCount(f, q, reads);
    case "fewest-colours":
      return solved({ number: colours(f) }, reads);
    case "walk-length": {
      const lengths = (lengthsOf(f) as { lengths: number[] }).lengths;
      const walk = f.scene.walk!;
      const ids = walk.map((c) => f.shape.names.indexOf(c));
      const length = ids.slice(1).reduce((s, b, k) => {
        const e = f.shape.edges.findIndex(
          ([u, v]) => (u === ids[k] && v === b) || (u === b && v === ids[k]),
        );
        return s + lengths[e]!;
      }, 0);
      return solved({ number: length }, ["walk", ...reads]);
    }
    default: {
      const lengths = (lengthsOf(f) as { lengths: number[] }).lengths;
      const total = f.shape.edges.reduce((s, _, e) => s + (f.gone[e] ? 0 : lengths[e]!), 0);
      return solved({ number: total }, reads);
    }
  }
}

function solve(
  scene: FrameScene | undefined,
  question: FrameQuestion,
  givens: FrameGivens | undefined,
): Proof {
  if (!scene) return noScene;
  const shape = shapeOf(scene);
  const f: Frame = { scene, shape, gone: missingOf(scene, shape) };
  if (ruled.includes(question.ask)) {
    const g: FrameGivens = { ...givens!, on: (givens?.on ?? numbersOn(f))! };
    return solveRuled(f, question, g);
  }
  if (sums.includes(question.ask)) return solveSums(f, question);
  return solveWalks(f, question);
}

/**
 * The facts of a frame are its size, each mark but a "?" — a number, a
 * thing —, each missing wire and the walk drawn.
 */
function facts(scene: FrameScene): string[] {
  return [
    ...(scene.size ? ["size"] : []),
    ...(scene.marks ?? []).flatMap((m, i) => (m.ask ? [] : [`marks[${i}]`])),
    ...(scene.missing ?? []).map((_, i) => `missing[${i}]`),
    ...(scene.walk ? ["walk"] : []),
  ];
}

/** frameSolver answers the questions of FrameQuestion about the wire frame of a solid. */
export const frameSolver: Solver<FrameScene, FrameQuestion, FrameGivens | undefined> = {
  name: "frame",
  kinds: ["frame"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
