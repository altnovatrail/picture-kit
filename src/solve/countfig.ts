import {
  type Countable,
  type CountfigScene,
  countShapes,
  lonePoints,
  trianglesOfPoints,
  unseenPoints,
} from "../kinds/countfig.ts";
import { cornersOf, type DotgridScene } from "../kinds/dotgrid.ts";
import type { At, GridScene } from "../kinds/grid.ts";
import { distance, dot, edgesOf, meet, overlap, sub } from "../kinds/plane-parts.ts";
import { int, isObj, type Obj, oneOf, type Problems } from "../read.ts";
import type { P } from "../svg.ts";
import { holesOf } from "./holes.ts";
import { noScene, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, flagOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about a figure, each how many shapes of one sort it holds,
 * a number. It takes no givens.
 *
 * - `count-triangles`, `count-squares`, `count-rectangles`, `count-segments`.
 *   Of a grid, count-squares and count-rectangles take `with`, [row, column]
 *   from 1 at the top left: only the figures that hold this cell count, or,
 *   with `without` true beside it, only those that do not. It is the one
 *   coloured cell of the grid. In 4 rows of 5 with the coloured cell at
 *   [2, 3], 54 rectangles hold it and 96 do not. Refused: a cell left out or
 *   outside the grid, one with no colour or white, which looks like none, a
 *   second coloured cell, `without`
 *   alone, a scene of countfig or dotgrid.
 * - `count-of-size`: how many places a block of `size`, [rows, columns], each
 *   1 to 8, has in a grid, all its cells cells of the figure; with `turned`
 *   true it may lie the other way too, [2, 3] as 3 rows of 2. In 5 rows of 7
 *   a block [2, 3] has 20 places, turned too 38. Refused: a scene of another
 *   kind, `turned` for a square block, a block that fits nowhere.
 * - `count-on-dots`: how many figures of the sort `shape` have their corners
 *   on the points of dot paper or a geoboard that shows no shape. `shape` is
 *   - "square", or left out: squares, slanting ones too, 4 by 4 points give
 *     20; with `stand` "straight", its only value, those alone whose sides run
 *     along the rows and columns, 14;
 *   - "rectangle": rectangles, squares among them, slanting ones too, 44; with
 *     `stand` "straight" none that slants, 36;
 *   - "triangle": any three points not on one straight line, 516;
 *   - "two-equal": the triangles with at least two sides equally long, 4
 *     columns of 3 rows give 68;
 *   - "right-triangle", only with `stand` "straight": the triangles with one
 *     short side along a row and the other along a column, 3 by 3 points give
 *     36; a right angle that slants is not counted, so the statement says how
 *     the short sides run.
 *   The scene is a dotgrid of lattice square, `columns` and `rows` 2 to 7
 *   each, and both are read. Refused: a field with shapes, a lattice of
 *   triangles, another kind, `stand` beside "triangle" or "two-equal".
 * - `count-by-points`: how many triangles have their three corners at points of
 *   a scene of countfig, whether their sides are drawn or not. Three points on
 *   one straight line make none, drawn or not, and a place rounded by no more
 *   than 0.02 of a unit is on its line. It reads every point, one on no line
 *   too, and every segment; no members. The ten points of a five-pointed star
 *   give 100. Refused: another kind; a point nearer than 9 pixels to the
 *   straight line of two others and not on it, which looks as if it were; a
 *   point the picture does not show, in the middle of a line with neither
 *   `dots` nor `letters`; a shaded shape.
 *
 * For the other questions a figure is a scene of one of three kinds:
 *
 * - countfig, points and segments: the count is the one the kind checks a
 *   scene's facts by — the triangles, squares and rectangles whose sides lie
 *   along the lines of the figure, with corners at its points, a square a
 *   rectangle too, and the segments between two points along its lines. It
 *   reads every segment and every point on a segment; a point on none is no
 *   corner of any shape, so a picture that shows one shows a fact the count
 *   does not need. A shaded shape is read when it is of the sort counted —
 *   three corners for triangles, four for squares and rectangles —, an
 *   example of what to count.
 * - grid, a figure of cells, "" or a colour for a cell of the figure and
 *   null for a place left out of it: the squares are the blocks of n by n
 *   cells all on the figure, the rectangles every block of cells all on it,
 *   a square too. It counts no triangles and no segments, and reads every
 *   cell of the figure. A colour counts nothing, but for the cell `with`
 *   names. A grid with walls, doors, a path, labels, or more in
 *   a cell than a colour, is no figure to count, nor one with a place left
 *   out inside it, whose outline the lines draw as a square of its own.
 * - dotgrid, shapes on dot paper or rubber bands on a geoboard: each shape
 *   counts by its corners — three make a triangle, four with right angles a
 *   rectangle, and with equal sides too a square, turned or not. It counts
 *   no segments, and reads every shape. Shapes that touch or cross make
 *   figures of their lines, so they are refused.
 */
export type CountfigQuestion =
  | { ask: "count-triangles" | "count-segments" }
  | { ask: "count-squares" | "count-rectangles"; with?: [number, number]; without?: true }
  | { ask: "count-of-size"; size: [number, number]; turned?: boolean }
  | { ask: "count-on-dots"; shape?: "square" | "rectangle"; stand?: "straight" }
  | { ask: "count-on-dots"; shape: "triangle" | "two-equal" }
  | { ask: "count-on-dots"; shape: "right-triangle"; stand: "straight" }
  | { ask: "count-by-points" };

/** A figure is a scene the solver counts the shapes of. */
export type Figure = CountfigScene | GridScene | DotgridScene;

type Ask = CountfigQuestion["ask"];

/** What each question that counts one sort of shape counts. */
const sorts: Record<
  Exclude<Ask, "count-of-size" | "count-on-dots" | "count-by-points">,
  Countable
> = {
  "count-triangles": "triangles",
  "count-squares": "squares",
  "count-rectangles": "rectangles",
  "count-segments": "segments",
};

const members = {
  "count-triangles": [],
  "count-squares": ["with", "without"],
  "count-rectangles": ["with", "without"],
  "count-segments": [],
  "count-of-size": ["size", "turned"],
  "count-on-dots": ["shape", "stand"],
  "count-by-points": [],
} as const;

/** The sorts of figures count-on-dots counts, squares first, which it counts when none is named. */
const dotShapes = ["square", "rectangle", "triangle", "two-equal", "right-triangle"] as const;
type DotShape = (typeof dotShapes)[number];

/** The most rows and columns of a block of count-of-size, and of points of count-on-dots. */
const mostSize = 8;
const mostDots = 7;

/** What a grid that is a figure of cells may not carry. */
const gridExtras = [
  "walls",
  "doors",
  "path",
  "rowLabels",
  "colLabels",
  "rightLabels",
  "bottomLabels",
] as const;

function checkGrid(g: GridScene, sort: Countable, problems: Problems): void {
  if (sort !== "squares" && sort !== "rectangles")
    problems.push("question.ask: a figure of cells is counted by its squares or its rectangles");
  for (const extra of gridExtras)
    if (g[extra] !== undefined)
      problems.push(`${extra}: a figure of cells to count has none; leave it out`);
  g.cells.forEach((row, r) => {
    row.forEach((cell, c) => {
      const bare = cell === "" || (isObj(cell) && Object.keys(cell).every((k) => k === "fill"));
      if (cell !== null && !bare)
        problems.push(
          `cells[${r}][${c}]: a figure of cells to count shows nothing in its cells but a colour; write ""`,
        );
    });
  });
  for (const [r, c] of holesOf(g.cells.map((row) => row.map((cell) => cell !== null))))
    problems.push(
      `cells[${r}][${c}]: a place left out inside the figure, whose outline the lines draw as a square; make it a cell, "", or open it to the edge`,
    );
}

/** pairOf reads two whole numbers, a cell or a size, or records why it cannot. */
function pairOf(
  value: unknown,
  path: string,
  what: string,
  most: readonly [number, number],
  problems: Problems,
): [number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be ${what}, as [2, 3]`);
    return undefined;
  }
  const before = problems.length;
  int(value[0], `${path}[0]`, problems, 1, most[0]);
  int(value[1], `${path}[1]`, problems, 1, most[1]);
  return problems.length > before ? undefined : (value as [number, number]);
}

/** checkWith holds the cell of with to the one coloured cell of a grid. */
function checkWith(q: Obj, scene: Figure, problems: Problems): void {
  if (q.without !== undefined && q.without !== true)
    problems.push("question.without: must be true, or left out");
  if (q.with === undefined) {
    if (q.without !== undefined)
      problems.push("question.without: leaves out the figures with a cell; name it in with");
    return;
  }
  if (scene.kind !== "grid") {
    problems.push("question.with: names a cell of a grid, and the scene is none");
    return;
  }
  const rows = scene.cells.length;
  const cols = scene.cells[0]!.length;
  const what = "a cell, its row and its column from 1";
  const at = pairOf(q.with, "question.with", what, [rows, cols], problems);
  if (!at) return;
  // A white cell looks like one with no colour.
  const filled = (cell: unknown) => isObj(cell) && cell.fill !== undefined && cell.fill !== "white";
  const cell = scene.cells[at[0] - 1]![at[1] - 1];
  if (cell === null) problems.push("question.with: is a place left out of the figure");
  else if (!filled(cell))
    problems.push("question.with: the cell has no colour, and the picture does not show it");
  scene.cells.forEach((row, r) => {
    row.forEach((other, c) => {
      if (filled(other) && (r !== at[0] - 1 || c !== at[1] - 1))
        problems.push(
          `cells[${r}][${c}].fill: a second coloured cell; only the cell of with has a colour`,
        );
    });
  });
}

/** checkSize holds a block to a size that has a place in the grid. */
function checkSize(q: Obj, scene: Figure, problems: Problems): void {
  if (scene.kind !== "grid") {
    problems.push("scene.kind: count-of-size reads a figure of cells, a scene of grid");
    return;
  }
  checkGrid(scene, "rectangles", problems);
  flagOf(q.turned, "question.turned", problems);
  const what = "the rows and the columns of a block";
  const size = pairOf(q.size, "question.size", what, [mostSize, mostSize], problems);
  if (!size || problems.length > 0) return;
  if (q.turned === true && size[0] === size[1])
    problems.push("question.turned: a square block turned is the same block; leave it out");
  else if (sizeCount(scene, size, q.turned === true) === 0)
    problems.push(`question.size: a block of ${size[0]} by ${size[1]} fits nowhere in the figure`);
}

/** checkDots holds a field of points to a square one, with no shape on it. */
function checkDots(q: Obj, scene: Figure, problems: Problems): void {
  if (scene.kind !== "dotgrid") {
    problems.push("scene.kind: count-on-dots reads a field of dots, a scene of dotgrid");
    return;
  }
  const shape =
    q.shape === undefined ? "square" : oneOf(q.shape, dotShapes, "question.shape", problems);
  if (shape === "triangle" || shape === "two-equal") {
    if (q.stand !== undefined)
      problems.push(`question.stand: ${shape} counts triangles however they stand; leave it out`);
  } else if (shape === "right-triangle") {
    if (q.stand !== "straight")
      problems.push(
        'question.stand: must be "straight"; right-triangle counts only those with a short side along a row and the other along a column',
      );
  } else if (q.stand !== undefined && q.stand !== "straight")
    problems.push(
      `question.stand: must be "straight", or left out where slanting ${shape === "rectangle" ? "rectangles" : "squares"} count`,
    );
  if (scene.lattice !== "square")
    problems.push("lattice: count-on-dots reads dots in rows and columns, a square lattice");
  if ((scene.shapes ?? []).length > 0)
    problems.push("shapes: count-on-dots reads a bare field of dots; leave the shapes out");
  for (const m of ["columns", "rows"] as const) int(scene[m], m, problems, 2, mostDots);
}

/** checkPoints holds a figure to points each of which a child sees, and sees on or off a line. */
function checkPoints(scene: Figure, problems: Problems): void {
  if (scene.kind !== "countfig") {
    problems.push("scene.kind: count-by-points reads the points of a figure, a scene of countfig");
    return;
  }
  const name = (k: number) => scene.points[k]!.name;
  for (const k of unseenPoints(scene))
    problems.push(
      `points[${k}]: a line only passes ${name(k)}, and nothing shows the point; set dots to true`,
    );
  if (scene.highlight)
    problems.push("highlight: count-by-points counts triangles of the points alone; shade none");
  for (const { k, ends } of trianglesOfPoints(scene).close)
    problems.push(
      `points[${k}]: ${name(k)} stands so near the straight line from ${name(ends[0])} to ${name(ends[1])} that the three look like one line; put it on that line or farther from it`,
    );
}

/** touching names two shapes whose outlines meet, or one of which holds the other, if any do. */
function touching(places: readonly P[][]): [number, number] | undefined {
  for (let i = 0; i < places.length; i++)
    for (let j = 0; j < i; j++) {
      const a = places[i]!;
      const b = places[j]!;
      const meets = edgesOf(a).some(([p, q]) =>
        edgesOf(b).some(([r, s]) => meet(p, q, r, s, 1e-9).how !== "apart"),
      );
      if (meets || overlap(a, b)) return [j, i];
    }
  return undefined;
}

function checkDotgrid(d: DotgridScene, sort: Countable, problems: Problems): void {
  if (sort === "segments") problems.push("question.ask: shapes on dot paper count no segments");
  const shapes = d.shapes ?? [];
  if (shapes.length === 0) problems.push("shapes: the dot paper shows no shape to count");
  const pair = touching(shapes.map((s) => cornersOf(d, s)));
  if (pair)
    problems.push(
      `shapes[${pair[1]}]: touches or crosses shapes[${pair[0]}], so their lines make figures of their own; keep the shapes apart`,
    );
}

function check(question: unknown, givens: unknown, scene: Figure | undefined): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  if (!scene) {
    sceneless(read.ask, "a figure: a scene of countfig, grid or dotgrid", problems);
    return problems;
  }
  if (read.ask === "count-of-size") {
    checkSize(read.q, scene, problems);
    return problems;
  }
  if (read.ask === "count-on-dots") {
    checkDots(read.q, scene, problems);
    return problems;
  }
  if (read.ask === "count-by-points") {
    checkPoints(scene, problems);
    return problems;
  }
  const sort = sorts[read.ask];
  if (sort === "squares" || sort === "rectangles") checkWith(read.q, scene, problems);
  if (scene.kind === "grid") checkGrid(scene, sort, problems);
  if (scene.kind === "dotgrid") checkDotgrid(scene, sort, problems);
  return problems;
}

/** placesOf lists the top left cells of the blocks of h rows by w columns all on the figure, from 0. */
function placesOf(g: GridScene, h: number, w: number): At[] {
  const out: At[] = [];
  const whole = (r: number, c: number) => {
    for (let i = r; i < r + h; i++)
      for (let j = c; j < c + w; j++) if (g.cells[i]![j] === null) return false;
    return true;
  };
  for (let r = 0; r + h <= g.cells.length; r++)
    for (let c = 0; c + w <= g.cells[0]!.length; c++) if (whole(r, c)) out.push([r, c]);
  return out;
}

/** sizeCount counts the places of a block, lying the other way too when it may be turned. */
function sizeCount(g: GridScene, [h, w]: readonly [number, number], turned: boolean): number {
  return placesOf(g, h, w).length + (turned ? placesOf(g, w, h).length : 0);
}

/**
 * gridCount counts the blocks of cells all on the figure: every one, or the square ones; only
 * those with a cell, or without it, where the question names one.
 */
function gridCount(g: GridScene, squares: boolean, cell?: At, without = false): number {
  let count = 0;
  for (let h = 1; h <= g.cells.length; h++)
    for (let w = 1; w <= g.cells[0]!.length; w++) {
      if (squares && h !== w) continue;
      for (const [r, c] of placesOf(g, h, w)) {
        const holds = cell && r < cell[0] && cell[0] <= r + h && c < cell[1] && cell[1] <= c + w;
        if (!cell || holds === !without) count++;
      }
    }
  return count;
}

/** pairsOf is how many pairs so many things make. */
const pairsOf = (k: number) => (k * (k - 1)) / 2;

/**
 * squareCount counts the squares with their corners on a field of points. A slanting square stands in
 * the one upright square its corners touch, and an upright square of side k holds k of them, itself
 * among them: one for each place where a corner divides its side.
 */
function squareCount(d: DotgridScene, straight: boolean): number {
  let count = 0;
  for (let k = 1; k < Math.min(d.columns, d.rows); k++)
    count += (straight ? 1 : k) * (d.columns - k) * (d.rows - k);
  return count;
}

/** pairsOn are every two points of a field: the steps between them, and the sum of their places, twice their middle. */
function pairsOn(d: DotgridScene): { across: number; down: number; sum: string }[] {
  const points = Array.from({ length: d.columns * d.rows }, (_, i) => ({
    x: i % d.columns,
    y: Math.floor(i / d.columns),
  }));
  return points.flatMap((p, i) =>
    points.slice(i + 1).map((q) => ({
      across: q.x - p.x,
      down: q.y - p.y,
      sum: `${p.x + q.x},${p.y + q.y}`,
    })),
  );
}

/** tally counts how many of the keys are alike. */
function tally(keys: readonly string[]): number[] {
  const out = new Map<string, number>();
  for (const k of keys) out.set(k, (out.get(k) ?? 0) + 1);
  return [...out.values()];
}

const total = (ns: readonly number[]) => ns.reduce((s, n) => s + n, 0);

/**
 * triangleCount counts the threes of points on a field but for those on one line: a three on a
 * line has two ends, and a middle at one of the places that divide the steps between them.
 */
function triangleCount(d: DotgridScene): number {
  const n = d.columns * d.rows;
  const divisor = (a: number, b: number): number => (b === 0 ? Math.abs(a) : divisor(b, a % b));
  const flat = total(pairsOn(d).map((p) => divisor(p.across, p.down) - 1));
  return (n * (n - 1) * (n - 2)) / 6 - flat;
}

/**
 * twoEqualCount counts the triangles with two equal sides by the point where these meet: any two
 * points equally far from it, but for two on either side of it on one line. No triangle of a
 * square lattice has three equal sides, so each is counted once.
 */
function twoEqualCount(d: DotgridScene): number {
  let count = 0;
  for (let x = 0; x < d.columns; x++)
    for (let y = 0; y < d.rows; y++) {
      const far: string[] = [];
      let opposite = 0;
      for (let u = 0; u < d.columns; u++)
        for (let v = 0; v < d.rows; v++) {
          if (u === x && v === y) continue;
          far.push(String((u - x) ** 2 + (v - y) ** 2));
          const [s, t] = [2 * x - u, 2 * y - v];
          if (s >= 0 && s < d.columns && t >= 0 && t < d.rows) opposite++;
        }
      count += total(tally(far).map(pairsOf)) - opposite / 2;
    }
  return count;
}

/** dotCount counts the figures of a sort with their corners on a field of points. */
function dotCount(d: DotgridScene, shape: DotShape, straight: boolean): number {
  switch (shape) {
    case "triangle":
      return triangleCount(d);
    case "two-equal":
      return twoEqualCount(d);
    case "right-triangle":
      return d.columns * d.rows * (d.columns - 1) * (d.rows - 1);
    case "rectangle":
      if (straight) return pairsOf(d.columns) * pairsOf(d.rows);
      // Two lines of one length with one middle are the diagonals of one rectangle.
      return total(
        tally(pairsOn(d).map((p) => `${p.sum},${p.across ** 2 + p.down ** 2}`)).map(pairsOf),
      );
    default:
      return squareCount(d, straight);
  }
}

/** sortOf says what a shape of dot paper is by its corners: a square is not a rectangle here. */
function sortOf(corners: readonly P[]): Countable | undefined {
  if (corners.length === 3) return "triangles";
  if (corners.length !== 4) return undefined;
  const sides = edgesOf(corners).map(([a, b]) => sub(b, a));
  const right = sides.every((u, i) => {
    const v = sides[(i + 1) % 4]!;
    return Math.abs(dot(u, v)) <= 1e-9 * Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y);
  });
  if (!right) return undefined;
  const [a, b, c] = corners as [P, P, P];
  return Math.abs(distance(a, b) - distance(b, c)) <= 1e-9 ? "squares" : "rectangles";
}

function solve(scene: Figure | undefined, question: CountfigQuestion): Proof {
  if (!scene) return noScene;
  if (question.ask === "count-of-size") {
    const n = sizeCount(scene as GridScene, question.size, question.turned === true);
    return solved({ number: n }, facts(scene));
  }
  if (question.ask === "count-on-dots") {
    const { shape = "square", stand } = question as { shape?: DotShape; stand?: "straight" };
    const n = dotCount(scene as DotgridScene, shape, stand === "straight");
    return solved({ number: n }, facts(scene));
  }
  if (question.ask === "count-by-points")
    return solved({ number: trianglesOfPoints(scene as CountfigScene).count }, facts(scene));
  const sort = sorts[question.ask];
  if (scene.kind === "grid") {
    const { with: cell, without } = question as { with?: At; without?: true };
    return solved({ number: gridCount(scene, sort === "squares", cell, without) }, facts(scene));
  }
  if (scene.kind === "dotgrid") {
    const found = (scene.shapes ?? []).map((s) => sortOf(cornersOf(scene, s)));
    const n = found.filter((f) => f === sort || (sort === "rectangles" && f === "squares")).length;
    return solved({ number: n }, facts(scene));
  }
  const lone = lonePoints(scene);
  const reads = [
    ...scene.points.flatMap((_, i) => (lone[i] ? [] : [`points[${i}]`])),
    ...scene.segments.map((_, j) => `segments[${j}]`),
  ];
  const corners = scene.highlight?.corners.length;
  if (
    (sort === "triangles" && corners === 3) ||
    ((sort === "squares" || sort === "rectangles") && corners === 4)
  )
    reads.push("highlight");
  return solved({ number: countShapes(scene)[sort] }, reads);
}

/**
 * The facts of a figure: of countfig, its points, its segments and its
 * shaded shape; of a grid, the cells of the figure; of dot paper, its shapes,
 * or its columns and rows where it shows none.
 */
function facts(scene: Figure): string[] {
  if (scene.kind === "grid")
    return scene.cells.flatMap((row, r) =>
      row.flatMap((cell, c) => (cell === null ? [] : [`cells[${r}][${c}]`])),
    );
  if (scene.kind === "dotgrid") {
    const shapes = scene.shapes ?? [];
    return shapes.length === 0 ? ["columns", "rows"] : shapes.map((_, i) => `shapes[${i}]`);
  }
  return [
    ...scene.points.map((_, i) => `points[${i}]`),
    ...scene.segments.map((_, j) => `segments[${j}]`),
    ...(scene.highlight ? ["highlight"] : []),
  ];
}

/** countfigSolver counts the shapes of a figure: the questions of CountfigQuestion. */
export const countfigSolver: Solver<Figure, CountfigQuestion, Record<string, never>> = {
  name: "countfig",
  kinds: ["countfig", "grid", "dotgrid"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
