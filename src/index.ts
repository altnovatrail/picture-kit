// The package's one entry point. A scene is drawn with render, its problems listed with check,
// and its words given with describe, in English or in another language of languages, with the
// table of names that a module's translation shares; noto is the source of the emoji the package
// holds. A topic's solver proves a task's answer from its scene with prove, and checkTask holds a
// task's options and key to that proof. What is not exported here is the package's own and may
// change in any version.

export { type EmojiSource, noto } from "./emoji.ts";
export type { Kind } from "./kind.ts";
export type { BalanceScene, Scale } from "./kinds/balance.ts";
export type { ChoicesScene } from "./kinds/choices.ts";
export type { CoinsScene, Good, Money, Purse } from "./kinds/coins.ts";
export type { CommandsScene } from "./kinds/commands.ts";
export type { Countable, CountfigScene, FigPoint, Highlight } from "./kinds/countfig.ts";
export type { DieScene } from "./kinds/die.ts";
export type { DominoScene } from "./kinds/domino.ts";
export { type GearsScene, type Trains, trains } from "./kinds/gears.ts";
export type { GridScene } from "./kinds/grid.ts";
export type { Group, GroupsScene } from "./kinds/groups.ts";
export { kinds } from "./kinds/index.ts";
export type { MagicScene } from "./kinds/magic.ts";
export type { PiecesScene } from "./kinds/pieces.ts";
export type { PyramidScene } from "./kinds/pyramid.ts";
export type { ShapesScene } from "./kinds/shapes.ts";
export type { TangramScene } from "./kinds/tangram.ts";
export type { TargetScene } from "./kinds/target.ts";
export type { TilesScene } from "./kinds/tiles.ts";
export { isLang, type Lang, languages, type Say, type Sheet, sheets } from "./lang.ts";
export { creatures, type Name, names } from "./names.ts";
export { type ObjectEntry, objects } from "./objects.ts";
export { check, describe, type Rendered, render, SceneError } from "./render.ts";
export {
  type Answer,
  balanceSolver,
  type Givens,
  type Question,
  solve as solveBalance,
} from "./solve/balance.ts";
export type { BagsGivens, BagsQuestion } from "./solve/balance-bags.ts";
export type { ColoursGivens, ColoursQuestion, MixedColour } from "./solve/balance-colours.ts";
export type { OddGivens, OddQuestion } from "./solve/balance-odd.ts";
export {
  type CalendarGivens,
  type CalendarQuestion,
  calendarSolver,
  type DayRef,
} from "./solve/calendar.ts";
export type { DateRule, HowManyDatesGivens, HowManyDatesQuestion } from "./solve/calendar-dates.ts";
export type { SameDateGivens, SameDateQuestion } from "./solve/calendar-year.ts";
export { type ClockGivens, type ClockQuestion, type ClockRef, clockSolver } from "./solve/clock.ts";
export type { DigitPlace, NumberClue, WorkedClue } from "./solve/clues.ts";
export {
  type Bought,
  type CoinsQuestion,
  coinsSolver,
  type GoodRef,
} from "./solve/coins.ts";
export { type CommandsGivens, type CommandsQuestion, commandsSolver } from "./solve/commands.ts";
export { type CountfigQuestion, countfigSolver, type Figure } from "./solve/countfig.ts";
export {
  type CubesGivens,
  type CubesQuestion,
  cubesSolver,
  type Ground,
  type StructureRef,
  type TakenOut,
} from "./solve/cubes.ts";
export { type DecimalsGivens, type DecimalsQuestion, decimalsSolver } from "./solve/decimals.ts";
export type {
  EndlessTerm,
  EndlessValueGivens,
  EndlessValueQuestion,
} from "./solve/decimals-endless.ts";
export type { FromMeanGivens, FromMeanQuestion, ThenMean } from "./solve/decimals-mean.ts";
export type { FromPartsGivens, FromPartsQuestion, PartTerm } from "./solve/decimals-parts.ts";
export {
  type DieFace,
  type DieQuestion,
  type DieRef,
  dieSolver,
  type HiddenFace,
} from "./solve/die.ts";
export { type DominoGivens, type DominoQuestion, dominoSolver } from "./solve/domino.ts";
export {
  type EnumerateGivens,
  type EnumerateQuestion,
  enumerateSolver,
  type ShelfRule,
} from "./solve/enumerate.ts";
export type { AmountFact, AmountsGivens, AmountsQuestion } from "./solve/enumerate-amounts.ts";
export type {
  AskedThrough,
  ByAnswersGivens,
  ByAnswersQuestion,
  HiddenClue,
} from "./solve/enumerate-answers.ts";
export type { PutAsideGivens, PutAsideQuestion } from "./solve/enumerate-aside.ts";
export type { EnumerateToldGivens, EnumerateToldQuestion } from "./solve/enumerate-asks.ts";
export type { BestChosenGivens, BestChosenQuestion, SetClue } from "./solve/enumerate-chosen.ts";
export type { DivisorCountGivens, DivisorCountQuestion } from "./solve/enumerate-divisors.ts";
export type { EnumerateListedGivens, EnumerateListedQuestion } from "./solve/enumerate-listed.ts";
export type {
  LongBlock,
  LongDigitsGivens,
  LongDigitsQuestion,
  LongTerm,
} from "./solve/enumerate-long.ts";
export type { FromPairSumsGivens, FromPairSumsQuestion } from "./solve/enumerate-pair-sums.ts";
export type { BestOfPlacesGivens, BestOfPlacesQuestion } from "./solve/enumerate-places.ts";
export type { SameRestGivens, SameRestQuestion } from "./solve/enumerate-rest.ts";
export type {
  HowManyRowsGivens,
  HowManyRowsQuestion,
  HowManySharesGivens,
  HowManySharesQuestion,
  LaidPiece,
  RowKind,
  WaysToLayGivens,
  WaysToLayQuestion,
} from "./solve/enumerate-rows.ts";
export type { PlaceSignsGivens, PlaceSignsQuestion } from "./solve/enumerate-signs.ts";
export type {
  TwoNumbersGivens,
  TwoNumbersQuestion,
  TwoNumbersTerm,
} from "./solve/enumerate-two.ts";
export type { UnknownCardGivens, UnknownCardQuestion } from "./solve/enumerate-unknown.ts";
export { type FigureQuestion, figureSolver } from "./solve/figure.ts";
export { type FoldQuestion, foldSolver } from "./solve/fold.ts";
export {
  type GapsGivens,
  type GapsQuestion,
  type GapsScene,
  gapsSolver,
} from "./solve/gaps.ts";
export {
  type GearsGivens,
  type GearsQuestion,
  type GearTrain,
  gearsSolver,
  type Spin,
} from "./solve/gears.ts";
export { type GridGivens, type GridQuestion, gridSolver } from "./solve/grid.ts";
export type { OneFromEachGivens, OneFromEachQuestion } from "./solve/grid-each.ts";
export type { FillingsGivens, FillingsQuestion, SumRule } from "./solve/grid-fillings.ts";
export type { MarksQuestion } from "./solve/grid-marks.ts";
export type { OddNeighboursGivens, OddNeighboursQuestion } from "./solve/grid-neighbours.ts";
export type {
  CellWindow,
  FromWindowsGivens,
  FromWindowsQuestion,
  GridPart,
} from "./solve/grid-windows.ts";
export {
  type GroupsGivens,
  type GroupsQuestion,
  groupsSolver,
  type HolderRef,
  type Move,
  type Parts,
  type Selection,
  type Things,
} from "./solve/groups.ts";
export type { KindFact, KindRef } from "./solve/groups-facts.ts";
export type { Gift } from "./solve/groups-gifts.ts";
export type { MeanFact } from "./solve/groups-means.ts";
export { checkTask, prove, solvers, type Task } from "./solve/index.ts";
export { type LayersGivens, type LayersQuestion, layersSolver } from "./solve/layers.ts";
export { type MagicGivens, type MagicQuestion, magicSolver } from "./solve/magic.ts";
export {
  type MatchsticksGivens,
  type MatchsticksQuestion,
  matchsticksSolver,
} from "./solve/matchsticks.ts";
export {
  type OrderClue,
  type OrderEvent,
  type OrderGivens,
  type OrderQuestion,
  orderSolver,
  type PlainOrderClue,
  type Who,
} from "./solve/order.ts";
export { type OverlayQuestion, overlaySolver } from "./solve/overlay.ts";
export { type ParityGivens, type ParityQuestion, paritySolver } from "./solve/parity.ts";
export {
  type PatternGivens,
  type PatternQuestion,
  type PatternScene,
  patternSolver,
} from "./solve/pattern.ts";
export type { FractionRowGivens, FractionRowQuestion } from "./solve/pattern-fractions.ts";
export type { MissingFromRowGivens, MissingFromRowQuestion } from "./solve/pattern-missing.ts";
export type { ByRuleGivens, ByRuleQuestion, RowCase, RowTest } from "./solve/pattern-rule.ts";
export type { RowFromSumGivens, RowFromSumQuestion } from "./solve/pattern-sum.ts";
export type { TwoBeforeGivens } from "./solve/pattern-two-before.ts";
export { type PiecesGivens, type PiecesQuestion, piecesSolver } from "./solve/pieces.ts";
export {
  type PigeonholeGivens,
  type PigeonholeQuestion,
  pigeonholeSolver,
  type Wanted,
} from "./solve/pigeonhole.ts";
export type {
  BadPair,
  ContainerPromise,
  PigeonholeToldGivens,
  PigeonholeToldQuestion,
} from "./solve/pigeonhole-told.ts";
export {
  matches,
  type Offered,
  type Option,
  type Proof,
  provesKey,
  type Solver,
  sameValue,
  unread,
  type Value,
} from "./solve/proof.ts";
export { type PyramidGivens, type PyramidQuestion, pyramidSolver } from "./solve/pyramid.ts";
export { type ShapesQuestion, shapesSolver } from "./solve/shapes.ts";
export {
  type BoardRef,
  type TargetGivens,
  type TargetQuestion,
  targetSolver,
} from "./solve/target.ts";
export { type ColorName, colorNames } from "./style.ts";
export { type ShapeName, sameThing, shapeNames, type Thing, wordOf } from "./things.ts";
export { unitOf } from "./unit.ts";
