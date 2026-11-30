import { type EmojiSource, symbolOf } from "./emoji.ts";
import type { Drawn, Kind } from "./kind.ts";
import { kinds } from "./kinds/index.ts";
import { Pen } from "./pen.ts";
import { isObj, type Problems } from "./read.ts";
import { ground } from "./style.ts";
import { byCodeUnit, esc, n } from "./svg.ts";

export type Rendered = { svg: string; width: number; height: number; alt: string };

export class SceneError extends Error {
  readonly problems: readonly string[];
  constructor(problems: readonly string[]) {
    super(`the scene is refused:\n${problems.join("\n")}`);
    this.problems = problems;
  }
}

function kindOf(scene: unknown, problems: Problems): Kind | undefined {
  if (!isObj(scene)) {
    problems.push("scene: must be an object with a kind");
    return undefined;
  }
  const kind = kinds.find((k) => k.kind === scene.kind);
  if (!kind) problems.push(`scene.kind: must be one of ${kinds.map((k) => k.kind).join(", ")}`);
  return kind;
}

/** check lists what is wrong with a scene; an empty list means it can be drawn. */
export function check(scene: unknown): string[] {
  const problems: Problems = [];
  const kind = kindOf(scene, problems);
  if (kind && isObj(scene)) kind.check(scene, problems);
  return problems;
}

/** drawScene draws a checked scene with a pen; a kind that nests scenes uses it. */
export function drawScene(scene: unknown, pen: Pen): Drawn {
  const kind = kindOf(scene, []);
  if (!kind || !isObj(scene)) throw new SceneError(["scene: unknown kind"]);
  return kind.draw(scene, pen);
}

/** describe says a checked scene in words, for a screen reader and the blind solver. */
export function describe(scene: unknown): string {
  const kind = kindOf(scene, []);
  if (!kind || !isObj(scene)) throw new SceneError(["scene: unknown kind"]);
  return kind.describe(scene);
}

/**
 * render checks a scene and draws it: one SVG document, every emoji in it
 * once as a symbol, a white ground, and its words as the title.
 */
export function render(scene: unknown, emoji: EmojiSource): Rendered {
  const problems = check(scene);
  if (problems.length > 0) throw new SceneError(problems);
  const pen = new Pen();
  const { width, height } = drawScene(scene, pen);
  const alt = describe(scene);
  const defs = [...pen.codes]
    .sort(byCodeUnit)
    .map((code) => symbolOf(code, emoji(code)))
    .join("");
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${n(width)} ${n(height)}" width="${n(width)}" height="${n(height)}" role="img">` +
    `<title>${esc(alt)}</title>` +
    (defs ? `<defs>${defs}</defs>` : "") +
    `<rect width="100%" height="100%" fill="${ground}"/>` +
    pen.markup() +
    "</svg>";
  return { svg, width, height, alt };
}
