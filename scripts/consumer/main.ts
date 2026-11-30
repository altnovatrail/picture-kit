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
  type CubesGivens,
  type CubesQuestion,
  check,
  checkTask,
  coinsSolver,
  colorNames,
  countfigSolver,
  cubesSolver,
  describe,
  type EmojiSource,
  type FigureQuestion,
  type FoldQuestion,
  figureSolver,
  foldSolver,
  type GroupsQuestion,
  type GroupsScene,
  groupsSolver,
  kinds,
  type LayersGivens,
  layersSolver,
  type MatchsticksGivens,
  type MatchsticksQuestion,
  matches,
  matchsticksSolver,
  noto,
  type Option,
  type OverlayQuestion,
  objects,
  overlaySolver,
  type Proof,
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
  type Task,
  type Thing,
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
const tower = { kind: "cubes", structures: [{ heights: [[2, 3, 1]] }] };
const cubes: CubesQuestion = { ask: "how-many-cubes" };
const ground: CubesGivens = { on: "row" };
export const built: Proof = prove("cubes", tower, cubes, ground);
const sticks: MatchsticksQuestion = { ask: "move-one" };
const offered: MatchsticksGivens = { options: [{ number: 9 }, { number: 8 }] };
export const moved: Proof = prove(
  "matchsticks",
  { kind: "matchsticks", text: "6" },
  sticks,
  offered,
);
export const pile: LayersGivens = { place: "first" };
export const mirrors: FigureQuestion["ask"][] = ["mirror-image", "turned"];
export const opened: FoldQuestion["ask"] = "unfolded";
export const seen: OverlayQuestion["ask"] = "seen-together";
export const more: string[] = [
  cubesSolver,
  figureSolver,
  foldSolver,
  overlaySolver,
  layersSolver,
  matchsticksSolver,
].map((s) => s.name);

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
