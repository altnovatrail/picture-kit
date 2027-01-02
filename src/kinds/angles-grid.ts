import type { Obj, Problems } from "../read.ts";
import { counted, listRu, noun } from "../ru.ts";
import { byCodeUnit } from "../svg.ts";
import { listOf } from "../words.ts";
import { type AnglesScene, type At, type Figure, lettered } from "./angles-parts.ts";

// A figure of angles on squared paper: every point stands on a crossing of the paper, so every
// angle and every length follows from whole steps and no mark has to tell it.

type Step = readonly [number, number];

/** stepOf is the way from a to b in squares: across to the right, and down. */
export function stepOf(fig: Figure, a: string, b: string): Step {
  const [p, q] = [fig.at.get(a)!, fig.at.get(b)!];
  return [q.x - p.x, q.y - p.y];
}

/** squareOf is the square of the distance between two points, a whole number. */
export function squareOf(fig: Figure, a: string, b: string): number {
  const [x, y] = stepOf(fig, a, b);
  return x * x + y * y;
}

/**
 * turnOf is the sum of angles on squared paper in degrees, worked in whole numbers: each angle a
 * turn of whole steps, the turns multiplied one after another; eighths tells whether they end
 * exactly on a multiple of 45°.
 */
export function turnOf(fig: Figure, angles: readonly At[]): { degrees: number; eighths: boolean } {
  let [re, im] = [1n, 0n];
  let sum = 0;
  for (const [a, o, b] of angles) {
    const [ux, uy] = stepOf(fig, o, a);
    const [vx, vy] = stepOf(fig, o, b);
    const dot = ux * vx + uy * vy;
    const cross = Math.abs(ux * vy - uy * vx);
    sum += (Math.atan2(cross, dot) * 180) / Math.PI;
    [re, im] = [re * BigInt(dot) - im * BigInt(cross), re * BigInt(cross) + im * BigInt(dot)];
  }
  const eighths = re === 0n || im === 0n || re === im || re === -im;
  return { degrees: eighths ? Math.round(sum / 45) * 45 : sum, eighths };
}

/** checkShown refuses beside squared paper the members that tell what its squares show. */
export function checkShown(scene: Obj, problems: Problems): void {
  for (const m of ["parallel", "lengths"] as const)
    if (scene[m] !== undefined)
      problems.push(`${m}: squared paper shows it by its squares; leave it out`);
}

/** checkGrid refuses a mark that the points on squared paper do not bear out, or that they make needless. */
export function checkGrid(s: AnglesScene, fig: Figure, problems: Problems): void {
  (s.angles ?? []).forEach((m, i) => {
    if (m.label !== undefined && m.label !== "?")
      problems.push(
        `angles[${i}].label: on squared paper the points make the angle; a label there is "?" alone`,
      );
    if (m.arcs !== undefined && m.arcs !== 1)
      problems.push(
        `angles[${i}].arcs: on squared paper an angle takes one arc; the points make angles equal`,
      );
    if (m.right && !rightAt(fig, m.at))
      problems.push(`angles[${i}].right: its points do not make a right angle`);
  });
  (s.equal ?? []).forEach((group, g) => {
    group.forEach((ref, k) => {
      if (squareOf(fig, ...ref) !== squareOf(fig, ...group[0]!))
        problems.push(
          `equal[${g}][${k}]: ${ref.join("")} and ${group[0]!.join("")} are not equally long on the paper`,
        );
    });
  });
}

function rightAt(fig: Figure, [a, o, b]: At): boolean {
  const [ux, uy] = stepOf(fig, o, a);
  const [vx, vy] = stepOf(fig, o, b);
  return ux * vx + uy * vy === 0;
}

// --- the words --------------------------------------------------------------------------------

/** Where the points stand, for the words: a corner with the ends of its marked angles, any other point, and the lines that end at a point with no letter. */
function placesOf(s: AnglesScene, fig: Figure) {
  const marks = s.angles ?? [];
  const byName = (a: string, b: string) => byCodeUnit(a, b);
  const ends = new Map<string, Set<string>>();
  for (const { at } of marks) {
    const [a, o, b] = at;
    ends.set(o, new Set([...(ends.get(o) ?? []), a, b]));
  }
  const corners = [...ends].sort(([a], [b]) => byName(a, b));
  const told = new Set(marks.flatMap((m) => m.at));
  const others = [...fig.at.keys()].filter((p) => lettered.test(p) && !told.has(p)).sort(byName);
  const lines = fig.lines.flatMap(({ points }) => {
    const [a, b] = [points[0]!, points[points.length - 1]!];
    if (lettered.test(a) && lettered.test(b)) return [];
    return [lettered.test(b) ? [b, a] : [a, b]];
  }) as [string, string][];
  return {
    corners: corners.map(([o, to]) => ({ o, to: [...to].sort(byName) })),
    others,
    lines,
  };
}

const squares = (k: number) => `${k} square${k === 1 ? "" : "s"}`;

/** steps says a way in squares, the steps of 0 left out. */
function steps([x, y]: Step, say: (k: number) => string, ways: readonly string[]): string[] {
  const [right, left, down, up] = ways;
  return [
    ...(x === 0 ? [] : [`${say(Math.abs(x))} ${x > 0 ? right : left}`]),
    ...(y === 0 ? [] : [`${say(Math.abs(y))} ${y > 0 ? down : up}`]),
  ];
}

const waysEn = ["to the right", "to the left", "down", "up"] as const;
const waysRu = ["вправо", "влево", "вниз", "вверх"] as const;

/** sayGrid says the paper, and that its figure stands on its crossings. */
export function sayGrid(fig: Figure, shown: readonly string[]): string {
  const { across, down } = fig.paper!;
  const has = [
    ...(shown.length === 0
      ? []
      : [`the lettered point${shown.length === 1 ? "" : "s"} ${listOf(shown)}`]),
    ...(fig.lines.length === 0 ? [] : ["a figure of straight lines"]),
  ];
  return `Squared paper, ${squares(across)} across and ${down} down, with ${listOf(has)}; every point stands where two lines of the paper cross.`;
}

/** sayPlaces says where each point stands: the ends of a marked angle by their steps from its corner, any other by its squares from the left and from the top edge. */
export function sayPlaces(s: AnglesScene, fig: Figure): string[] {
  const place = (p: string) => {
    const { x, y } = fig.at.get(p)!;
    return `${x === 0 ? "on the left edge of the paper" : `${squares(x)} from the left edge of the paper`} and ${y === 0 ? "on the top edge" : `${squares(y)} from the top edge`}`;
  };
  const { corners, others, lines } = placesOf(s, fig);
  const bare = (p: string) => (lettered.test(p) ? p : `a point with no letter, ${place(p)}`);
  return [
    ...corners.map(
      ({ o, to }) =>
        `${o} stands ${place(o)}; from ${o}, ${listOf(to.map((p) => `${p} is ${steps(stepOf(fig, o, p), squares, waysEn).join(" and ")}`))}.`,
    ),
    ...others.map((p) => `${p} stands ${place(p)}.`),
    ...lines.map(
      ([a, b]) => `A line runs from ${bare(a)}${lettered.test(a) ? "" : ","} to ${bare(b)}.`,
    ),
  ];
}

const squareRu = noun("f", "клетка", "клетки", "клеток", "клетки");
const squaresRu = (k: number) => counted(k, squareRu);
/** inSquaresRu is how far in the prepositional: "в 1 клетке", "в 21 клетке", "в 4 клетках". */
const inSquaresRu = (k: number) =>
  `в ${k} ${k % 10 === 1 && k % 100 !== 11 ? "клетке" : "клетках"}`;

export function sayGridRu(fig: Figure, shown: readonly string[]): string {
  const { across, down } = fig.paper!;
  const has = [
    ...(shown.length === 0
      ? []
      : [
          `${shown.length === 1 ? "точка" : "точки"} с ${shown.length === 1 ? "буквой" : "буквами"} ${listRu(shown)}`,
        ]),
    ...(fig.lines.length === 0 ? [] : ["фигура из прямых линий"]),
  ];
  return `Клетчатая бумага, ${squaresRu(across)} в ширину и ${down} в высоту, на ней ${listRu(has)}; каждая точка стоит на пересечении линий бумаги.`;
}

export function sayPlacesRu(s: AnglesScene, fig: Figure): string[] {
  const place = (p: string) => {
    const { x, y } = fig.at.get(p)!;
    return `${x === 0 ? "на левом краю бумаги" : `${inSquaresRu(x)} от левого края бумаги`} и ${y === 0 ? "на верхнем краю" : `${inSquaresRu(y)} от верхнего края`}`;
  };
  const { corners, others, lines } = placesOf(s, fig);
  const bare = (p: string) => (lettered.test(p) ? p : `точки без буквы ${place(p)}`);
  return [
    ...corners.map(
      ({ o, to }) =>
        `Точка ${o} — ${place(o)}; от неё ${to.map((p) => `до ${p} — ${steps(stepOf(fig, o, p), squaresRu, waysRu).join(" и ")}`).join(", ")}.`,
    ),
    ...others.map((p) => `Точка ${p} — ${place(p)}.`),
    ...lines.map(([a, b]) => `Линия идёт от ${bare(a)} до ${bare(b)}.`),
  ];
}
