// The package's one entry point. A scene is drawn with render, its problems listed with check,
// and its words given with describe; noto is the source of the emoji the package holds. What is
// not exported here is the package's own and may change in any version.

export { type EmojiSource, noto } from "./emoji.ts";
export type { Kind } from "./kind.ts";
export type { BalanceScene, Scale } from "./kinds/balance.ts";
export { kinds } from "./kinds/index.ts";
export { type ObjectEntry, objects } from "./objects.ts";
export { check, describe, type Rendered, render, SceneError } from "./render.ts";
export { type Answer, type Givens, type Question, solve as solveBalance } from "./solve/balance.ts";
export { type ColorName, colorNames } from "./style.ts";
export { type ShapeName, sameThing, shapeNames, type Thing, wordOf } from "./things.ts";
