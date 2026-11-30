import {
  type AnglesScene,
  type At,
  angleOf,
  chase,
  checkAt,
  cornerOf,
  degrees,
  type Expr,
  type Figure,
  figureOf,
  lettersOf,
} from "../kinds/angles-parts.ts";
import { type ClockScene, angles as handsOf } from "../kinds/clock.ts";
import { int, type Obj, type Problems } from "../read.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

type Scene = AnglesScene | ClockScene;

/**
 * The questions about angles. A figure of angles is chased the way the kind proves it: every
 * line turns by an unknown amount from where it is drawn, every mark and every regular shape
 * says something of those turns, and the sums round a point, along a line and in a triangle hold
 * whatever the turns are; an angle is settled when the marks leave it a single size.
 *
 * - `angle`: the size in degrees of the angle marked "?", or of the angle `at`, three lettered
 *   points with its corner in the middle, as ["A", "O", "B"], a number.
 * - `letter`: the size in degrees of the letter `of` that the labels use, as "x", a number.
 * - `sum`: the sum in degrees of the angles marked with arcs and no label — only those with
 *   `arcs` arcs, if it is given —, two of them or more, a number.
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
 * its twelve lines and each letter.
 */
export type AnglesQuestion =
  | { ask: "angle"; at?: At }
  | { ask: "letter"; of: string }
  | { ask: "sum"; arcs?: number }
  | { ask: "ring" }
  | { ask: "hands"; clock?: number | string };

const members = {
  angle: ["at"],
  letter: ["of"],
  sum: ["arcs"],
  ring: [],
  hands: ["clock"],
} as const;

const isAsked = (s: AnglesScene, i: number) => s.angles?.[i]?.label === "?";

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
    case "angle":
      if (q.at !== undefined) checkAt(q.at, fig, "question.at", problems);
      else if (!(s.angles ?? []).some((_, i) => isAsked(s, i)))
        problems.push('question.at: name the angle, or mark it "?" in the scene');
      return;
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
  noGivens(givens, problems);
  if (!scene) {
    sceneless(ask, ask === "hands" ? "a scene of clocks" : "a figure of angles", problems);
    return problems;
  }
  if (ask === "hands") {
    if (scene.kind !== "clock") problems.push("question.ask: hands reads a scene of clocks");
    else checkClock(q, scene, problems);
  } else if (scene.kind !== "angles")
    problems.push(`question.ask: ${ask} reads a figure of angles, and the scene is of clocks`);
  else checkFigureQuestion(q, ask, scene, problems);
  return problems;
}

/** The facts of a figure: each line, each shape, each group of parallel or equal segments, each mark. */
function facts(scene: Scene): string[] {
  if (scene.kind === "clock") return scene.clocks.map((_, i) => `clocks[${i}]`);
  const at = (name: string, xs: readonly unknown[] | undefined) =>
    (xs ?? []).map((_, i) => `${name}[${i}]`);
  return [
    ...at("lines", scene.lines),
    ...at("shapes", scene.shapes),
    ...at("parallel", scene.parallel),
    ...at("equal", scene.equal),
    ...at("angles", scene.angles),
  ];
}

/**
 * settle answers with the size the marks give an expression, or names two of the sizes it may
 * have: the one drawn, and the one the first line still free turned by ten degrees makes.
 */
function settle(what: string, expr: Expr, s: AnglesScene, reads: string[]): Proof {
  const fig = figureOf(s as unknown as Obj, [])!;
  const { system } = chase(s, fig);
  const v = system.value(expr);
  if (v !== undefined) return solved({ number: degrees(v) }, reads);
  const r = system.reduce(expr);
  const [, w] = [...r.c][0]!;
  const turn = r.base + 10 * w > 0 ? 10 : -10;
  return unsolved(
    `the marks leave ${what} open: it is drawn ${degrees(r.base)}°, and the lines may turn`,
    reads,
    [{ number: degrees(r.base) }, { number: degrees(r.base + turn * w) }],
  );
}

function solve(scene: Scene | undefined, question: AnglesQuestion): Proof {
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
  const all = facts(s);
  // A question that answers no "?" leaves its mark unread, so that the gate refuses a picture that asks another thing.
  const asked = all.filter(
    (f) => !(s.angles ?? []).some((_, i) => isAsked(s, i) && f === `angles[${i}]`),
  );
  const fig = figureOf(s as unknown as Obj, [])!;
  switch (question.ask) {
    case "angle": {
      const marked = (s.angles ?? []).findIndex((_, i) => isAsked(s, i));
      const at = question.at ?? s.angles![marked]!.at;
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
      const c = new Map<string, number>();
      let base = 0;
      for (const i of summed(s, question.arcs)) {
        const e = angleOf(fig, s.angles![i]!.at)!.expr;
        base += e.base;
        for (const [v, w] of e.c) c.set(v, (c.get(v) ?? 0) + w);
      }
      return settle("the sum", { c, base }, s, asked);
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
export const anglesSolver: Solver<Scene, AnglesQuestion> = {
  name: "angles",
  kinds: ["angles", "clock"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
