// The questions of axes about points: half a turn about a centre, half turns one after another, and
// steps with a quarter turn after each. All three work across and up apart.

import type { AxesLine, AxesScene, Place } from "../kinds/axes-parts.ts";
import {
  add,
  type Equation,
  equation,
  fixedBy,
  isZero,
  mul,
  neg,
  one,
  type Rat,
  rat,
  reduce,
  same,
  sayRat,
  sign,
  sub,
  toNumber,
  zero,
} from "../kinds/exact.ts";
import { int, largestNumber, list, oneOf } from "../read.ts";
import {
  type Asked,
  type Found,
  half,
  knownOf,
  numberOf,
  onPaper,
  placeOf,
  type Spot,
  spotOf,
} from "./axes-parts.ts";

const two = rat(2);
type Known = [Rat, Rat];
const samePlace = (a: Known, b: Known) => same(a[0], b[0]) && same(a[1], b[1]);

/** over carries a point through a centre and as far again. */
const over = (at: Known, centre: Known): Known => [
  sub(mul(two, centre[0]), at[0]),
  sub(mul(two, centre[1]), at[1]),
];

// --- halfway ----------------------------------------------------------------------

const halfwayWants = ["centre", "image", "x", "y", "x + y"] as const;
const unknowns = ["x", "y"];

/**
 * shapesRead gives the figures the question reads: one with a corner the question names, and those
 * the half turn lays on themselves or on each other; two figures it does neither with are refused.
 */
function shapesRead(
  { scene, problems }: Asked,
  named: readonly Known[],
  centre: Known | undefined,
): string[] {
  const shapes = (scene?.shapes ?? []).map((f) =>
    f.corners.map(([x, y]): Known => [rat(2 * x, 2), rat(2 * y, 2)]),
  );
  const onto = (from: readonly Known[], to: readonly Known[]) =>
    centre !== undefined &&
    from.length === to.length &&
    from.every((p) => to.some((q) => samePlace(over(p, centre), q)));
  const carried = shapes.map((f) => shapes.some((g) => onto(f, g)));
  if (shapes.length === 2 && centre && carried.includes(false))
    problems.push("shapes: the half turn about the centre does not lay one figure on the other");
  return shapes.flatMap((f, i) =>
    carried[i] || f.some((p) => named.some((q) => samePlace(p, q))) ? [`shapes[${i}]`] : [],
  );
}

/** onWay is whether a place lies on the straight way from one to another, its ends included. */
function onWay(a: Known, b: Known, p: Known): boolean {
  const [along, off] = [
    [sub(b[0], a[0]), sub(b[1], a[1])],
    [sub(p[0], a[0]), sub(p[1], a[1])],
  ] as const;
  const turn = sub(mul(along[0], off[1]), mul(along[1], off[0]));
  const back = add(mul(off[0], sub(p[0], b[0])), mul(off[1], sub(p[1], b[1])));
  return isZero(turn) && sign(back) <= 0;
}

/**
 * alsoDrawn gives the lettered points that the question does not name, and the lines from one point
 * read to another: they belong to the figure that turns. A point that stands where the answer or a
 * number asked would be seen stays unread, and so do two lines that cross there: they give it away.
 */
function alsoDrawn(
  { scene }: Asked,
  reads: ReadonlySet<string>,
  hidden: readonly (Known | undefined)[],
): string[] {
  const at = (p: Place): Known => [rat(2 * p[0], 2), rat(2 * p[1], 2)];
  const shown = (scene?.points ?? []).map(
    (p, i) =>
      reads.has(`points[${i}]`) ||
      (p.label !== undefined && !hidden.some((h) => h !== undefined && samePlace(h, at(p.at)))),
  );
  const ends = (scene?.points ?? []).filter((_, i) => shown[i]).map((p) => at(p.at));
  const through = (l: AxesLine, h: Known) =>
    l.points.slice(1).some((p, i) => onWay(at(l.points[i]!), at(p), h));
  const lines = scene?.lines ?? [];
  const crossed = hidden.filter(
    (h): h is Known => h !== undefined && lines.filter((l) => through(l, h)).length > 1,
  );
  return [
    ...shown.flatMap((read, i) => (read ? [`points[${i}]`] : [])),
    ...lines.flatMap((l, i) =>
      l.points.every((p) => ends.some((e) => samePlace(e, at(p)))) &&
      !crossed.some((h) => through(l, h))
        ? [`lines[${i}]`]
        : [],
    ),
  ];
}

const sameNumber = (v: Rat | string, w: Rat | string): boolean =>
  typeof v === "string" || typeof w === "string" ? v === w : same(v, w);
const sameSpot = (p: Spot, q: Spot): boolean => sameNumber(p[0], q[0]) && sameNumber(p[1], q[1]);
/** samePair tells whether two pairs are one, their points in either order. */
const samePair = ([a, b]: readonly [Spot, Spot], [c, d]: readonly [Spot, Spot]): boolean =>
  (sameSpot(a, c) && sameSpot(b, d)) || (sameSpot(a, d) && sameSpot(b, c));

/** Every pair gives two equations: its two numbers across add up to one sum, and its two up to another. */
export function halfway(asked: Asked): Found | undefined {
  const { q, givens, problems } = asked;
  const before = problems.length;
  const want = oneOf(q.want, halfwayWants, "question.want", problems);
  const reads = new Set<string>();
  const pairs: [Spot, Spot][] = [];
  list(givens.pairs, "givens.pairs", problems, 1, 4).forEach((pair, i) => {
    const path = `givens.pairs[${i}]`;
    const ends = list(pair, path, problems, 2, 2).map((p, k) =>
      spotOf(p, `${path}[${k}]`, asked, reads, unknowns),
    );
    if (ends.length === 2 && ends[0] && ends[1]) pairs.push([ends[0], ends[1]]);
  });
  let of: Known | undefined;
  if (want === "image") of = knownOf(q.of, "question.of", asked, reads);
  else if (q.of !== undefined) problems.push("question.of: only image names a point; leave it out");
  if (problems.length > before || !onPaper(asked)) return undefined;

  const written = pairs.flat(2).filter((v): v is string => typeof v === "string");
  if (written.length > 2) problems.push("givens.pairs: at most two of the numbers are x or y");
  const wanted = unknowns.filter((u) => want.split(" + ").includes(u));
  for (const u of wanted)
    if (!written.includes(u)) problems.push(`givens.pairs: no number is ${u}, which is asked`);
  pairs.forEach(([a, b], i) => {
    if (a.every((v, k) => sameNumber(v, b[k]!)))
      problems.push(`givens.pairs[${i}]: its two points are one; half a turn carries a point away`);
    const k = pairs.slice(0, i).findIndex((p) => samePair(p, [a, b]));
    if (k >= 0) problems.push(`givens.pairs[${i}]: is pairs[${k}] again`);
    if (of && [a, b].some((p) => p.every((v, j) => sameNumber(v, of[j]!))))
      problems.push(`question.of: pairs[${i}] tells already where the half turn carries it`);
  });
  if (problems.length > before) return undefined;

  const equations: Equation[] = pairs.flatMap(([a, b]) =>
    ["across", "up"].map((sum, k) => {
      const ends = [a[k]!, b[k]!];
      const numbers = ends.filter((v) => typeof v !== "string") as Rat[];
      const letters = ends.filter((v) => typeof v === "string") as string[];
      return equation(
        [[sum, one], ...letters.map((l): [string, Rat] => [l, neg(one)])],
        numbers.reduce(add, zero),
      );
    }),
  );
  const solved = reduce(equations, [...unknowns, "across", "up"]);
  if (solved.clash) {
    problems.push("givens.pairs: two pairs have two centres; one half turn carries every pair");
    return undefined;
  }
  // An unknown may come out so that a pair is one point.
  const still = (v: Rat | string, w: Rat | string): boolean => {
    const ends = [
      [v, one],
      [w, neg(one)],
    ] as const;
    const letters = ends.filter((e): e is [string, Rat] => typeof e[0] === "string");
    const rest = ends.reduce(
      (sum, [e, c]) => (typeof e === "string" ? sum : add(sum, mul(e, c))),
      zero,
    );
    const turned = fixedBy(solved, letters);
    return turned !== undefined && isZero(add(turned, rest));
  };
  const stays = pairs.findIndex(([a, b]) => still(a[0], b[0]) && still(a[1], b[1]));
  if (stays >= 0) {
    problems.push(
      `givens.pairs[${stays}]: its two points come out one; half a turn carries a point away`,
    );
    return undefined;
  }
  const sums = ["across", "up"].map((s) => fixedBy(solved, [[s, one]]));
  const centre =
    sums[0] && sums[1] ? ([mul(sums[0], half), mul(sums[1], half)] as Known) : undefined;
  const named = [
    ...pairs.flat().filter((p): p is Known => p.every((v) => typeof v !== "string")),
    ...(of ? [of] : []),
  ];
  for (const s of shapesRead(asked, named, centre)) reads.add(s);
  if (problems.length > before) return undefined;
  /** found is a point of a pair once its unknown numbers are. */
  const found = (p: Spot): Known | undefined => {
    const [x, y] = p.map((v) => (typeof v === "string" ? fixedBy(solved, [[v, one]]) : v));
    return x && y ? [x, y] : undefined;
  };
  const hidden =
    wanted.length > 0
      ? pairs
          .flat()
          .filter((p) => p.some((v) => typeof v === "string"))
          .map(found)
      : [want === "image" ? of && centre && over(of, centre) : centre];
  for (const s of alsoDrawn(asked, reads, hidden)) reads.add(s);
  if (wanted.length > 0) {
    const value = fixedBy(
      solved,
      wanted.map((u): [string, Rat] => [u, one]),
    );
    if (value) return numberOf(value, [...reads], problems);
    problems.push(`givens.pairs: they do not fix ${want}; give one more pair`);
    return undefined;
  }
  if (!centre) {
    problems.push("givens.pairs: they do not fix the centre; give a pair of two known points");
    return undefined;
  }
  return placeOf(want === "image" ? over(of!, centre) : centre, [...reads], problems);
}

// --- turns-about --------------------------------------------------------------------

/** A half turn about the next centre carries the point over it: after two rounds an odd list is home. */
export function turnsAbout(asked: Asked): Found | undefined {
  const { q, givens, problems } = asked;
  const before = problems.length;
  if (q.want !== undefined) oneOf(q.want, ["home"], "question.want", problems);
  const reads = new Set<string>();
  const start = knownOf(givens.start, "givens.start", asked, reads);
  const centres = list(givens.centres, "givens.centres", problems, 1, 4).map((c, i) =>
    knownOf(c, `givens.centres[${i}]`, asked, reads),
  ) as Known[];
  const home = q.want === "home";
  if (!home) int(givens.times, "givens.times", problems, 1, largestNumber);
  else if (givens.times !== undefined)
    problems.push("givens.times: home asks how many turns; leave it out");
  if (problems.length > before || !start || !onPaper(asked)) return undefined;
  /** round is the way of a point over each centre once. */
  const round = (from: Known) => {
    const at: Known[] = [from];
    for (const c of centres) at.push(over(at.at(-1)!, c));
    return at.slice(1);
  };
  const first = round(start);
  const second = round(first.at(-1)!);
  const k = centres.length;
  if (!home) {
    // Two rounds move every place by one and the same way, for a point and for the next.
    const turns = givens.times as number;
    const rounds = rat(Math.floor(turns / (2 * k)));
    const rest = turns % (2 * k);
    const at = rest === 0 ? start : [...first, ...second][rest - 1]!;
    const by = second.at(-1)!;
    // Under an odd number of turns the way is turned round too.
    const way = mul(rounds, rest % 2 === 0 ? one : neg(one));
    return placeOf(
      [0, 1].map((i) => add(at[i]!, mul(way, sub(by[i]!, start[i]!)))) as Known,
      [...reads],
      problems,
    );
  }
  if (samePlace(start, centres[0]!)) {
    problems.push("givens.start: is the first centre, so the first half turn leaves it there");
    return undefined;
  }
  const turns = [...first, ...second].flatMap((at, j) => {
    const way = [0, 1].map((i) => {
      const shift = sub(second.at(-1)![i]!, start[i]!);
      return (j + 1) % 2 === 0 ? shift : neg(shift);
    });
    const times = roundsHome(at, start, way as Known);
    return times === undefined ? [] : [times * 2 * k + j + 1];
  });
  if (turns.length === 0) return { none: "the point never comes back", reads: [...reads] };
  return { answer: { number: Math.min(...turns) }, reads: [...reads] };
}

/** roundsHome is how often a way is gone from a place to come to home, 0 or more, if it ever does. */
function roundsHome(at: Known, home: Known, way: Known): number | undefined {
  const off = [0, 1].map((i) => sub(home[i]!, at[i]!));
  if (off.every(isZero)) return 0;
  const along = way.findIndex((w) => !isZero(w));
  if (along < 0) return undefined;
  const times = mul(off[along]!, rat(way[along]!.d, way[along]!.n));
  const fits = times.d === 1n && sign(times) > 0;
  return fits && off.every((o, i) => same(o, mul(times, way[i]!))) ? toNumber(times) : undefined;
}

// --- steps-apart --------------------------------------------------------------------

const stepsWants = ["end", "places", "least", "across", "can"] as const;
type StepsWant = (typeof stepsWants)[number];
const turnsNames = ["free", "left", "right", "zigzag"] as const;
type Turns = (typeof turnsNames)[number];
const mostSteps = 40;

/** What each want takes of the givens beside first, add, turns and start. */
const stepsGivens: Record<StepsWant, readonly string[]> = {
  end: ["steps"],
  places: ["steps"],
  least: ["at"],
  across: ["steps", "up"],
  can: ["steps", "at"],
};

/** The way a step goes along its own line: 1 right or up, -1 left or down, 0 as one likes. */
function wayOf(step: number, turns: Turns): number {
  if (step === 1) return 1;
  if (turns === "free") return 0;
  if (turns === "zigzag") return 1;
  const quarter = (step - 1) % 4;
  const left = [1, 1, -1, -1][quarter]!;
  return turns === "right" && step % 2 === 0 ? -left : left;
}

/** stepsPast gives every place on one line after one more step. */
function stepsPast(from: ReadonlySet<number>, long: number, way: number): Set<number> {
  const out = new Set<number>();
  for (const v of from) {
    if (way >= 0) out.add(v + long);
    if (way <= 0) out.add(v - long);
  }
  return out;
}

/** reached are the places after so many steps, on the line across and on the line up. */
function* reached(
  first: number,
  more: number,
  turns: Turns,
): Generator<[Set<number>, Set<number>]> {
  const lines: [Set<number>, Set<number>] = [new Set([0]), new Set([0])];
  for (let step = 1; step <= mostSteps; step++) {
    const line = (step - 1) % 2;
    lines[line] = stepsPast(lines[line]!, first + (step - 1) * more, wayOf(step, turns));
    yield lines;
  }
}

/** checkWay refuses a drawn way that the steps do not go, and reads it. */
function checkWay(
  asked: Asked,
  start: Known,
  rule: { first: number; more: number; turns: Turns; steps: number },
  reads: Set<string>,
): void {
  const scene: AxesScene | undefined = asked.scene;
  if (!scene?.lines) return;
  if (scene.lines.length > 1) {
    asked.problems.push("lines: steps-apart reads one way at most");
    return;
  }
  const at = scene.lines[0]!.points;
  const wrong = at.findIndex(([x, y], k) => {
    if (k === 0) return x !== toNumber(start[0]) || y !== toNumber(start[1]);
    const [u, v] = at[k - 1] as Place;
    const [along, aside] = k % 2 === 1 ? [x - u, y - v] : [y - v, x - u];
    const way = wayOf(k, rule.turns);
    const long = rule.first + (k - 1) * rule.more;
    return aside !== 0 || Math.abs(along) !== long || (way !== 0 && Math.sign(along) !== way);
  });
  if (wrong >= 0)
    asked.problems.push(
      wrong === 0
        ? "lines[0].points[0]: the way drawn does not begin at the start"
        : `lines[0].points[${wrong}]: is not where step ${wrong} ends`,
    );
  else if (at.length - 1 > rule.steps)
    asked.problems.push(`lines[0].points: shows more than ${rule.steps} steps`);
  reads.add("lines[0]");
}

export function stepsApart(asked: Asked): Found | undefined {
  const { q, givens, problems } = asked;
  const before = problems.length;
  const want = oneOf(q.want, stepsWants, "question.want", problems);
  if (problems.length > before) return undefined;
  const takes = stepsGivens[want];
  for (const m of ["steps", "at", "up"])
    if (givens[m] !== undefined && !takes.includes(m))
      problems.push(`givens.${m}: ${want} does not take it; leave it out`);
  const first = int(givens.first, "givens.first", problems, 0, 100);
  const more = int(givens.add, "givens.add", problems, 0, 100);
  if (first + more === 0) problems.push("givens.first: every step is 0 long");
  const turns =
    givens.turns === undefined ? "free" : oneOf(givens.turns, turnsNames, "givens.turns", problems);
  const steps = takes.includes("steps")
    ? int(givens.steps, "givens.steps", problems, 1, mostSteps)
    : mostSteps;
  const reads = new Set<string>();
  const start = knownOf(
    givens.start === undefined ? [0, 0] : givens.start,
    "givens.start",
    asked,
    reads,
  );
  const at = takes.includes("at") ? knownOf(givens.at, "givens.at", asked, reads) : undefined;
  if (takes.includes("up")) int(givens.up, "givens.up", problems, -largestNumber, largestNumber);
  if (want === "end" && turns === "free")
    problems.push("givens.turns: free turns have many ends; say left, right or zigzag");
  if ((want === "places" || want === "across") && turns !== "free")
    problems.push(`givens.turns: ${want} is asked of free turns; told ones have one end`);
  if (problems.length > before || !start || !onPaper(asked)) return undefined;
  checkWay(asked, start, { first, more, turns, steps }, reads);
  if (problems.length > before) return undefined;

  const from = start.map(toNumber) as Place;
  const answer = (value: { number: number } | { truth: boolean }): Found => ({
    answer: value,
    reads: [...reads],
  });
  const stands = ([xs, ys]: [Set<number>, Set<number>]) =>
    xs.has(toNumber(at![0]) - from[0]) && ys.has(toNumber(at![1]) - from[1]);
  let taken = 0;
  let last: [Set<number>, Set<number>] = [new Set(), new Set()];
  for (const lines of reached(first, more, turns)) {
    taken++;
    last = lines;
    if (want === "least" && stands(lines)) return answer({ number: taken });
    if (taken === steps) break;
  }
  const [xs, ys] = last;
  if (want === "least")
    return {
      none: `no way of up to ${mostSteps} steps comes to (${at!.map(sayRat).join(", ")})`,
      reads: [...reads],
    };
  if (want === "can") return answer({ truth: stands(last) });
  if (want === "places") return answer({ number: xs.size * ys.size });
  if (want === "across") {
    if (!ys.has((givens.up as number) - from[1]))
      return {
        none: `no way of ${steps} steps ends at the height ${givens.up}`,
        reads: [...reads],
      };
    return answer({ number: Math.max(...xs) + from[0] });
  }
  return placeOf(
    [add(start[0], rat([...xs][0]!)), add(start[1], rat([...ys][0]!))],
    [...reads],
    problems,
  );
}
