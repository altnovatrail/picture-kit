// The one style of every picture: flat colours, a dark outline of one width,
// round corners, a white ground. A colour has a word, so that a statement can
// say "the red ball" and a learner who does not tell colours apart, or a
// screen reader, gets the same word.

export const ink = "#1d2433";
export const ground = "#ffffff";
export const soft = "#eef1f6";
export const faint = "#c9d0dc";

/** The width of an outline at the picture's own scale. */
export const outline = 2.5;

/** The font of labels; the picture carries no font file of its own. */
export const font =
  "'Golos Text', 'Nunito', 'Segoe UI', system-ui, -apple-system, Roboto, sans-serif";

export const colors = {
  red: { fill: "#e8453c", dark: "#b8302a", word: "red" },
  orange: { fill: "#f28c38", dark: "#c46a22", word: "orange" },
  yellow: { fill: "#f7c531", dark: "#c99a12", word: "yellow" },
  green: { fill: "#3cae5c", dark: "#2a8344", word: "green" },
  blue: { fill: "#3d7fe0", dark: "#2a5fb0", word: "blue" },
  purple: { fill: "#9b5de5", dark: "#7442b5", word: "purple" },
  pink: { fill: "#f37fb0", dark: "#c95a8a", word: "pink" },
  brown: { fill: "#9a6a44", dark: "#71492c", word: "brown" },
  gray: { fill: "#a3abb8", dark: "#77808f", word: "gray" },
  white: { fill: "#ffffff", dark: "#c9d0dc", word: "white" },
  black: { fill: "#2b3242", dark: "#141824", word: "black" },
} as const;

export type ColorName = keyof typeof colors;

export const colorNames = Object.keys(colors) as ColorName[];

export function isColor(name: unknown): name is ColorName {
  return typeof name === "string" && Object.hasOwn(colors, name);
}

/** A label's text colour on a fill: dark on light fills, white on dark ones. */
export function textOn(name: ColorName): string {
  return name === "white" ||
    name === "yellow" ||
    name === "pink" ||
    name === "gray" ||
    name === "orange"
    ? ink
    : "#ffffff";
}
