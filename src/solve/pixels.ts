import {
  codeOf,
  type Grid,
  gridOf,
  type PixelCard,
  type PixelsScene,
  paletteOf,
  resultOf,
} from "../kinds/pixels.ts";
import { int, type Obj, type Problems } from "../read.ts";
import { type ColorName, colors } from "../style.ts";
import { alike, choicesOf, pick } from "./choice-scenes.ts";
import { noScene, type Offered, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about pixel cards. Each asks of one card: `of`, a card by its
 * label, or "result", the card that comes out of the scene's changes or of
 * two cards laid together — by default the result when the scene has one,
 * else its one card.
 *
 * - `count`: how many cells of the colour `color` the card has — by default
 *   the second colour of the palette, black of white and black —, a number.
 * - `picture`: which picture option shows the card, a letter; the card is
 *   the result or a blank card, whose code tells its picture. Each option is
 *   a scene of one card that shows its colours, of the same palette.
 * - `code`: the code of row `row` of a card whose code line there is hidden,
 *   a text: the runs, as "0 3 2", or the binary number, as "13".
 * - `cell`: the colour of the cell at `at`, [row, column] from 1 at the top
 *   left, of the result, a blank card or a card of digits, its word as a text.
 */
export type PixelsQuestion =
  | { ask: "count"; color?: ColorName; of?: string }
  | { ask: "picture"; of?: string }
  | { ask: "code"; row: number; of?: string }
  | { ask: "cell"; at: [number, number]; of?: string };

const members = {
  count: ["color", "of"],
  picture: ["of"],
  code: ["row", "of"],
  cell: ["at", "of"],
} as const;

/** The card a question asks of: the result, or a card by its index. */
type Target = { result: true } | { card: number };

function changes(scene: PixelsScene): boolean {
  return scene.ops !== undefined || scene.join !== undefined;
}

/** targetOf reads which card a question asks of, or says why it cannot. */
function targetOf(scene: PixelsScene, of: unknown, problems: Problems): Target | undefined {
  if (of === undefined) return changes(scene) ? { result: true } : { card: 0 };
  const labels = scene.cards.flatMap((c) => (c.label ? [c.label] : []));
  if (of === "result") {
    if (changes(scene)) return { result: true };
    problems.push("question.of: the scene changes no card, so nothing comes out of it");
    return undefined;
  }
  const card = scene.cards.findIndex((c) => c.label === of);
  if (card < 0) {
    problems.push(
      `question.of: must be "result" or a card's label${labels.length ? `: ${labels.join(", ")}` : ", and the cards have none"}`,
    );
    return undefined;
  }
  return { card };
}

function gridAt(scene: PixelsScene, target: Target): Grid {
  return "result" in target ? resultOf(scene)! : gridOf(scene.cards[target.card]!.rows);
}

function nameOf(scene: PixelsScene, target: Target): string {
  if ("result" in target) return "the result";
  const label = scene.cards[target.card]!.label;
  return label ? `card ${label}` : "the card";
}

/** keyOf names a grid with its palette, to tell two pictures apart. */
function keyOf(grid: Grid, palette: readonly ColorName[]): string {
  return JSON.stringify(grid.map((row) => row.map((v) => palette[v])));
}

function choiceKey(choice: PixelsScene): string {
  return keyOf(gridOf(choice.cards[0]!.rows), paletteOf(choice));
}

function checkChoice(choice: PixelsScene, path: string, problems: Problems): void {
  const card: PixelCard = choice.cards[0]!;
  if (choice.cards.length !== 1 || changes(choice))
    problems.push(`${path}: a picture option is one card, unchanged`);
  else if ((card.show ?? "picture") !== "picture" || card.code !== undefined)
    problems.push(`${path}.cards[0]: a picture option shows its colours, with no code`);
}

function check(
  question: unknown,
  givens: unknown,
  scene: PixelsScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  noGivens(givens, problems);
  if (ask === "picture") {
    const before = problems.length;
    const choices = choicesOf<PixelsScene>(offered, ask, "pixels", checkChoice, problems);
    if (problems.length === before) {
      alike(choices, choiceKey, problems);
      if (scene)
        choices.forEach((c, i) => {
          if (paletteOf(c).join() !== paletteOf(scene).join())
            problems.push(`choices[${i}].palette: a picture option has the scene's colours`);
        });
    }
  }
  if (!scene) {
    sceneless(ask, "a scene of pixel cards", problems);
    return problems;
  }
  const target = targetOf(scene, q.of, problems);
  if (!target) return problems;
  const card = "card" in target ? scene.cards[target.card]! : undefined;
  const show = card?.show ?? "picture";
  const grid = gridAt(scene, target);
  const name = nameOf(scene, target);
  if (ask === "count") checkColour(scene, q, problems);
  if ((ask === "picture" || ask === "cell") && card && show === "picture")
    problems.push(`question.of: ${name} shows its colours; ${ask} asks of what is not drawn`);
  if (ask === "picture" && card && show === "digits")
    problems.push(`question.of: ${name} shows digits; picture asks of the result or a blank card`);
  if (ask === "code") {
    if (!card?.code) problems.push(`question.of: ${name} has no code beside it`);
    else {
      const before = problems.length;
      const row = int(q.row, "question.row", problems, 1, grid.length);
      if (problems.length === before && !card.hide?.includes(row))
        problems.push(`question.row: the code of row ${row} is drawn; hide it to ask of it`);
    }
  }
  if (ask === "cell") checkAt(q.at, grid, problems);
  return problems;
}

function checkColour(scene: PixelsScene, q: Obj, problems: Problems): void {
  const palette = paletteOf(scene);
  if (q.color === undefined) {
    if (palette.length > 2)
      problems.push(
        `question.color: the palette has ${palette.length} colours; say which to count`,
      );
  } else if (!palette.includes(q.color as ColorName))
    problems.push(`question.color: must be a colour of the palette: ${palette.join(", ")}`);
}

function checkAt(at: unknown, grid: Grid, problems: Problems): void {
  if (!Array.isArray(at) || at.length !== 2) {
    problems.push("question.at: must be a cell, [row, column], as [2, 3]");
    return;
  }
  int(at[0], "question.at[0]", problems, 1, grid.length);
  int(at[1], "question.at[1]", problems, 1, grid[0]!.length);
}

function solve(
  scene: PixelsScene | undefined,
  question: PixelsQuestion,
  _givens: unknown,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const target = targetOf(scene, question.of, [])!;
  const palette = paletteOf(scene);
  const reads = [
    ...(scene.palette ? ["palette"] : []),
    ...("result" in target
      ? [...scene.cards.map((_, i) => `cards[${i}]`), scene.ops ? "ops" : "join"]
      : [`cards[${target.card}]`]),
  ];
  const grid = gridAt(scene, target);
  switch (question.ask) {
    case "count": {
      const colour = palette.indexOf(question.color ?? palette[1]!);
      return solved({ number: grid.flat().filter((v) => v === colour).length }, reads);
    }
    case "picture": {
      const choices = (offered?.choices ?? []) as PixelsScene[];
      return pick(choices, keyOf(grid, palette), choiceKey, reads, nameOf(scene, target));
    }
    case "code": {
      const card = scene.cards[(target as { card: number }).card]!;
      return solved({ text: codeOf(card.code!, grid[question.row - 1]!) }, reads);
    }
    default: {
      const [r, c] = question.at;
      const v = grid[r - 1]![c - 1]!;
      return solved({ text: colors[palette[v]!].word }, reads);
    }
  }
}

/** The facts of pixel cards are the palette the scene names, each card, and its changes or rule. */
function facts(scene: PixelsScene): string[] {
  return [
    ...(scene.palette ? ["palette"] : []),
    ...scene.cards.map((_, i) => `cards[${i}]`),
    ...(scene.ops ? ["ops"] : []),
    ...(scene.join ? ["join"] : []),
  ];
}

/** pixelsSolver answers the questions of PixelsQuestion about pixel cards. */
export const pixelsSolver: Solver<PixelsScene, PixelsQuestion, undefined> = {
  name: "pixels",
  kinds: ["pixels"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
