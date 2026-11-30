import {
  type DiscsScene,
  type FacePlace,
  isRing,
  numberOf,
  partsOf,
  periodOf,
  type Seen,
  sayPlace,
  seenAfter,
  showOf,
  viewKey,
} from "../kinds/discs.ts";
import { int, type Problems } from "../read.ts";
import { colors } from "../style.ts";
import { checkThing } from "../things.ts";
import { listOf } from "../words.ts";
import { alike, choicesOf, pick, shows } from "./choice-scenes.ts";
import {
  checkOption,
  noScene,
  type Offered,
  type Proof,
  type Solver,
  sameValue,
  solved,
  unsolved,
  type Value,
} from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about a face under a card with windows. A turn moves every
 * round card, or the dial, as its arrow shows — a card with no arrow stays
 * still —; a slide moves the card of a board as the arrows beside it show.
 * `turns` is how many turns or slides, 1 when the question names none, and
 * may be 0, what the card shows as it lies, only when the picture shows the
 * card apart. A place answers by what it shows: a whole number as a number,
 * another text as a text, a thing as the thing, a fill alone as its colour's
 * word, "grey" say, as a text.
 *
 * - `shows-after`: what the one place seen after `turns` shows — through a
 *   card's one window, where a dial's one arrow points, or through the one
 *   pair of windows of two cards that meet.
 * - `seen-after`: every place seen after `turns`, in the order of the
 *   places, a ring's from place 1 clockwise and a board's row by row, as a
 *   text: their words joined as a list, "3, 7 and 11".
 * - `sum-after`: the sum of the numbers seen after `turns`, a number.
 * - `which-turn`: after how many turns or slides, 1 or more, the value `of`
 *   — {"number": 7}, {"text": "A"}, {"thing": "fruit.apple"} — is first
 *   seen, a number; {"text": "never"} when no turn before the view comes
 *   back, or no slide before a window leaves the board, shows it.
 * - `turns-back`: after how many turns, 1 or more, every card's windows
 *   stand over the places they stood over at the start, a number.
 * - `largest-sum`: the largest sum of the numbers seen, at the start or
 *   after any turns or slides, a number.
 * - `which-view`: the letter of the picture option — a scene of discs with
 *   show "view" — that shows what is seen after `turns`; views alike are
 *   refused as options.
 *
 * The turns tried are bounded: a ring of count places comes back after at
 * most count turns, at most 16, and a card slides off a board of 8 columns
 * after at most 14 slides.
 */
export type DiscsQuestion =
  | { ask: "shows-after" | "seen-after" | "sum-after" | "which-view"; turns?: number }
  | { ask: "which-turn"; of: Value }
  | { ask: "turns-back" | "largest-sum" };

const members = {
  "shows-after": ["turns"],
  "seen-after": ["turns"],
  "sum-after": ["turns"],
  "which-turn": ["of"],
  "turns-back": [],
  "largest-sum": [],
  "which-view": ["turns"],
} as const;
type Ask = keyof typeof members;

/** The most turns any question tries: a ring comes back by then, and a card leaves any board. */
const bound = 16;

/** answerOf is what a place answers by: a number, a text, a thing, or a fill's colour word. */
export function answerOf(p: FacePlace): Value {
  const { text, thing, fill } = partsOf(p);
  const num = numberOf(p);
  if (num !== undefined) return { number: num };
  if (thing !== undefined) return { thing };
  if (text !== undefined) return { text };
  return { text: colors[fill!].word };
}

/** shows tells whether a place shows a value: by what it answers, or by the word of its fill. */
function showsValue(p: FacePlace, value: Value): boolean {
  const fill = partsOf(p).fill;
  if (fill !== undefined && "text" in value && value.text === colors[fill].word) return true;
  return sameValue(answerOf(p), value);
}

function moves(s: DiscsScene): boolean {
  return s.cards.some((c) => c.turn !== undefined || c.slide !== undefined);
}

/**
 * lastTurn is how many turns or slides a question may look at: before a ring
 * comes back, while a board's card stays on.
 */
function lastTurn(s: DiscsScene): number {
  if (isRing(s)) return periodOf(s);
  let k = 0;
  while (k < bound && "seen" in seenAfter(s, k + 1)) k++;
  return k;
}

function seenAt(s: DiscsScene, k: number): Seen[] {
  return (seenAfter(s, k) as { seen: Seen[] }).seen;
}

function checkTurns(q: Record<string, unknown>, s: DiscsScene, problems: Problems): number {
  const before = problems.length;
  const k = q.turns === undefined ? 1 : int(q.turns, "question.turns", problems, 0, 1000);
  if (problems.length > before) return -1;
  if (k === 0 && showOf(s) !== "apart")
    problems.push(
      "question.turns: the picture shows what the windows show as the card lies; ask after a turn or more",
    );
  if (k > 0 && !moves(s)) problems.push("cards: no card turns or slides; give a turn or a slide");
  const after = seenAfter(s, k);
  if ("off" in after) {
    problems.push(
      `question.turns: after ${k} slides window ${after.off + 1} of the card has left the board`,
    );
    return -1;
  }
  return problems.length > before ? -1 : k;
}

function checkNumbers(s: DiscsScene, ks: readonly number[], problems: Problems): void {
  for (const k of ks)
    for (const x of seenAt(s, k))
      if (numberOf(x.face) === undefined) {
        problems.push(
          `question.ask: adds the numbers seen, and after ${k} turns a window shows ${sayPlace(x.face)}`,
        );
        return;
      }
}

function checkOf(value: unknown, problems: Problems): void {
  const before = problems.length;
  checkOption(value, "question.of", problems);
  if (problems.length > before) return;
  const v = value as Record<string, unknown>;
  if (v.letter !== undefined || v.truth !== undefined || v.undecided !== undefined)
    problems.push('question.of: a place shows a number, a text or a thing, as {"number": 7}');
  else if (v.thing !== undefined) checkThing(v.thing, "question.of.thing", problems);
}

function check(
  question: unknown,
  givens: unknown,
  scene: DiscsScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf<Ask>(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "which-view") {
    const before = problems.length;
    const choices = choicesOf<DiscsScene>(
      offered,
      ask,
      "discs",
      (c, path) => {
        shows(c, path, "view", "apart", problems);
      },
      problems,
    );
    if (problems.length === before) alike(choices, (c) => viewKey(c, 0), problems);
  }
  if (!scene) {
    sceneless(ask, "a scene of discs, the face and its cards", problems);
    return problems;
  }
  if (showOf(scene) === "view") {
    problems.push('show: a view is a picture option; ask of a scene shown "apart" or "laid"');
    return problems;
  }
  if (ask === "which-turn") {
    const before = problems.length;
    checkOf(q.of, problems);
    const face = isRing(scene) ? scene.ring! : scene.grid!.flat();
    if (problems.length === before && !face.some((p) => showsValue(p, q.of as Value)))
      problems.push("question.of: no place of the face shows it");
  }
  if (ask === "which-turn" || ask === "turns-back" || ask === "largest-sum") {
    if (!moves(scene)) problems.push("cards: no card turns or slides; give a turn or a slide");
    if (ask === "turns-back" && !isRing(scene))
      problems.push("question.ask: a card slid along a board never comes back; ask of a ring");
    if (ask === "largest-sum" && problems.length === 0)
      checkNumbers(
        scene,
        Array.from({ length: lastTurn(scene) + (isRing(scene) ? 0 : 1) }, (_, k) => k),
        problems,
      );
    return problems;
  }
  const k = checkTurns(q, scene, problems);
  if (k < 0) return problems;
  if (ask === "sum-after") checkNumbers(scene, [k], problems);
  if (ask === "shows-after") {
    const seen = seenAt(scene, k).length;
    if (seen > 1)
      problems.push(
        `question.ask: shows-after reads one place, and ${seen} places show after ${k} turns; ask seen-after or sum-after`,
      );
  }
  return problems;
}

/** The facts of discs: every place of the face, and every card with its windows and its move. */
function facts(scene: DiscsScene): string[] {
  const face = isRing(scene)
    ? scene.ring!.map((_, i) => `ring[${i}]`)
    : scene.grid!.flatMap((row, i) => row.map((_, j) => `grid[${i}][${j}]`));
  return [...face, ...scene.cards.map((_, i) => `cards[${i}]`)];
}

const sumOf = (seen: readonly Seen[]) => seen.reduce((t, x) => t + numberOf(x.face)!, 0);

function solve(
  scene: DiscsScene | undefined,
  question: DiscsQuestion,
  _givens: unknown,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const reads = [isRing(scene) ? "ring" : "grid", "cards"];
  const k = "turns" in question && question.turns !== undefined ? question.turns : 1;
  switch (question.ask) {
    case "shows-after": {
      const seen = seenAt(scene, k);
      if (seen.length === 0) return unsolved(`no place shows after ${k} turns`, reads);
      return solved(answerOf(seen[0]!.face), reads);
    }
    case "seen-after": {
      const seen = seenAt(scene, k);
      if (seen.length === 0) return unsolved(`no place shows after ${k} turns`, reads);
      return solved({ text: listOf(seen.map((x) => sayPlace(x.face))) }, reads);
    }
    case "sum-after":
      return solved({ number: sumOf(seenAt(scene, k)) }, reads);
    case "which-turn": {
      const last = lastTurn(scene);
      for (let t = 1; t <= last; t++)
        if (seenAt(scene, t).some((x) => showsValue(x.face, question.of)))
          return solved({ number: t }, reads);
      return solved({ text: "never" }, reads);
    }
    case "turns-back":
      return solved({ number: periodOf(scene) }, reads);
    case "largest-sum": {
      const last = lastTurn(scene) - (isRing(scene) ? 1 : 0);
      let best = Number.NEGATIVE_INFINITY;
      for (let t = 0; t <= last; t++) best = Math.max(best, sumOf(seenAt(scene, t)));
      return solved({ number: best }, reads);
    }
    case "which-view": {
      const choices = (offered?.choices ?? []) as DiscsScene[];
      return pick(
        choices,
        viewKey(scene, k),
        (c) => viewKey(c, 0),
        reads,
        `what is seen after ${k} turns`,
      );
    }
  }
}

/** discsSolver answers the questions of DiscsQuestion about a face under a card with windows. */
export const discsSolver: Solver<DiscsScene, DiscsQuestion, Record<string, never>> = {
  name: "discs",
  kinds: ["discs"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
