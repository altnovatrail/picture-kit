import { listOf } from "../words.ts";

/**
 * The rules of growing figures: for each, how stage k is built — the dots,
 * matches, tiles or cards it is made of, at places in steps, y down — how
 * many it holds, and its words. Each stage is built afresh from k alone, so
 * that no stage is ever listed by hand.
 */

/** A point in steps, x to the right and y down. */
export type Pt = [number, number];
/** A tile: a unit square by its top left corner, white in the middle of a bordered square. */
export type Tile = { at: Pt; white: boolean };
export type Family = "dots" | "sticks" | "tiles" | "cards";
/**
 * What one stage is made of: dots, matches as segments, tiles, or cards as segments; and faint
 * lines that only guide the eye, as round the pentagons of dots, which are not counted.
 */
export type Built = {
  dots: Pt[];
  sticks: [Pt, Pt][];
  tiles: Tile[];
  cards: [Pt, Pt][];
  lines: [Pt, Pt][];
};

/** The parts a rule may count apart: the coloured tiles and the white ones of a bordered square. */
export const partNames = ["coloured", "white"] as const;
export type Part = (typeof partNames)[number];

type Rule = {
  family: Family;
  build: (k: number) => Built;
  /** count is how many stage k holds, or of a part of it, worked out without building it. */
  count: (k: number, part?: Part) => number;
  /**
   * shape words stage k, as "a row of 3 squares", the tiles of a border by the word of their
   * colour; nothing for a stage of one dot or one tile.
   */
  shape: (k: number, colour: string) => string;
  parts?: readonly Part[];
  /** perimeter is the length round stage k's tiles, in sides of a tile. */
  perimeter?: (k: number) => number;
};

const h3 = Math.sqrt(3) / 2;
const clean = (v: number) => Math.round(v * 1e9) / 1e9 + 0;
const keyOf = (p: Pt) => `${clean(p[0])},${clean(p[1])}`;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const plural = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

const none: Built = { dots: [], sticks: [], tiles: [], cards: [], lines: [] };

function dots(ps: Pt[]): Built {
  const seen = new Map(ps.map((p): [string, Pt] => [keyOf(p), [clean(p[0]), clean(p[1])]]));
  return { ...none, dots: [...seen.values()] };
}

function sticks(segs: [Pt, Pt][]): Built {
  const seen = new Map<string, [Pt, Pt]>();
  for (const [a, b] of segs) {
    const key = [keyOf(a), keyOf(b)].sort((x, y) => x.localeCompare(y)).join(" ");
    if (!seen.has(key))
      seen.set(key, [
        [clean(a[0]), clean(a[1])],
        [clean(b[0]), clean(b[1])],
      ]);
  }
  return { ...none, sticks: [...seen.values()] };
}

function tiles(ts: Tile[]): Built {
  return { ...none, tiles: ts };
}

/** square lists the four sides of the unit square whose top left corner is x, y. */
function square(x: number, y: number): [Pt, Pt][] {
  return [
    [
      [x, y],
      [x + 1, y],
    ],
    [
      [x + 1, y],
      [x + 1, y + 1],
    ],
    [
      [x, y + 1],
      [x + 1, y + 1],
    ],
    [
      [x, y],
      [x, y + 1],
    ],
  ];
}

function triangle(a: Pt, b: Pt, c: Pt): [Pt, Pt][] {
  return [
    [a, b],
    [b, c],
    [c, a],
  ];
}

/** The point of a triangular grid i steps across in row j, each row half a step to the right. */
const tri = (i: number, j: number): Pt => [i + j / 2, j * h3];

/** The corners of the pentagon of side s with a corner at the origin, its base to the right. */
function pentagonCorners(s: number): Pt[] {
  const out: Pt[] = [[0, 0]];
  for (let side = 0; side < 4; side++) {
    const t = (side * 72 * Math.PI) / 180;
    const at = out[side]!;
    out.push([at[0] + s * Math.cos(t), at[1] - s * Math.sin(t)]);
  }
  return out;
}

/** The points of the pentagon of side s, one step apart round it. */
function pentagon(s: number): Pt[] {
  if (s === 0) return [[0, 0]];
  const corners = pentagonCorners(s);
  return corners.flatMap((a, side) => {
    const b = corners[(side + 1) % 5]!;
    return range(s).map(
      (i): Pt => [a[0] + ((b[0] - a[0]) * i) / s, a[1] + ((b[1] - a[1]) * i) / s],
    );
  });
}

/** The sides of the pentagons of sides 1 to s, as faint lines. */
function pentagonLines(s: number): [Pt, Pt][] {
  return range(s).flatMap((i) => {
    const corners = pentagonCorners(i + 1);
    return corners.map((a, side): [Pt, Pt] => [a, corners[(side + 1) % 5]!]);
  });
}

/** The hexagon of unit sides, pointing up, centred x steps across. */
function hexagon(x: number): [Pt, Pt][] {
  const corners = [-90, -30, 30, 90, 150, 210].map((d): Pt => {
    const t = (d * Math.PI) / 180;
    return [x + Math.cos(t), Math.sin(t)];
  });
  return corners.map((p, i) => [p, corners[(i + 1) % 6]!]);
}

const rows = (k: number, first: number, by: number) =>
  listOf(range(k).map((i) => String(first + i * by)));

export const rules = {
  "dot-squares": {
    family: "dots",
    build: (k) => dots(range(k).flatMap((j) => range(k).map((i): Pt => [i, j]))),
    count: (k) => k * k,
    shape: (k) => (k === 1 ? "" : `a square of ${k} rows of ${k} dots`),
  },
  "dot-rectangles": {
    family: "dots",
    build: (k) => dots(range(k).flatMap((j) => range(k + 1).map((i): Pt => [i, j]))),
    count: (k) => k * (k + 1),
    shape: (k) => `${plural(k, "row")} of ${k + 1} dots`,
  },
  "dot-triangles": {
    family: "dots",
    build: (k) => dots(range(k).flatMap((j) => range(j + 1).map((i): Pt => [i - j / 2, j * h3]))),
    count: (k) => (k * (k + 1)) / 2,
    shape: (k) => (k === 1 ? "" : `a triangle of rows of ${rows(k, 1, 1)} dots`),
  },
  "dot-frames": {
    family: "dots",
    build: (k) =>
      dots(
        range(k + 1).flatMap((j) =>
          range(k + 1).flatMap((i): Pt[] => (i % k === 0 || j % k === 0 ? [[i, j]] : [])),
        ),
      ),
    count: (k) => 4 * k,
    shape: (k) => `the outline of a square, ${k + 1} dots along each side`,
  },
  "dot-crosses": {
    family: "dots",
    build: (k) =>
      dots([
        [0, 0],
        ...range(k).flatMap((d): Pt[] => [
          [d + 1, 0],
          [-d - 1, 0],
          [0, d + 1],
          [0, -d - 1],
        ]),
      ]),
    count: (k) => 4 * k + 1,
    shape: (k) => `a cross: a middle dot and ${plural(k, "dot")} on each of its four arms`,
  },
  "dot-hexagons": {
    family: "dots",
    build: (k) => {
      const r = k - 1;
      return dots(
        range(2 * r + 1).flatMap((a) =>
          range(2 * r + 1).flatMap((b): Pt[] => {
            const [q, s] = [a - r, b - r];
            return Math.abs(q + s) <= r ? [[q + s / 2, s * h3]] : [];
          }),
        ),
      );
    },
    count: (k) => 3 * k * (k - 1) + 1,
    shape: (k) => (k === 1 ? "" : `a hexagon filled with dots, ${k} dots along each side`),
  },
  "dot-pentagons": {
    family: "dots",
    build: (k) => ({
      ...dots(range(k).flatMap((s) => pentagon(s))),
      lines: pentagonLines(k - 1),
    }),
    count: (k) => (k * (3 * k - 1)) / 2,
    shape: (k) =>
      k === 1
        ? ""
        : k === 2
          ? "a pentagon of 5 dots, 2 along each side"
          : `pentagons one inside another, sharing a corner, with ${rows(k - 1, 2, 1)} dots along each side`,
  },
  "dot-ells": {
    family: "dots",
    build: (k) =>
      dots([...range(k + 1).map((j): Pt => [0, j]), ...range(k).map((i): Pt => [i + 1, k])]),
    count: (k) => 2 * k + 1,
    shape: (k) => `an L of two arms of ${k + 1} dots, sharing the dot at the corner`,
  },
  "stick-squares": {
    family: "sticks",
    build: (k) => sticks(range(k).flatMap((i) => square(i, 0))),
    count: (k) => 3 * k + 1,
    shape: (k) => (k === 1 ? "1 square" : `a row of ${k} squares`),
  },
  "stick-triangles": {
    family: "sticks",
    build: (k) =>
      sticks(
        range(k).flatMap((t) => {
          const i = Math.floor(t / 2);
          return t % 2 === 0
            ? triangle(tri(i, 1), tri(i + 1, 1), tri(i + 1, 0))
            : triangle(tri(i + 1, 0), tri(i + 2, 0), tri(i + 1, 1));
        }),
      ),
    count: (k) => 2 * k + 1,
    shape: (k) =>
      k === 1 ? "1 triangle" : `a row of ${k} triangles, pointing up and down in turn`,
  },
  "stick-grids": {
    family: "sticks",
    build: (k) => sticks(range(k).flatMap((j) => range(k).flatMap((i) => square(i, j)))),
    count: (k) => 2 * k * (k + 1),
    shape: (k) => (k === 1 ? "1 square" : `a grid of ${k} rows of ${k} squares`),
  },
  "stick-ladders": {
    family: "sticks",
    build: (k) => sticks(range(2).flatMap((j) => range(k).flatMap((i) => square(i, j)))),
    count: (k) => 5 * k + 2,
    shape: (k) => `two rows of ${plural(k, "square")}, one on the other`,
  },
  "stick-stairs": {
    family: "sticks",
    build: (k) =>
      sticks(range(k).flatMap((i) => range(k - i).flatMap((j) => square(i, k - 1 - j)))),
    count: (k) => k * (k + 3),
    shape: (k) =>
      k === 1 ? "1 square" : `a staircase of squares, its columns ${rows(k, k, -1)} squares tall`,
  },
  "stick-big-triangles": {
    family: "sticks",
    build: (k) =>
      sticks(
        range(k).flatMap((j) =>
          range(j + 1).flatMap((i) =>
            triangle(
              [i - j / 2, j * h3],
              [i - (j + 1) / 2, (j + 1) * h3],
              [i + 1 - (j + 1) / 2, (j + 1) * h3],
            ),
          ),
        ),
      ),
    count: (k) => (3 * k * (k + 1)) / 2,
    shape: (k) =>
      k === 1 ? "1 triangle" : `a triangle of small triangles, ${k} matches along each side`,
  },
  "stick-hexagons": {
    family: "sticks",
    build: (k) => sticks(range(k).flatMap((i) => hexagon(i * 2 * h3))),
    count: (k) => 5 * k + 1,
    shape: (k) => (k === 1 ? "1 hexagon" : `a row of ${k} hexagons`),
  },
  "stick-rhombi": {
    family: "sticks",
    build: (k) =>
      sticks(
        range(k).flatMap((j) =>
          range(k).flatMap((i) => [
            ...triangle(tri(i, j), tri(i + 1, j), tri(i, j + 1)),
            ...triangle(tri(i + 1, j), tri(i + 1, j + 1), tri(i, j + 1)),
          ]),
        ),
      ),
    count: (k) => 3 * k * k + 2 * k,
    shape: (k) =>
      k === 1
        ? "a rhombus of 2 triangles"
        : `a rhombus of small triangles, ${k} matches along each side`,
  },
  "tile-squares": {
    family: "tiles",
    build: (k) =>
      tiles(range(k).flatMap((j) => range(k).map((i): Tile => ({ at: [i, j], white: false })))),
    count: (k) => k * k,
    shape: (k) => (k === 1 ? "" : `a square of ${k} rows of ${k} tiles`),
    perimeter: (k) => 4 * k,
  },
  "tile-borders": {
    family: "tiles",
    build: (k) =>
      tiles(
        range(k + 2).flatMap((j) =>
          range(k + 2).map(
            (i): Tile => ({ at: [i, j], white: i > 0 && j > 0 && i <= k && j <= k }),
          ),
        ),
      ),
    count: (k, part) =>
      part === "coloured" ? 4 * k + 4 : part === "white" ? k * k : (k + 2) * (k + 2),
    shape: (k, colour) =>
      `a square of ${k + 2} rows of ${k + 2} tiles, ${k === 1 ? "1 white tile" : `a square of ${k} rows of ${k} white tiles`} in the middle and a border of ${4 * k + 4} ${colour} tiles round it`,
    parts: partNames,
    perimeter: (k) => 4 * (k + 2),
  },
  "tile-stairs": {
    family: "tiles",
    build: (k) =>
      tiles(
        range(k).flatMap((i) => range(i + 1).map((j): Tile => ({ at: [i, -j], white: false }))),
      ),
    count: (k) => (k * (k + 1)) / 2,
    shape: (k) => (k === 1 ? "" : `a staircase of columns of ${rows(k, 1, 1)} tiles`),
    perimeter: (k) => 4 * k,
  },
  "tile-crosses": {
    family: "tiles",
    build: (k) =>
      tiles(
        [
          [0, 0] as Pt,
          ...range(k).flatMap((d): Pt[] => [
            [d + 1, 0],
            [-d - 1, 0],
            [0, d + 1],
            [0, -d - 1],
          ]),
        ].map((at): Tile => ({ at, white: false })),
      ),
    count: (k) => 4 * k + 1,
    shape: (k) => `a cross: a middle tile and ${plural(k, "tile")} on each of its four arms`,
    perimeter: (k) => 8 * k + 4,
  },
  "tile-pyramids": {
    family: "tiles",
    build: (k) =>
      tiles(
        range(k).flatMap((j) =>
          range(2 * j + 1).map((i): Tile => ({ at: [i - j, j], white: false })),
        ),
      ),
    count: (k) => k * k,
    shape: (k) => (k === 1 ? "" : `rows of ${rows(k, 1, 2)} tiles, each centred on the next`),
    perimeter: (k) => 6 * k - 2,
  },
  "tile-ells": {
    family: "tiles",
    build: (k) =>
      tiles(
        [...range(k + 1).map((j): Pt => [0, j]), ...range(k).map((i): Pt => [i + 1, k])].map(
          (at): Tile => ({ at, white: false }),
        ),
      ),
    count: (k) => 2 * k + 1,
    shape: (k) => `an L of two arms of ${k + 1} tiles, sharing the tile at the corner`,
    perimeter: (k) => 4 * k + 4,
  },
  "tile-rectangles": {
    family: "tiles",
    build: (k) =>
      tiles(range(k).flatMap((j) => range(k + 1).map((i): Tile => ({ at: [i, j], white: false })))),
    count: (k) => k * (k + 1),
    shape: (k) => `${plural(k, "row")} of ${k + 1} tiles`,
    perimeter: (k) => 4 * k + 2,
  },
  "card-houses": {
    family: "cards",
    build: (k) => {
      const cards: [Pt, Pt][] = [];
      for (let s = 0; s < k; s++) {
        // Storey s from the bottom stands on the floor of the one below, half a card in.
        const y = -s * h3;
        for (let i = 0; i < k - s; i++) {
          const x = i + s / 2;
          const top: Pt = [x + 0.5, y - h3];
          cards.push([[x, y], top], [top, [x + 1, y]]);
          if (i > 0 && s < k - 1) cards.push([[x - 0.5, y - h3], top]);
        }
      }
      return { ...none, cards };
    },
    count: (k) => (k * (3 * k + 1)) / 2,
    shape: (k) =>
      k === 1
        ? "a house of cards 1 storey tall, 2 cards leaning together"
        : `a house of cards ${k} storeys tall, its storeys of ${rows(k, k, -1)} pairs of cards leaning together, with cards laid flat on each storey but the top one`,
  },
} satisfies Record<string, Rule>;

export type RuleName = keyof typeof rules;
export const ruleNames = Object.keys(rules) as RuleName[];

/** ruleOf gives a rule by its name. */
export function ruleOf(name: RuleName): Rule {
  return rules[name] as Rule;
}

/** countOf is how many stage k of a rule holds — or of a part of it —, worked out from k. */
export function countOf(name: RuleName, k: number, part?: Part): number {
  return ruleOf(name).count(k, part);
}

/** buildOf builds stage k of a rule: its dots, matches, tiles or cards. */
export function buildOf(name: RuleName, k: number): Built {
  return ruleOf(name).build(k);
}
