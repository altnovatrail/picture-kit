// The package's one entry point. A scene is drawn with render, its problems listed with check,
// and its words given with describe; noto is the source of the emoji the package holds. A topic's
// solver proves a task's answer from its scene with prove, and checkTask holds a task's options
// and key to that proof. What is not exported here is the package's own and may change in any
// version.

export { type EmojiSource, noto } from "./emoji.ts";
export type { Kind } from "./kind.ts";
export type { BalanceScene, Scale } from "./kinds/balance.ts";
export type { CoinsScene, Good, Money, Purse } from "./kinds/coins.ts";
export type { CommandsScene } from "./kinds/commands.ts";
export type { Countable, CountfigScene, FigPoint, Highlight } from "./kinds/countfig.ts";
export type { GridScene } from "./kinds/grid.ts";
export type { Group, GroupsScene } from "./kinds/groups.ts";
export { kinds } from "./kinds/index.ts";
export type { PiecesScene } from "./kinds/pieces.ts";
export type { TangramScene } from "./kinds/tangram.ts";
export type { TilesScene } from "./kinds/tiles.ts";
export { type ObjectEntry, objects } from "./objects.ts";
export { check, describe, type Rendered, render, SceneError } from "./render.ts";
export {
  type Answer,
  balanceSolver,
  type Givens,
  type Question,
  solve as solveBalance,
} from "./solve/balance.ts";
export {
  type CalendarGivens,
  type CalendarQuestion,
  calendarSolver,
  type DayRef,
} from "./solve/calendar.ts";
export { type ClockGivens, type ClockQuestion, type ClockRef, clockSolver } from "./solve/clock.ts";
export { type CoinsQuestion, coinsSolver, type GoodRef } from "./solve/coins.ts";
export { type CommandsGivens, type CommandsQuestion, commandsSolver } from "./solve/commands.ts";
export { type CountfigQuestion, countfigSolver } from "./solve/countfig.ts";
export { type GridGivens, type GridQuestion, gridSolver } from "./solve/grid.ts";
export {
  type EnumerateGivens,
  type EnumerateQuestion,
  enumerateSolver,
  type ShelfRule,
} from "./solve/enumerate.ts";
export {
  type GroupsQuestion,
  groupsSolver,
  type HolderRef,
  type Selection,
} from "./solve/groups.ts";
export { checkTask, prove, solvers, type Task } from "./solve/index.ts";
export { type PiecesGivens, type PiecesQuestion, piecesSolver } from "./solve/pieces.ts";
export {
  type OrderClue,
  type OrderEvent,
  type OrderGivens,
  type OrderQuestion,
  orderSolver,
  type Who,
} from "./solve/order.ts";
export {
  type PigeonholeGivens,
  type PigeonholeQuestion,
  pigeonholeSolver,
} from "./solve/pigeonhole.ts";
export {
  matches,
  type Option,
  type Proof,
  provesKey,
  type Solver,
  sameValue,
  unread,
  type Value,
} from "./solve/proof.ts";
export { type ColorName, colorNames } from "./style.ts";
export { type ShapeName, sameThing, shapeNames, type Thing, wordOf } from "./things.ts";
