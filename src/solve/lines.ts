import {
  answersOf,
  askedSlot,
  crossingsOf,
  hundredths,
  type LinesScene,
  placesOf,
  slotsOf,
  sumLines,
  throughOf,
  tries,
} from "../kinds/lines.ts";
import { distance, relabellings, rowsOf } from "../kinds/lines-parts.ts";
import { contentOf, numberOf } from "../kinds/magic-parts.ts";
import { int, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions of points and lines: of slots that must add up along their lines, and of the
 * points' places and the lines drawn through them.
 *
 * - `slot`: the number of the slot that shows "?", a number.
 * - `sum`: the sum every line with no tag of its own adds up to, a number — the "?" the picture
 *   writes beneath it, or the one sum the lines share.
 * - `least-sum`, `most-sum`: the least and the greatest sum the lines can share, a number.
 * - `count-fillings`: how many ways there are to fill the open slots so that every line adds up,
 *   a number.
 * - `possible`: whether the open slots can be filled so that every line adds up — to `sum`, when
 *   the question names one —, a truth.
 * - `count-rows`: how many straight rows the points make, of `least` points at least or of
 *   `exactly` so many, each row the greatest set of points on its line, a number.
 * - `count-crossings`: how many pairs of the straight lines drawn cross, away from the points, a
 *   number.
 * - `crosses`: how many of the other straight lines the line `of`, by its index, crosses, a number.
 * - `count-relabellings`: how many ways there are to move the points among their places so that
 *   the points of each line drawn stay the points of a line, the picture as it is among them, a
 *   number.
 * - `count-pairs`: how many pairs of points stand `distance` apart, in steps of the grid, a number.
 *
 * The slots take their values as the kind has them: a slot that shows a number keeps it; an open
 * slot takes a card of the pool, each card once, or with no pool any whole number from 0 up to
 * the least known sum of its lines. The search tries every way to fill the open slots, slot by
 * slot, pruning a line that passes its sum, and stops after 1000000 tries; moving the points
 * among their places tries places on as many lines alone, and stops after 1000000 tries too.
 * Rows try every pair of points once, and crossings every pair of lines.
 */
export type LinesQuestion =
  | { ask: "slot" }
  | { ask: "sum" }
  | { ask: "least-sum" | "most-sum" | "count-fillings" }
  | { ask: "possible"; sum?: number }
  | { ask: "count-rows"; least?: number; exactly?: number }
  | { ask: "count-crossings" }
  | { ask: "crosses"; of: number }
  | { ask: "count-relabellings" }
  | { ask: "count-pairs"; distance: number };

const members = {
  slot: [],
  sum: [],
  "least-sum": [],
  "most-sum": [],
  "count-fillings": [],
  possible: ["sum"],
  "count-rows": ["least", "exactly"],
  "count-crossings": [],
  crosses: ["of"],
  "count-relabellings": [],
  "count-pairs": ["distance"],
} as const;
type Ask = keyof typeof members;

const fills: readonly Ask[] = [
  "slot",
  "sum",
  "least-sum",
  "most-sum",
  "count-fillings",
  "possible",
];

/** The most points the moves among places are tried for. */
const mostMoved = 12;

function checkFills(ask: Ask, q: Record<string, unknown>, s: LinesScene, problems: Problems) {
  const asked = askedSlot(s);
  const sumAsked = typeof s.sum === "object";
  if (
    sumLines(s).length === 0 ||
    (s.sum === undefined && !(s.lines ?? []).some((l) => l.sum !== undefined))
  ) {
    problems.push(
      `question.ask: ${ask} fills slots that add up along lines, and the picture has none`,
    );
    return;
  }
  if (ask === "slot" && asked === undefined)
    problems.push('question.ask: slot asks the slot that shows "?", and the picture shows none');
  if (ask !== "slot" && asked !== undefined)
    problems.push(`points[${asked}].slot: the picture asks "?" here; ask slot`);
  if (sumAsked && ask !== "sum") problems.push('sum: the picture asks the sum "?"; ask sum');
  if (ask === "sum" && typeof s.sum !== "object" && s.sum !== "equal")
    problems.push(
      "question.ask: sum asks the sum the lines share, and the picture shows it or has none",
    );
  if ((ask === "least-sum" || ask === "most-sum") && s.sum !== "equal")
    problems.push(
      `question.ask: ${ask} compares the sums the lines may share; the picture's sum must be "equal"`,
    );
  if (ask === "possible" && q.sum !== undefined) {
    int(q.sum, "question.sum", problems, 0, 9999);
    if (s.sum !== "equal")
      problems.push('question.sum: names the sum to reach, and only a sum "equal" leaves it open');
  }
}

function check(question: unknown, givens: unknown, scene: LinesScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of lines", problems);
    return problems;
  }
  if (fills.includes(ask)) {
    checkFills(ask, q, scene, problems);
    return problems;
  }
  if (askedSlot(scene) !== undefined || typeof scene.sum === "object")
    problems.push(`question.ask: ${ask} reads the places, and the picture asks a "?" of its slots`);
  const lines = scene.lines ?? [];
  const straight = lines.filter((l) => !l.circle).length;
  if (ask === "count-rows") {
    const by = ["least", "exactly"].filter((m) => q[m] !== undefined);
    if (by.length !== 1) problems.push("question: count-rows takes least or exactly, one of them");
    for (const m of by) int(q[m], `question.${m}`, problems, 2, scene.points.length);
  }
  if (ask === "count-crossings" && straight < 2)
    problems.push("question.ask: count-crossings needs two straight lines or more");
  if (ask === "crosses") {
    int(q.of, "question.of", problems, 0, lines.length - 1);
    if (typeof q.of === "number" && lines[q.of]?.circle)
      problems.push(`question.of: lines[${q.of}] is a circle; crosses counts straight lines`);
  }
  if (ask === "count-relabellings") {
    if (lines.length === 0)
      problems.push("question.ask: count-relabellings keeps lines, and none is drawn");
    if (scene.points.length > mostMoved)
      problems.push(`question.ask: count-relabellings moves at most ${mostMoved} points`);
  }
  if (ask === "count-pairs") {
    const d = q.distance;
    if (typeof d !== "number" || d <= 0 || d > 30 || !hundredths(d))
      problems.push(
        "question.distance: must be a number above 0 and up to 30, with at most two decimals",
      );
  }
  return problems;
}

/** fillReads is what every question of filling reads: the slots, their lines, the sums, the pool. */
function fillReads(s: LinesScene): string[] {
  const lines = s.lines ?? [];
  return [
    ...slotsOf(s).map((i) => `points[${i}].slot`),
    ...sumLines(s).flatMap((k) => [
      `lines[${k}].through`,
      ...(lines[k]!.sum !== undefined ? [`lines[${k}].sum`] : []),
    ]),
    ...(s.sum !== undefined ? ["sum"] : []),
    ...(s.pool ? ["pool"] : []),
  ];
}

const stoppedWhy = `the search stopped after ${tries} tries`;

function solveFill(s: LinesScene, question: LinesQuestion): Proof {
  const reads = fillReads(s);
  const slots = slotsOf(s);
  if (question.ask === "slot" || question.ask === "sum") {
    const at = question.ask === "slot" ? slots.indexOf(askedSlot(s)!) : -1;
    const found = answersOf(s, (f) => (at >= 0 ? f.values[at] : f.shared));
    if (found.stopped) return unsolved(stoppedWhy, reads);
    const values = [...found.values].sort((a, b) => a - b);
    if (values.length === 0)
      return unsolved("no way to fill the slots makes every line add up", reads);
    if (values.length > 1)
      return unsolved(
        `the picture allows each of ${values.join(", ")}`,
        reads,
        values.map((number) => ({ number })),
      );
    return solved({ number: values[0]! }, reads);
  }
  const sum = question.ask === "possible" ? question.sum : undefined;
  const found = answersOf(s, (f) => f.shared, sum);
  if (found.stopped) return unsolved(stoppedWhy, reads);
  if (question.ask === "possible") return solved({ truth: found.count > 0 }, reads);
  if (question.ask === "count-fillings") return solved({ number: found.count }, reads);
  if (found.count === 0) return unsolved("no way to fill the slots makes every line add up", reads);
  const sums = [...found.values];
  return solved(
    { number: question.ask === "least-sum" ? Math.min(...sums) : Math.max(...sums) },
    reads,
  );
}

function solve(scene: LinesScene | undefined, question: LinesQuestion): Proof {
  if (!scene) return noScene;
  if ((fills as readonly string[]).includes(question.ask)) return solveFill(scene, question);
  const places = placesOf(scene);
  const at = scene.points.map((_, i) => `points[${i}].at`);
  const drawn = (scene.lines ?? []).map((_, k) => `lines[${k}].through`);
  switch (question.ask) {
    case "count-rows": {
      const rows = rowsOf(places, question.least ?? question.exactly!);
      const count =
        question.exactly === undefined
          ? rows.length
          : rows.filter((r) => r.length === question.exactly).length;
      return solved({ number: count }, at);
    }
    case "count-crossings":
      return solved({ number: crossingsOf(scene).length }, [...at, ...drawn]);
    case "crosses": {
      const of = question.of;
      return solved(
        { number: crossingsOf(scene).filter(([k, j]) => k === of || j === of).length },
        [...at, ...drawn],
      );
    }
    case "count-relabellings": {
      const found = relabellings(scene.points.length, throughOf(scene), tries);
      if (found.stopped) return unsolved(stoppedWhy, drawn);
      return solved({ number: found.ways }, drawn);
    }
    default: {
      const d = (question as { distance: number }).distance;
      let count = 0;
      places.forEach((p, i) => {
        for (const q of places.slice(i + 1)) if (Math.abs(distance(p, q) - d) < 1e-6) count++;
      });
      return solved({ number: count }, at);
    }
  }
}

/** The facts of lines are the numbers its slots show, its sums and its cards. */
function facts(scene: LinesScene): string[] {
  return [
    ...scene.points.flatMap((p, i) =>
      p.slot !== undefined && numberOf(p.slot) !== undefined && !contentOf(p.slot).ask
        ? [`points[${i}].slot`]
        : [],
    ),
    ...(scene.lines ?? []).flatMap((l, k) => (l.sum !== undefined ? [`lines[${k}].sum`] : [])),
    ...(typeof scene.sum === "number" ? ["sum"] : []),
    ...(scene.pool ?? []).map((_, i) => `pool[${i}]`),
  ];
}

/** linesSolver answers the questions of LinesQuestion about points, lines and slots. */
export const linesSolver: Solver<LinesScene, LinesQuestion, Record<string, never>> = {
  name: "lines",
  kinds: ["lines"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
