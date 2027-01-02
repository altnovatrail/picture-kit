// What a consumer writes, type-checked by scripts/consumer.ts against the package as npm pack makes
// it: never built, and never checked by the repository's own programs. The consumer has the types
// of neither Node nor the DOM, so what it reads it exports rather than prints.
import {
  type AmountFact,
  type AmountsGivens,
  type AmountsQuestion,
  type Answer,
  type AskedThrough,
  type BagsGivens,
  type BagsQuestion,
  type BalanceScene,
  type BestChosenGivens,
  type BestChosenQuestion,
  type BestOfPlacesGivens,
  type BestOfPlacesQuestion,
  type Bought,
  type ByAnswersGivens,
  type ByAnswersQuestion,
  type ByRuleGivens,
  type ByRuleQuestion,
  balanceSolver,
  type CalendarGivens,
  type CalendarQuestion,
  type CellWindow,
  type ChoicesScene,
  type ClockGivens,
  type ClockQuestion,
  type CoinsQuestion,
  type CoinsScene,
  type ColorName,
  type ColoursGivens,
  type ColoursQuestion,
  type CommandsGivens,
  type CommandsQuestion,
  type CommandsScene,
  type CountfigQuestion,
  type CountfigScene,
  type CubesGivens,
  type CubesQuestion,
  calendarSolver,
  check,
  checkTask,
  clockSolver,
  coinsSolver,
  colorNames,
  commandsSolver,
  countfigSolver,
  cubesSolver,
  type DateRule,
  type DecimalsGivens,
  type DecimalsQuestion,
  type DieFace,
  type DieQuestion,
  type DieScene,
  type DivisorCountGivens,
  type DivisorCountQuestion,
  type DominoGivens,
  type DominoQuestion,
  type DominoScene,
  decimalsSolver,
  describe,
  dieSolver,
  dominoSolver,
  type EmojiSource,
  type EndlessTerm,
  type EndlessValueGivens,
  type EndlessValueQuestion,
  type EnumerateGivens,
  type EnumerateListedGivens,
  type EnumerateListedQuestion,
  type EnumerateQuestion,
  type EnumerateToldGivens,
  type EnumerateToldQuestion,
  enumerateSolver,
  type FigureQuestion,
  type FillingsGivens,
  type FillingsQuestion,
  type FoldQuestion,
  type FractionRowGivens,
  type FractionRowQuestion,
  type FromMeanGivens,
  type FromMeanQuestion,
  type FromPairSumsGivens,
  type FromPairSumsQuestion,
  type FromPartsGivens,
  type FromPartsQuestion,
  type FromWindowsGivens,
  type FromWindowsQuestion,
  figureSolver,
  foldSolver,
  type GapsGivens,
  type GapsQuestion,
  type GearsGivens,
  type GearsQuestion,
  type GearsScene,
  type GearTrain,
  type Gift,
  type GridGivens,
  type GridPart,
  type GridQuestion,
  type GridScene,
  type GroupsGivens,
  type GroupsQuestion,
  type GroupsScene,
  gapsSolver,
  gearsSolver,
  gridSolver,
  groupsSolver,
  type HiddenClue,
  type HowManyDatesGivens,
  type HowManyDatesQuestion,
  type HowManyRowsGivens,
  type HowManyRowsQuestion,
  type HowManySharesGivens,
  type HowManySharesQuestion,
  isLang,
  type KindFact,
  type KindRef,
  kinds,
  type LaidPiece,
  type Lang,
  type LayersGivens,
  type LongBlock,
  type LongDigitsGivens,
  type LongDigitsQuestion,
  type LongTerm,
  languages,
  layersSolver,
  type MagicGivens,
  type MagicQuestion,
  type MagicScene,
  type MarksQuestion,
  type MatchsticksGivens,
  type MatchsticksQuestion,
  type MeanFact,
  type MissingFromRowGivens,
  type MissingFromRowQuestion,
  type MixedColour,
  magicSolver,
  matches,
  matchsticksSolver,
  type Name,
  type NumberClue,
  names,
  noto,
  type OddGivens,
  type OddNeighboursGivens,
  type OddNeighboursQuestion,
  type OddQuestion,
  type Offered,
  type OneFromEachGivens,
  type OneFromEachQuestion,
  type Option,
  type OrderClue,
  type OrderEvent,
  type OrderGivens,
  type OrderQuestion,
  type OverlayQuestion,
  objects,
  orderSolver,
  overlaySolver,
  type ParityGivens,
  type ParityQuestion,
  type PartTerm,
  type PatternGivens,
  type PatternQuestion,
  type PiecesGivens,
  type PiecesQuestion,
  type PiecesScene,
  type PigeonholeGivens,
  type PigeonholeQuestion,
  type PigeonholeToldGivens,
  type PigeonholeToldQuestion,
  type PlaceSignsGivens,
  type PlaceSignsQuestion,
  type PlainOrderClue,
  type Proof,
  type PutAsideGivens,
  type PutAsideQuestion,
  type PyramidGivens,
  type PyramidQuestion,
  type PyramidScene,
  paritySolver,
  piecesSolver,
  pigeonholeSolver,
  prove,
  provesKey,
  pyramidSolver,
  type Rendered,
  type RowCase,
  type RowFromSumGivens,
  type RowFromSumQuestion,
  type RowKind,
  type RowTest,
  render,
  type SameDateGivens,
  type SameDateQuestion,
  type SameRestGivens,
  type SameRestQuestion,
  type Say,
  SceneError,
  type SetClue,
  type ShapeName,
  type ShapesQuestion,
  type ShapesScene,
  type Sheet,
  type Solver,
  type SumRule,
  sameThing,
  sameValue,
  shapeNames,
  shapesSolver,
  sheets,
  solveBalance,
  solvers,
  type TakenOut,
  type TangramScene,
  type TargetGivens,
  type TargetQuestion,
  type TargetScene,
  type Task,
  type ThenMean,
  type Thing,
  type TilesScene,
  type TwoBeforeGivens,
  type TwoNumbersGivens,
  type TwoNumbersQuestion,
  type TwoNumbersTerm,
  targetSolver,
  trains,
  type UnknownCardGivens,
  type UnknownCardQuestion,
  unitOf,
  unread,
  type Value,
  type Wanted,
  type WaysToLayGivens,
  type WaysToLayQuestion,
  type WorkedClue,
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
// The same scene drawn and worded in Russian, a scene's own words given by the caller.
const russian: Say = { lang: "ru", texts: { Garden: "Сад" } };
export const russianWords: string = problems.length === 0 ? describe(written, russian) : "";
export const spoken: readonly Lang[] = languages.filter(isLang);
export const tom: Name | undefined = names.Tom;
export const grushi: string = wordOf("fruit.pear", 2, "ru");
export function drawnIn(lang: Lang): Rendered {
  return render(written, own, { lang });
}

// The same scene laid out for a phone.
export const phone: Sheet | undefined = sheets.find((sheet) => sheet === "narrow");
export function drawnFor(sheet: Sheet): Rendered {
  return render(written, own, { sheet });
}

export function drawn(): Rendered | string[] {
  try {
    return render(written, own);
  } catch (error) {
    if (error instanceof SceneError) return [error.message];
    throw error;
  }
}

// Pieces offered as choices beside a wall of tiles are drawn at the wall's scale.
const tiled: unknown = JSON.parse(
  '{"kind":"tiles","shape":"square","layout":"grid","columns":2,"tiles":[{"fill":"blue"},{"empty":true}]}',
);
const piece = (cells: [number, number][]) => ({
  kind: "pieces",
  pieces: [{ cells, color: "yellow" }],
});
const unit: number | undefined = unitOf(tiled);
export const offered: ChoicesScene = {
  kind: "choices",
  options: [
    piece([[0, 0]]),
    piece([
      [0, 0],
      [0, 1],
    ]),
  ],
  ...(unit === undefined ? {} : { unit }),
};

// The closed lists.
export const kindNames: string[] = kinds.map((kind) => kind.kind);
export const color: ColorName | undefined = colorNames[0];
export const shape: ShapeName | undefined = shapeNames[0];
export const apple: string | undefined = objects["fruit.apple"]?.word;

// The solver of balances reads a scene of its kind and proves an answer, or gives candidates.
const scene: BalanceScene = {
  kind: "balance",
  scales: [
    { left: ["fruit.pear"], right: ["fruit.apple"], tilt: "left" },
    { left: ["fruit.apple"], right: ["fruit.lemon"], tilt: "left" },
  ],
  perLine: 1,
};
const answer: Answer = solveBalance(scene, { ask: "heaviest" });
export const heaviest: unknown = answer.proved ? answer.answer : answer.candidates;
const pear: Thing = "fruit.pear";
export const gap: Answer = solveBalance(scene, {
  ask: "weight-of",
  of: [pear],
  than: ["fruit.apple"],
  unit: "g",
});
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
export const compared: GroupsQuestion[] = [
  { ask: "shared-left", among: 2, missing: true },
  { ask: "times-as-many", a: { in: "A" }, b: { in: "B" } },
  { ask: "to-equal", a: "A", b: "B", times: 3 },
  { ask: "two-kinds", of: "A", groups: 9, "things-in-all": 35 },
  { ask: "how-many-groups", size: 90, groups: 30 },
  { ask: "worth-of", want: "count", round: "down" },
  { ask: "before-moves", of: "A" },
  { ask: "kinds-by-fact", of: "A", "parts-in-all": 50, heads: 14 },
  { ask: "mean", of: ["small", "large"] },
];
const gifts: Gift[] = [
  { from: "A", to: "B", double: true },
  { from: "B", to: "A", count: 5 },
];
const kind: KindRef = { card: "yes" };
const facts: KindFact[] = [{ of: kind, than: "fruit.pear", more: 0 }];
export const storied: GroupsGivens[] = [{ moves: gifts }, { facts }, { worth: 240, sum: 500 }];
const means: MeanFact[] = [{ of: ["dancers", "teacher"], is: 13 }];
export const danced: GroupsGivens = { groups: { dancers: "?", teacher: 1 }, means };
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
// A picture option is a letter option, and its scene is in choices, A's first.
const card = (dot: "red" | "blue") => ({
  kind: "figure",
  card: { shape: "square", colors: ["white"], marks: [{ at: "top-left", dot }] },
  show: "result",
});
const mirrored: Task = {
  solver: "figure",
  scene: { ...card("red"), flip: "horizontal", show: "ask" },
  question: { ask: "mirror-image" },
  options: [{ letter: "A" }, { letter: "B" }],
  choices: [card("red"), card("blue")],
  key: 0,
};
export const pictured: string[] = checkTask(mirrored);
const coins: CoinsScene = { kind: "coins", groups: [{ holder: "hand", items: [{ coin: 5 }] }] };
const total: CoinsQuestion = { ask: "total" };
export const worth: Proof = coinsSolver.solve(coins, total, {});
const bought: Bought = { good: 0, count: 3 };
const cost: CoinsQuestion = { ask: "cost", buy: [bought] };
export const paying: CoinsQuestion[] = [
  { ask: "ways-to-pay", price: 50, any: [5] },
  { ask: "cannot-pay", of: "largest", any: true, "up-to": 100 },
  { ask: "how-many-amounts" },
];
export const paid: Proof = coinsSolver.solve(
  { kind: "coins", goods: [{ thing: "toy.kite", price: "40" }] },
  cost,
  {},
);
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
export const blocks: CountfigQuestion[] = [
  { ask: "count-rectangles", with: [2, 3], without: true },
  { ask: "count-of-size", size: [2, 3], turned: true },
  { ask: "count-on-dots", stand: "straight" },
  { ask: "count-on-dots", shape: "right-triangle", stand: "straight" },
  { ask: "count-by-points" },
];
const posts: GapsQuestion = { ask: "gaps" };
export const fence: Proof = prove("gaps", { kind: "line", style: "fence", count: 5 }, posts);
const further: GapsQuestion = { ask: "gap-worth" };
const shared: GapsGivens = { from: [1, 3], worth: 20, to: [1, 5] };
export const along: Proof = gapsSolver.solve(
  { kind: "line", style: "fence", count: 5 },
  further,
  shared,
);
const bothSides: GapsGivens = { rows: 2, points: 10, from: "row", worth: 20, to: [1, 3] };
export const road: string[] = gapsSolver.check(further, bothSides, undefined);
const turnOf: GearsQuestion = { ask: "turn-of", of: "B" };
export const turning: string[] = gearsSolver.check(turnOf, undefined, undefined);
const axles: GearTrain = [12, [36, 10], 40];
const wound: GearsGivens = { train: axles, turns: 12 };
export const windings: string[] = gearsSolver.check({ ask: "turns" }, wound, undefined);
// The wheels that turn together, by their places in the scene, for a caller that counts their steps.
const pair: GearsScene = {
  kind: "gears",
  gears: [
    { id: "A", teeth: 8 },
    { id: "B", teeth: 12, next: "A", at: "right" },
  ],
};
export const apart: number = new Set(trains(pair).root).size;
const next: PatternQuestion = { ask: "next-in-row" };
const told: PatternGivens = {};
export const lamps: Proof = prove(
  "pattern",
  { kind: "line", style: "row", things: ["thing.bulb", "thing.bulb", { ask: true }] },
  next,
  told,
);
const far: PatternQuestion = { ask: "first-past", tell: "place", of: "sum" };
const above: PatternGivens = { past: 1000, times: 3 };
export const days: Proof = prove(
  "pattern",
  { kind: "line", style: "row", things: [{ card: "3" }, { card: "9" }] },
  far,
  above,
);
const signs: PatternQuestion = { ask: "signed-sum", signs: "+-" };
export const counted: [PatternQuestion, PatternGivens][] = [
  [signs, { until: 3 }],
  [{ ask: "long-value" }, { terms: [[25, 39, 4], [7]], signs: ["+", "-"] }],
];
const odd7: RowTest = { parity: "odd" };
const cases: RowCase[] = [{ if: odd7, do: ["+7"] }, { do: ["÷2"] }];
const byRule: ByRuleQuestion = { ask: "by-rule", want: "round" };
const ruled: ByRuleGivens = { start: [11], rule: cases };
const fromSum: RowFromSumQuestion = { ask: "row-from-sum", want: "count", which: "most" };
const ninety: RowFromSumGivens = { sum: 90 };
const fractions: FractionRowQuestion = { ask: "fraction-row" };
const unders: FractionRowGivens = { under: [11, 12], step: 1, count: 9 };
const leftOut: MissingFromRowQuestion = { ask: "missing-from-row", want: "changed" };
const hundred: MissingFromRowGivens = { sum: 100, change: "out" };
const twoBefore: TwoBeforeGivens = { rule: "two-before", total: 108 };
export const rowsTold: [PatternQuestion, PatternGivens][] = [
  [byRule, ruled],
  [fromSum, ninety],
  [fractions, unders],
  [leftOut, hundred],
  [{ ask: "missing-in-row" }, twoBefore],
];
const thirds: EndlessTerm = { start: "0", round: "3" };
const endless: EndlessValueQuestion = { ask: "endless-value", want: "value" };
const terms: EndlessValueGivens = { terms: [thirds] };
const fromMean: FromMeanQuestion = { ask: "from-mean", want: "added" };
const one: ThenMean = { add: "?", mean: "4.4" };
const quarters: FromMeanGivens = {
  mean: "4.25",
  count: 4,
  // biome-ignore lint/suspicious/noThenProperty: a given of from-mean, awaited nowhere
  then: one,
};
const fromParts: FromPartsQuestion = { ask: "from-parts", want: "all" };
const wholes: PartTerm = { times: -2, part: "whole" };
const partly: FromPartsGivens = {
  facts: [{ terms: [{ times: 5, part: "number" }, wholes], is: "30.5" }],
};
export const pointed: [DecimalsQuestion, DecimalsGivens][] = [
  [endless, terms],
  [fromMean, quarters],
  [fromParts, partly],
];
export const eleventh: Proof = decimalsSolver.solve(undefined, endless, terms);
export const plates: Proof = paritySolver.solve(undefined, { ask: "ring-size" }, { count: 7 });
const wiped: ParityGivens = { board: [1, 2, 3, 4, 5, 6], write: "difference" };
export const last: Proof = prove("parity", undefined, { ask: "can-it-be" }, wiped, {
  options: [{ number: 2 }, { number: 3 }],
});
const meets: ParityQuestion = { ask: "can-come", want: "can" };
const beads: ParityGivens = { kinds: [4, 6, 11], does: [[-1, -1, 2]], goal: "one-kind" };
const inPairs: ParityGivens = { numbers: 3, of: "pairs", sums: [15, 18, 22] };
export const come: Proof[] = [
  paritySolver.solve(undefined, meets, beads),
  paritySolver.solve(undefined, { ask: "sums-can-be" }, inPairs),
  paritySolver.solve(undefined, { ask: "side-by-side", want: "all" }, { aa: 5, bb: 17, times: 2 }),
];
const turned: ParityQuestion = { ask: "fewest-flips", to: "thing.cup-up" };
const five: ParityGivens = { flip: 5 };
export const cups: Proof = paritySolver.solve(
  { kind: "line", style: "row", things: Array(8).fill("thing.cup-down") },
  turned,
  five,
);
export const heavy: Proof = balanceSolver.solve(scene, { ask: "heaviest" }, {});
const odd: OddQuestion = { ask: "fewest-weighings" };
const eight: OddGivens = { odd: "heavier", things: 8 };
export const weighings: Proof = balanceSolver.solve(undefined, odd, eight);
const unknown: OddQuestion = { ask: "fewest-weighings", find: "kind" };
export const kindOnly: Proof = balanceSolver.solve(undefined, unknown, {
  odd: "either",
  things: 12,
});
const mixedBeads: MixedColour[] = [
  { color: "red", odd: "lighter", count: 13 },
  { color: "blue", odd: "heavier", count: 14 },
];
const mixed: ColoursGivens = {
  colours: mixedBeads,
  pan: [{ color: "red", count: 6 }],
  weighings: 3,
};
const share: ColoursQuestion = { ask: "first-mix" };
export const ofEach: Proof = balanceSolver.solve(undefined, share, mixed);
export const inAll: Proof = balanceSolver.solve(undefined, odd, { colours: mixedBeads });
const bags: BagsQuestion = { ask: "false-bag" };
const scales: BagsGivens = { take: [1, 2, 3], real: 10, false: 9, shows: 58 };
export const falseBag: Proof = balanceSolver.solve(undefined, bags, scales);
const maze: GridScene = {
  kind: "grid",
  cells: [[{ thing: "animal.mouse" }, { thing: "fruit.pear" }, { thing: "food.cheese" }]],
};
const walk: GridQuestion = { ask: "fewest-steps" };
const ends: GridGivens = { walker: "animal.mouse", goal: "food.cheese", via: "fruit.pear" };
export const steps: Proof = gridSolver.solve(maze, walk, ends);
const numbered: GridScene = { kind: "grid", cells: [["7", "", "2", "", "", "", "", "5"]] };
const inARow: CellWindow = { size: [1, 3] };
const firstTwo: GridPart = { from: [1, 1], to: [1, 2], sum: 12 };
const windowSum: FromWindowsQuestion = { ask: "from-windows", want: "window" };
const windowGivens: FromWindowsGivens = { windows: [inARow], parts: [firstTwo] };
export const fourteen: Proof = gridSolver.solve(numbered, windowSum, windowGivens);
const eachOne: OneFromEachQuestion = { ask: "one-from-each", want: "total" };
const sameSum: OneFromEachGivens = { same: "sum" };
const beside: OddNeighboursQuestion = { ask: "odd-neighbours", want: "can" };
const upTo9: OddNeighboursGivens = { from: 1, to: 9 };
const marked: MarksQuestion = { ask: "by-marks", on: ["A", "C"] };
const fillings: FillingsQuestion = { ask: "how-many-fillings" };
const even: SumRule = { by: 2, left: 0 };
const bits: FillingsGivens = { values: [0, 1], size: [3, 4], rows: even, cols: even };
export const tables: [GridQuestion, GridGivens | undefined][] = [
  [eachOne, sameSum],
  [beside, upTo9],
  [marked, undefined],
  [fillings, bits],
];
const board: CommandsScene = {
  kind: "commands",
  start: { at: [2, 1] },
  board: { rows: 2, cols: 2, target: { at: [1, 2], thing: "toy.gift" } },
};
const which: CommandsQuestion = { ask: "which-program" };
const programs: CommandsGivens = {};
const programsDrawn: Offered = {
  options: [{ letter: "A" }, { letter: "B" }],
  choices: [
    { kind: "commands", commands: ["up", "right"] },
    { kind: "commands", commands: ["right", "up"] },
  ],
};
export const program: Proof = commandsSolver.solve(board, which, programs, programsDrawn);
const faces: CommandsQuestion = { ask: "faces-at-end" };
const gift: CommandsScene = {
  ...board,
  start: { at: [2, 2], facing: "right" },
  commands: ["turn-left"],
};
export const looksAt: Proof = commandsSolver.solve(gift, faces, programs);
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
export const spare: PiecesQuestion = { ask: "left-over", flip: true };
export const laid: PiecesQuestion[] = [
  { ask: "most-copies" },
  { ask: "which-piece-covers" },
  { ask: "fewest-hits", want: "free" },
];
export const tangram: TangramScene = { kind: "tangram", apart: [{ piece: "square" }] };
export const floor: TilesScene = {
  kind: "tiles",
  shape: "square",
  layout: "row",
  tiles: [{ empty: true }],
};

// An order, the ways to choose and orders of things are answered from the statement alone too.
const leaves: OrderEvent = { who: "Ana", does: "leaves" };
const queue: OrderGivens = {
  children: ["Ana", "Mei", "Raj"],
  clues: [{ who: "Ana", is: "apart", of: "Raj", between: 1 }],
  events: [leaves],
};
const front: OrderQuestion = { ask: "first" };
export const queueFront: Proof = orderSolver.solve(undefined, front, queue);
const leads: PlainOrderClue = { who: "Mei", is: "at", place: 1 };
const closes: PlainOrderClue = { who: "Raj", is: "at", place: "last" };
// biome-ignore lint/suspicious/noThenProperty: a clue with if is written if and then, and awaited nowhere
const supposed: OrderClue = { if: leads, then: closes };
export const queueLast: Proof = orderSolver.solve(
  undefined,
  { ask: "last" },
  { children: ["Ana", "Mei", "Raj"], clues: [leads, supposed] },
);
const line: OrderGivens = { fromFront: 6, fromBack: 8, between: 2, ahead: "fromBack" };
export const lineOfTwo: Proof = orderSolver.solve(undefined, { ask: "line-length" }, line);
const cards: EnumerateGivens = { count: 4, eachWay: true };
const pairs: EnumerateQuestion = { ask: "how-many-pairs-within" };
export const sent: Proof = enumerateSolver.solve(undefined, pairs, cards);
const hints: NumberClue[] = [{ "digit-sum": 20 }, { place: "hundreds", more: 1, of: "ones" }];
const threes: NumberClue = { leaves: { by: 3, left: 0 } };
const fives: NumberClue = { leaves: { by: 5, left: 0 } };
const clues: EnumerateGivens = { places: 3, keep: hints };
const code: NumberClue = { tried: { number: "986", placed: 0, moved: 2 } };
const factors: NumberClue[] = [{ prime: true }, { "shares-with": { number: 18, largest: 1 } }];
export const coded: NumberClue[] = [code, ...factors, { "times-digit-sum": 1, more: 45 }];
export const least: Proof = enumerateSolver.solve(undefined, { ask: "smallest-number" }, clues);
const span: EnumerateGivens = { from: 1, to: 60, keep: [threes, fives], match: "any" };
const ofRange: EnumerateQuestion = { ask: "how-many-numbers" };
export const either: Proof = enumerateSolver.solve(undefined, ofRange, span);
const ages: EnumerateToldGivens = { product: 2310, sum: 29 };
const youngest: EnumerateToldQuestion = { ask: "factors-of", want: "smallest" };
export const age: Proof = enumerateSolver.solve(undefined, youngest, { ...ages, count: 4 });
const prime: WorkedClue = { prime: true };
const shifted: NumberClue[] = [{ cube: { times: 25 } }, { moved: { add: [6, 12], keeps: prime } }];
const some: EnumerateQuestion = { ask: "any-number" };
export const none10: Proof = enumerateSolver.solve(undefined, some, {
  from: 1,
  to: 9,
  keep: shifted,
});
const listedAt: EnumerateListedQuestion = { ask: "number-at" };
const fiftieth: EnumerateListedGivens = { at: 50 };
export const at50: Proof = enumerateSolver.solve(undefined, listedAt, { places: 3, ...fiftieth });
const sameRest: SameRestQuestion = { ask: "same-rest", want: "divisor" };
const lengths: SameRestGivens = { numbers: [260, 398, 651], from: 2, to: 260 };
export const by23: Proof = enumerateSolver.solve(undefined, sameRest, lengths);
const divisors: DivisorCountQuestion = { ask: "divisor-count", of: "square" };
const powers: DivisorCountGivens = { terms: [{ factor: 18, count: 4 }] };
export const squares15: Proof = enumerateSolver.solve(undefined, divisors, powers);
export const part715: Proof = enumerateSolver.solve(
  undefined,
  { ask: "how-many-numbers", share: true },
  { from: 1, to: 30, keep: [threes, fives], match: "any" },
);
const cardRow = {
  kind: "line" as const,
  style: "row" as const,
  things: ["2", "3", "6"].map((card) => ({ card })),
};
const twoHeaps: PutAsideGivens = { heaps: [1, 1], does: "product", aside: 0 };
const firstHeap: PutAsideQuestion = { ask: "put-aside", want: "first" };
export const heap6: Proof = enumerateSolver.solve(cardRow, firstHeap, twoHeaps);
const shipNumbers: BestOfPlacesGivens = {
  digits: [2, 5, 7],
  numbers: [
    [1, 2],
    [2, 3],
  ],
};
const shipPlace: BestOfPlacesQuestion = { ask: "best-of-places", which: "most", at: 2 };
export const middle5: Proof = enumerateSolver.solve(undefined, shipPlace, shipNumbers);
const xAndY: TwoNumbersTerm = { times: 1, x: 1, y: 1 };
const xOverY: TwoNumbersGivens = { terms: [xAndY], total: 6, order: "x-larger" };
const leastSum: TwoNumbersQuestion = { ask: "two-numbers", want: "sum", which: "least" };
export const least5: Proof = enumerateSolver.solve(undefined, leastSum, xOverY);
const nines: LongBlock = { write: "9", times: 30 };
const ninesBy46: LongTerm = [[nines], 46];
const longProduct: LongDigitsGivens = { terms: [ninesBy46] };
const nineOf: LongDigitsQuestion = { ask: "long-digits", want: "count", digit: 9 };
export const nines28: Proof = enumerateSolver.solve(undefined, nineOf, longProduct);
const paid150: AmountFact = { times: [13, 9], is: 150 };
const shopFacts: AmountsGivens = { names: ["pens", "pads"], facts: [paid150] };
const pensBought: AmountsQuestion = { ask: "amounts", want: ["pens"] };
export const pens6: Proof = enumerateSolver.solve(undefined, pensBought, shopFacts);
const placedSigns: PlaceSignsGivens = { upto: 6, total: 11, minuses: 1 };
const taken5: PlaceSignsQuestion = { ask: "place-signs", want: "taken" };
export const minused5: Proof = enumerateSolver.solve(undefined, taken5, placedSigns);
const fewCards: BestChosenGivens = { numbers: [-7, -4, 2, 3], size: 2 };
const mostProduct: BestChosenQuestion = { ask: "best-chosen", which: "most", does: "product" };
export const chosen28: Proof = enumerateSolver.solve(undefined, mostProduct, fewCards);
const oddSum: SetClue = { parity: "odd" };
const handful: EnumerateToldGivens = { numbers: [1, 11], sum: oddSum };
export const sets80: Proof = enumerateSolver.solve(
  undefined,
  { ask: "how-many-chosen" },
  { ...handful, size: 3 },
);
const large5: HiddenClue = { "more-than": 4 };
const askedLarge: AskedThrough = { by: ["Ida", "Jon"], keep: large5 };
const saidNo: ByAnswersGivens = {
  from: 1,
  to: 5,
  people: ["Ida", "Jon"],
  liars: 1,
  answers: [{ ...askedLarge, said: "no" }],
};
const hiddenAsked: ByAnswersQuestion = { ask: "by-answers" };
export const hidden5: Proof = enumerateSolver.solve(undefined, hiddenAsked, saidNo);
const songs: RowKind = { count: 4, different: true, apart: 1 };
const concert: HowManyRowsGivens = { kinds: [songs, { count: 5 }] };
const inRows: HowManyRowsQuestion = { ask: "how-many-rows" };
export const rows360: Proof = enumerateSolver.solve(undefined, inRows, concert);
const starsAmong: HowManySharesGivens = { things: 8, among: 3 };
const shareOut: HowManySharesQuestion = { ask: "how-many-shares" };
export const shares45: Proof = enumerateSolver.solve(undefined, shareOut, starsAmong);
const slab: LaidPiece = { length: 1, kinds: 2 };
const garden: WaysToLayGivens = { length: 6, pieces: [slab, { length: 2 }] };
const layAsked: WaysToLayQuestion = { ask: "ways-to-lay" };
export const lays169: Proof = enumerateSolver.solve(undefined, layAsked, garden);
const parcels: FromPairSumsGivens = { count: 4, sums: [10, 13, 17, 19, 23, 26] };
const together: FromPairSumsQuestion = { ask: "from-pair-sums", want: "total" };
export const parcels36: Proof = enumerateSolver.solve(undefined, together, parcels);
const fifthCard: UnknownCardGivens = { numbers: [6, 14, 3, 9], mean: 10 };
const middleThen: UnknownCardQuestion = { ask: "unknown-card", want: "middle" };
export const middle9: Proof = enumerateSolver.solve(undefined, middleThen, fifthCard);
const nineInMiddle: EnumerateToldGivens = { sum: 60, different: true, middle: 9 };
const largestOf: EnumerateToldQuestion = { ask: "most-largest" };
export const largest38: Proof = enumerateSolver.solve(undefined, largestOf, {
  ...nineInMiddle,
  count: 5,
});
const jar: GroupsScene = {
  kind: "groups",
  groups: [{ holder: "jar", items: [{ thing: { ball: "red" }, count: 3 }] }],
};
const sure: PigeonholeQuestion = { ask: "sure-k-of" };
const two: PigeonholeGivens = { k: 2 };
export const taken: Proof = pigeonholeSolver.solve(jar, sure, two);
const wanted: Wanted = { thing: { ball: "red" }, count: 2 };
export const both: Proof = pigeonholeSolver.solve(jar, { ask: "sure-set" }, { want: [wanted] });
const sharedOut: PigeonholeGivens = { things: 37, boxes: 6 };
export const inOne: Proof = pigeonholeSolver.solve(undefined, { ask: "sure-in-one" }, sharedOut);
const held: PigeonholeToldQuestion = { ask: "from-promises", want: "all", which: "most" };
const promises: PigeonholeToldGivens = {
  kinds: ["red", "white"],
  promises: [
    { among: 8, of: "red" },
    { among: 12, of: "white" },
  ],
};
export const atMost18: Proof = pigeonholeSolver.solve(undefined, held, promises);
const after: CalendarQuestion = { ask: "date-after" };
const week: CalendarGivens = { days: 7 };
export const date: Proof = calendarSolver.solve(
  { kind: "calendar", style: "sheets", sheets: [{ day: 3 }] },
  after,
  week,
);
const across: CalendarQuestion = { ask: "date-after", across: true };
const ago: CalendarGivens = { days: 21, back: true };
export const letter: Proof = calendarSolver.solve(
  { kind: "calendar", style: "sheets", sheets: [{ month: "June", day: 10 }] },
  across,
  ago,
);
const opening: CalendarQuestion = { ask: "first-weekday" };
const often: CalendarGivens = { days: 30, counts: { Sun: 5, Mon: 4 } };
export const opens: Proof = calendarSolver.solve(undefined, opening, often);
const dated: CalendarQuestion = { ask: "weekday-of-date" };
const yearAgo: CalendarGivens = { month: "February", date: 10, years: -1, leap: 0 };
export const yearBefore: Proof = calendarSolver.solve(
  { kind: "calendar", style: "sheets", sheets: [{ month: "February", day: 10, weekday: "Sat" }] },
  dated,
  yearAgo,
);
const thirteenth: SameDateQuestion = { ask: "same-date", want: "january" };
const fridays: SameDateGivens = { date: 13, weekday: "Fri", times: 3, year: "leap" };
const mirror: DateRule = { mirror: true };
const dates: HowManyDatesQuestion = { ask: "how-many-dates" };
const readBack: HowManyDatesGivens = { form: "ddmm", rule: mirror };
export const years: [CalendarQuestion, CalendarGivens][] = [
  [thirteenth, fridays],
  [dates, readBack],
];
const times: CalendarQuestion = { ask: "weekday-times", is: "most" };
export const sundays: Proof = calendarSolver.solve(undefined, times, { days: 75 });
const later: ClockQuestion = { ask: "later-by" };
const hours: ClockGivens = { hours: [2] };
export const time: Proof = clockSolver.solve(
  { kind: "clock", clocks: [{ time: "7:30" }] },
  later,
  hours,
);
const lasts: ClockQuestion = { ask: "duration" };
const stops: ClockGivens = { without: [{ minutes: 20 }, { minutes: 35 }] };
export const walked: Proof = clockSolver.solve(
  { kind: "clock", clocks: [{ time: "10:48" }, { time: "3:10" }] },
  lasts,
  stops,
);
const slow: ClockQuestion = { ask: "drift", want: "shows" };
const goesSlow: ClockGivens = { set: "7:00", loses: 6 };
const clips: ClockGivens = { steps: [{ minutes: 3, seconds: 36, times: 5 }] };
export const wrong: Proof = prove(
  "clock",
  { kind: "clock", clocks: [{ time: "4:00" }] },
  slow,
  goesSlow,
);
const twoFaces = { kind: "clock", clocks: [{ time: "4:45" }, { time: "4:00" }] };
const twoWrong: ClockQuestion = { ask: "drift-pair", want: "true" };
export const realNow: Proof = prove("clock", twoFaces, twoWrong, { off: [5, -4] });
export const setTo: [ClockQuestion, ClockGivens] = [
  { ask: "drift", want: "set-to" },
  { right: "7:00", loses: 4 },
];
export const again: ClockQuestion = { ask: "drift-gap", want: "right", in: "days" };
export const meet: [ClockQuestion, ClockGivens] = [
  { ask: "hands", make: "opposite" },
  { hours: 12 },
];
export const makes: [ClockQuestion, ClockGivens] = [
  { ask: "hands-at", want: "minutes" },
  { angle: 42, side: "past" },
];
export const changed: [ClockQuestion, ClockGivens] = [
  { ask: "hands-at", want: "minutes", in: "h" },
  { swap: true },
];
export const ended: [ClockQuestion, ClockGivens] = [{ ask: "time-after" }, clips];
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
const laidCards: PyramidGivens = { cards: [3, 5, 6] };
const bare: PyramidScene = { ...wall, rows: [[null], [null, null], [null, null, null]] };
export const highest: Proof = pyramidSolver.solve(
  bare,
  { ask: "largest-top", which: "most" },
  laidCards,
);
const cross: MagicScene = { kind: "magic", shape: "cross", slots: [1, 2, { ask: true }, 4, 5] };
const slot: MagicQuestion = { ask: "slot" };
const sum: MagicGivens = { sum: 9 };
export const middle: Proof = magicSolver.solve(cross, slot, sum);
export const product: Proof = magicSolver.solve({ ...cross, rule: "product" }, slot, { sum: 72 });
export const askedSum: MagicQuestion = { ask: "asked-sum" };
const wheel: MagicScene = {
  kind: "magic",
  shape: "wheel",
  slots: [4, null, null, null, null, null, null],
  pool: [1, 2, 3, 5, 6, 7],
};
const lineSum: MagicQuestion = { ask: "line-sum" };
export const eachLine: Proof = magicSolver.solve(wheel, lineSum, {});
const largestSum: MagicQuestion = { ask: "largest-sum", which: "most" };
export const mostOnLine: Proof = magicSolver.solve(wheel, largestSum, {});
const ring: MagicScene = {
  kind: "magic",
  shape: "triangle",
  rule: "neighbours",
  slots: [35, 80, null, 105, null, { ask: true }],
};
export const between: Proof = magicSolver.solve(ring, slot, {});
const targetBoard: TargetScene = { kind: "target", targets: [{ rings: [5, 3, 1] }] };
const impossible: TargetQuestion = { ask: "impossible-total" };
const darts: TargetGivens = { darts: 2 };
const scored: TargetQuestion = { ask: "ways-to-score" };
export const waysToScore: Proof = targetSolver.solve(targetBoard, scored, { ...darts, total: 6 });
const totals: Offered = { options: [{ number: 2 }, { number: 7 }], choices: [] };
export const cannot: Proof = targetSolver.solve(targetBoard, impossible, darts, totals);
const tiles: DominoScene = { kind: "domino", layout: "row", tiles: [[2, "cloud"]] };
const hidden: DominoQuestion = { ask: "hidden-half" };
const dots: DominoGivens = { total: 5 };
export const cloud: Proof = dominoSolver.solve(tiles, hidden, dots);
const dice: DieScene = { kind: "die", standard: true, dice: [{ top: 1, front: 2, right: 3 }] };
const bottom: DieQuestion = { ask: "opposite-face", face: "bottom" };
export const under: Proof = dieSolver.solve(dice, bottom, {});
const face: DieFace = "bottom";
export const printed: Proof = dieSolver.solve(
  { ...dice, track: ["right", "front"] },
  { ask: "rolled", face, sum: true },
  {},
);
const tower = { kind: "cubes", structures: [{ heights: [[2, 3, 1]] }] };
const cubes: CubesQuestion = { ask: "how-many-cubes" };
const ground: CubesGivens = { on: "row" };
export const built: Proof = prove("cubes", tower, cubes, ground);
const tunnel: TakenOut = { tunnel: "front", at: [0, 1] };
const drilled: CubesGivens = { size: [2, 2, 2], out: [tunnel, "corners", [1, 1, 1]] };
export const left: [CubesQuestion, CubesGivens] = [{ ask: "cubes-left" }, drilled];
export const dipped: CubesQuestion[] = [{ ask: "surface" }, { ask: "count-painted", faces: 3 }];
const sticks: MatchsticksQuestion = { ask: "move-one" };
const noLength: MatchsticksGivens = {};
export const carried: MatchsticksQuestion = { ask: "move-one", across: true };
export const fewest: [MatchsticksQuestion, MatchsticksGivens] = [
  { ask: "fewest-taken" },
  { left: 2 },
];
export const largest: MatchsticksQuestion = { ask: "largest-by-moving", moves: 2 };
export const moved: Proof = prove(
  "matchsticks",
  { kind: "matchsticks", text: "6" },
  sticks,
  noLength,
  {
    options: [{ number: 9 }, { number: 8 }],
  },
);
export const pile: LayersGivens = { place: "first" };
export const mirrors: FigureQuestion["ask"][] = ["mirror-image", "turned", "mirror-then-turn"];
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
