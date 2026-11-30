import { type Countable, type CountfigScene, countShapes, lonePoints } from "../kinds/countfig.ts";
import { cornersOf, type DotgridScene } from "../kinds/dotgrid.ts";
import type { GridScene } from "../kinds/grid.ts";
import { distance, dot, edgesOf, meet, overlap, sub } from "../kinds/plane-parts.ts";
import { isObj, type Problems } from "../read.ts";
import type { P } from "../svg.ts";
import { noScene, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions about a figure, each how many shapes of one sort it holds,
 * a number. It takes no givens.
 *
 * - `count-triangles`, `count-squares`, `count-rectangles`, `count-segments`.
 *
 * A figure is a scene of one of three kinds:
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
 *   cell of the figure. A grid with walls, doors, a path, labels, or more in
 *   a cell than a colour, is no figure to count, nor one with a place left
 *   out inside it, whose outline the lines draw as a square of its own.
 * - dotgrid, shapes on dot paper or rubber bands on a geoboard: each shape
 *   counts by its corners — three make a triangle, four with right angles a
 *   rectangle, and with equal sides too a square, turned or not. It counts
 *   no segments, and reads every shape. Shapes that touch or cross make
 *   figures of their lines, so they are refused.
 */
export type CountfigQuestion = {
  ask: "count-triangles" | "count-squares" | "count-rectangles" | "count-segments";
};

/** A figure is a scene the solver counts the shapes of. */
export type Figure = CountfigScene | GridScene | DotgridScene;

const sorts: Record<CountfigQuestion["ask"], Countable> = {
  "count-triangles": "triangles",
  "count-squares": "squares",
  "count-rectangles": "rectangles",
  "count-segments": "segments",
};

const members = {
  "count-triangles": [],
  "count-squares": [],
  "count-rectangles": [],
  "count-segments": [],
} as const;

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

const steps = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** holes are the places left out of a grid that no way through places left out joins to its edge. */
function holes(cells: GridScene["cells"]): [number, number][] {
  const rows = cells.length;
  const cols = cells[0]!.length;
  const open = new Set<string>();
  const queue: [number, number][] = [];
  const reach = (r: number, c: number) => {
    if (r < 0 || c < 0 || r >= rows || c >= cols || cells[r]![c] !== null) return;
    if (open.has(`${r},${c}`)) return;
    open.add(`${r},${c}`);
    queue.push([r, c]);
  };
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      if (r === 0 || c === 0 || r === rows - 1 || c === cols - 1) reach(r, c);
  while (queue.length > 0) {
    const [r, c] = queue.pop()!;
    for (const [dr, dc] of steps) reach(r + dr, c + dc);
  }
  return cells.flatMap((row, r) =>
    row.flatMap((cell, c) =>
      cell === null && !open.has(`${r},${c}`) ? [[r, c] as [number, number]] : [],
    ),
  );
}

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
  for (const [r, c] of holes(g.cells))
    problems.push(
      `cells[${r}][${c}]: a place left out inside the figure, whose outline the lines draw as a square; make it a cell, "", or open it to the edge`,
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
  const sort = sorts[read.ask];
  if (scene.kind === "grid") checkGrid(scene, sort, problems);
  if (scene.kind === "dotgrid") checkDotgrid(scene, sort, problems);
  return problems;
}

/** gridCount counts the blocks of cells all on the figure: every one, or the square ones. */
function gridCount(g: GridScene, squares: boolean): number {
  const rows = g.cells.length;
  const cols = g.cells[0]!.length;
  const whole = (r: number, c: number, h: number, w: number) => {
    for (let i = r; i < r + h; i++)
      for (let j = c; j < c + w; j++) if (g.cells[i]![j] === null) return false;
    return true;
  };
  let count = 0;
  for (let h = 1; h <= rows; h++)
    for (let w = 1; w <= cols; w++) {
      if (squares && h !== w) continue;
      for (let r = 0; r + h <= rows; r++)
        for (let c = 0; c + w <= cols; c++) if (whole(r, c, h, w)) count++;
    }
  return count;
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
  const sort = sorts[question.ask];
  if (scene.kind === "grid")
    return solved({ number: gridCount(scene, sort === "squares") }, facts(scene));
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
 * shaded shape; of a grid, the cells of the figure; of dot paper, its shapes.
 */
function facts(scene: Figure): string[] {
  if (scene.kind === "grid")
    return scene.cells.flatMap((row, r) =>
      row.flatMap((cell, c) => (cell === null ? [] : [`cells[${r}][${c}]`])),
    );
  if (scene.kind === "dotgrid") return (scene.shapes ?? []).map((_, i) => `shapes[${i}]`);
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
