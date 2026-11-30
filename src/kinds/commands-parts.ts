import { Pen } from "../pen.ts";
import { drawThing, type Thing } from "../things.ts";

/** The smallest text a picture may hold, in pixels. */
export const smallestFont = 14;

/**
 * smallText tells whether a thing drawn size pixels across would hold text
 * smaller than a picture may: it gives the start of a problem, naming the
 * member that holds the text and the size it would come out at, or undefined.
 * It draws the thing on a pen of its own and reads the sizes back, so that it
 * follows whatever things.ts draws. The kinds commands, branches, lanes and
 * necklace share it.
 */
export function smallText(thing: Thing, size: number, path: string): string | undefined {
  const pen = new Pen();
  drawThing(pen, thing, 0, 0, size);
  const sizes = [...pen.markup().matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
  const px = Math.min(...sizes);
  if (px >= smallestFont) return undefined;
  const member =
    typeof thing === "object"
      ? (["label", "card", "weight"] as const).find((k) => k in thing)
      : undefined;
  return `${path}${member ? `.${member}` : ""}: its text would be ${Math.floor(px * 10) / 10} px, less than ${smallestFont}`;
}
