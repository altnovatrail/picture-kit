import { NOTO } from "./noto.ts";

// Noto Emoji's SVGs, 2D/svg of github.com/googlefonts/noto-emoji, Apache-2.0.
// Each is a 128 × 128 drawing whose gradients and clip paths have ids that
// clash between files, so a picture holds each emoji once, as a <symbol>
// whose ids carry the emoji's code, and places it with <use>.

/** EmojiSource gives the text of the SVG file of an emoji by its code. */
export type EmojiSource = (code: string) => string;

/**
 * withoutForeign drops Illustrator's private data, in namespaces of its own that only the root of
 * its file declares: an element or attribute with such a prefix, taken out of that root, breaks
 * the whole picture as XML, and a browser or a renderer then draws none of it.
 */
function withoutForeign(text: string): string {
  return text
    .replace(/<([a-zA-Z]+:[a-zA-Z]+)\b[^>]*\/>/g, "")
    .replace(/<([a-zA-Z]+:[a-zA-Z]+)\b[^>]*>[\s\S]*?<\/\1>/g, "")
    .replace(/\s(?!xlink:|xml:)[a-zA-Z]+:[a-zA-Z]+="[^"]*"/g, "");
}

/**
 * noto gives the emoji of the list of objects from the files the package holds, so that it
 * draws with no file system and no network; a code outside the list throws. What lies inside a
 * file's root carries no prefix that only the root declares, so a caller may lift it into an SVG
 * of its own.
 */
export const noto: EmojiSource = (code) => {
  const text = NOTO[code];
  if (text === undefined) throw new Error(`emoji ${code}: not an emoji of the list of objects`);
  const open = text.search(/<svg[\s>]/);
  const start = text.indexOf(">", open) + 1;
  return text.slice(0, start) + withoutForeign(text.slice(start));
};

export const emojiBox = 128;

/** symbolId is the id of an emoji's symbol in a picture. */
export function symbolId(code: string): string {
  return `e${code}`;
}

/**
 * withoutComments drops every XML comment by walking the text, not by a pattern, and walks again
 * until a pass drops nothing: what is left either side of a comment can join into a new one, and
 * a comment left open runs to the end, so nothing that starts one is ever left behind.
 */
function withoutComments(text: string): string {
  let rest = text;
  for (;;) {
    let out = "";
    let at = 0;
    for (let open = rest.indexOf("<!--"); open >= 0; open = rest.indexOf("<!--", at)) {
      out += rest.slice(at, open);
      const close = rest.indexOf("-->", open + 4);
      at = close < 0 ? rest.length : close + 3;
    }
    out += rest.slice(at);
    if (out === rest) return out;
    rest = out;
  }
}

/**
 * symbolOf turns an emoji's SVG file into a <symbol> of the picture: the
 * contents of its <svg>, every id prefixed by the emoji's code, and every
 * reference to an id — url(#…), href and xlink:href — prefixed alike.
 */
export function symbolOf(code: string, file: string): string {
  const open = file.search(/<svg[\s>]/);
  const close = file.lastIndexOf("</svg>");
  if (open < 0 || close < 0) throw new Error(`emoji ${code}: not an SVG file`);
  const start = file.indexOf(">", open) + 1;
  const viewBox = /viewBox="([^"]+)"/.exec(file.slice(open, start))?.[1] ?? "0 0 128 128";
  const prefix = `${symbolId(code)}-`;
  const inner = withoutForeign(withoutComments(file.slice(start, close)))
    .replace(/\sid="([^"]+)"/g, ` id="${prefix}$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`)
    .replace(/(\s(?:xlink:)?href)="#([^"]+)"/g, `$1="#${prefix}$2"`)
    .replace(/\s+/g, " ")
    .trim();
  return `<symbol id="${symbolId(code)}" viewBox="${viewBox}">${inner}</symbol>`;
}
