import { type EmojiSource, symbolOf } from "./emoji.ts";
import { SceneError } from "./error.ts";
import type { Drawn, Kind } from "./kind.ts";
import { kinds } from "./kinds/index.ts";
import { type Say, type Tongue, tongueOf } from "./lang.ts";
import { OWN } from "./own.ts";
import { Pen } from "./pen.ts";
import { isObj, type Problems } from "./read.ts";
import { ground } from "./style.ts";
import { byCodeUnit, esc, n } from "./svg.ts";

export type Rendered = { svg: string; width: number; height: number; alt: string };

export { SceneError };

function kindOf(scene: unknown, problems: Problems): Kind | undefined {
  if (!isObj(scene)) {
    problems.push("scene: must be an object with a kind");
    return undefined;
  }
  const kind = kinds.find((k) => k.kind === scene.kind);
  if (!kind) problems.push(`scene.kind: must be one of ${kinds.map((k) => k.kind).join(", ")}`);
  return kind;
}

/**
 * check lists what is wrong with a scene; an empty list means it can be drawn. With a language
 * other than English, or a narrow sheet, it draws and words the scene so too, and lists what only that
 * refuses: a kind with no words in the language, a text of the scene with no translation, a word
 * too long for its place.
 */
export function check(scene: unknown, say?: Say): string[] {
  const problems: Problems = [];
  const kind = kindOf(scene, problems);
  if (kind && isObj(scene)) kind.check(scene, problems);
  if (problems.length > 0 || say === undefined) return problems;
  if ((say.lang ?? "en") === "en" && (say.sheet ?? "wide") === "wide") return problems;
  try {
    drawnIn(scene, tongueOf(say));
  } catch (error) {
    problems.push(...refusalOf(error, String(say.lang ?? "en")).problems);
  }
  return problems;
}

/** refusalOf is what drawing in a language other than English threw, as the scene's refusal. */
function refusalOf(error: unknown, lang: string): SceneError {
  if (error instanceof SceneError) return error;
  const why = error instanceof Error ? error.message : String(error);
  return new SceneError([`scene: cannot be drawn in ${lang}: ${why}`]);
}

/** drawnIn draws and words a checked scene in a tongue. */
function drawnIn(scene: unknown, tongue: Tongue): { pen: Pen; drawn: Drawn; alt: string } {
  const pen = new Pen(new Set(), tongue);
  const drawn = drawScene(scene, pen);
  return { pen, drawn, alt: sayScene(scene, tongue) };
}

/** spoken is the kind of a checked scene, refused when it has no words in the tongue's language. */
function spoken(scene: unknown, tongue: Tongue): { kind: Kind; scene: Record<string, unknown> } {
  const kind = kindOf(scene, []);
  if (!kind || !isObj(scene)) throw new SceneError(["scene: unknown kind"]);
  if (!(kind.languages ?? ["en"]).includes(tongue.lang))
    throw new SceneError([`scene.kind: ${kind.kind} has no words in ${tongue.lang}`]);
  return { kind, scene };
}

/** drawScene draws a checked scene with a pen, in its tongue; a kind that nests scenes uses it. */
export function drawScene(scene: unknown, pen: Pen): Drawn {
  const said = spoken(scene, pen.tongue);
  return said.kind.draw(said.scene, pen);
}

/** sayScene says a checked scene in a tongue; a kind that nests scenes uses it. */
export function sayScene(scene: unknown, tongue: Tongue): string {
  const said = spoken(scene, tongue);
  return said.kind.describe(said.scene, tongue);
}

/**
 * describe says a checked scene in words, for a screen reader and the blind solver: in English, or
 * in the language that say names, with the translations of the scene's own texts it gives.
 */
export function describe(scene: unknown, say?: Say): string {
  return sayScene(scene, tongueOf(say));
}

/**
 * render checks a scene and draws it: one SVG document, every emoji in it
 * once as a symbol, a white ground, and its words as the title. A thing the
 * package draws itself comes from the package, every other from the source of
 * emoji given. The words in the picture and its title are in English, or in the language that say
 * names, and the picture is laid out for the sheet it names; the scene is the same in every language
 * and on every sheet.
 */
export function render(scene: unknown, emoji: EmojiSource, say?: Say): Rendered {
  const problems = check(scene);
  if (problems.length > 0) throw new SceneError(problems);
  const tongue = tongueOf(say);
  let picture: ReturnType<typeof drawnIn>;
  try {
    picture = drawnIn(scene, tongue);
  } catch (error) {
    throw tongue.lang === "en" ? error : refusalOf(error, tongue.lang);
  }
  const { pen, alt } = picture;
  const { width, height } = picture.drawn;
  const defs = [...pen.codes]
    .sort(byCodeUnit)
    .map((code) => symbolOf(code, OWN[code] ?? emoji(code)))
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
