import type { Pen } from "./pen.ts";
import type { Obj, Problems } from "./read.ts";

/** Drawn is the size a kind drew a picture at, margins included. */
export type Drawn = { width: number; height: number };

/**
 * Kind is one kind of scene of the closed list: how to check a scene of it,
 * how to draw it, and how to say it in words. check runs first and draw only
 * on a scene it passed, so draw may trust the scene's shape.
 */
export interface Kind {
  readonly kind: string;
  /** members are every member a scene of the kind may have, kind among them. */
  readonly members: readonly string[];
  check(scene: Obj, problems: Problems): void;
  draw(scene: Obj, pen: Pen): Drawn;
  describe(scene: Obj): string;
}

/** The margin every picture keeps around what it draws. */
export const margin = 12;
