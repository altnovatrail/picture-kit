import type { LineScene } from "../kinds/line.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { checkThing, sameThing, type Thing, thingKey, wordOf } from "../things.ts";
import { among, checkNumbers, numbersOf } from "./among.ts";
import { lineFacts } from "./gaps.ts";
import { type BoardGivens, boardGives, checkBoard, tellsBoard } from "./parity-board.ts";
import {
  type ComeGivens,
  type ComeQuestion,
  type ComeScene,
  checkCome,
  comeFacts,
  solveCome,
} from "./parity-moves.ts";
import { checkSide, type SideGivens, type SideQuestion, solveSide } from "./parity-ring.ts";
import { checkSums, type SumsGivens, solveSums } from "./parity-sums.ts";
import { nothing, type Offered, type Proof, type Solver, solved } from "./proof.ts";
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
 *   refuses one, but for the numbers on a board. Its givens have one of four
 *   forms. Moves: `start`, 0 to 1000;
 *   `by`, 1 to 6 different numbers from 1 to 100; `way`, "up", where each move
 *   adds one of them, any of them again and again, or "either", where each
 *   move adds one or takes one away; `moves`, 1 to 100, exactly so many, which
 *   with "up" alone may be left out, for any number of moves, none too. Signs:
 *   `each`, 2 to 20 numbers from 1 to 100, the first added and each other
 *   added or taken away. On the way the number may pass below 0. Two become
 *   one: `board`, 3 to 12 numbers from 1 to 100, alike ones too, any two of
 *   which each move replaces by one, until one is left, which is the number
 *   asked; `write`, "difference", the larger less the smaller, or "sum" with one
 *   of `less` and `more`, 1 to 9: their sum less or more so many. less is refused
 *   above the smallest number, and either beside "difference". With a scene — a
 *   line of style row, 3 to 12 cards of whole numbers from 1 to 100, with no
 *   labels, gaps, lengths, total, jumps or unseen middle — board is left out,
 *   and every card is read. All made alike: board, 3 to 8 numbers from 1 to 50,
 *   and `add`, as {"each": 1, "to": 2}: each move adds `each`, 1 to 9, to exactly
 *   `to` different numbers, 2 up to one fewer than there are, and the number
 *   asked is what all of them are at once, after any number of moves, none too.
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
 * - `can-come`: where moves, done as often as one likes, can lead. `want` says what is asked:
 *   "can", whether the given `goal` can come, a truth; "most", the most there can ever be of one
 *   kind, or at one place, a number; "last", the one kind that alone can be left, a thing of the
 *   scene, or its name, a text; "which", the one number offered that can come, a number. goal goes
 *   with can alone, and is refused where it is so at the start. The start and the moves have one of
 *   four forms.
 *   Kinds, for can, most and last: a scene of groups, one group of two to four kinds in sight, or
 *   the givens `kinds`, 2 to 4 counts from 0 to 99, with `names`, which last needs; and `does`, 1
 *   to 6 moves, each a list of what it adds to every kind, -9 to 9, in all no more than 0: [-1, -1,
 *   2] takes one each of the first two and puts two of the third. No two moves are the same. A move
 *   is made only where no count falls below 0, and one at least can be made at the start. goal:
 *   "one-kind", things of one kind alone, one or more; or a count for each kind, null for any, [7,
 *   7, 7].
 *   Places, for can and most: a scene of round, 3 to 10 places with one thing at each, or the givens
 *   `places`, 3 to 10 counts from 0 to 10 round a ring, 2 to 10 things in all; and `at-once`, 1 to 3:
 *   at each move exactly so many different things step one place on, each the one way or the other.
 *   goal: "one-place", all at one place.
 *   Lamps, for can: a scene of round, 3 to 16 places with one thing at each, of two kinds, or the
 *   givens `lamps`, 3 to 16 numbers, 1 for lit and 0 for dark, round a ring, not all alike; and
 *   `press`, 2 to one fewer than there are: a move turns over so many side by side, from any place.
 *   goal: "alike", all lit or all dark.
 *   A number, for can and which, with no scene: `number`, 1 to 10 000, and `does`, 1 to 4 different
 *   buttons, each "+18" or "-7", 1 to 10 000, "×4" or "÷2", 2 to 100, which divides only where nothing
 *   is left over, "reorder", the digits in any order with no 0 in front, or "0 at the end". goal: a
 *   number from 0 to 10 000. Numbers below 0 and above 10 000 are not followed, and where
 *   buttons lead there and may lead back, a number that has not come never can only if its rest by a
 *   divisor from 2 to 100, 3 or 9 beside reorder, is one that no button leads to.
 *   Not proved: two kinds that can be left alone, or none; two numbers offered that can come, or
 *   none; a number no rest decides; a search of more than 200 000 states.
 * - `side-by-side`: places round a ring, or with the given `row` true in a row, each of kind A or B.
 *   It reads no scene, and refuses one. Givens, two to four of: `all`, `a` and `b`, how many places
 *   there are, and how many of each kind; `aa`, `bb`, `ab` and `ba`, at how many places of the first
 *   letter's kind the next one, going one way, is of the second's, each 0 to 1000; `times`, 2 to 10,
 *   B is so many times A. With row, `first` and `last`, "A" or "B", may say what stands there. `want`
 *   is one of these names but times, or "same", aa and bb together, a number; refused where the givens
 *   tell it. Every number of changes is tried, for a ring of three places or more and a row of two or
 *   more. Where several numbers fit, `which`, "most" or "least", says which one is asked; without it
 *   they are not proved. Refused: givens that leave numbers without end. Ring, aa 5, bb 17, times 2:
 *   all 36.
 * - `sums-can-be`: whether whole numbers, below 0 too, can have the sums told, a truth. It takes no
 *   members and reads no scene, and refuses one. Givens: `numbers`, 3 to 12 hidden ones, which may be
 *   alike, or `cards`, 4 to 15, the numbers 1 to so many, each used once; and `of`, what each sum is
 *   of: "pairs", every two of them; "ring", every two neighbours round a ring; "twos", they fall into
 *   twos; 3 to 12 lists of different places, no two alike, from 1 on, as rows and columns,
 *   [[1, 2], [3, 4], [1, 3], [2, 4]]; or "heaps", cards alone, which fall into heaps of `size`, 3 to 5, in each of which one
 *   card is the sum of the others. But for heaps, `does` is "sum", as when it is left out, or
 *   "difference", the larger less the smaller, of pairs, ring and twos alone; and the sums are told by
 *   one of `sums`, as many as are added, 0 to 10 000, in any order, `from`, the first of as many
 *   numbers in a row, or `in-a-row` true where that first one is not told. No is proved by the total,
 *   or by every way tried; yes by numbers found. Not proved after 1 000 000 steps with neither.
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
  | { ask: "fewest-flips"; to?: Thing }
  | ComeQuestion
  | SideQuestion
  | { ask: "sums-can-be" };

/** What the statement tells: each question takes the givens of one of these, as ParityQuestion says. */
export type ParityGivens = FlipGivens | ComeGivens | SideGivens | SumsGivens;

/**
 * The givens of the first four questions: ring-size takes count;
 * can-it-be start, by, way and moves, or each alone, or board, write and less or more, or board and
 * add; can-flip and fewest-flips flip, and with no
 * scene things and up too.
 */
type FlipGivens = BoardGivens & {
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
  "can-come": ["want"],
  "side-by-side": ["want", "which"],
  "sums-can-be": [],
} as const;
type FlipAsk = "can-flip" | "fewest-flips";

const needs: Record<keyof typeof members, string> = {
  "ring-size": 'count, as {"count": 7}',
  "can-it-be":
    'start, by, way and moves, or each, as {"each": [1, 2, 3]}, or board and write or add, as {"board": [1, 2, 3], "write": "difference"}',
  "can-flip": 'flip, as {"flip": 2}',
  "fewest-flips": 'flip, as {"flip": 2}',
  "can-come":
    'the start and the moves, as {"kinds": [4, 6, 11], "does": [[-1, -1, 2]], "goal": "one-kind"}',
  "side-by-side": 'two to four counts of places, as {"aa": 5, "bb": 17, "times": 2}',
  "sums-can-be":
    'the numbers and their sums, as {"numbers": 3, "of": "pairs", "sums": [15, 18, 22]}',
};

const startMost = 1000;
const stepMost = 100;
const movesMost = 100;
const thingsMost = 30;

// --- the check -------------------------------------------------------------------------------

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

function checkReach(g: Obj, scene: LineScene | undefined, problems: Problems): void {
  if (tellsBoard(g)) {
    checkBoard(g, scene, problems);
    return;
  }
  if (scene)
    problems.push(
      "scene: can-it-be reads a scene for the numbers on a board alone, with givens.write; the statement tells the rest",
    );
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
  scene: LineScene | ComeScene | undefined,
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
  if (ask === "ring-size" || ask === "side-by-side" || ask === "sums-can-be") {
    if (scene) problems.push(`scene: ${ask} reads no scene; the statement tells it all`);
    if (ask === "side-by-side") checkSide(q, givens, problems);
    else if (ask === "sums-can-be") checkSums(givens, problems);
    else {
      only(givens, ["count"], "givens", problems, "the givens of ring-size");
      int(givens.count, "givens.count", problems, 1, largestNumber / 2);
    }
    return problems;
  }
  if (ask === "can-come") {
    if (scene?.kind === "line")
      problems.push("scene.kind: can-come reads a scene of groups or of round, not of line");
    else checkCome(q, givens, scene, offered, problems);
    return problems;
  }
  if (scene && scene.kind !== "line") {
    problems.push(`scene.kind: ${ask} reads a scene of line, not of ${scene.kind}`);
    return problems;
  }
  if ("not" in q) flagOf(q.not, "question.not", problems);
  if (ask === "can-it-be") checkReach(givens, scene, problems);
  else checkFlips(ask, q, givens, scene, problems);
  if (ask !== "fewest-flips") checkNumbers(ask, offered, 0, largestNumber, problems);
  return problems;
}

// --- the solve -------------------------------------------------------------------------------

type FlipQuestion = Extract<ParityQuestion, { ask: FlipAsk }>;

/** standing is how many things there are, and how many of them stand the right way at the start. */
function standing(
  scene: LineScene | undefined,
  q: FlipQuestion,
  g: FlipGivens,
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
function comesOut(g: FlipGivens): (n: number) => boolean {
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

function solve(
  shown: LineScene | ComeScene | undefined,
  question: ParityQuestion,
  told: ParityGivens,
  offered: Offered = nothing,
): Proof {
  if (question.ask === "side-by-side") return solveSide(question, told as SideGivens);
  if (question.ask === "sums-can-be") return solveSums(told as SumsGivens);
  if (question.ask === "can-come")
    return solveCome(question, told as ComeGivens, shown as ComeScene | undefined, offered);
  const givens = told as FlipGivens;
  const scene = shown as LineScene | undefined;
  if (question.ask === "ring-size") return solved({ number: 2 * givens.count! }, []);
  const reads = scene ? scene.things!.map((_, i) => `things[${i}]`) : [];
  if (question.ask === "can-it-be") {
    const can = tellsBoard(givens) ? boardGives(scene, givens) : comesOut(givens);
    return among(numbersOf(offered), can, question.not === true, reads);
  }
  const { things, up } = standing(scene, question, givens);
  const moves = flips(things, up, givens.flip!);
  if (question.ask === "can-flip")
    return among(numbersOf(offered), (n) => moves.has(n), question.not === true, reads);
  const fewest = moves.get(things);
  return solved(fewest === undefined ? { text: "never" } : { number: fewest }, reads);
}

/** paritySolver tells what can be and what never can by odd and even: the questions of ParityQuestion. */
export const paritySolver: Solver<LineScene | ComeScene, ParityQuestion, ParityGivens> = {
  name: "parity",
  kinds: ["line", "groups", "round"],
  questions: Object.keys(members),
  check,
  facts: (scene) => (scene.kind === "line" ? lineFacts(scene) : comeFacts(scene)),
  solve,
};
