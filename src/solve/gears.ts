import { type GearsScene, type Trains, trains, type Wheel } from "../kinds/gears.ts";
import { type Problems, text } from "../read.ts";
import { noScene, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions of which way the wheels of a picture of gears turn. Two
 * gears that mesh turn opposite ways, an open belt turns its two wheels the
 * same way and a crossed one opposite ways; a wheel joined to none of the
 * wheels an arrow pushes does not turn, nor does any wheel of a train with a
 * ring that locks. A gear is named by its id.
 *
 * - `turn-of`: which way the gear `of` turns — the one that shows "?", if of
 *   is left out —, a text: "clockwise", "anticlockwise" or "not at all".
 * - `same-way-as`: which other gears turn the way the gear `of` turns — the
 *   one that shows the arrow, if of is left out —, a text of their labels in
 *   the order of the scene, "C", "B and C", "B, C and D", or "none"; every
 *   gear needs a label of its own.
 * - `how-many-same-way`: how many other gears turn the way the gear `of`
 *   turns, as for same-way-as, a number.
 *
 * - `how-many-turn`: how many wheels of the picture turn at all, a number, 0
 *   where every train locks: those an arrow pushes, and every wheel joined to
 *   one by teeth or a belt; not a wheel joined to none that is pushed, nor
 *   any wheel of a train that locks, the pushed one too. It takes no members,
 *   reads every wheel and belt, and is refused with no arrow or with a "?".
 *
 * Each train shows one arrow at most, the way it is pushed, and the gear
 * asked about shows none: a second arrow would show what the question asks.
 * It takes no givens.
 */
export type GearsQuestion =
  | { ask: "turn-of"; of?: string }
  | { ask: "same-way-as" | "how-many-same-way"; of?: string }
  | { ask: "how-many-turn" };

const members = {
  "turn-of": ["of"],
  "same-way-as": ["of"],
  "how-many-same-way": ["of"],
  "how-many-turn": [],
} as const;

/** Which way a wheel turns. */
export type Spin = "clockwise" | "anticlockwise" | "not at all";

/** spins is which way each wheel turns: by the arrow of its train, or not at all. */
function spins(scene: GearsScene, train: Trains): Spin[] {
  return scene.gears.map((_, i) => {
    const root = train.root[i]!;
    const pushed = scene.gears.findIndex((w, k) => w.turn !== undefined && train.root[k] === root);
    if (pushed < 0 || train.locked.has(root)) return "not at all";
    const turn = scene.gears[pushed]!.turn!;
    if (train.side[i] === train.side[pushed]) return turn;
    return turn === "clockwise" ? "anticlockwise" : "clockwise";
  });
}

/** labelsOf words the labels of wheels as a list: "C", "B and C", "B, C and D". */
function labelsOf(wheels: readonly Wheel[]): string {
  const labels = wheels.map((w) => w.label!);
  if (labels.length === 0) return "none";
  if (labels.length === 1) return labels[0]!;
  return `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`;
}

function check(question: unknown, givens: unknown, scene: GearsScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const start = problems.length;
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (q.of !== undefined) text(q.of, "question.of", problems, 3);
  if (problems.length > start) return problems;
  if (!scene) {
    sceneless(ask, "a scene of gears", problems);
    return problems;
  }
  const gears = scene.gears;
  const asked = gears.findIndex((w) => w.ask === true);
  const arrows = gears.flatMap((w, i) => (w.turn !== undefined ? [i] : []));
  if (arrows.length === 0)
    problems.push("gears: no wheel shows an arrow, so nothing tells which way the train is pushed");
  const train = trains(scene);
  for (const i of arrows) {
    const first = arrows.find((k) => train.root[k] === train.root[i])!;
    if (first !== i)
      problems.push(
        `gears[${i}].turn: ${gears[i]!.id} shows the turn of its train again, after ${gears[first]!.id}, which is what a question asks; leave it out`,
      );
  }
  if (ask === "how-many-turn") {
    if (asked >= 0)
      problems.push(
        `gears[${asked}].ask: a question mark asks of one gear, and how-many-turn of all; leave it out`,
      );
    return problems;
  }
  let of: number;
  if (q.of !== undefined) of = gears.findIndex((w) => w.id === q.of);
  else if (ask === "turn-of") of = asked;
  else of = arrows.length === 1 ? arrows[0]! : -1;
  if (q.of !== undefined && of < 0)
    problems.push(`question.of: no wheel has the id ${String(q.of)}`);
  else if (of < 0)
    problems.push(
      ask === "turn-of"
        ? "question.of: name the gear by its id, for no gear shows a question mark"
        : "question.of: name the gear by its id, for the arrow is not on one gear alone",
    );
  if (problems.length > start) return problems;
  if (ask === "turn-of") {
    if (gears[of]!.turn !== undefined)
      problems.push(`question.of: ${gears[of]!.id} shows its arrow, so the picture answers`);
    if (asked >= 0 && asked !== of)
      problems.push(`question.of: the question mark stands on ${gears[asked]!.id}`);
    return problems;
  }
  if (asked >= 0)
    problems.push(
      `gears[${asked}].ask: a question mark asks of one gear, as turn-of does; leave it out`,
    );
  if (spins(scene, train)[of] === "not at all")
    problems.push(
      `question.of: ${gears[of]!.id} does not turn, so no gear turns the way it turns; ask turn-of`,
    );
  if (ask === "same-way-as") {
    const bare = gears.findIndex((w) => w.label === undefined);
    if (bare >= 0)
      problems.push(
        `question.ask: same-way-as names gears by their labels, and gears[${bare}] has none`,
      );
    else if (new Set(gears.map((w) => w.label)).size < gears.length)
      problems.push("question.ask: same-way-as names gears by their labels, and two share one");
  }
  return problems;
}

function solve(scene: GearsScene | undefined, question: GearsQuestion): Proof {
  if (!scene) return noScene;
  const gears = scene.gears;
  const reads = [
    ...gears.map((_, i) => `gears[${i}]`),
    ...(scene.belts ?? []).map((_, k) => `belts[${k}]`),
  ];
  const turns = spins(scene, trains(scene));
  if (question.ask === "how-many-turn")
    return solved({ number: turns.filter((t) => t !== "not at all").length }, reads);
  const of =
    question.of !== undefined
      ? gears.findIndex((w) => w.id === question.of)
      : question.ask === "turn-of"
        ? gears.findIndex((w) => w.ask === true)
        : gears.findIndex((w) => w.turn !== undefined);
  if (question.ask === "turn-of") return solved({ text: turns[of]! }, reads);
  const same = gears.filter((_, i) => i !== of && turns[i] === turns[of]);
  if (question.ask === "how-many-same-way") return solved({ number: same.length }, reads);
  return solved({ text: labelsOf(same) }, reads);
}

/** The facts of a picture of gears are its wheels, each where it stands, and its belts. */
function facts(scene: GearsScene): string[] {
  return [
    ...scene.gears.map((_, i) => `gears[${i}]`),
    ...(scene.belts ?? []).map((_, k) => `belts[${k}]`),
  ];
}

/** gearsSolver tells which way the wheels of a picture of gears turn: the questions of GearsQuestion. */
export const gearsSolver: Solver<GearsScene, GearsQuestion, Record<string, never>> = {
  name: "gears",
  kinds: ["gears"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
