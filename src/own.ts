// The things the package draws itself, where Noto Emoji has no picture that reads as the thing — its
// button is a control of a screen, its brick a wall, its puzzle a single piece, its cup steams, so
// that it cannot stand upside down, and it has no post —: each an SVG file of 128 by 128 in the
// palette, under the code its entry of src/objects.ts names, as an emoji's file stands under an
// emoji's code. An outline is a width of about 2.5 at the size a thing is usually drawn.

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

/** The handle of a cup at its right side: an ear of the body's colour between two outlines. */
const ear = (d: string) =>
  `<path d="${d}" fill="none" stroke="${ink}" stroke-width="17"/><path d="${d}" fill="none" stroke="${colors.orange.fill}" stroke-width="8"/>`;

/**
 * A cup that stands on its bottom, its mouth open above, white within. It is the pair of the one
 * upside down: the same cup, with the same white band by its mouth, so that a turn shows.
 */
const cupUp = file(
  ear("M84 46C122 38 122 88 80 84"),
  `<path d="M12 28L24 102C26 117 74 117 76 102L88 28Z" fill="${colors.orange.fill}" ${edge}/>`,
  `<path d="M14 42C22 57 78 57 86 42L83 58C76 72 24 72 17 58Z" fill="#ffffff"/>`,
  `<path d="M12 28L24 102C26 117 74 117 76 102L88 28Z" fill="none" ${edge}/>`,
  `<ellipse cx="50" cy="28" rx="38" ry="14" fill="#ffffff" ${edge}/>`,
  `<path d="M20 29C28 17 72 17 80 29C70 22 30 22 20 29Z" fill="${colors.gray.fill}"/>`,
);

/** The same cup upside down: it stands on its mouth, the band low, and its closed bottom is above. */
const cupDown = file(
  ear("M80 42C122 36 122 86 84 80"),
  `<path d="M24 24L12 98C14 117 86 117 88 98L76 24Z" fill="${colors.orange.fill}" ${edge}/>`,
  `<path d="M17 69C26 83 74 83 83 69L86 84C76 100 24 100 14 84Z" fill="#ffffff"/>`,
  `<path d="M24 24L12 98C14 117 86 117 88 98L76 24Z" fill="none" ${edge}/>`,
  `<ellipse cx="50" cy="24" rx="26" ry="9" fill="${colors.orange.fill}" ${edge}/>`,
);

/** The SVG file of each thing the package draws itself, by its code. */
export const OWN: Readonly<Record<string, string>> = {
  "own-brick": brick,
  "own-button": button,
  "own-cup-down": cupDown,
  "own-cup-up": cupUp,
  "own-post": post,
  "own-puzzle": puzzle,
};

/** isOwn tells whether a code names a thing the package draws itself, and no emoji. */
export function isOwn(code: string): boolean {
  return Object.hasOwn(OWN, code);
}
