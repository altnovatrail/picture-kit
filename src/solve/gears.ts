import { type Direction, directions, type GearsScene, type Wheel } from "../kinds/gears.ts";
import { type Problems, text } from "../read.ts";
import { noScene, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, noGivens } from "./question.ts";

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
 * Each train shows one arrow at most, the way it is pushed, and the gear
 * asked about shows none: a second arrow would show what the question asks.
 * It takes no givens.
 */
export type GearsQuestion =
  | { ask: "turn-of"; of?: string }
  | { ask: "same-way-as" | "how-many-same-way"; of?: string };

const members = {
  "turn-of": ["of"],
  "same-way-as": ["of"],
  "how-many-same-way": ["of"],
} as const;

/** Which way a wheel turns. */
export type Spin = "clockwise" | "anticlockwise" | "not at all";

// The kind lays its wheels out by these rules and exports none of them, so the solver lays them
// out again to find which gears mesh: a gear is step px across its pitch circle for each tooth, a
// smooth wheel for each unit of size, and a gear set beside another with no gap meets it on the
// pitch circles; with a gap, the two keep gap steps apart beyond their teeth.
const step = 8;
const addendum = 5.5;

type Spot = { x: number; y: number; r: number; outer: number; gear: boolean };

function bearing(at: Direction | number): number {
  const degrees = typeof at === "number" ? at : directions.indexOf(at) * 45;
  return ((degrees - 90) * Math.PI) / 180;
}

function spotsOf(scene: GearsScene): Spot[] {
  const at = new Map(scene.gears.map((w, i) => [w.id, i]));
  const spots: Spot[] = [];
  for (const [i, w] of scene.gears.entries()) {
    const gear = w.teeth !== undefined;
    const r = (step * (w.teeth ?? w.size!)) / 2;
    const spot = { x: 0, y: 0, r, outer: gear ? r + addendum : r, gear };
    if (i > 0) {
      const by = spots[at.get(w.next!)!]!;
      const gap = w.gap ?? 0;
      const reach = gap === 0 ? by.r + r : by.outer + spot.outer + gap * step;
      spot.x = by.x + reach * Math.cos(bearing(w.at!));
      spot.y = by.y + reach * Math.sin(bearing(w.at!));
    }
    spots.push(spot);
  }
  return spots;
}

/** Train is how the wheels of a scene are joined: each wheel's train, its side in it, and the trains that lock. */
type Train = { root: number[]; side: number[]; locked: Set<number> };

/**
 * trainOf joins every two gears that meet on their pitch circles, as the
 * kind meshes them, and every two wheels a belt goes round, and gives each
 * wheel the side it turns on against the first wheel of its train.
 */
function trainOf(scene: GearsScene): Train {
  const spots = spotsOf(scene);
  const links: { a: number; b: number; flip: boolean }[] = [];
  for (let j = 1; j < spots.length; j++)
    for (let i = 0; i < j; i++) {
      const a = spots[i]!;
      const b = spots[j]!;
      if (a.gear && b.gear && Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r) < 0.5)
        links.push({ a: i, b: j, flip: true });
    }
  const at = new Map(scene.gears.map((w, i) => [w.id, i]));
  for (const belt of scene.belts ?? [])
    links.push({ a: at.get(belt.from)!, b: at.get(belt.to)!, flip: belt.crossed === true });
  const root = spots.map(() => -1);
  const side = spots.map(() => 0);
  const locked = new Set<number>();
  for (let first = 0; first < spots.length; first++) {
    if (root[first] !== -1) continue;
    root[first] = first;
    const queue = [first];
    while (queue.length > 0) {
      const now = queue.shift()!;
      for (const link of links) {
        if (link.a !== now && link.b !== now) continue;
        const other = link.a === now ? link.b : link.a;
        const want = side[now]! ^ (link.flip ? 1 : 0);
        if (root[other] === -1) {
          root[other] = first;
          side[other] = want;
          queue.push(other);
        } else if (side[other] !== want) locked.add(first);
      }
    }
  }
  return { root, side, locked };
}

/** spins is which way each wheel turns: by the arrow of its train, or not at all. */
function spins(scene: GearsScene, train: Train): Spin[] {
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
  if (!scene || problems.length > start) return problems;
  const gears = scene.gears;
  const asked = gears.findIndex((w) => w.ask === true);
  const arrows = gears.flatMap((w, i) => (w.turn !== undefined ? [i] : []));
  if (arrows.length === 0)
    problems.push("gears: no wheel shows an arrow, so nothing tells which way the train is pushed");
  const train = trainOf(scene);
  for (const i of arrows) {
    const first = arrows.find((k) => train.root[k] === train.root[i])!;
    if (first !== i)
      problems.push(
        `gears[${i}].turn: ${gears[i]!.id} shows the turn of its train again, after ${gears[first]!.id}, which is what a question asks; leave it out`,
      );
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
  const turns = spins(scene, trainOf(scene));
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
