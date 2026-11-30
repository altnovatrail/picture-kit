import { square } from "./kinds/pieces.ts";
import { side, type TilesScene } from "./kinds/tiles.ts";
import { isObj } from "./read.ts";
import { check } from "./render.ts";

/**
 * unitOf is the side of a square of a scene's picture, at its own size, for a scene drawn in
 * squares that pieces are laid on — square tiles, or a board of pieces —; undefined for any other.
 * A picture of choices whose options are pieces takes it as its unit, so that the pieces are drawn
 * at the scale of the task's own picture. It lives apart from the kinds, since a module that the
 * list of kinds imports cannot be the first the package loads.
 */
export function unitOf(scene: unknown): number | undefined {
  if (!isObj(scene) || check(scene).length > 0) return undefined;
  if (scene.kind === "tiles" && scene.shape === "square")
    return side(scene as unknown as TilesScene);
  if (scene.kind === "pieces" && scene.board !== undefined) return square;
  return undefined;
}
