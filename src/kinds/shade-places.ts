import { isObj, type Obj } from "../read.ts";
import { listRu } from "../ru.ts";
import { listOf } from "../words.ts";
import { type Rat, toNumber } from "./exact.ts";
import {
  apexOf,
  type CurveDef,
  type F,
  type Figure,
  fAdd,
  fMul,
  fNumber,
  fSame,
  fSign,
  fSub,
  length2,
  numOf,
  onSegment,
  type PointDef,
  type Pt,
  ptSame,
  type ShadeScene,
  type Step,
} from "./shade-parts.ts";

// Where the points of a shaded figure stand, in words. The picture shows no number for a place: a
// coordinate, a radius or a fraction that builds the figure is the author's, and would tell who has
// the words read out a length that the others have to find. So the words say what the drawing shows:
// which points stand level or straight above one another, in what order, and on which line. What the
// words leave out is no fact that the solver may say it read: untold lists it once, for both.

/** usesCentre is whether the scene names the figure's centre O anywhere but in its letters. */
export function usesCentre(s: ShadeScene, fig: Figure): boolean {
  return (
    fig.shape !== "polygon" &&
    fig.points.has("O") &&
    JSON.stringify({ ...s, letters: undefined }).includes('"O"')
  );
}

/** shownLetters lists the names the picture writes beside their points. */
export function shownLetters(s: ShadeScene, fig: Figure): string[] {
  if (Array.isArray(s.letters)) return s.letters;
  if (s.letters !== true) return [];
  const named = [...fig.corners, ...(s.points ?? []).map((p) => p.name)];
  if (usesCentre(s, fig)) named.push("O");
  return named;
}

/** asksLength is whether the picture asks for a length with "?". */
export const asksLength = (s: ShadeScene): boolean =>
  (s.lengths ?? []).some((l) => l.label === "?");

/** drawnOf lists the points that what is drawn names: regions, curves and lengths. */
function drawnOf(s: ShadeScene): Set<string> {
  const ofSteps = (steps: readonly Step[]) =>
    steps.flatMap((st) => (typeof st === "string" ? [st] : [st.arc, st.to]));
  const ofCurve = (c: CurveDef) =>
    [...(c.line ?? c.polygon ?? []), c.circle, c.through, c.arc, c.from, c.to].filter(
      (name) => name !== undefined,
    );
  return new Set([
    ...s.regions.flatMap((r) => [r.path, ...(r.holes ?? [])].flatMap((way) => ofSteps(way))),
    ...(s.curves ?? []).flatMap((c) => ofCurve(c)),
    ...(s.lengths ?? []).flatMap((l) => [l.from, l.to]),
  ]);
}

/**
 * saidPoints lists the points the words name, in the order of the scene: the corners, and every
 * point with a letter on the picture or that something drawn runs through or round. A point that
 * only builds another, or that only the question names, the picture does not show.
 */
export function saidPoints(s: ShadeScene, fig: Figure): string[] {
  const seen = new Set([...drawnOf(s), ...shownLetters(s, fig)]);
  const names = [...fig.corners, ...(s.points ?? []).map((p) => p.name).filter((p) => seen.has(p))];
  const centre = fig.shape !== "polygon" && fig.points.has("O") && !names.includes("O");
  return centre && (seen.has("O") || fig.shape === "circle") ? [...names, "O"] : names;
}

/**
 * asksNone is whether no length of the picture can be asked: none is marked "?", and with no letter
 * written a statement has no name for two points of it.
 */
const asksNone = (s: ShadeScene, fig: Figure): boolean =>
  !asksLength(s) && shownLetters(s, fig).length === 0;

/** The largest denominator of a fraction a statement gives; one past it, as 9/20, comes of the lengths of the figure. */
const plainest = 12n;

/**
 * toldPart is whether the words may say as a number the fraction of the way from a to b at which a
 * point stands: the middle, which the words name however the scene writes it; where no length can be
 * asked, any; where the picture asks none, a plain one; and one that is no help to find the length
 * asked. Of any other they say only which end is nearer.
 */
export const toldPart = (
  s: ShadeScene,
  fig: Figure,
  t: Rat,
  ends: readonly [string, string],
  name?: string,
): boolean =>
  t.n * 2n === t.d ||
  asksNone(s, fig) ||
  (asksLength(s) ? noHelp(s, fig, ends, name) : t.d <= plainest);

/**
 * noHelp is whether a fraction of a way from a to b is of no use to find a length: the way is the
 * very length asked, every number beside a line is of a line square to it, and nothing drawn leaves
 * the point but along the way or square to it. So nothing tells how long a part of the way is.
 */
function noHelp(
  s: ShadeScene,
  fig: Figure,
  [a, b]: readonly [string, string],
  name: string | undefined,
): boolean {
  const way = (from: string, to: string): Pt => {
    const [p, q] = [fig.points.get(from)!, fig.points.get(to)!];
    return { x: fSub(q.x, p.x), y: fSub(q.y, p.y) };
  };
  const along = way(a, b);
  const dot = (p: F, q: F, r: F, v: F) => fSign(fig.d, fAdd(fMul(fig.d, p, q), fMul(fig.d, r, v)));
  const square = (v: Pt) => dot(along.x, v.x, along.y, v.y) === 0;
  const level = (v: Pt) => fSame(fMul(fig.d, along.x, v.y), fMul(fig.d, along.y, v.x));
  const lengths = s.lengths ?? [];
  const asked = lengths.filter((l) => l.label === "?");
  const numbered = lengths.filter((l) => l.label !== undefined && l.label !== "?");
  const { curves = [] } = s;
  const bounds = drawnOf({ ...s, lengths: [], curves: curves.filter((c) => !c.line) });
  return (
    asked.every((l) => [a, b].includes(l.from) && [a, b].includes(l.to)) &&
    numbered.every((l) => square(way(l.from, l.to))) &&
    (name === undefined || !bounds.has(name)) &&
    curves.every((c) => {
      if (!c.line || name === undefined || !c.line.includes(name)) return true;
      const v = way(...c.line);
      return square(v) || level(v);
    })
  );
}

/** How the words say a place: by its own definition, or by its order among the others. */
export type Saying = "own" | "order";

/** sayingOf is how the words say where a point they name stands. */
export function sayingOf(
  s: ShadeScene,
  fig: Figure,
  p: PointDef,
  said: ReadonlySet<string>,
): Saying {
  const known = (names: readonly string[]) => names.every((name) => said.has(name));
  if (p.on) return known(p.on) ? "own" : "order";
  if (p.meet) return known(p.meet.flat()) ? "own" : "order";
  if (p.around !== undefined && !asksLength(s))
    return known([p.around, ...(p.through === undefined ? [] : [p.through])]) ? "own" : "order";
  // The size of a sheet and of a shape told by its corners is not said, so nothing measures a place there.
  const framed = !fig.sheet && fig.shape !== "polygon";
  return p.xy && framed && asksNone(s, fig) ? "own" : "order";
}

/** throughOf is the first point the words name, before the one given, that a circle round o passes through, its radius squared r2. */
export function throughOf(
  s: ShadeScene,
  fig: Figure,
  o: Pt,
  r2: F,
  before?: string,
): string | undefined {
  const said = saidPoints(s, fig);
  return said
    .slice(0, before === undefined ? said.length : said.indexOf(before))
    .find((name) => fSame(length2(fig.d, o, fig.points.get(name)!), r2));
}

/**
 * untold lists the members of a scene that the words leave out, for no number of the picture shows
 * them: the coordinates of a corner, and of a point where a length may be asked, the radius round which a point stands, a sheet's
 * size, a fraction toldPart does not say, and with a length asked the radius of a circle too; and a
 * side of the frame that is the length asked. A path alone, as points[2], is a point the words do
 * not name.
 */
export function untold(s: ShadeScene, fig: Figure): string[] {
  const out: string[] = [];
  const said = new Set(saidPoints(s, fig));
  const frame = s.frame as Obj;
  if (fig.sheet || fig.shape === "polygon") out.push("frame");
  else {
    if (frame.apex !== undefined && !apexTold(s, fig)) out.push("frame.apex");
    out.push(...sidesAsked(s, fig));
  }
  (s.points ?? []).forEach((p, k) => {
    const at = `points[${k}]`;
    if (!said.has(p.name)) out.push(at);
    else if (sayingOf(s, fig, p, said) === "order")
      out.push(
        ...Object.keys(p)
          .filter((key) => key !== "name")
          .map((key) => `${at}.${key}`),
      );
    else {
      if (p.radius !== undefined) out.push(`${at}.radius`);
      if (p.at !== undefined && !toldPart(s, fig, numOf(p.at, "", []), p.on!, p.name))
        out.push(`${at}.at`);
    }
  });
  if (asksLength(s))
    (s.curves ?? []).forEach((c, k) => {
      if (c.radius !== undefined) out.push(`curves[${k}].radius`);
    });
  return out;
}

/** apexTold is whether the words say where the top of a triangle stands as a number or a right angle. */
export function apexTold(s: ShadeScene, fig: Figure): boolean {
  const apex = apexOf((s.frame as { apex?: unknown }).apex ?? "1/2", []);
  return apex.n === 0n || apex.n === apex.d || toldPart(s, fig, apex, ["C", "B"]);
}

/** sidesAsked lists the numbers of the frame that are the length marked "?" itself, a whole side of it. */
function sidesAsked(s: ShadeScene, fig: Figure): string[] {
  const k = (s.lengths ?? []).findIndex((l) => l.label === "?");
  if (k < 0) return [];
  const { from, to } = fig.lengths[k]!;
  const side = fig.frame.find(
    (p) =>
      !p.arc &&
      ((ptSame(p.from, from) && ptSame(p.to, to)) || (ptSame(p.from, to) && ptSame(p.to, from))),
  );
  if (!side) return [];
  const level = fSame(side.from.y, side.to.y);
  const upright = fSame(side.from.x, side.to.x);
  if (fig.shape === "rectangle" || fig.shape === "triangle") {
    if (level) return [`frame.${fig.shape}[0]`];
    return upright ? [`frame.${fig.shape}[1]`] : [];
  }
  return [`frame.${fig.shape}`];
}

/** toldFacts lists the paths of a member of a scene that the words tell: the whole, or its members but for those left out. */
export function toldFacts(value: unknown, path: string, left: readonly string[]): string[] {
  if (left.includes(path)) return [];
  if (!left.some((l) => l.startsWith(`${path}.`) || l.startsWith(`${path}[`))) return [path];
  if (Array.isArray(value))
    return value.flatMap((v: unknown, k) => toldFacts(v, `${path}[${k}]`, left));
  return isObj(value)
    ? Object.entries(value).flatMap(([key, v]) => toldFacts(v, `${path}.${key}`, left))
    : [path];
}

/** nearerTo is which end of the way from a to b a fraction of it stands nearer to, or neither. */
export function nearerTo(t: Rat, a: string, b: string): string | undefined {
  const v = toNumber(t);
  if (Math.abs(v - 0.5) < 0.05) return undefined;
  return v < 0.5 ? a : b;
}

// --- the order of the points --------------------------------------------------------------------

/** ordered groups points by a coordinate, the least first, those at the same one together. */
function ordered(fig: Figure, names: readonly string[], by: "x" | "y"): string[][] {
  const other = by === "x" ? "y" : "x";
  const at = (name: string) => fig.points.get(name)!;
  const sorted = [...names].sort(
    (p, q) =>
      fSign(fig.d, fSub(at(p)[by], at(q)[by])) || fNumber(fig.d, fSub(at(p)[other], at(q)[other])),
  );
  const out: string[][] = [];
  for (const name of sorted) {
    const last = out.at(-1);
    if (last && fSame(at(last[0]!)[by], at(name)[by])) last.push(name);
    else out.push([name]);
  }
  return out;
}

/** lineUnder is the longest straight line drawn on which a point stands between two points the words name. */
function lineUnder(s: ShadeScene, fig: Figure, name: string, said: ReadonlySet<string>) {
  const p = fig.points.get(name)!;
  const sides = (names: readonly string[]) =>
    names.map((a, i): [string, string] => [a, names[(i + 1) % names.length]!]);
  const straight = (steps: readonly Step[]) =>
    steps.flatMap((st, i): [string, string][] => {
      const next = steps[(i + 1) % steps.length]!;
      const from = typeof st === "string" ? st : st.to;
      if (typeof next === "string") return [[from, next]];
      return i + 1 === steps.length ? [[from, steps[0] as string]] : [];
    });
  const lines = [
    ...(s.lengths ?? []).map((l): [string, string] => [l.from, l.to]),
    ...sides(fig.corners),
    ...(s.curves ?? []).flatMap((c) => (c.line ? [c.line] : sides(c.polygon ?? []))),
    ...s.regions.flatMap((r) => [r.path, ...(r.holes ?? [])].flatMap((way) => straight(way))),
  ];
  let best: { ends: [string, string]; long: number } | undefined;
  for (const [a, b] of lines) {
    if (a === b || a === name || b === name || !said.has(a) || !said.has(b)) continue;
    const [from, to] = [fig.points.get(a)!, fig.points.get(b)!];
    if (ptSame(from, p) || ptSame(to, p) || !onSegment(fig.d, from, to, p)) continue;
    const long = fNumber(fig.d, length2(fig.d, from, to));
    if (!best || long > best.long + 1e-9) best = { ends: [a, b], long };
  }
  return best?.ends;
}

/** What the words say of the places of a figure: the order both ways, and the lines points stand on. */
export type Places = {
  across: string[][];
  down: string[][];
  on: { name: string; ends: [string, string] }[];
};

/** placesOf is where the points stand that have no definition the words can give, undefined when there is none. */
export function placesOf(s: ShadeScene, fig: Figure): Places | undefined {
  const names = saidPoints(s, fig);
  const said = new Set(names);
  const placed = (s.points ?? []).filter(
    (p) => said.has(p.name) && sayingOf(s, fig, p, said) === "order",
  );
  if ((placed.length === 0 && fig.shape !== "polygon") || names.length < 2) return undefined;
  return {
    across: ordered(fig, names, "x"),
    down: ordered(fig, names, "y"),
    on: placed.flatMap((p) => {
      const ends = lineUnder(s, fig, p.name, said);
      return ends ? [{ name: p.name, ends }] : [];
    }),
  };
}

const above = (names: readonly string[]) =>
  names.length === 1
    ? names[0]!
    : names.length === 2
      ? `${listOf(names)}, one straight above the other`
      : `${listOf(names)}, straight above one another`;
const level = (names: readonly string[]) =>
  names.length === 1 ? names[0]! : `${listOf(names)}, level with one another`;

/** sayPlaces says the places in English. */
export function sayPlaces(places: Places): string[] {
  return [
    `From left to right the points stand in this order: ${places.across.map((g) => above(g)).join("; ")}.`,
    `From top to bottom: ${places.down.map((g) => level(g)).join("; ")}.`,
    ...places.on.map(({ name, ends }) => `${name} lies on ${ends.join("")}.`),
  ];
}

const aboveRu = (names: readonly string[]) =>
  names.length === 1
    ? names[0]!
    : names.length === 2
      ? `${listRu(names)}, одна точно над другой`
      : `${listRu(names)}, точно друг над другом`;
const levelRu = (names: readonly string[]) =>
  names.length === 1 ? names[0]! : `${listRu(names)}, на одной высоте`;

/** sayPlacesRu says the places in Russian. */
export function sayPlacesRu(places: Places): string[] {
  return [
    `Слева направо точки стоят в таком порядке: ${places.across.map((g) => aboveRu(g)).join("; ")}.`,
    `Сверху вниз: ${places.down.map((g) => levelRu(g)).join("; ")}.`,
    ...places.on.map(({ name, ends }) => `${name} лежит на отрезке от ${ends[0]} до ${ends[1]}.`),
  ];
}

/** bare lists the points the words name that have no letter on a picture which writes some. */
export function bare(s: ShadeScene, fig: Figure): string[] {
  const letters = shownLetters(s, fig);
  if (letters.length === 0) return [];
  const centred = fig.shape !== "circle" || usesCentre(s, fig);
  return saidPoints(s, fig).filter((p) => !letters.includes(p) && (p !== "O" || centred));
}
