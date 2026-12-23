// The things the package draws itself, where Noto Emoji has no picture that reads as the thing — its
// button is a control of a screen, its brick a wall, its puzzle a single piece, and it has no post —:
// each an SVG file of 128 by 128 in the palette, under the code its entry of src/objects.ts names, as
// an emoji's file stands under an emoji's code. An outline is a width of about 2.5 at the size a
// thing is usually drawn.

import { colors, ink } from "./style.ts";

const edge = `stroke="${ink}" stroke-width="5" stroke-linejoin="round"`;

function file(...parts: string[]): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${parts.join("")}</svg>`;
}

/** A button of a coat: a blue disc with a raised rim and four holes. */
const button = file(
  `<circle cx="64" cy="64" r="54" fill="${colors.blue.fill}" ${edge}/>`,
  `<circle cx="64" cy="64" r="39" fill="none" stroke="${colors.blue.dark}" stroke-width="5"/>`,
  ...[
    [50, 50],
    [78, 50],
    [50, 78],
    [78, 78],
  ].map(
    ([x, y]) =>
      `<circle cx="${x}" cy="${y}" r="8" fill="#ffffff" stroke="${ink}" stroke-width="4"/>`,
  ),
);

/** One brick, seen from its front, its top and its right side: tall enough that rows of bricks lie close. */
const brick = file(
  `<path d="M8 46L32 18H120L96 46Z" fill="${colors.orange.fill}" ${edge}/>`,
  `<path d="M96 46L120 18V84L96 112Z" fill="${colors.red.dark}" ${edge}/>`,
  `<path d="M8 46H96V112H8Z" fill="${colors.red.fill}" ${edge}/>`,
);

/** A whole jigsaw puzzle: a square of four pieces, each of a colour, joined by their knobs. */
const puzzle = file(
  `<path d="M12 12H64V116H12Z" fill="${colors.yellow.fill}"/>`,
  `<path d="M64 12H116V64H64Z" fill="${colors.green.fill}"/>`,
  `<path d="M12 64H64V116H12Z" fill="${colors.blue.fill}"/>`,
  `<path d="M64 64H116V116H64Z" fill="${colors.red.fill}"/>`,
  // Each knob is the colour of the piece it belongs to, over the piece it reaches into.
  `<path d="M64 30C74 22 84 28 84 38S74 54 64 46Z" fill="${colors.yellow.fill}"/>`,
  `<path d="M82 64C74 74 80 84 90 84S106 74 98 64Z" fill="${colors.green.fill}"/>`,
  `<path d="M64 82C54 74 44 80 44 90S54 106 64 98Z" fill="${colors.red.fill}"/>`,
  `<path d="M30 64C22 54 28 44 38 44S54 54 46 64Z" fill="${colors.blue.fill}"/>`,
  `<path d="M12 12H116V116H12Z" fill="none" ${edge}/>`,
  `<path d="M64 12V30C74 22 84 28 84 38S74 54 64 46V82C54 74 44 80 44 90S54 106 64 98V116" fill="none" ${edge}/>`,
  `<path d="M12 64H30C22 54 28 44 38 44S54 54 46 64H82C74 74 80 84 90 84S106 74 98 64H116" fill="none" ${edge}/>`,
);

/** A post of a fence: a stake of wood with a pointed top. */
const post = file(
  `<path d="M46 34L64 8L82 34V120H46Z" fill="${colors.brown.fill}" ${edge}/>`,
  `<path d="M57 46V74M57 88V108M71 40V58M71 72V104" fill="none" stroke="${colors.brown.dark}" stroke-width="4" stroke-linecap="round"/>`,
);

/** The SVG file of each thing the package draws itself, by its code. */
export const OWN: Readonly<Record<string, string>> = {
  "own-brick": brick,
  "own-button": button,
  "own-post": post,
  "own-puzzle": puzzle,
};

/** isOwn tells whether a code names a thing the package draws itself, and no emoji. */
export function isOwn(code: string): boolean {
  return Object.hasOwn(OWN, code);
}
