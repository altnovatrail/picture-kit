// What a consumer writes, type-checked by scripts/consumer.ts against the package as npm pack makes
// it: never built, and never checked by the repository's own programs. The consumer has the types
// of neither Node nor the DOM, so what it reads it exports rather than prints.
import {
  type Answer,
  type BalanceScene,
  balanceSolver,
  type CoinsQuestion,
  type CoinsScene,
  type ColorName,
  type CommandsGivens,
  type CommandsQuestion,
  type CommandsScene,
  type CountfigQuestion,
  type CountfigScene,
  check,
  checkTask,
  coinsSolver,
  colorNames,
  commandsSolver,
  countfigSolver,
  describe,
  type EmojiSource,
  type GridGivens,
  type GridQuestion,
  type GridScene,
  type GroupsQuestion,
  type GroupsScene,
  gridSolver,
  groupsSolver,
  kinds,
  matches,
  noto,
  type Option,
  objects,
  type PiecesGivens,
  type PiecesQuestion,
  type PiecesScene,
  type Proof,
  piecesSolver,
  prove,
  provesKey,
  type Rendered,
  render,
  SceneError,
  type ShapeName,
  type Solver,
  sameThing,
  sameValue,
  shapeNames,
  solveBalance,
  solvers,
  type TangramScene,
  type Task,
  type Thing,
  type TilesScene,
  unread,
  type Value,
  wordOf,
} from "@altnovatrail/picture-kit";

// A scene is data: whatever a model wrote, checked before it is drawn.
const written: unknown = JSON.parse(
  '{"kind":"die","standard":true,"dice":[{"top":1,"front":2,"right":3}]}',
);
const problems: string[] = check(written);
export const words: string = problems.length === 0 ? describe(written) : problems.join("\n");

// A drawn scene gives its document, its size and its words, with the package's emoji or another's.
const own: EmojiSource = (code) => noto(code);
export function drawn(): Rendered | string[] {
  try {
    return render(written, own);
  } catch (error) {
    if (error instanceof SceneError) return [error.message];
    throw error;
  }
}

// The closed lists.
export const kindNames: string[] = kinds.map((kind) => kind.kind);
export const color: ColorName | undefined = colorNames[0];
export const shape: ShapeName | undefined = shapeNames[0];
export const apple: string | undefined = objects["fruit.apple"]?.word;

// The solver of balances reads a scene of its kind and proves an answer, or gives candidates.
const scene: BalanceScene = {
  kind: "balance",
  scales: [{ left: ["fruit.pear"], right: ["fruit.apple"], tilt: "left" }],
};
const answer: Answer = solveBalance(scene, { ask: "heaviest" });
export const heaviest: unknown = answer.proved ? answer.answer : answer.candidates;
const pear: Thing = "fruit.pear";
export const pears: string = wordOf(pear, 2);
export const same: boolean = sameThing(pear, { ball: "red" });

// A topic's solver proves a task's answer from its scene and names what it read; the gate holds the
// options and the key to that proof.
export const solverNames: string[] = solvers.map((s: Solver) => s.name);
const groups: GroupsScene = {
  kind: "groups",
  groups: [{ holder: "tree", items: [{ thing: "fruit.pear", count: 3 }] }],
};
const howMany: GroupsQuestion = { ask: "how-many", of: "fruit.pear" };
const proof: Proof = prove("groups", groups, howMany);
export const read: string[] = proof.reads;
export const count: Value | undefined = proof.proved ? proof.answer : undefined;
const options: Option[] = [{ number: 3 }, { number: 4 }, { undecided: true }];
export const keyed: string[] = provesKey(proof, options, 0);
export const first: boolean = options[0] !== undefined && matches(options[0], proof);
export const three: boolean = sameValue({ number: 3 }, { number: 3 });
export const missed: string[] = unread(groupsSolver.facts(groups), proof.reads);
const task: Task = { solver: "groups", scene: groups, question: howMany, options, key: 0 };
export const gate: string[] = checkTask(task);
const coins: CoinsScene = { kind: "coins", groups: [{ holder: "hand", items: [{ coin: 5 }] }] };
const total: CoinsQuestion = { ask: "total" };
export const worth: Proof = coinsSolver.solve(coins, total, {});
const figure: CountfigScene = {
  kind: "countfig",
  points: [
    { name: "A", at: [0, 0] },
    { name: "B", at: [4, 0] },
  ],
  segments: [["A", "B"]],
};
const segments: CountfigQuestion = { ask: "count-segments" };
export const lines: Proof = countfigSolver.solve(figure, segments, {});
export const heavy: Proof = balanceSolver.solve(scene, { ask: "heaviest" }, {});
const maze: GridScene = {
  kind: "grid",
  cells: [[{ thing: "animal.mouse" }, "", { thing: "food.cheese" }]],
};
const walk: GridQuestion = { ask: "fewest-steps" };
const ends: GridGivens = { walker: "animal.mouse", goal: "food.cheese" };
export const steps: Proof = gridSolver.solve(maze, walk, ends);
const board: CommandsScene = {
  kind: "commands",
  start: { at: [2, 1] },
  board: { rows: 2, cols: 2, target: { at: [1, 2], thing: "toy.gift" } },
};
const which: CommandsQuestion = { ask: "which-program" };
const programs: CommandsGivens = { options: [{ kind: "commands", commands: ["up", "right"] }] };
export const program: Proof = commandsSolver.solve(board, which, programs);
const domino: PiecesScene = {
  kind: "pieces",
  pieces: [
    {
      cells: [
        [0, 0],
        [0, 1],
      ],
      color: "red",
    },
  ],
  board: { rows: 2, cols: 2 },
};
const cover: PiecesQuestion = { ask: "how-many-cover" };
const none: PiecesGivens = {};
export const copies: Proof = piecesSolver.solve(domino, cover, none);
export const tangram: TangramScene = { kind: "tangram", apart: [{ piece: "square" }] };
export const floor: TilesScene = {
  kind: "tiles",
  shape: "square",
  layout: "row",
  tiles: [{ empty: true }],
};

// @ts-expect-error A question of groups asks one of its questions.
export const wrongAsk: GroupsQuestion = { ask: "how-much" };
// @ts-expect-error An option is a value of one shape, or undecided.
export const wrongOption: Option = { count: 3 };
// @ts-expect-error The source of emoji gives a file's text for an emoji's code.
render(written, (code: number) => code);
// @ts-expect-error A question asks one of the solver's questions.
solveBalance(scene, { ask: "lightest-two" });
// @ts-expect-error A colour is a word of the palette.
export const purple: ColorName = "not-a-colour";
