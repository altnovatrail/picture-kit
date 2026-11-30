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
  type CountfigQuestion,
  type CountfigScene,
  check,
  checkTask,
  coinsSolver,
  colorNames,
  countfigSolver,
  type DieQuestion,
  type DieScene,
  type DominoGivens,
  type DominoQuestion,
  type DominoScene,
  describe,
  dieSolver,
  dominoSolver,
  type EmojiSource,
  type GroupsQuestion,
  type GroupsScene,
  groupsSolver,
  kinds,
  type MagicGivens,
  type MagicQuestion,
  type MagicScene,
  magicSolver,
  matches,
  noto,
  type Option,
  objects,
  type Proof,
  type PyramidQuestion,
  type PyramidScene,
  prove,
  provesKey,
  pyramidSolver,
  type Rendered,
  render,
  SceneError,
  type ShapeName,
  type ShapesQuestion,
  type ShapesScene,
  type Solver,
  sameThing,
  sameValue,
  shapeNames,
  shapesSolver,
  solveBalance,
  solvers,
  type TargetGivens,
  type TargetQuestion,
  type TargetScene,
  type Task,
  type Thing,
  targetSolver,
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
const row: ShapesScene = {
  kind: "shapes",
  rows: [
    {
      items: [
        { shape: "triangle", color: "red" },
        { op: "+" },
        { shape: "triangle", color: "red" },
        { op: "=" },
        { number: "8" },
      ],
    },
    { items: [{ shape: "triangle", color: "red" }, { op: "=" }, { ask: true }] },
  ],
};
const value: ShapesQuestion = { ask: "value" };
export const worthOf: Proof = shapesSolver.solve(row, value, {});
const wall: PyramidScene = { kind: "pyramid", rows: [[{ ask: true }], [1, 2]], rule: "sum" };
const brick: PyramidQuestion = { ask: "brick" };
export const top: Proof = pyramidSolver.solve(wall, brick, {});
const cross: MagicScene = { kind: "magic", shape: "cross", slots: [1, 2, { ask: true }, 4, 5] };
const slot: MagicQuestion = { ask: "slot" };
const sum: MagicGivens = { sum: 9 };
export const middle: Proof = magicSolver.solve(cross, slot, sum);
const board: TargetScene = { kind: "target", targets: [{ rings: [5, 3, 1] }] };
const impossible: TargetQuestion = { ask: "impossible-total", among: [2, 7] };
const darts: TargetGivens = { darts: 2 };
export const cannot: Proof = targetSolver.solve(board, impossible, darts);
const tiles: DominoScene = { kind: "domino", layout: "row", tiles: [[2, "cloud"]] };
const hidden: DominoQuestion = { ask: "hidden-half" };
const dots: DominoGivens = { total: 5 };
export const cloud: Proof = dominoSolver.solve(tiles, hidden, dots);
const dice: DieScene = { kind: "die", standard: true, dice: [{ top: 1, front: 2, right: 3 }] };
const bottom: DieQuestion = { ask: "opposite-face", face: "bottom" };
export const under: Proof = dieSolver.solve(dice, bottom, {});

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
