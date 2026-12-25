import { SceneError } from "../error.ts";
import type { Tongue } from "../lang.ts";

/**
 * ownShort is a text a scene writes of its own in the tongue's language, held to the length its
 * place in the picture was laid out for: a kind checks the English one, and a translation may be
 * longer. path names the text in the refusal.
 */
export function ownShort(tongue: Tongue, text: string, most: number, path: string): string {
  const words = tongue.own(text);
  if (tongue.lang !== "en" && [...words].length > most)
    throw new SceneError([
      `${path}: "${words}" has more than ${most} characters in ${tongue.lang}; give a shorter one`,
    ]);
  return words;
}
