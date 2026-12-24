import { emojiBox, symbolId } from "./emoji.ts";
import { english, type Tongue } from "./lang.ts";
import { font, ink } from "./style.ts";
import { type Attrs, el, esc, n } from "./svg.ts";

/**
 * Pen collects the markup of one picture and the emoji it places. A kind draws
 * with it at the picture's own scale, origin at the top left; a nested picture,
 * such as an option of a choice, draws with a pen of its own, which the outer
 * pen then places, scaled. A pen draws in a tongue: the words a kind draws come in its language.
 */
export class Pen {
  readonly codes: Set<string>;
  readonly tongue: Tongue;
  /** small tells that the picture is one of several drawn small side by side, so that a kind keeps its lines bold. */
  small = false;
  /** least is the size of the smallest label drawn so far, those of nested pictures as they are placed. */
  least = Number.POSITIVE_INFINITY;
  private readonly parts: string[] = [];

  constructor(codes: Set<string> = new Set(), tongue: Tongue = english) {
    this.codes = codes;
    this.tongue = tongue;
  }

  /** sub is a pen for a nested picture, in the same tongue; its emoji count as this picture's. */
  sub(): Pen {
    return new Pen(this.codes, this.tongue);
  }

  add(markup: string): void {
    this.parts.push(markup);
  }

  el(tag: string, values: Attrs, children?: string): void {
    this.parts.push(el(tag, values, children));
  }

  /** emoji places an emoji, or a thing the package draws itself, by its code, centred, size pixels square. */
  emoji(code: string, cx: number, cy: number, size: number): void {
    this.codes.add(code);
    this.parts.push(
      el("use", {
        href: `#${symbolId(code)}`,
        x: cx - size / 2,
        y: cy - size / 2,
        width: size,
        height: size,
      }),
    );
  }

  /** text writes a label, centred on x unless told otherwise, its middle on y. */
  text(
    x: number,
    y: number,
    words: string,
    options: {
      size?: number;
      weight?: number;
      fill?: string;
      anchor?: "start" | "middle" | "end";
    } = {},
  ): void {
    const size = options.size ?? 18;
    this.least = Math.min(this.least, size);
    this.parts.push(
      `<text x="${n(x)}" y="${n(y + size * 0.36)}" font-size="${n(size)}" font-weight="${options.weight ?? 700}" text-anchor="${options.anchor ?? "middle"}" fill="${options.fill ?? ink}" font-family="${esc(font)}">${esc(words)}</text>`,
    );
  }

  /** place puts a nested pen's picture at x, y, scaled. */
  place(inner: Pen, x: number, y: number, scale = 1): void {
    this.least = Math.min(this.least, inner.least * scale);
    const transform =
      scale === 1
        ? `translate(${n(x)} ${n(y)})`
        : `translate(${n(x)} ${n(y)}) scale(${scale.toFixed(4)})`;
    this.parts.push(`<g transform="${transform}">${inner.markup()}</g>`);
  }

  markup(): string {
    return this.parts.join("");
  }
}

/** textWidth guesses how wide a label is, for laying it out. */
export function textWidth(words: string, size: number): number {
  let width = 0;
  for (const c of words)
    width += /[0-9]/.test(c)
      ? 0.6
      : /[A-ZА-ЯЁшщжыюмфд?]/.test(c)
        ? 0.68
        : /[ .,:]/.test(c)
          ? 0.3
          : 0.56;
  return width * size;
}

export { emojiBox };
