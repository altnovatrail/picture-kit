import { type Quarter, type Shape, sameShape } from "../kinds/cut-parts.ts";
import type { DotgridScene, DotShape } from "../kinds/dotgrid.ts";
import { inside } from "../kinds/plane-parts.ts";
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
 * - `right-cut`: the letter of the one picture option whose shapes cut the
 *   scene's one shape, the figure, into `k` equal parts, or, with k left out,
 *   into equal parts of any number from 2. Each option is a scene of the same
 *   paper whose shaded shapes cover the figure exactly, cut along the lines
 *   of the paper and along the lines from corner to corner of its squares.
 *   Parts are equal when each is another turned, or turned over too with
 *   `flip`; their colours are never compared.
 *
 * Shapes that touch or cross are refused for the perimeters, for their
 * lines would make sides of their own. The solver takes no givens.
 */
export type DotgridQuestion =
  | { ask: "perimeter"; shape?: number | string }
  | { ask: "longest-perimeter" }
  | { ask: "right-cut"; k?: number; flip?: boolean };

const members = {
  perimeter: ["shape"],
  "longest-perimeter": [],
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

/** pointsOf lists the points of the paper a shape's sides pass through, corners among them. */
function pointsOf(s: DotShape): string[] {
  return s.corners.flatMap((c, k) => {
    const d = s.corners[(k + 1) % s.corners.length]!;
    const n = Math.max(Math.abs(d[0] - c[0]), Math.abs(d[1] - c[1]));
    return Array.from(
      { length: n },
      (_, t) => `${c[0] + ((d[0] - c[0]) / n) * t},${c[1] + ((d[1] - c[1]) / n) * t}`,
    );
  });
}

const polygon = (s: DotShape) => s.corners.map(([x, y]) => ({ x, y }));

/** touch tells whether two shapes share a point of their sides or lie one inside the other. */
function touch(a: DotShape, b: DotShape): boolean {
  const pa = new Set(pointsOf(a));
  if (pointsOf(b).some((p) => pa.has(p))) return true;
  const mid = (s: DotShape) => ({ x: s.corners[0]![0] + 1e-3, y: s.corners[0]![1] + 2e-3 });
  return inside(mid(a), polygon(b)) || inside(mid(b), polygon(a));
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
  shapes.forEach((s, i) => {
    const k = slants(s, false);
    if (k >= 0)
      problems.push(`shapes[${i}].corners[${k}]: its side slants; ${ask} counts along the lines`);
    for (let j = 0; j < i; j++)
      if (touch(s, shapes[j]!))
        problems.push(
          `shapes[${i}]: touches shapes[${j}]; their lines would make sides of their own`,
        );
  });
  if (ask === "perimeter") {
    if (q.shape !== undefined)
      refOf(
        q.shape,
        shapes.map((s) => s.label),
        "shapes",
        "question.shape",
        problems,
      );
    else if (shapes.length !== 1)
      problems.push(
        `question.shape: the scene has ${shapes.length} shapes; name the one asked by its index or label`,
      );
    return problems;
  }
  if (shapes.length < 2) problems.push("shapes: longest-perimeter compares two shapes or more");
  const bare = shapes.findIndex((s) => s.label === undefined);
  if (bare >= 0)
    problems.push(
      `shapes[${bare}].label: longest-perimeter names a shape by its label; give it one`,
    );
  else if (new Set(shapes.map((s) => s.label)).size < shapes.length)
    problems.push("shapes: longest-perimeter names a shape by its label, and two shapes share one");
  if (problems.length > 0) return problems;
  const lengths = shapes.map(perimeterOf);
  const best = Math.max(...lengths);
  if (lengths.filter((l) => l === best).length > 1)
    problems.push(`shapes: two shapes go ${best} round, the longest alike`);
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
  if (question.ask === "longest-perimeter") {
    const lengths = shapes.map(perimeterOf);
    const best = lengths.indexOf(Math.max(...lengths));
    return solved({ text: shapes[best]!.label! }, reads);
  }
  const i =
    question.shape === undefined
      ? 0
      : typeof question.shape === "number"
        ? question.shape
        : shapes.findIndex((s) => s.label === question.shape);
  const asked = [
    `shapes[${i}]`,
    ...(typeof question.shape === "string" ? shapes.map((_, j) => `shapes[${j}].label`) : []),
  ];
  return solved({ number: perimeterOf(shapes[i]!) }, asked);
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
