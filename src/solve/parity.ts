import type { LineScene } from "../kinds/line.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { checkThing, sameThing, type Thing, thingKey, wordOf } from "../things.ts";
import { lineFacts } from "./gaps.ts";
import { nothing, type Offered, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, flagOf } from "./question.ts";

/**
 * The questions of what goes to and fro between two states — two kinds in turn
 * round a ring, a sum that odd numbers add to, things turned over —, so that
 * being odd or even says what can be and what never can.
 *
 * - `ring-size`: how many places a ring has where two kinds take turns all the
 *   way round — red and blue plates round a table —, a number. Round a ring
 *   that closes, the place before the first of one kind holds the other kind,
 *   so each place of one kind has a place of the other kind of its own: the
 *   two kinds are as many, and the ring holds twice the count the statement
 *   gives. It reads no scene, and refuses one. Its givens are `count`, how many
 *   places hold one of the two kinds, 1 to 5000, so that the ring holds
 *   10 000 places at most.
 * - `can-it-be`: which of the numbers a task offers can come out, or with `not`
 *   true which one never can, a number, that option. It reads no scene, and
 *   refuses one. Its givens have one of two forms. Moves: `start`, 0 to 1000;
 *   `by`, 1 to 6 different numbers from 1 to 100; `way`, "up", where each move
 *   adds one of them, any of them again and again, or "either", where each
 *   move adds one or takes one away; `moves`, 1 to 100, exactly so many, which
 *   with "up" alone may be left out, for any number of moves, none too. Signs:
 *   `each`, 2 to 20 numbers from 1 to 100, the first added and each other
 *   added or taken away. On the way the number may pass below 0.
 * - `can-flip`: how many things can stand the right way at once after some
 *   moves, each of which turns over exactly `flip` different things; one of the
 *   numbers a task offers, or with `not` true the one that never can. The number
 *   that stand right at the start counts as reached. With a scene — a line of
 *   style row, 2 to 12 things of one kind or two, with no "?", empty place,
 *   labels, gaps, lengths, total, jumps or unseen middle — it takes `to`, the
 *   right side as a thing: the things like it stand right, and where the row
 *   shows two kinds, to is one of them. Its givens are then `flip` alone, 1 to
 *   the count of things. With no scene it takes no to, and its givens are
 *   `things`, 2 to 30, `up`, how many stand right at the start, 0 to things,
 *   and flip, 1 to things. It reads every thing.
 * - `fewest-flips`: the fewest moves until all stand the right way, a number, or
 *   the text "never" where no moves do it. Its scene, to, givens and refusals
 *   are those of can-flip, but it takes no not; it is refused too where all
 *   stand right at the start.
 *
 * can-it-be and can-flip read two or more different number options, whole ones
 * from 0 to 10 000, and pass over options of another kind; they prove nothing
 * where none of the numbers answers, or more than one does. An option above the
 * count of things is one that never can be.
 */
export type ParityQuestion =
  | { ask: "ring-size" }
  | { ask: "can-it-be"; not?: boolean }
  | { ask: "can-flip"; not?: boolean; to?: Thing }
  | { ask: "fewest-flips"; to?: Thing };

/**
 * What the statement tells; which a question takes is in ParityQuestion: ring-size takes count;
 * can-it-be start, by, way and moves, or each alone; can-flip and fewest-flips flip, and with no
 * scene things and up too.
 */
export type ParityGivens = {
  count?: number;
  start?: number;
  by?: number[];
  way?: "up" | "either";
  moves?: number;
  each?: number[];
  things?: number;
  up?: number;
  flip?: number;
};

const members = {
  "ring-size": [],
  "can-it-be": ["not"],
  "can-flip": ["not", "to"],
  "fewest-flips": ["to"],
} as const;
type Ask = keyof typeof members;
type FlipAsk = "can-flip" | "fewest-flips";

const needs: Record<"ring-size" | "can-it-be" | FlipAsk, string> = {
  "ring-size": 'count, as {"count": 7}',
  "can-it-be": 'start, by, way and moves, or each, as {"each": [1, 2, 3]}',
  "can-flip": 'flip, as {"flip": 2}',
  "fewest-flips": 'flip, as {"flip": 2}',
};

const startMost = 1000;
const stepMost = 100;
const movesMost = 100;
const thingsMost = 30;

// --- the check -------------------------------------------------------------------------------

/** numbersOf lists the different numbers a task offers. */
const numbersOf = (offered: Offered): number[] => [
  ...new Set(offered.options.flatMap((o) => ("number" in o ? [o.number] : []))),
];

/** checkOffered refuses a question that answers among the numbers offered where there are not two. */
function checkOffered(ask: Ask, offered: Offered, problems: Problems): void {
  offered.options.forEach((o, i) => {
    if ("number" in o) int(o.number, `options[${i}].number`, problems, 0, largestNumber);
  });
  if (numbersOf(offered).length < 2)
    problems.push(`options: ${ask} answers among the numbers offered; offer two or more`);
}

function checkMoves(g: Obj, problems: Problems): void {
  only(g, ["start", "by", "way", "moves"], "givens", problems, "the moves of can-it-be");
  int(g.start, "givens.start", problems, 0, startMost);
  const by = list(g.by, "givens.by", problems, 1, 6);
  by.forEach((b, i) => {
    int(b, `givens.by[${i}]`, problems, 1, stepMost);
    if (by.indexOf(b) < i) problems.push(`givens.by[${i}]: ${String(b)} is there already`);
  });
  const way = oneOf(g.way, ["up", "either"], "givens.way", problems);
  if (g.moves !== undefined) int(g.moves, "givens.moves", problems, 1, movesMost);
  else if (way === "either")
    problems.push('givens.moves: how many moves, which only the way "up" may leave out');
}

function checkReach(g: Obj, problems: Problems): void {
  if (g.each === undefined) {
    checkMoves(g, problems);
    return;
  }
  only(g, ["each"], "givens", problems, "the signs of can-it-be, which each alone tells");
  list(g.each, "givens.each", problems, 2, 20).forEach((e, i) => {
    int(e, `givens.each[${i}]`, problems, 1, stepMost);
  });
}

const bare = ["labels", "gaps", "lengths", "total", "jumps", "unseen"] as const;
const isNone = (t: Thing) => typeof t === "object" && ("ask" in t || "empty" in t);

/** checkRow reads the row of things that are turned: one kind or two, the right side one of two. */
function checkRow(ask: FlipAsk, scene: LineScene, q: Obj, problems: Problems): void {
  if (q.to === undefined)
    problems.push('question.to: must be the right side as a thing, as {"ball": "red"}');
  else checkThing(q.to, "question.to", problems);
  if (scene.style !== "row") {
    problems.push(`style: ${ask} reads things in a row, style row, not ${scene.style}`);
    return;
  }
  for (const member of bare)
    if (scene[member] !== undefined)
      problems.push(`${member}: ${ask} reads the things alone; leave ${member} out`);
  if (problems.length > 0) return;
  const things = scene.things!;
  const to = q.to as Thing;
  if (isNone(to)) problems.push(`question.to: must be a thing, not ${wordOf(to)}`);
  const odd = things.findIndex(isNone);
  if (odd >= 0)
    problems.push(`things[${odd}]: ${ask} reads every thing; a "?" or an empty place shows none`);
  if (problems.length > 0) return;
  const kinds = new Set(things.map(thingKey));
  if (kinds.size > 2)
    problems.push(`things: ${kinds.size} kinds, and a thing has two sides; show one kind or two`);
  else if (kinds.size === 2 && !things.some((t) => sameThing(t, to)))
    problems.push(
      `question.to: the row shows both sides, and ${wordOf(to)} is neither; name one of the two`,
    );
}

/** checkFlips reads the things that are turned, from the scene or from the statement. */
function checkFlips(
  ask: FlipAsk,
  q: Obj,
  g: Obj,
  scene: LineScene | undefined,
  problems: Problems,
): void {
  if (scene) {
    only(g, ["flip"], "givens", problems, `the givens of ${ask} with a scene`);
    checkRow(ask, scene, q, problems);
  } else {
    only(g, ["things", "up", "flip"], "givens", problems, `the givens of ${ask}`);
    if (q.to !== undefined)
      problems.push(
        "question.to: names a side of the things of a scene, and the task has none; givens.up tells how many stand right",
      );
    const things = int(g.things, "givens.things", problems, 2, thingsMost);
    if (problems.length === 0) int(g.up, "givens.up", problems, 0, things);
  }
  if (problems.length > 0) return;
  const { things, up } = standing(scene, q as FlipQuestion, g);
  int(g.flip, "givens.flip", problems, 1, things);
  if (ask === "fewest-flips" && up === things)
    problems.push(
      `${scene ? "things" : "givens.up"}: all stand the right way at the start, so no move is needed`,
    );
}

function check(
  question: unknown,
  givens: unknown,
  scene: LineScene | undefined,
  offered: Offered = nothing,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!isObj(givens)) {
    const takes = needs[read?.ask ?? "ring-size"];
    problems.push(`givens: must be an object with ${takes}`);
    return problems;
  }
  if (!read) return problems;
  const { q, ask } = read;
  if ("not" in q) flagOf(q.not, "question.not", problems);
  if (ask === "can-flip" || ask === "fewest-flips") checkFlips(ask, q, givens, scene, problems);
  else {
    if (scene) problems.push(`scene: ${ask} reads no scene; the statement tells it all`);
    if (ask === "can-it-be") checkReach(givens, problems);
    else {
      only(givens, ["count"], "givens", problems, "the givens of ring-size");
      int(givens.count, "givens.count", problems, 1, largestNumber / 2);
    }
  }
  if (ask === "can-it-be" || ask === "can-flip") checkOffered(ask, offered, problems);
  return problems;
}

// --- the solve -------------------------------------------------------------------------------

type FlipQuestion = Extract<ParityQuestion, { ask: FlipAsk }>;

/** standing is how many things there are, and how many of them stand the right way at the start. */
function standing(
  scene: LineScene | undefined,
  q: FlipQuestion,
  g: ParityGivens,
): { things: number; up: number } {
  if (!scene) return { things: g.things!, up: g.up! };
  const things = scene.things!;
  return { things: things.length, up: things.filter((t) => sameThing(t, q.to!)).length };
}

/**
 * reached tells which numbers come out after moves that each change a number by one of the changes
 * of its turn. It holds every number between the least and the largest that can come, so that none
 * on the way is lost.
 */
function reached(start: number, turns: readonly (readonly number[])[]): (n: number) => boolean {
  const total = (pick: (...of: number[]) => number) =>
    turns.reduce((sum, changes) => sum + pick(0, ...changes), start);
  const least = total(Math.min);
  const size = total(Math.max) - least + 1;
  let at = new Uint8Array(size);
  at[start - least] = 1;
  for (const changes of turns) {
    const next = new Uint8Array(size);
    for (let k = 0; k < size; k++) if (at[k]) for (const c of changes) next[k + c] = 1;
    at = next;
  }
  return (n) => at[n - least] === 1;
}

/** climbed tells which numbers any count of steps up from the start reaches, up to the largest number. */
function climbed(start: number, by: readonly number[]): (n: number) => boolean {
  const at = new Uint8Array(largestNumber + 1);
  at[start] = 1;
  for (let k = start + 1; k <= largestNumber; k++) if (by.some((b) => at[k - b])) at[k] = 1;
  return (n) => at[n] === 1;
}

/** comesOut tells which numbers can come out by the givens of can-it-be. */
function comesOut(g: ParityGivens): (n: number) => boolean {
  if (g.each) {
    const [first, ...others] = g.each;
    return reached(
      first!,
      others.map((e) => [e, -e]),
    );
  }
  const by = g.by!;
  if (g.moves === undefined) return climbed(g.start!, by);
  const changes = g.way === "up" ? by : by.flatMap((b) => [b, -b]);
  return reached(
    g.start!,
    Array.from({ length: g.moves }, () => changes),
  );
}

/**
 * flips gives, for every number of things that can stand the right way, the fewest moves that bring
 * it, each number tried once, the nearest first. A move turns some of the right ones and, for the
 * rest of its count, wrong ones.
 */
function flips(things: number, up: number, flip: number): Map<number, number> {
  const moves = new Map([[up, 0]]);
  for (const [right, made] of moves)
    for (let k = Math.max(0, flip - (things - right)); k <= Math.min(flip, right); k++) {
      const next = right - k + (flip - k);
      if (!moves.has(next)) moves.set(next, made + 1);
    }
  return moves;
}

/** among answers by the one number offered that can be, or never can. */
function among(
  offered: Offered,
  can: (n: number) => boolean,
  not: boolean,
  reads: string[],
): Proof {
  const fit = numbersOf(offered).filter((n) => can(n) !== not);
  if (fit.length === 1) return solved({ number: fit[0]! }, reads);
  const what = not ? "never can be" : "can be";
  return unsolved(
    fit.length === 0
      ? `no number offered ${what}`
      : `more than one number offered ${what}: ${fit.join(", ")}`,
    reads,
  );
}

function solve(
  scene: LineScene | undefined,
  question: ParityQuestion,
  givens: ParityGivens,
  offered: Offered = nothing,
): Proof {
  if (question.ask === "ring-size") return solved({ number: 2 * givens.count! }, []);
  if (question.ask === "can-it-be")
    return among(offered, comesOut(givens), question.not === true, []);
  const reads = scene ? scene.things!.map((_, i) => `things[${i}]`) : [];
  const { things, up } = standing(scene, question, givens);
  const moves = flips(things, up, givens.flip!);
  if (question.ask === "can-flip")
    return among(offered, (n) => moves.has(n), question.not === true, reads);
  const fewest = moves.get(things);
  return solved(fewest === undefined ? { text: "never" } : { number: fewest }, reads);
}

/** paritySolver tells what can be and what never can by odd and even: the questions of ParityQuestion. */
export const paritySolver: Solver<LineScene, ParityQuestion, ParityGivens> = {
  name: "parity",
  kinds: ["line"],
  questions: Object.keys(members),
  check,
  facts: lineFacts,
  solve,
};
