import {
  canMove,
  type Item,
  isDisc,
  itemWord,
  nameOf,
  type Outcome,
  type Position,
  play,
  sameItem,
  styleOf,
  type TubesScene,
} from "../kinds/tubes.ts";
import { int, isObj, only, type Problems, text } from "../read.ts";
import { checkThing, type Thing } from "../things.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, flagOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions about stacks: tubes, pegs or piles, filled from the bottom
 * and taken from the top. A stack is named by its label, and may be left
 * out when there is only one. An item is a thing, or on pegs a disc by its
 * size, {"disc": 3}; an answer that is an item is the thing, or the disc's
 * size as a number.
 *
 * Of the cards under the stacks, done in turn from the stacks as drawn —
 * an undo takes back the last card not undone yet, its take too:
 *
 * - `top-after`: what is on top of `stack` after every card, an item; an
 *   empty stack has no answer.
 * - `count-after`: how many items `stack` holds after every card, a number.
 * - `where-after`: which stack holds the item `of` after every card, a text,
 *   its label; the item must stand in one place then, and it has no answer
 *   when a card took it away.
 * - `who-took`: who took the item `of`, a text, the name under its card; it
 *   must be taken once, by a card that names who.
 * - `what-took`: what the one named `who` took, an item; that one must take
 *   once.
 *
 * Of moves, each the top item of one stack onto another, from the stacks as
 * drawn, the strip of cards left out: a tube takes no more than its room, a
 * disc never lies on a smaller one, and with `same` an item goes only onto
 * an item like it or into an empty stack, as in the game of sorting balls.
 * The goal is the one the scene draws, or the question's: with `sorted`,
 * every stack holds items of one kind and no two stacks the same kind; with
 * `onto`, every item stands on that stack.
 *
 * - `fewest-moves`: the fewest moves that reach the goal, a number; a goal
 *   no moves reach has no answer.
 * - `moved-on`: which item moves on move `move` of the fewest moves, an
 *   item; when the ways of fewest moves move different items then, it cannot
 *   be told, and those items are its candidates.
 *
 * The moves are found by trying every position the moves reach, nearest
 * first, up to 100 000 positions, enough for every tower of up to 8 discs on
 * 4 pegs; a goal further than that has no proof.
 */
export type TubesQuestion =
  | { ask: "top-after" | "count-after"; stack?: string }
  | { ask: "where-after" | "who-took"; of: Item }
  | { ask: "what-took"; who: string }
  | { ask: "fewest-moves"; sorted?: boolean; onto?: string; same?: boolean }
  | { ask: "moved-on"; move: number; sorted?: boolean; onto?: string; same?: boolean };

const members = {
  "top-after": ["stack"],
  "count-after": ["stack"],
  "where-after": ["of"],
  "who-took": ["of"],
  "what-took": ["who"],
  "fewest-moves": ["sorted", "onto", "same"],
  "moved-on": ["move", "sorted", "onto", "same"],
} as const;
type Ask = keyof typeof members;

const ofCards: readonly Ask[] = [
  "top-after",
  "count-after",
  "where-after",
  "who-took",
  "what-took",
];

/** The most positions the search of moves tries. */
const bound = 100_000;

/** answerOf is the answer an item gives: the thing, or a disc's size. */
export function answerOf(item: Item): Value {
  return isDisc(item) ? { number: item.disc } : { thing: item as Thing };
}

function checkOf(value: unknown, scene: TubesScene, problems: Problems): void {
  if (styleOf(scene) === "pegs") {
    if (!isObj(value) || !("disc" in value)) {
      problems.push('question.of: on pegs an item is a disc, as {"disc": 3}');
      return;
    }
    only(value, ["disc"], "question.of", problems, "a disc of a question");
    int(value.disc, "question.of.disc", problems, 1, 8);
    return;
  }
  checkThing(value, "question.of", problems);
}

function stackOf(q: { stack?: unknown }, scene: TubesScene, problems: Problems): void {
  if (q.stack === undefined) {
    if (scene.stacks.length > 1)
      problems.push("question.stack: there are several stacks; name one by its label");
    return;
  }
  refOf(
    q.stack,
    scene.stacks.map((s) => s.label),
    "stacks",
    "question.stack",
    problems,
  );
}

function checkCards(
  ask: Ask,
  q: Record<string, unknown>,
  scene: TubesScene,
  done: Outcome,
  problems: Problems,
): void {
  if (ask === "top-after" || ask === "count-after") {
    stackOf(q, scene, problems);
    return;
  }
  if (ask === "what-took") {
    const who = text(q.who, "question.who", problems, 8);
    const takes = done.takes.filter((t) => t.who === who).length;
    if (who && takes !== 1)
      problems.push(
        `question.who: ${who} takes ${takes === 0 ? "nothing" : `${takes} times`} after the undos; ask of one who takes once`,
      );
    return;
  }
  const before = problems.length;
  checkOf(q.of, scene, problems);
  if (problems.length > before) return;
  const item = q.of as Item;
  const word = itemWord(scene, item);
  if (ask === "who-took") {
    const takes = done.takes.filter((t) => sameItem(t.item, item));
    if (takes.length !== 1)
      problems.push(
        `question.of: ${takes.length === 0 ? `no card takes ${word}` : `${word} is taken ${takes.length} times`}; ask of a thing taken once`,
      );
    else if (takes[0]!.who === undefined)
      problems.push(`question.of: card ${takes[0]!.card} takes it, and names no one`);
    return;
  }
  if (scene.stacks.length < 2) problems.push("question.ask: where-after needs two stacks or more");
  const known = [
    ...scene.stacks.flatMap((s) => s.items),
    ...(scene.ops ?? []).flatMap((op) => (op.do === "put" ? [op.item] : [])),
  ];
  if (!known.some((k) => sameItem(k, item)))
    problems.push(`question.of: neither the stacks nor the cards hold ${word}`);
  const places = done.stacks.flatMap((s) => s.filter((k) => sameItem(k, item)));
  if (places.length > 1)
    problems.push(
      `question.of: ${places.length} of ${word} stand in the stacks after the cards; ask of one`,
    );
}

function checkMoves(
  ask: Ask,
  q: Record<string, unknown>,
  scene: TubesScene,
  problems: Problems,
): void {
  flagOf(q.sorted, "question.sorted", problems);
  flagOf(q.same, "question.same", problems);
  if (ask === "moved-on") int(q.move, "question.move", problems, 1, 1000);
  if (scene.ops)
    problems.push(
      "ops: the moves start from the stacks as drawn and read no cards; leave them out",
    );
  const pegs = styleOf(scene) === "pegs";
  if (q.sorted === true && pegs)
    problems.push("question.sorted: discs of a tower are not sorted by kind");
  if (q.same === true && pegs)
    problems.push("question.same: discs move by their sizes, not by kind");
  if (q.sorted === true && q.onto !== undefined)
    problems.push("question.onto: the goal is either sorted or onto one stack");
  if (q.onto !== undefined)
    refOf(
      q.onto,
      scene.stacks.map((s) => s.label),
      "stacks",
      "question.onto",
      problems,
    );
  const own = q.sorted !== true && q.onto === undefined;
  if (own && !scene.goal)
    problems.push("question.ask: the scene draws no goal; give sorted, or onto a stack");
  if (!own && scene.goal)
    problems.push(
      "goal: the scene draws a goal, which the question then does not read; leave it out",
    );
  if (own && scene.goal) {
    const all = (stacks: readonly { items: Item[] }[]) =>
      stacks
        .flatMap((s) => s.items.map((i) => JSON.stringify(answerOf(i))))
        .sort((a, b) => a.localeCompare(b));
    if (JSON.stringify(all(scene.stacks)) !== JSON.stringify(all(scene.goal)))
      problems.push("goal: holds other things than the stacks, and moves keep the same things");
  }
}

function check(question: unknown, givens: unknown, scene: TubesScene | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of tubes, the stacks", problems);
    return problems;
  }
  if (ofCards.includes(ask)) {
    if (!scene.ops) {
      problems.push(`question.ask: ${ask} reads the cards, and the scene has none`);
      return problems;
    }
    if (scene.goal) problems.push("goal: the cards' questions do not read a goal; leave it out");
    checkCards(ask, q, scene, play(scene) as Outcome, problems);
    return problems;
  }
  checkMoves(ask, q, scene, problems);
  return problems;
}

// --- the moves --------------------------------------------------------------------------------

type Goal = (stacks: Position) => boolean;

function goalOf(scene: TubesScene, q: { sorted?: boolean; onto?: string }): Goal {
  if (q.sorted)
    return (stacks) => {
      const kinds: Item[] = [];
      for (const s of stacks) {
        if (s.length === 0) continue;
        if (!s.every((i) => sameItem(i, s[0]!))) return false;
        if (kinds.some((k) => sameItem(k, s[0]!))) return false;
        kinds.push(s[0]!);
      }
      return true;
    };
  if (q.onto !== undefined) {
    const at = scene.stacks.findIndex((s) => s.label === q.onto);
    return (stacks) => stacks.every((s, i) => i === at || s.length === 0);
  }
  const want = keyOf(scene.goal!.map((g) => g.items));
  return (stacks) => keyOf(stacks) === want;
}

const itemKeys = new WeakMap<object, string>();

/** itemKey names an item for a position's key; items alike have one name. */
function itemKey(item: Item): string {
  if (typeof item === "string") return item;
  let key = itemKeys.get(item);
  if (key === undefined) {
    key = JSON.stringify(answerOf(item));
    itemKeys.set(item, key);
  }
  return key;
}

function keyOf(stacks: Position): string {
  return stacks.map((s) => s.map((i) => itemKey(i)).join(",")).join("|");
}

type Move = { from: number; to: number; next: Position };

function movesOf(scene: TubesScene, stacks: Position, same: boolean): Move[] {
  const out: Move[] = [];
  for (let from = 0; from < stacks.length; from++)
    for (let to = 0; to < stacks.length; to++) {
      if (!canMove(scene, stacks, from, to, same)) continue;
      const next = stacks.map((s) => [...s]);
      next[to]!.push(next[from]!.pop()!);
      out.push({ from, to, next });
    }
  return out;
}

type Search =
  | { found: true; fewest: number; level: Map<string, number>; at: Map<string, Position> }
  | { found: false; why: string };

/**
 * search walks out from the stacks as drawn, every move at once, nearest
 * first, and stops once every position as near as the nearest goal is found.
 */
function search(scene: TubesScene, goal: Goal, same: boolean): Search {
  const start = scene.stacks.map((s) => [...s.items]);
  const level = new Map([[keyOf(start), 0]]);
  const at = new Map([[keyOf(start), start]]);
  const todo = [{ here: start, d: 0 }];
  let fewest = goal(start) ? 0 : -1;
  for (let i = 0; i < todo.length; i++) {
    const { here, d } = todo[i]!;
    if (fewest >= 0 && d >= fewest) break;
    for (const { next } of movesOf(scene, here, same)) {
      const key = keyOf(next);
      if (level.has(key)) continue;
      if (level.size >= bound)
        return { found: false, why: `the search stops at ${bound} positions` };
      level.set(key, d + 1);
      at.set(key, next);
      todo.push({ here: next, d: d + 1 });
      if (fewest < 0 && goal(next)) fewest = d + 1;
    }
  }
  if (fewest < 0) return { found: false, why: "no moves reach the goal" };
  return { found: true, fewest, level, at };
}

/** movedOn lists the items that move on move k of the ways of fewest moves. */
function movedOn(
  scene: TubesScene,
  found: Extract<Search, { found: true }>,
  goal: Goal,
  same: boolean,
  k: number,
): Item[] {
  const byLevel: Position[][] = Array.from({ length: found.fewest + 1 }, () => []);
  for (const [key, d] of found.level) if (d <= found.fewest) byLevel[d]!.push(found.at.get(key)!);
  // on[d] are the positions at d moves that lie on a way of fewest moves.
  let on = new Set(byLevel[found.fewest]!.filter((p) => goal(p)).map((p) => keyOf(p)));
  const items: Item[] = [];
  for (let d = found.fewest - 1; d >= k - 1; d--) {
    const back = new Set<string>();
    for (const here of byLevel[d]!)
      for (const m of movesOf(scene, here, same)) {
        if (!on.has(keyOf(m.next))) continue;
        back.add(keyOf(here));
        if (d === k - 1) {
          const item = here[m.from]![here[m.from]!.length - 1]!;
          if (!items.some((i) => sameItem(i, item))) items.push(item);
        }
      }
    on = back;
  }
  return items;
}

function solveMoves(
  scene: TubesScene,
  question: Extract<TubesQuestion, { ask: "fewest-moves" | "moved-on" }>,
  reads: string[],
): Proof {
  const goal = goalOf(scene, question);
  const same = question.same === true;
  const found = search(scene, goal, same);
  if (!found.found) return unsolved(found.why, reads);
  if (question.ask === "fewest-moves") return solved({ number: found.fewest }, reads);
  if (question.move > found.fewest)
    return unsolved(
      `the fewest moves are ${found.fewest}, so there is no move ${question.move}`,
      reads,
    );
  const items = movedOn(scene, found, goal, same, question.move);
  if (items.length === 1) return solved(answerOf(items[0]!), reads);
  return unsolved(
    `the ways of fewest moves move ${items.map((i) => itemWord(scene, i)).join(" or ")} on move ${question.move}`,
    reads,
    items.map((i) => answerOf(i)),
  );
}

// --- the cards --------------------------------------------------------------------------------

type CardsQuestion = Exclude<TubesQuestion, { ask: "fewest-moves" | "moved-on" }>;

function solveCards(scene: TubesScene, question: CardsQuestion, reads: string[]): Proof {
  const done = play(scene) as Outcome;
  const at = (label: string | undefined) =>
    label === undefined ? 0 : scene.stacks.findIndex((s) => s.label === label);
  if (question.ask === "top-after" || question.ask === "count-after") {
    const stack = done.stacks[at(question.stack)]!;
    if (question.ask === "count-after") return solved({ number: stack.length }, reads);
    const top = stack[stack.length - 1];
    if (top === undefined)
      return unsolved(`${nameOf(scene, at(question.stack))} is empty after the cards`, reads);
    return solved(answerOf(top), reads);
  }
  if (question.ask === "what-took") {
    const take = done.takes.find((t) => t.who === question.who)!;
    return solved(answerOf(take.item), reads);
  }
  const item = (question as { of: Item }).of;
  if (question.ask === "who-took") {
    const take = done.takes.find((t) => sameItem(t.item, item))!;
    return solved({ text: take.who! }, reads);
  }
  const holder = done.stacks.findIndex((s) => s.some((k) => sameItem(k, item)));
  if (holder < 0) return unsolved(`a card took ${itemWord(scene, item)} away`, reads);
  return solved({ text: scene.stacks[holder]!.label! }, reads);
}

function solve(scene: TubesScene | undefined, question: TubesQuestion): Proof {
  if (!scene) return noScene;
  if (question.ask === "fewest-moves" || question.ask === "moved-on")
    return solveMoves(scene, question, ["stacks", ...(scene.goal ? ["goal"] : [])]);
  return solveCards(scene, question, ["stacks", "ops"]);
}

/**
 * The facts of stacks are every item of every stack and the room of each
 * tube, every card of the strip, and every item of the goal.
 */
function facts(scene: TubesScene): string[] {
  const items = (prefix: string, stacks: readonly { items: Item[]; capacity?: number }[]) =>
    stacks.flatMap((s, i) => [
      ...s.items.map((_, j) => `${prefix}[${i}].items[${j}]`),
      ...(s.capacity === undefined ? [] : [`${prefix}[${i}].capacity`]),
    ]);
  return [
    ...items("stacks", scene.stacks),
    ...(scene.ops ?? []).map((_, k) => `ops[${k}]`),
    ...items("goal", scene.goal ?? []),
  ];
}

/** tubesSolver answers the questions of TubesQuestion about stacks, their cards and their moves. */
export const tubesSolver: Solver<TubesScene, TubesQuestion, Record<string, never>> = {
  name: "tubes",
  kinds: ["tubes"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
