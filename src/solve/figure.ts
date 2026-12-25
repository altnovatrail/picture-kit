import { type Card, type Change, change, type FigureScene, type Mark } from "../kinds/figure.ts";
import type { Problems } from "../read.ts";
import { thingKey } from "../things.ts";
import { alike, choicesOf, pick, shows } from "./choice-scenes.ts";
import { noScene, type Offered, type Proof, type Solver } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about a card and its change, each answered by the letter of
 * the right one of the task's picture options, figure scenes with show
 * "result", each the card after its own change, or the card unchanged.
 *
 * - `mirror-image`: which option is the card flipped as the scene's flip
 *   says, its colours switched too if a swap says so; the scene has a flip
 *   and no turn.
 * - `turned`: which option is the card after the scene's turn, its colours
 *   switched too if a swap says so; the scene has a turn and no flip.
 * - `mirror-then-turn`: which option is the card flipped as the scene's flip
 *   says and then turned as its turn says, in that order, its colours
 *   switched last if a swap says so; the scene has a flip and a turn. It is
 *   refused too where the flip alone, or the turn alone, makes the card look
 *   as both do, with the colours switched or not, for a learner who leaves
 *   one move out would be right as well.
 * - `turn-then-mirror`: which option is the card turned as the scene's turn
 *   says and then flipped as its flip says, in that order, its colours
 *   switched last if a swap says so; the scene has `first` "turn", a turn of
 *   90 or 270 and a flip. A half turn is refused, for it gives the same card
 *   before a flip and after it. It is refused as mirror-then-turn is, and too
 *   where the flip and then the turn make the card look the same, with the
 *   colours switched or not.
 *
 * Every question but turn-then-mirror refuses a scene with `first`.
 *
 * Every part of the card moves together: its colours, its dots, its things,
 * arrows and letters, each turned and mirrored as the card is. The
 * statement's picture asks — show "ask" — and never draws the answer. The
 * question is refused where the card looks the same after its change, and
 * where two options look the same; a thing or a letter turned or mirrored is
 * taken to look the same, for a picture or a letter may be its own mirror
 * image, and children of 6 write letters both ways round. It takes no givens.
 */
export type FigureQuestion = {
  ask: "mirror-image" | "turned" | "mirror-then-turn" | "turn-then-mirror";
};

const members = {
  "mirror-image": [],
  turned: [],
  "mirror-then-turn": [],
  "turn-then-mirror": [],
} as const;

/** What the right option of each question shows, as a proof that finds none says it. */
const wanted: Record<FigureQuestion["ask"], string> = {
  "mirror-image": "the card in the mirror",
  turned: "the card turned",
  "mirror-then-turn": "the card flipped, then turned",
  "turn-then-mirror": "the card turned, then flipped",
};

/**
 * keyOf names what a card shows; loose, it leaves out how its things and
 * letters are turned and mirrored.
 */
function keyOf(card: Card, loose: boolean): string {
  const look = (m: Mark) => {
    if ("dot" in m) return { dot: m.dot };
    if ("arrow" in m) return { arrow: m.arrow, turn: (m.turn ?? 0) % 360 };
    const what =
      "letter" in m ? { letter: m.letter, color: m.color ?? null } : { thing: thingKey(m.thing) };
    return loose ? what : { ...what, turn: (m.turn ?? 0) % 360, mirror: m.mirror === true };
  };
  const marks = [...(card.marks ?? [])]
    .sort((a, b) => a.at.localeCompare(b.at))
    .map((m) => ({ at: m.at, ...look(m) }));
  return JSON.stringify({
    shape: card.shape,
    cut: card.cut ?? "none",
    colors: card.colors,
    marks,
  });
}

const shownBy = (option: FigureScene) => change(option.card, option);

/**
 * shortcut names what makes the card look as the whole change does with less of it: nothing at all
 * or, where the scene both flips and turns, one of the two moves, the colours switched or not, or
 * no move but the switch; or, where it turns first, the two moves in the other order.
 */
function shortcut(scene: FigureScene, both: boolean): string | undefined {
  const { card, flip = "none", turn = 0, swap } = scene;
  const switched: Change[] = swap ? [{}, { swap }] : [{}];
  const less: [Change, string][] = [[{}, "unchanged"]];
  if (both)
    for (const s of switched)
      less.push(
        [{ flip, ...s }, "flipped and not turned"],
        [{ turn, ...s }, "turned and not flipped"],
      );
  if (both && scene.first === "turn" && turn !== 180)
    for (const s of switched) less.push([{ flip, turn, ...s }, "flipped first and then turned"]);
  if (both && swap) less.push([{ swap }, "neither flipped nor turned"]);
  const whole = keyOf(change(card, scene), true);
  return less.find(([how]) => keyOf(change(card, how), true) === whole)?.[1];
}

function check(
  question: unknown,
  givens: unknown,
  scene: FigureScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { ask } = read;
  const before = problems.length;
  const choices = choicesOf<FigureScene>(
    offered,
    ask,
    "figure",
    (o, path) => {
      shows(o, path, "result", "result", problems);
    },
    problems,
  );
  if (problems.length === before) alike(choices, (o) => keyOf(shownBy(o), true), problems);
  if (!scene) {
    sceneless(ask, "a scene of figure, the card", problems);
    return problems;
  }
  const flips = (scene.flip ?? "none") !== "none";
  const turns = (scene.turn ?? 0) !== 0;
  if (ask === "mirror-image" && !flips)
    problems.push("flip: mirror-image asks of a card flipped over; give the scene a flip");
  if (ask === "mirror-image" && turns)
    problems.push("turn: mirror-image asks of a mirror alone; a turn and a mirror at once is two");
  if (ask === "turned" && !turns)
    problems.push("turn: turned asks of a card turned; give the scene a turn");
  if (ask === "turned" && flips)
    problems.push("flip: turned asks of a turn alone; a turn and a mirror at once is two");
  if (ask === "mirror-then-turn" && !flips)
    problems.push("flip: mirror-then-turn asks of a card flipped, then turned; give it a flip");
  if (ask === "mirror-then-turn" && !turns)
    problems.push("turn: mirror-then-turn asks of a card flipped, then turned; give it a turn");
  const inOrder = ask === "mirror-then-turn" || ask === "turn-then-mirror";
  if (ask === "turn-then-mirror") {
    if (!turns || !flips || scene.first !== "turn")
      problems.push(
        'first: turn-then-mirror asks of a card turned, then flipped; give it a turn, a flip and first "turn"',
      );
    else if (scene.turn === 180)
      problems.push(
        "turn: a half turn gives the same card before a flip and after it; give a quarter turn, 90 or 270",
      );
  } else if (scene.first !== undefined)
    problems.push(`first: only turn-then-mirror reads a card turned first; ${ask} does not`);
  if ((scene.show ?? "result") !== "ask")
    problems.push('show: the statement\'s picture asks, show "ask", and draws no answer');
  const less = shortcut(scene, inOrder && flips && turns);
  if (less !== undefined)
    problems.push(
      `card: looks the same after its change, so the card ${less} would be right as well`,
    );
  return problems;
}

/** What a figure shows: the card and the change the question names. */
function factsOf(scene: FigureScene): string[] {
  return [
    "card",
    ...((scene.flip ?? "none") !== "none" ? ["flip"] : []),
    ...((scene.turn ?? 0) !== 0 ? ["turn"] : []),
    ...(scene.first ? ["first"] : []),
    ...(scene.swap ? ["swap"] : []),
  ];
}

function solve(
  scene: FigureScene | undefined,
  question: FigureQuestion,
  _givens: unknown,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const answer = keyOf(change(scene.card, scene), false);
  const choices = (offered?.choices ?? []) as FigureScene[];
  return pick(
    choices,
    answer,
    (o) => keyOf(shownBy(o), false),
    factsOf(scene),
    wanted[question.ask],
  );
}

/** figureSolver picks the card after its change: the questions of FigureQuestion. */
export const figureSolver: Solver<FigureScene, FigureQuestion, Record<string, never>> = {
  name: "figure",
  kinds: ["figure"],
  questions: Object.keys(members),
  check,
  facts: factsOf,
  solve,
};
