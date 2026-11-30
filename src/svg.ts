// Small helpers that write SVG markup as text. Numbers are rounded to a tenth
// of a pixel, so that the same scene always gives the same bytes.

/** n writes a coordinate: a tenth of a pixel, no "-0", no trailing zeros. */
/**
 * byCodeUnit orders strings by their UTF-16 code units, as sort() does with no compare function,
 * but said outright: the order must not depend on a locale, or the same scene would give other
 * bytes on another machine.
 */
export function byCodeUnit(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function n(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

const escapes: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** esc makes a text safe inside an element or an attribute. */
export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => escapes[c] ?? c);
}

export type Attrs = Record<string, string | number | undefined>;

/** attrs writes attributes in the order given; numbers go through n. */
export function attrs(values: Attrs): string {
  let out = "";
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined) continue;
    out += ` ${name}="${typeof value === "number" ? n(value) : esc(value)}"`;
  }
  return out;
}

/** el writes one element, empty when it has no children. */
export function el(tag: string, values: Attrs, children?: string): string {
  return children === undefined || children === ""
    ? `<${tag}${attrs(values)}/>`
    : `<${tag}${attrs(values)}>${children}</${tag}>`;
}

/** A point. */
export type P = { x: number; y: number };

/** path writes the d of a polygon through the points, closed or not. */
export function poly(points: readonly P[], closed = true): string {
  return (
    points.map((p, i) => `${i === 0 ? "M" : "L"}${n(p.x)} ${n(p.y)}`).join("") + (closed ? "Z" : "")
  );
}
