import type { Lang, Tongue } from "./lang.ts";
import type { Pen } from "./pen.ts";
import type { Obj, Problems } from "./read.ts";

/** Drawn is the size a kind drew a picture at, margins included. */
export type Drawn = { width: number; height: number };

/**
 * Kind is one kind of scene of the closed list: how to check a scene of it,
 * how to draw it, and how to say it in words. check runs first and draw only
 * on a scene it passed, so draw may trust the scene's shape. A kind draws and says a picture in
 * each of its languages: draw takes the language from its pen, describe from its tongue.
 */
export interface Kind {
  readonly kind: string;
  /** members are every member a scene of the kind may have, kind among them. */
  readonly members: readonly string[];
  /** languages are the languages the kind draws and words a picture in; English alone when none. */
  readonly languages?: readonly Lang[];
  check(scene: Obj, problems: Problems): void;
  draw(scene: Obj, pen: Pen): Drawn;
  /** describe says a checked scene in words, in its tongue: English when none is given. */
  describe(scene: Obj, tongue?: Tongue): string;
}

/** The margin every picture keeps around what it draws. */
export const margin = 12;
