import type { GaugesScene, Laid } from "../kinds/gauges.ts";
import { type Problems, text } from "../read.ts";
import { noScene, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about things laid along rulers, whole or broken pieces of
 * one. A thing's length is the mark at its right end take the mark at its
 * left end, in its ruler's unit: the gaps between the marks, never the
 * number at its end.
 *
 * - `length`: how long the thing `object` is, by its label, a number; left
 *   out when the scene shows one thing. A thing laid from the mark 0 is
 *   refused, for its end mark is its length.
 * - `longer-by`: how much longer the thing `a` is than the thing `b`, on one
 *   ruler or on two of the same unit, a number; `a` must be the longer.
 * - `longest`, `shortest`: the label of the longest or the shortest thing of
 *   every ruler, a text; every thing has a label of its own, and a tie is
 *   refused. A ruler lays up to five things, so five options are five labels,
 *   or four and a text no label is, as "They are all as long".
 *
 * A question reads the things it measures and the scale of each one's
 * ruler; a thing it does not measure is a fact the task does not need. The
 * scene is of rulers alone, and the solver takes no givens.
 */
export type GaugesQuestion =
  | { ask: "length"; object?: string }
  | { ask: "longer-by"; a: string; b: string }
  | { ask: "longest" }
  | { ask: "shortest" };

const members = {
  length: ["object"],
  "longer-by": ["a", "b"],
  longest: [],
  shortest: [],
} as const;

type Thing = { laid: Laid; ruler: number; at: string; unit: string };

/** thingsOf lists every thing of every ruler, with its path and its ruler's unit. */
function thingsOf(scene: GaugesScene): Thing[] {
  return scene.gauges.flatMap((g, i) =>
    (g.objects ?? []).map((laid, j) => ({
      laid,
      ruler: i,
      at: `gauges[${i}].objects[${j}]`,
      unit: g.unit ?? "",
    })),
  );
}

const lengthOf = (t: Thing) => t.laid.to - t.laid.from;

/** find gives the one thing of a label, or records why there is none. */
function find(
  things: readonly Thing[],
  label: unknown,
  path: string,
  problems: Problems,
): Thing | undefined {
  const before = problems.length;
  text(label, path, problems, 3);
  if (problems.length > before) return undefined;
  const found = things.filter((t) => t.laid.label === label);
  if (found.length === 1) return found[0];
  problems.push(
    found.length === 0
      ? `${path}: no thing is labelled ${label as string}`
      : `${path}: ${found.length} things are labelled ${label as string}`,
  );
  return undefined;
}

/** measured gives the things a checked question measures. */
function measured(scene: GaugesScene, question: GaugesQuestion): Thing[] {
  const things = thingsOf(scene);
  const by = (label: string | undefined) => things.find((t) => t.laid.label === label)!;
  if (question.ask === "length")
    return [question.object === undefined ? things[0]! : by(question.object)];
  if (question.ask === "longer-by") return [by(question.a), by(question.b)];
  return things;
}

function check(question: unknown, givens: unknown, scene: GaugesScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of gauges, the rulers", problems);
    return problems;
  }
  if (scene.instrument !== "ruler") {
    problems.push(`instrument: ${ask} measures things along a ruler, not ${scene.instrument}s`);
    return problems;
  }
  const things = thingsOf(scene);
  if (things.length === 0) {
    problems.push("gauges: no thing lies along a ruler; give a ruler objects");
    return problems;
  }
  if (ask === "length") {
    let thing: Thing | undefined;
    if (q.object !== undefined) thing = find(things, q.object, "question.object", problems);
    else if (things.length > 1)
      problems.push(
        `question.object: the rulers hold ${things.length} things; name the one measured by its label`,
      );
    else thing = things[0];
    if (thing?.laid.from === 0)
      problems.push(
        `${thing.at}.from: lies from the mark 0, so the mark at its end is its length; lay it from another mark`,
      );
  }
  if (ask === "longer-by") {
    const a = find(things, q.a, "question.a", problems);
    const b = find(things, q.b, "question.b", problems);
    if (a && b) {
      if (a === b) problems.push("question.b: is the thing a; compare two things");
      else if (a.unit !== b.unit)
        problems.push(
          `question.b: its ruler is in ${b.unit || "no unit"}, and a's in ${a.unit || "no unit"}`,
        );
      else if (lengthOf(a) <= lengthOf(b))
        problems.push(
          `question.a: is ${lengthOf(a)} long and b ${lengthOf(b)}; a must be the longer`,
        );
    }
  }
  if (ask === "longest" || ask === "shortest") {
    if (things.length < 2) problems.push(`gauges: ${ask} compares two things or more`);
    const bare = things.find((t) => t.laid.label === undefined);
    if (bare) problems.push(`${bare.at}.label: ${ask} names a thing by its label; give it one`);
    else if (new Set(things.map((t) => t.laid.label)).size < things.length)
      problems.push(`gauges: ${ask} names a thing by its label, and two things share one`);
    if (new Set(things.map((t) => t.unit)).size > 1)
      problems.push(`gauges: the rulers are in different units; ${ask} compares lengths in one`);
    const sign = ask === "longest" ? 1 : -1;
    const best = Math.max(...things.map((t) => sign * lengthOf(t)));
    const top = things.filter((t) => sign * lengthOf(t) === best);
    if (top.length > 1)
      problems.push(
        `gauges: ${top.map((t) => t.at).join(" and ")} are the ${ask} alike; ${ask} has one answer`,
      );
  }
  return problems;
}

/** The facts of rulers: each thing laid along one. */
function facts(scene: GaugesScene): string[] {
  return thingsOf(scene).map((t) => t.at);
}

function solve(scene: GaugesScene | undefined, question: GaugesQuestion): Proof {
  if (!scene) return noScene;
  const things = measured(scene, question);
  const reads = [
    ...new Set(
      things.flatMap((t) => [
        `gauges[${t.ruler}].from`,
        `gauges[${t.ruler}].to`,
        `gauges[${t.ruler}].unit`,
        t.at,
      ]),
    ),
  ];
  if (question.ask === "length") return solved({ number: lengthOf(things[0]!) }, reads);
  if (question.ask === "longer-by")
    return solved({ number: lengthOf(things[0]!) - lengthOf(things[1]!) }, reads);
  const sign = question.ask === "longest" ? 1 : -1;
  const best = things.reduce(
    (m, t) => (sign * lengthOf(t) > sign * lengthOf(m) ? t : m),
    things[0]!,
  );
  return solved({ text: best.laid.label! }, reads);
}

/** gaugesSolver measures things laid along rulers: the questions of GaugesQuestion. */
export const gaugesSolver: Solver<GaugesScene, GaugesQuestion, Record<string, never>> = {
  name: "gauges",
  kinds: ["gauges"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
