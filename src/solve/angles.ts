import { turnOf } from "../kinds/angles-grid.ts";
import {
  askedLength,
  lengthOf,
  measure,
  type Sum,
  sumOf,
  wayRound,
} from "../kinds/angles-lengths.ts";
import {
  type AnglesScene,
  type At,
  angleOf,
  chase,
  checkAt,
  checkRef,
  cornerOf,
  degrees,
  type Expr,
  type Figure,
  figureOf,
  lettered,
  lettersOf,
  lineOf,
  type Ref,
} from "../kinds/angles-parts.ts";
import { type ClockScene, angles as handsOf } from "../kinds/clock.ts";
import { fixedBy, type Rat, sayRat, toNumber } from "../kinds/exact.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

type Scene = AnglesScene | ClockScene;

/**
 * The questions about angles. A figure of angles is chased the way the kind proves it: every
 * line turns by an unknown amount from where it is drawn, every mark and every regular shape
 * says something of those turns, and the sums round a point, along a line and in a triangle hold
 * whatever the turns are; an angle is settled when the marks leave it a single size. What that
 * leaves open may be settled by the lengths, by the equalities told under `length`: two equal angles
 * of a triangle give two equal sides, and the middle of the longest side of a right triangle is as
 * far from the right angle as from the ends, so a picture need not mark such sides with ticks.
 *
 * - `angle`: the size in degrees of the angle marked "?", or of the angle `at`, three lettered
 *   points with its corner in the middle, as ["A", "O", "B"], a number.
 * - `letter`: the size in degrees of the letter `of` that the labels use, as "x", a number.
 * - `sum`: the sum in degrees of the angles marked with arcs and no label — only those with
 *   `arcs` arcs, if it is given —, two of them or more, a number.
 *   On squared paper, `grid`, `angle` and `sum` are worked in whole numbers from the points, and
 *   refused where the answer is no whole multiple of 45°, for which a child has no number.
 * - `length`: how long the segment marked "?" in `lengths` is, or the segment `of`, two lettered
 *   points on one drawn line, as ["A", "B"], a whole number in the unit of the labels. These
 *   equalities are solved exactly: the labels; segments with the same ticks; the sides of a regular
 *   shape; the parts of a line add up; two angles of a triangle of drawn lines that the marks make
 *   equal, settled in size or not, have equal sides across from them; between two lines the marks
 *   make parallel, two others parallel to each other have equal parts — so the sides across from each
 *   other in a shape with two pairs of parallel sides are equal; the middle of the longest side of a
 *   right triangle is equally far from its three corners; and round a shape whose every angle is
 *   settled as a multiple of 60° the steps come back to the start. It takes givens.perimeter, the way
 *   round the scene's first shape, a whole number to 10 000, or none. Refused on squared paper, with
 *   neither a label with a number nor a perimeter, where one of them tells the answer itself, where
 *   the lengths contradict one another, and where the answer is no whole number. Left open, it is
 *   not proved and names no candidates.
 * - `perimeter`: the way round the corners `of`, 3 to 8 lettered points, each on a drawn line with
 *   the next and the last with the first, no three in turn on one line, a whole number; by the
 *   equalities, the givens and the refusals of `length`, and proved too where only the sum is settled.
 * - `sticks`, which reads no scene: equal sticks in a zigzag between two rails that meet at x
 *   degrees, the first along a rail from their corner, each next one from the end of the one before
 *   to the other rail, farther on. `want` "most": how many sticks fit, the largest n with
 *   (n − 1) × x below 90, a number. `want` "angle": the angle in degrees between stick number
 *   `stick`, from 2, and the rail ahead of the point where it begins, `stick` × x, a number; refused
 *   for a stick that does not fit. `want` "degrees": with how many whole degrees of x, 1 to 89, just
 *   givens.count sticks fit and no more, a number, which may be 0. Givens: `x`, 1 to 89, for "most"
 *   and "angle"; `count`, 2 to 20, for "degrees".
 * - `ring`: how many shapes like the drawn ones, the same regular shape each sharing a side with
 *   the next and two of them meeting at each corner inside, close a ring round a hole, a number:
 *   the hole's corners are a full turn less two corners of the shape, so the hole is a regular
 *   shape of 360 ÷ (2 × corner − 180) sides, and the ring as many shapes; "never", a text, when
 *   that is no whole number.
 * - `hands`: the angle between the hands of a clock of a scene of clocks, the smaller of the
 *   two, in degrees, a number; `clock` names the clock by its index or label, and may be left
 *   out when there is one. The hour hand moves on half a degree a minute.
 *
 * An angle, a letter or a sum the marks leave open is not proved, and names two of the sizes
 * it may have. The search is bounded by the figure: a system of at most one equation for each
 * mark, shape corner and pair of parallel or equal segments, in at most one unknown for each of
 * its twelve lines and each letter, and as many of lengths as its lines have pieces.
 */
export type AnglesQuestion =
  | { ask: "angle"; at?: At }
  | { ask: "letter"; of: string }
  | { ask: "sum"; arcs?: number }
  | { ask: "length"; of?: Ref }
  | { ask: "perimeter"; of: string[] }
  | { ask: "sticks"; want: "most" | "degrees" }
  | { ask: "sticks"; want: "angle"; stick: number }
  | { ask: "ring" }
  | { ask: "hands"; clock?: number | string };

/** What the statement adds to the picture; which a question takes is in AnglesQuestion. */
export type AnglesGivens = { perimeter?: number; x?: number; count?: number };

const members = {
  angle: ["at"],
  letter: ["of"],
  sum: ["arcs"],
  length: ["of"],
  perimeter: ["of"],
  sticks: ["want", "stick"],
  ring: [],
  hands: ["clock"],
} as const;

const isAsked = (s: AnglesScene, i: number) => s.angles?.[i]?.label === "?";

const wants = ["most", "angle", "degrees"] as const;

/** fits tells whether stick number n of a zigzag still fits between rails that meet at x degrees. */
const fits = (n: number, x: number) => (n - 1) * x < 90;

/** mostSticks is how many sticks of a zigzag fit between rails that meet at x degrees. */
const mostSticks = (x: number) => Math.ceil(90 / x);

/** checkSticks reads a question about a zigzag of equal sticks, which the statement tells whole. */
function checkSticks(q: Obj, givens: unknown, problems: Problems): void {
  const want = oneOf(q.want, wants, "question.want", problems);
  if (want !== "angle" && q.stick !== undefined)
    problems.push("question.stick: only angle names a stick; leave it out");
  const g = isObj(givens) ? givens : {};
  const needs = want === "degrees" ? "count" : "x";
  only(g, [needs], "givens", problems, `the givens of ${want}`);
  const before = problems.length;
  const given =
    needs === "x"
      ? int(g.x, "givens.x", problems, 1, 89)
      : int(g.count, "givens.count", problems, 2, 20);
  if (want !== "angle") return;
  const stick = int(q.stick, "question.stick", problems, 2, 90);
  if (problems.length === before && !fits(stick, given))
    problems.push(
      `question.stick: with ${given}° between the rails only ${mostSticks(given)} sticks fit`,
    );
}

function solveSticks(q: AnglesQuestion & { ask: "sticks" }, g: AnglesGivens): Proof {
  if (q.want === "angle") return solved({ number: q.stick * g.x! }, []);
  if (q.want === "most") return solved({ number: mostSticks(g.x!) }, []);
  let degrees = 0;
  for (let x = 1; x < 90; x++) if (fits(g.count!, x) && !fits(g.count! + 1, x)) degrees++;
  return solved({ number: degrees }, []);
}

/** checkPerimeter reads the way round the scene's first shape that a statement gives. */
function checkPerimeter(givens: unknown, s: AnglesScene, problems: Problems): void {
  if (givens === undefined) return;
  if (!isObj(givens)) {
    problems.push("givens: must be an object");
    return;
  }
  only(givens, ["perimeter"], "givens", problems, "the givens of a question of lengths");
  if (givens.perimeter === undefined) return;
  int(givens.perimeter, "givens.perimeter", problems, 1, largestNumber);
  if (!s.shapes) problems.push("givens.perimeter: is the way round the first shape; draw one");
}

/** checkCorners reads the corners of a way round: each lettered, joined to the next, and a corner. */
function checkCorners(of: unknown, fig: Figure, problems: Problems): void {
  const before = problems.length;
  const names = list(of, "question.of", problems, 3, 8) as string[];
  if (problems.length > before) return;
  if (new Set(names).size < names.length) problems.push("question.of: names a corner twice");
  const at = (k: number) => names[k % names.length]!;
  names.forEach((_, k) => {
    checkRef([at(k), at(k + 1)], fig, `question.of[${k}]`, problems);
  });
  if (problems.length > before) return;
  names.forEach((_, k) => {
    if (lineOf(fig, at(k), at(k + 1)) === lineOf(fig, at(k + 1), at(k + 2)))
      problems.push(`question.of: ${at(k + 1)} is no corner, for the line goes straight on there`);
  });
}

/** The pieces that a question of lengths adds up. */
function askedSum(s: AnglesScene, fig: Figure, q: { ask: string; of?: readonly string[] }): Sum {
  if (q.ask === "perimeter") return wayRound(fig, q.of!);
  return sumOf(fig, (q.of ?? s.lengths![askedLength(s)]!.of) as Ref);
}

/** toldSums are the pieces of every length told, each with the member that tells it. */
const toldSums = (s: AnglesScene, fig: Figure, perimeter: number | undefined): [string, Sum][] => [
  ...(s.lengths ?? []).flatMap((m, i): [string, Sum][] =>
    lengthOf(m.label) ? [[`lengths[${i}].label`, sumOf(fig, m.of)]] : [],
  ),
  ...(perimeter === undefined
    ? []
    : [["givens.perimeter", wayRound(fig, fig.shapes[0]!.names)] satisfies [string, Sum]]),
];

/** sameSum tells whether two sums are of the same pieces, in any order. */
const sameSum = (a: Sum, b: Sum): boolean => {
  const pieces = (sum: Sum) =>
    sum
      .map(([piece]) => piece)
      .sort()
      .join(" ");
  return pieces(a) === pieces(b);
};

/** checkLengthQuestion reads a question of lengths, and refuses lengths that contradict one another and an answer that is no whole number. */
function checkLengthQuestion(
  q: Obj,
  ask: string,
  givens: unknown,
  s: AnglesScene,
  problems: Problems,
) {
  if (s.grid) {
    problems.push(
      `scene.grid: ${ask} reads the lengths a figure tells, and squared paper shows them all`,
    );
    return;
  }
  const fig = figureOf(s as unknown as Obj, [])!;
  checkPerimeter(givens, s, problems);
  if (ask === "perimeter") checkCorners(q.of, fig, problems);
  else if (q.of !== undefined) checkRef(q.of, fig, "question.of", problems);
  else if (askedLength(s) < 0)
    problems.push('question.of: name the segment, or mark it "?" in lengths');
  const g = (givens ?? {}) as AnglesGivens;
  if (g.perimeter === undefined && !(s.lengths ?? []).some((m) => lengthOf(m.label)))
    problems.push(
      `question.ask: ${ask} needs a length to start from: a label in lengths, or givens.perimeter`,
    );
  if (problems.length > 0) return;
  const asked = askedSum(s, fig, q as { ask: string });
  for (const [path, told] of toldSums(s, fig, g.perimeter))
    if (sameSum(asked, told)) problems.push(`${path}: tells what the question asks`);
  if (problems.length > 0) return;
  const { lengths, broken } = measure(s, fig, g.perimeter);
  if (broken) {
    problems.push(`${broken.path}: ${broken.says}`);
    return;
  }
  const v: Rat | undefined = fixedBy(lengths, asked);
  if (v && v.d !== 1n) problems.push(`question.ask: the answer is ${sayRat(v)}, no whole number`);
}

/** checkTurn refuses angles on squared paper whose sum is no whole multiple of 45°. */
function checkTurn(fig: Figure, angles: readonly At[], problems: Problems): void {
  const { degrees: sum, eighths } = turnOf(fig, angles);
  if (!eighths)
    problems.push(
      `question.ask: on squared paper the answer must be a whole multiple of 45°, and it is about ${degrees(sum)}°`,
    );
}

/** summed are the indexes of the marks a sum adds: arcs and no label, with arcs arcs if given. */
function summed(s: AnglesScene, arcs: number | undefined): number[] {
  return (s.angles ?? []).flatMap((m, i) =>
    m.label === undefined && !m.right && (arcs === undefined || (m.arcs ?? 1) === arcs) ? [i] : [],
  );
}

/** sharesSide tells whether two shapes of a figure have a side in common. */
function sharesSide(a: readonly string[], b: readonly string[]): boolean {
  const sides = (names: readonly string[]) =>
    names.map((p, k) => [p, names[(k + 1) % names.length]!] as const);
  return sides(a).some(([p, q]) =>
    sides(b).some(([u, v]) => (p === u && q === v) || (p === v && q === u)),
  );
}

function checkRing(fig: Figure, problems: Problems): void {
  const kinds = new Set(fig.shapes.map((sh) => sh.regular));
  if (fig.shapes.length < 2 || kinds.has(undefined) || kinds.size > 1) {
    problems.push(
      "question.ask: ring needs two shapes or more, all the same regular shape, as the start of the ring",
    );
    return;
  }
  fig.shapes.forEach((sh, i) => {
    if (!fig.shapes.some((other, j) => j !== i && sharesSide(sh.names, other.names)))
      problems.push(
        `shapes[${i}]: shares no side with another shape; a ring joins them side to side`,
      );
  });
}

function checkClock(q: Obj, s: ClockScene, problems: Problems): void {
  if (q.clock === undefined && s.clocks.length > 1) {
    problems.push("question.clock: name the clock, by its index or its label");
    return;
  }
  const at =
    q.clock === undefined
      ? 0
      : refOf(
          q.clock,
          s.clocks.map((c) => c.label),
          "clocks",
          "question.clock",
          problems,
        );
  if (at !== undefined && s.clocks[at]!.ask)
    problems.push(`question.clock: clocks[${at}] asks its time and shows no hands`);
}

function checkFigureQuestion(q: Obj, ask: string, s: AnglesScene, problems: Problems): void {
  const fig = figureOf(s as unknown as Obj, [])!;
  switch (ask) {
    case "angle": {
      const marked = (s.angles ?? []).find((_, i) => isAsked(s, i))?.at;
      const at = q.at === undefined ? marked : checkAt(q.at, fig, "question.at", problems);
      if (q.at === undefined && !marked)
        problems.push('question.at: name the angle, or mark it "?" in the scene');
      if (s.grid && at) checkTurn(fig, [at], problems);
      return;
    }
    case "letter": {
      const letters = lettersOf(s);
      if (letters.length === 0)
        problems.push("question.ask: letter asks a letter, and no label uses one");
      else if (typeof q.of !== "string" || !letters.includes(q.of))
        problems.push(`question.of: must be a letter the labels use: ${letters.join(", ")}`);
      return;
    }
    case "sum": {
      if (q.arcs !== undefined) int(q.arcs, "question.arcs", problems, 1, 3);
      const arcs = typeof q.arcs === "number" ? q.arcs : undefined;
      if (summed(s, arcs).length < 2)
        problems.push("question.ask: sum adds two angles or more marked with arcs and no label");
      else if (s.grid)
        checkTurn(
          fig,
          summed(s, arcs).map((i) => s.angles![i]!.at),
          problems,
        );
      return;
    }
    default:
      checkRing(fig, problems);
  }
}

function check(question: unknown, givens: unknown, scene: Scene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "sticks") {
    if (scene) problems.push("scene: sticks reads no scene; the statement tells the zigzag");
    checkSticks(q, givens, problems);
    return problems;
  }
  const long = ask === "length" || ask === "perimeter";
  if (!long) noGivens(givens, problems);
  if (!scene) {
    sceneless(ask, ask === "hands" ? "a scene of clocks" : "a figure of angles", problems);
    return problems;
  }
  if (ask === "hands") {
    if (scene.kind !== "clock") problems.push("question.ask: hands reads a scene of clocks");
    else checkClock(q, scene, problems);
  } else if (scene.kind !== "angles")
    problems.push(`question.ask: ${ask} reads a figure of angles, and the scene is of clocks`);
  else if (long) checkLengthQuestion(q, ask, givens, scene, problems);
  else checkFigureQuestion(q, ask, scene, problems);
  return problems;
}

/**
 * The facts of a figure: each line, each shape, each group of parallel or equal segments, each mark
 * and each length; and, on squared paper, each lettered point on no line, which no question about
 * angles reads.
 */
function facts(scene: Scene): string[] {
  if (scene.kind === "clock") return scene.clocks.map((_, i) => `clocks[${i}]`);
  const at = (name: string, xs: readonly unknown[] | undefined) =>
    (xs ?? []).map((_, i) => `${name}[${i}]`);
  const lines = scene.grid ? figureOf(scene as unknown as Obj, [])!.lines : [];
  const alone = scene.grid
    ? Object.keys(scene.points).filter(
        (p) => lettered.test(p) && !lines.some((l) => l.points.includes(p)),
      )
    : [];
  return [
    ...alone.map((p) => `points.${p}`),
    ...at("lines", scene.lines),
    ...at("shapes", scene.shapes),
    ...at("parallel", scene.parallel),
    ...at("equal", scene.equal),
    ...at("angles", scene.angles),
    ...at("lengths", scene.lengths),
  ];
}

/**
 * settle answers with the size the marks give an expression — by the chase of the angles alone, and
 * where that leaves it open by the lengths too, which are read only then —, or names two of the sizes
 * it may have: the one drawn, and the one the first line still free turned by ten degrees makes.
 */
function settle(what: string, expr: Expr, s: AnglesScene, reads: string[]): Proof {
  const fig = figureOf(s as unknown as Obj, [])!;
  const plain = chase(s, fig).system;
  const alone = plain.value(expr);
  if (alone !== undefined) return solved({ number: degrees(alone) }, reads);
  // Marks that no figure has, which the check passes where the angle it shows is settled, prove nothing here.
  const both = measure(s, fig);
  const system = both.broken ? plain : both.system;
  const v = system.value(expr);
  if (v !== undefined)
    return solved({ number: degrees(v) }, [
      ...reads,
      ...facts(s).filter((f) => f.startsWith("lengths[")),
    ]);
  const r = system.reduce(expr);
  const [, w] = [...r.c][0]!;
  const turn = r.base + 10 * w > 0 ? 10 : -10;
  return unsolved(
    `the marks leave ${what} open: it is drawn ${degrees(r.base)}°, and the lines may turn`,
    reads,
    [{ number: degrees(r.base) }, { number: degrees(r.base + turn * w) }],
  );
}

function solve(
  scene: Scene | undefined,
  question: AnglesQuestion,
  givens: AnglesGivens | undefined,
): Proof {
  if (question.ask === "sticks") return solveSticks(question, givens!);
  if (!scene) return noScene;
  if (scene.kind === "clock") {
    if (question.ask !== "hands") return unsolved("a scene of clocks shows no figure", []);
    const s = scene;
    const at =
      question.clock === undefined
        ? 0
        : typeof question.clock === "number"
          ? question.clock
          : s.clocks.findIndex((c) => c.label === question.clock);
    const { hour, minute } = handsOf(s.clocks[at]!.time!);
    const d = Math.abs(hour - minute) % 360;
    return solved({ number: degrees(Math.min(d, 360 - d)) }, [`clocks[${at}]`]);
  }
  const s = scene;
  const every = facts(s);
  const all = every.filter((f) => !/^(points\.|lengths\[)/.test(f));
  // A question that answers no "?" leaves its mark unread, so that the gate refuses a picture that asks another thing.
  const asked = all.filter(
    (f) => !(s.angles ?? []).some((_, i) => isAsked(s, i) && f === `angles[${i}]`),
  );
  const fig = figureOf(s as unknown as Obj, [])!;
  switch (question.ask) {
    case "angle": {
      const marked = (s.angles ?? []).findIndex((_, i) => isAsked(s, i));
      const at = question.at ?? s.angles![marked]!.at;
      if (s.grid)
        return solved(
          { number: turnOf(fig, [at]).degrees },
          question.at === undefined ? all : asked,
        );
      return settle(
        `angle ${at.join("")}`,
        angleOf(fig, at)!.expr,
        s,
        question.at === undefined ? all : asked,
      );
    }
    case "letter":
      return settle(
        `the letter ${question.of}`,
        { c: new Map([[question.of, 1]]), base: 0 },
        s,
        asked,
      );
    case "sum": {
      if (s.grid) {
        const marks = summed(s, question.arcs).map((i) => s.angles![i]!.at);
        return solved({ number: turnOf(fig, marks).degrees }, asked);
      }
      const c = new Map<string, number>();
      let base = 0;
      for (const i of summed(s, question.arcs)) {
        const e = angleOf(fig, s.angles![i]!.at)!.expr;
        base += e.base;
        for (const [v, w] of e.c) c.set(v, (c.get(v) ?? 0) + w);
      }
      return settle("the sum", { c, base }, s, asked);
    }
    case "length":
    case "perimeter": {
      const shown = askedLength(s);
      const own = question.of === undefined;
      const reads = [
        ...asked,
        ...every.filter((f) => f.startsWith("lengths[") && (own || f !== `lengths[${shown}]`)),
      ];
      const { lengths } = measure(s, fig, givens?.perimeter);
      const v = fixedBy(lengths, askedSum(s, fig, question));
      return v
        ? solved({ number: toNumber(v) }, reads)
        : unsolved("the marks and the lengths leave it open", reads);
    }
    case "ring": {
      const reads = all.filter((f) => f.startsWith("shapes["));
      const turn = 2 * cornerOf(fig.shapes[0]!.regular!) - 180;
      const k = 360 / turn;
      if (turn > 0 && Math.abs(k - Math.round(k)) < 1e-9)
        return solved({ number: Math.round(k) }, reads);
      return solved({ text: "never" }, reads);
    }
    default:
      return unsolved("a figure of angles shows no clock", asked);
  }
}

/** anglesSolver answers the questions of AnglesQuestion about figures of angles and clock hands. */
export const anglesSolver: Solver<Scene, AnglesQuestion, AnglesGivens | undefined> = {
  name: "angles",
  kinds: ["angles", "clock"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
