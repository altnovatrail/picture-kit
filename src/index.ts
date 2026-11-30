// The package's one entry point. A scene is drawn with render, its problems listed with check,
// and its words given with describe; noto is the source of the emoji the package holds. A topic's
// solver proves a task's answer from its scene with prove, and checkTask holds a task's options
// and key to that proof. What is not exported here is the package's own and may change in any
// version.

export { type EmojiSource, noto } from "./emoji.ts";
export type { Kind } from "./kind.ts";
export type { BalanceScene, Scale } from "./kinds/balance.ts";
export type { ChoicesScene } from "./kinds/choices.ts";
export type { CoinsScene, Good, Money, Purse } from "./kinds/coins.ts";
export type { Countable, CountfigScene, FigPoint, Highlight } from "./kinds/countfig.ts";
export type { DieScene } from "./kinds/die.ts";
export type { DominoScene } from "./kinds/domino.ts";
export type { Group, GroupsScene } from "./kinds/groups.ts";
export { kinds } from "./kinds/index.ts";
export type { MagicScene } from "./kinds/magic.ts";
export type { PyramidScene } from "./kinds/pyramid.ts";
export type { ShapesScene } from "./kinds/shapes.ts";
export type { TargetScene } from "./kinds/target.ts";
export { type ObjectEntry, objects } from "./objects.ts";
export { check, describe, type Rendered, render, SceneError } from "./render.ts";
export {
  type Answer,
  balanceSolver,
  type Givens,
  type Question,
  solve as solveBalance,
} from "./solve/balance.ts";
export { type CoinsQuestion, coinsSolver, type GoodRef } from "./solve/coins.ts";
export { type CountfigQuestion, countfigSolver } from "./solve/countfig.ts";
export { type DieQuestion, type DieRef, dieSolver, type HiddenFace } from "./solve/die.ts";
export { type DominoGivens, type DominoQuestion, dominoSolver } from "./solve/domino.ts";
export {
  type GroupsQuestion,
  groupsSolver,
  type HolderRef,
  type Selection,
} from "./solve/groups.ts";
export { checkTask, prove, solvers, type Task } from "./solve/index.ts";
export { type MagicGivens, type MagicQuestion, magicSolver } from "./solve/magic.ts";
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
export { type PyramidQuestion, pyramidSolver } from "./solve/pyramid.ts";
export { type ShapesQuestion, shapesSolver } from "./solve/shapes.ts";
export {
  type BoardRef,
  type TargetGivens,
  type TargetQuestion,
  targetSolver,
} from "./solve/target.ts";
export { type ColorName, colorNames } from "./style.ts";
export { type ShapeName, sameThing, shapeNames, type Thing, wordOf } from "./things.ts";
