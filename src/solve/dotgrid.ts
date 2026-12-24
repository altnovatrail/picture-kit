import { type Quarter, type Shape, sameShape } from "../kinds/cut-parts.ts";
import { areaOf, type DotgridScene, type DotShape } from "../kinds/dotgrid.ts";
import { edgesOf, inside, meet } from "../kinds/plane-parts.ts";
import { int, type Problems } from "../read.ts";
import { alike, byCodeUnits, choicesOf, pick } from "./choice-scenes.ts";
import { noScene, type Offered, type Proof, type Solver, solved } from "./proof.ts";
import { askOf, flagOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions about shapes on squared paper, a square lattice whose
 * points are the corners of its small squares.
 *
 * - `perimeter`: how many sides of small squares go all the way round the
 *   shape `shape`, its index or label, left out when the scene has one; a
 *   number. Every side of the shape runs along a line of the paper.
 * - `longest-perimeter`: the label of the shape with the longest perimeter,
 *   a text; every shape has a label of its own, and a tie is refused. The
 *   paper holds up to eight shapes, so five options are five labels, or four
 *   and a text no label is, as "They are all as long".
 * - `area`: how many small squares the shape `shape` covers, its index or
 *   label, left out when the scene has one, a number, two halves of a square
 *   making one; its sides may slant any way. With `outside` true, how many
 *   squares of the paper no shape covers instead, (columns − 1) × (rows − 1)
 *   less every shape; outside names no shape. An answer that is no whole
 *   number is refused, and so is a scene of two shapes or more with neither
 *   member.
 * - `largest-area`: the label of the shape that covers the most, a text;
 *   every shape has a label of its own, an area may end in a half, and a tie
 *   for the largest is refused. As for longest-perimeter, an option may be a
 *   text no label is, as "They all cover the same".
 * - `larger-by`: how many more small squares the shape `a` covers than the
 *   shape `b`, each an index or a label, a number. It reads the two alone, so
 *   a third shape stays unread. One shape named twice, an `a` not larger than
 *   `b` and a difference that is no whole number are refused.
 * - `right-cut`: the letter of the one picture option whose shapes cut the
 *   scene's one shape, the figure, into `k` equal parts, or, with k left out,
 *   into equal parts of any number from 2. Each option is a scene of the same
 *   paper whose shaded shapes cover the figure exactly, cut along the lines
 *   of the paper and along the lines from corner to corner of its squares.
 *   Parts are equal when each is another turned, or turned over too with
 *   `flip`; their colours are never compared.
 *
 * Shapes that touch, cross or lie one in another are refused for the
 * perimeters and the areas, even those the question does not name: their
 * lines would make sides of their own, and a square would be covered twice.
 * Every question refuses a triangular lattice. The solver takes no givens.
 */
export type DotgridQuestion =
  | { ask: "perimeter"; shape?: number | string }
  | { ask: "longest-perimeter" }
  | { ask: "largest-area" }
  | { ask: "area"; shape?: number | string; outside?: boolean }
  | { ask: "larger-by"; a: number | string; b: number | string }
  | { ask: "right-cut"; k?: number; flip?: boolean };

const members = {
  perimeter: ["shape"],
  "longest-perimeter": [],
  area: ["shape", "outside"],
  "largest-area": [],
  "larger-by": ["a", "b"],
  "right-cut": ["k", "flip"],
} as const;

const side = (a: [number, number], b: [number, number]) =>
  Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);

/** perimeterOf adds the sides of a shape whose every side runs across or up and down. */
function perimeterOf(s: DotShape): number {
  return s.corners.reduce((m, c, k) => m + side(c, s.corners[(k + 1) % s.corners.length]!), 0);
}

const slants = (s: DotShape, diagonal: boolean) =>
  s.corners.findIndex((c, k) => {
    const d = s.corners[(k + 1) % s.corners.length]!;
    const [dx, dy] = [Math.abs(d[0] - c[0]), Math.abs(d[1] - c[1])];
    return dx !== 0 && dy !== 0 && !(diagonal && dx === dy);
  });

const polygon = (s: DotShape) => s.corners.map(([x, y]) => ({ x, y }));

/** touch tells whether two shapes share a point of their sides or lie one inside the other. */
function touch(a: DotShape, b: DotShape): boolean {
  const [pa, pb] = [polygon(a), polygon(b)];
  if (
    edgesOf(pa).some(([p, q]) =>
      edgesOf(pb).some(([r, s]) => meet(p, q, r, s, 1e-9).how !== "apart"),
    )
  )
    return true;
  // No side meets a side, so either shape lies in the other whole, its first corner too, or not at all.
  return inside(pa[0]!, pb) || inside(pb[0]!, pa);
}

/**
 * quartersOf lists the quarters of the small squares a shape covers, each
 * small square cut from corner to corner into four: a shape whose sides run
 * along the lines of the paper and from corner to corner of its squares
 * covers each quarter whole or not at all.
 */
function quartersOf(s: DotShape): Shape {
  const p = polygon(s);
  const xs = s.corners.map((c) => c[0]);
  const ys = s.corners.map((c) => c[1]);
  const out: Shape = [];
  const at: [number, number][] = [
    [0.5, 1 / 6],
    [5 / 6, 0.5],
    [0.5, 5 / 6],
    [1 / 6, 0.5],
  ];
  for (let y = Math.min(...ys); y < Math.max(...ys); y++)
    for (let x = Math.min(...xs); x < Math.max(...xs); x++)
      at.forEach(([dx, dy], q) => {
        if (inside({ x: x + dx, y: y + dy }, p)) out.push([y, x, q] as Quarter);
      });
  return out;
}

const keyOf = (q: Quarter) => `${q[0]},${q[1]},${q[2]}`;

/** cutOf gives an option's parts as quarters, or why they are no cut of the figure. */
function cutOf(figure: Shape, option: DotgridScene): { parts: Shape[] } | { why: string } {
  const shapes = option.shapes ?? [];
  const bad = shapes.findIndex((s) => slants(s, true) >= 0);
  if (bad >= 0)
    return {
      why: `shapes[${bad}] has a side along no line of the paper and no line from corner to corner`,
    };
  const parts = shapes.map(quartersOf);
  const want = new Set(figure.map(keyOf));
  const seen = new Set<string>();
  for (const q of parts.flat()) {
    const k = keyOf(q);
    if (!want.has(k)) return { why: "a part reaches outside the figure" };
    seen.add(k);
  }
  if (seen.size !== want.size) return { why: "the parts leave a gap in the figure" };
  return { parts };
}

/** cutKey names a cut by its parts where they lie, whatever their colours and order. */
const cutKey = (parts: readonly Shape[]) =>
  parts
    .map((p) => [...p].map(keyOf).sort(byCodeUnits).join(" "))
    .sort(byCodeUnits)
    .join(" | ");

function rightCut(parts: readonly Shape[], k: number | undefined, flip: boolean): boolean {
  if (parts.length < 2 || (k !== undefined && parts.length !== k)) return false;
  return parts.every((p) => sameShape(p, parts[0]!, flip));
}

function checkRightCut(
  scene: DotgridScene,
  q: Record<string, unknown>,
  offered: Offered | undefined,
  problems: Problems,
): void {
  if (q.k !== undefined) int(q.k, "question.k", problems, 2, 8);
  flagOf(q.flip, "question.flip", problems);
  const shapes = scene.shapes ?? [];
  if (shapes.length !== 1)
    problems.push(`shapes: right-cut cuts one figure, and the scene has ${shapes.length}`);
  else {
    if (shapes[0]!.label !== undefined)
      problems.push("shapes[0].label: the figure to cut has no label");
    if (slants(shapes[0]!, true) >= 0)
      problems.push(
        "shapes[0]: has a side along no line of the paper and no line from corner to corner",
      );
  }
  const choices = choicesOf<DotgridScene>(
    offered,
    "right-cut",
    "dotgrid",
    (o, path, problems) => {
      for (const m of ["lattice", "columns", "rows", "look"] as const)
        if ((o[m] ?? "dots") !== (scene[m] ?? "dots"))
          problems.push(`${path}.${m}: a picture option is drawn on the paper of the figure`);
      (o.shapes ?? []).forEach((s, i) => {
        if (s.label !== undefined)
          problems.push(`${path}.shapes[${i}].label: a part of a cut has no label`);
        if ((s.style ?? "fill") !== "fill")
          problems.push(`${path}.shapes[${i}].style: a part of a cut is shaded, style fill`);
      });
    },
    problems,
  );
  if (problems.length > 0) return;
  const figure = quartersOf(shapes[0]!);
  const cuts = choices.map((o, i) => {
    const cut = cutOf(figure, o);
    if ("why" in cut) problems.push(`choices[${i}]: is no cut of the figure: ${cut.why}`);
    return "parts" in cut ? cut.parts : [];
  });
  if (problems.length > 0) return;
  alike(cuts, cutKey, problems);
}

/** indexOf is the index of the shape a checked question names, by its index or its label. */
const indexOf = (shapes: readonly DotShape[], ref: number | string): number =>
  typeof ref === "number" ? ref : shapes.findIndex((s) => s.label === ref);

/** outsideOf is how many squares of the paper no shape covers. */
const outsideOf = (d: DotgridScene): number =>
  (d.shapes ?? []).reduce((left, s) => left - areaOf(d, s), (d.columns - 1) * (d.rows - 1));

/** checkNamed holds shapes answered by their labels to a label of their own, and one alone to the most. */
function checkNamed(
  shapes: readonly DotShape[],
  ask: string,
  size: (s: DotShape) => number,
  tie: (best: number) => string,
  problems: Problems,
): void {
  if (shapes.length < 2) problems.push(`shapes: ${ask} compares two shapes or more`);
  const bare = shapes.findIndex((s) => s.label === undefined);
  if (bare >= 0)
    problems.push(`shapes[${bare}].label: ${ask} names a shape by its label; give it one`);
  else if (new Set(shapes.map((s) => s.label)).size < shapes.length)
    problems.push(`shapes: ${ask} names a shape by its label, and two shapes share one`);
  if (problems.length > 0) return;
  const sizes = shapes.map(size);
  const best = Math.max(...sizes);
  if (sizes.filter((v) => v === best).length > 1) problems.push(`shapes: ${tie(best)}`);
}

/** checkOne reads the shape a question names, left out when the scene has one. */
function checkOne(shapes: readonly DotShape[], ref: unknown, problems: Problems): void {
  const labels = shapes.map((s) => s.label);
  if (ref !== undefined) refOf(ref, labels, "shapes", "question.shape", problems);
  else if (shapes.length !== 1)
    problems.push(
      `question.shape: the scene has ${shapes.length} shapes; name the one asked by its index or label`,
    );
}

function checkArea(scene: DotgridScene, q: Record<string, unknown>, problems: Problems): void {
  const shapes = scene.shapes ?? [];
  flagOf(q.outside, "question.outside", problems);
  if (shapes.length === 0) problems.push("shapes: area reads a shape, and the paper has none");
  else if (q.outside !== true) checkOne(shapes, q.shape, problems);
  else if (q.shape !== undefined)
    problems.push("question.shape: outside counts the squares no shape covers; leave shape out");
  if (problems.length > 0) return;
  const value =
    q.outside === true
      ? outsideOf(scene)
      : areaOf(scene, shapes[indexOf(shapes, (q.shape ?? 0) as number | string)]!);
  if (!Number.isInteger(value))
    problems.push(`question.ask: the answer of area is ${value}, no whole number of squares`);
}

function checkLarger(scene: DotgridScene, q: Record<string, unknown>, problems: Problems): void {
  const shapes = scene.shapes ?? [];
  const labels = shapes.map((s) => s.label);
  const a = refOf(q.a, labels, "shapes", "question.a", problems);
  const b = refOf(q.b, labels, "shapes", "question.b", problems);
  if (problems.length > 0) return;
  if (a === b) {
    problems.push("question.b: names the shape a names; larger-by compares two");
    return;
  }
  const [more, less] = [areaOf(scene, shapes[a!]!), areaOf(scene, shapes[b!]!)];
  if (more <= less)
    problems.push(`question.a: covers ${more} squares and b ${less}; a is the larger one`);
  else if (!Number.isInteger(more - less))
    problems.push(`question.ask: a covers ${more - less} squares more than b, no whole number`);
}

function check(
  question: unknown,
  givens: unknown,
  scene: DotgridScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (!scene) {
    sceneless(ask, "a scene of dotgrid, the shapes on squared paper", problems);
    return problems;
  }
  if (scene.lattice !== "square") {
    problems.push(`lattice: ${ask} reads squared paper, a square lattice`);
    return problems;
  }
  if (ask === "right-cut") {
    checkRightCut(scene, q, offered, problems);
    return problems;
  }
  const shapes = scene.shapes ?? [];
  const round = ask === "perimeter" || ask === "longest-perimeter";
  shapes.forEach((s, i) => {
    const k = round ? slants(s, false) : -1;
    if (k >= 0)
      problems.push(`shapes[${i}].corners[${k}]: its side slants; ${ask} counts along the lines`);
    for (let j = 0; j < i; j++)
      if (touch(s, shapes[j]!))
        problems.push(
          `shapes[${i}]: touches shapes[${j}]; ${round ? "their lines would make sides of their own" : "shapes to measure lie apart"}`,
        );
  });
  if (ask === "perimeter") checkOne(shapes, q.shape, problems);
  else if (ask === "area") checkArea(scene, q, problems);
  else if (ask === "larger-by") checkLarger(scene, q, problems);
  else if (ask === "longest-perimeter")
    checkNamed(
      shapes,
      ask,
      perimeterOf,
      (best) => `two shapes go ${best} round, the longest alike`,
      problems,
    );
  else
    checkNamed(
      shapes,
      ask,
      (s) => areaOf(scene, s),
      (best) => `two shapes cover ${best} squares, the most alike`,
      problems,
    );
  return problems;
}

/** The facts of squared paper: each shape, and areas carried as facts. */
function facts(scene: DotgridScene): string[] {
  return [...(scene.shapes ?? []).map((_, i) => `shapes[${i}]`), ...(scene.facts ? ["facts"] : [])];
}

function solve(
  scene: DotgridScene | undefined,
  question: DotgridQuestion,
  _givens: unknown,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const shapes = scene.shapes ?? [];
  if (question.ask === "right-cut") {
    const figure = quartersOf(shapes[0]!);
    const choices = (offered?.choices ?? []) as DotgridScene[];
    const keys = choices.map((o) => {
      const cut = cutOf(figure, o);
      return "parts" in cut && rightCut(cut.parts, question.k, question.flip === true)
        ? "right"
        : "wrong";
    });
    return pick(keys, "right", (k) => k, ["shapes[0]"], "a cut into equal parts");
  }
  const reads = shapes.map((_, i) => `shapes[${i}]`);
  if (question.ask === "longest-perimeter" || question.ask === "largest-area") {
    const sizes = shapes.map(
      question.ask === "largest-area" ? (s) => areaOf(scene, s) : perimeterOf,
    );
    const best = sizes.indexOf(Math.max(...sizes));
    return solved({ text: shapes[best]!.label! }, reads);
  }
  /** A shape named by its label is found among the labels of all of them. */
  const found = (...refs: (number | string)[]) => [
    ...refs.map((r) => `shapes[${indexOf(shapes, r)}]`),
    ...(refs.some((r) => typeof r === "string") ? shapes.map((_, j) => `shapes[${j}].label`) : []),
  ];
  const named = (ref: number | string) => shapes[indexOf(shapes, ref)]!;
  if (question.ask === "larger-by") {
    const { a, b } = question;
    return solved({ number: areaOf(scene, named(a)) - areaOf(scene, named(b)) }, found(a, b));
  }
  const ref = question.shape ?? 0;
  if (question.ask === "perimeter") return solved({ number: perimeterOf(named(ref)) }, found(ref));
  if (question.outside === true)
    return solved({ number: outsideOf(scene) }, ["columns", "rows", ...reads]);
  return solved({ number: areaOf(scene, named(ref)) }, found(ref));
}

/** dotgridSolver measures shapes on squared paper and their cuts: the questions of DotgridQuestion. */
export const dotgridSolver: Solver<DotgridScene, DotgridQuestion, Record<string, never>> = {
  name: "dotgrid",
  kinds: ["dotgrid"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
