import { decimal, type Rat, rat, sayRat, toNumber } from "../kinds/exact.ts";
import {
  type Amount,
  amountNumber,
  type Figure,
  figureOf,
  isZeroAmount,
  length2,
  numberWith,
  numOf,
  type Pt,
  plain,
  pointName,
  ratioOf,
  type ShadeScene,
  type Step,
  sayAmount,
  settled,
  sweepOf,
} from "../kinds/shade-parts.ts";
import { toldFacts, untold } from "../kinds/shade-places.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { colorNames, colors, isColor } from "../style.ts";
import { noScene, type Proof, type Solver, solved, unsolved, type Value } from "./proof.ts";
import { askOf, refOf, sceneless } from "./question.ts";
import { scaled } from "./shade-scaled.ts";
import {
  amountAt,
  asDrawn,
  type Measure,
  meets,
  numberAt,
  type Scale,
  scaleBy,
  termsOf,
} from "./shade-size.ts";
import { lineKey, pathLength, pointsOf, rolls, ropeArea, sweptArea } from "./shade-ways.ts";

/** A region of a figure, by its index in regions or by the capital letter that labels it. */
export type RegionRef = number | string;

/**
 * What a question of `larger-by` sets against something: a region, by its index or its letter, a list
 * of regions, or every region of a colour, white too, by the colour's name.
 */
export type PartRef = RegionRef | RegionRef[];

/**
 * The questions about shaded figures. Each answers from the figure's exact
 * areas and lengths, π and roots kept: a number when the answer has neither,
 * or when givens.pi takes π as 3, 3.14 or "22/7"; else a text written as the
 * kind writes it, "16 - 4π", "9√3/4". The shaded regions are those of any
 * colour but white. A point is named as the scene names it.
 *
 * - `area`: the area of the region of — its index or its letter —, or of
 *   the region marked "?", or of the only region.
 * - `shaded`: the area of the regions of color, or of every shaded region.
 * - `fraction`: what part of the frame the region of, the regions of color,
 *   or every shaded region cover, a text: "3/8", "π/4", "1 - π/4". Refused on
 *   a sheet, which no one sees.
 * - `perimeter`: how long the boundary of a region is, chosen as for area,
 *   its holes' boundaries included.
 * - `length`: the length marked "?", or how far apart the two points of
 *   stand, which need no line between them in the picture. Refused, as is
 *   path-length, where a label of the picture tells it.
 * - `compare`: which of the two colours of covers more, its word, or "the
 *   same".
 * - `larger-by`: by how much a covers more than b. Refused where a is not the
 *   larger, or a region stands in both.
 * - `path-length`: how long the way path is, written as a region's path, of 2
 *   to 12 points: ["P", {"arc": "M", "to": "Q", "way": "clockwise"}, "R"]. It
 *   need not close, may cross itself, and need not be drawn. Refused where an
 *   arc turns by no whole steps of 30° or 45°.
 * - `rolls`: a wheel, the circle drawn round the point wheel, rolls once round
 *   something without slipping: how many full turns it makes about its own
 *   centre, want "turns", a number when it is whole and else a text, "8/3"; or
 *   how long the way of its centre is, want "way". round names, in a list, the
 *   centre of one circle; the centres of two to four circles, all rolled along
 *   from outside; or three to six corners of a shape, none of them the centre
 *   of a circle. The wheel rolls inside where its centre lies inside the one
 *   circle or the shape, else outside. Refused where the wheel does not touch
 *   what it rolls on, where a radius is no fraction, outside a shape with a
 *   corner that bends in, inside any shape but one with four right angles, and
 *   where circles of round cross or an arc of the way turns by no whole steps.
 *   Turns along straight sides need givens.pi. With no scene and givens.sides,
 *   want is "turns" and its only member.
 * - `rope-area`: what a rope of the length givens.rope reaches, tied at the
 *   point at of the edge of a shape, outside it. round names the shape's three
 *   to six corners in order, none bent in. Refused where the rope is longer
 *   than half the way round, where the shape turns at a corner the rope bends
 *   round by no whole steps of 30° or 45°, and where a side it lies on is no
 *   fraction long.
 * - `swept`: what a shape passes over as it turns about the point about, its
 *   first and last place included. shape names its two to six corners in order,
 *   two for a stick; turn is in degrees, whole steps of 30 or 45 up to 360. It
 *   is the shape's own area and the part of the ring between its nearest and
 *   its farthest point, for a full turn the ring alone. Before a full turn it
 *   is refused where a circle about the point meets the shape in more than one
 *   piece, as round a point inside it, and where the shape comes back onto its
 *   own first place.
 * - `scaled`: two things of one form, a first and a second, and what goes with
 *   them: how much goes with givens.copies things like the second when
 *   givens.amount goes with the first and grows as want does, "length", "area"
 *   or "volume". A whole number up to 10 000, else refused. It reads no scene,
 *   and a scene is refused.
 *
 * area, shaded, perimeter, length, larger-by, path-length, rolls for the way,
 * rope-area and swept need the picture to show a number — a length or an area
 * — that fixes its size, or givens.known to tell one. larger-by, length with
 * of, path-length, rolls for the way, rope-area and swept, and every question
 * with givens.known but fraction, compare and turns, answer with a number of
 * at most 4 decimals: another answer, as one with a root, or with π and no
 * givens.pi, is refused. An area whose arcs turn by no whole steps of 30° or
 * 45° is none to write; added up with others, where the turns of such arcs of
 * each radius come to whole steps, it is: two moons on the short sides of a
 * right triangle, never one of them. Where they do not, area, shaded,
 * fraction, compare and larger-by are refused, and perimeter at any such arc.
 */
export type ShadeQuestion =
  | { ask: "area" | "perimeter"; of?: RegionRef }
  | { ask: "shaded"; color?: string }
  | { ask: "fraction"; of?: RegionRef; color?: string }
  | { ask: "length"; of?: [string, string] }
  | { ask: "compare"; of: [string, string] }
  | { ask: "larger-by"; a: PartRef; b: PartRef }
  | { ask: "path-length"; path: Step[] }
  | { ask: "rolls"; wheel: string; round: string[]; want: "turns" | "way" }
  | { ask: "rolls"; want: "turns" }
  | { ask: "rope-area"; round: string[]; at: string }
  | { ask: "swept"; shape: string[]; about: string; turn: number }
  | { ask: "scaled"; want: "length" | "area" | "volume" };

/**
 * A fact the statement tells of the figure in words: a question of area,
 * shaded, perimeter, length, path-length or rolls with its members, and is,
 * what it comes to: a number above 0 up to 10 000, at most 2 decimals, or a
 * fraction "p/q".
 */
export type ShadeFact = (
  | { ask: "area" | "perimeter"; of?: RegionRef }
  | { ask: "shaded"; color?: string }
  | { ask: "length"; of?: [string, string] }
  | { ask: "path-length"; path: Step[] }
  | { ask: "rolls"; wheel: string; round: string[]; want: "turns" | "way" }
) & { is: number | string };

/**
 * What the statement adds.
 *
 * - `pi`: what π is taken as, 3, 3.14 or "22/7", for an answer that is a
 *   number: for every question that needs the figure's size, for rolls, and
 *   for fraction and compare beside known.
 * - `known`: 1 to 4 facts told in words, for every question of a scene. Where
 *   no label of the picture tells its size, the first fact of an area or a
 *   length does: the figure is as many times larger than drawn as makes it
 *   hold, an area by is over the area drawn, a length by the root of that. A
 *   number of turns tells no size. Every other fact, and every one beside a
 *   label, must hold, else the givens are refused, as are a fact told twice and
 *   one that tells what the question asks. An amount with π is read with pi;
 *   without it, such amounts tell only one another.
 * - `rope`: the rope of rope-area, a number or a fraction as is.
 * - `sides`: for rolls with no scene, 3 to 6 whole numbers: how often the
 *   wheel's edge goes into each side of a shape with no corner bent in, which
 *   it rolls round outside. It turns their sum and once more.
 * - `sizes`, `of`, `amount`, `copies`: for scaled. sizes are two different
 *   whole numbers from 1 to 1000, the first thing's and the second's; of says
 *   what they are, "length" when left out, "area" or "volume"; amount, whole,
 *   1 to 10 000, is what goes with the first thing, 1 when left out; copies is
 *   how many things like the second there are, whole, 1 to 1000, 1 when left
 *   out, or "as-much", as many as what fills the first one fills. Refused
 *   where how many times longer the second is comes to no fraction, and where
 *   as-much comes to no whole number.
 */
export type ShadeGivens = {
  pi?: number | string;
  known?: ShadeFact[];
  rope?: number | string;
  sides?: number[];
  sizes?: [number, number];
  of?: "length" | "area" | "volume";
  amount?: number;
  copies?: number | "as-much";
};

const members = {
  area: ["of"],
  perimeter: ["of"],
  shaded: ["color"],
  fraction: ["of", "color"],
  length: ["of"],
  compare: ["of"],
  "larger-by": ["a", "b"],
  "path-length": ["path"],
  rolls: ["wheel", "round", "want"],
  "rope-area": ["round", "at"],
  swept: ["shape", "about", "turn"],
  scaled: ["want"],
} as const;
type Ask = keyof typeof members;

const factAsks = ["area", "shaded", "perimeter", "length", "path-length", "rolls"] as const;

const pis: Record<string, Rat> = { "3": rat(3), "3.14": rat(314, 100), "22/7": rat(22, 7) };
/** The questions whose answer no size changes. */
const sizeless: readonly Ask[] = ["fraction", "compare"];
const same = "the same";

const colorOf = (s: ShadeScene, k: number) => s.regions[k]!.color ?? "gray";
const shadedRegions = (s: ShadeScene) =>
  s.regions.flatMap((_, k) => (colorOf(s, k) === "white" ? [] : [k]));
const ofColor = (s: ShadeScene, color: string) =>
  s.regions.flatMap((_, k) => (colorOf(s, k) === color ? [k] : []));

/** regionOf finds the region a reference names, by its index or its letter. */
const regionOf = (s: ShadeScene, ref: unknown, path: string, problems: Problems) =>
  refOf(
    ref,
    s.regions.map((r) =>
      typeof r.label === "string" && pointName.test(r.label) ? r.label : undefined,
    ),
    "regions",
    path,
    problems,
  );

/** regionAsked finds the region a question means: the one it names, the one marked "?", or the only one. */
function regionAsked(
  s: ShadeScene,
  ref: unknown,
  path: string,
  problems: Problems,
): number | undefined {
  if (ref !== undefined) return regionOf(s, ref, `${path}.of`, problems);
  const asked = s.regions.findIndex((r) => r.label === "?");
  if (asked >= 0) return asked;
  if (s.regions.length === 1) return 0;
  problems.push(`${path}.of: the figure has several regions; name one, by its index or its letter`);
  return undefined;
}

const loose =
  "turn by no whole number of steps of 30° or 45°, nor do they with one another, so the area is no amount to write";

/** areaOfAll adds the areas of regions and takes off those of others, or says why they come to no amount. */
function areaOfAll(
  fig: Figure,
  ks: readonly number[],
  path: string,
  problems: Problems,
  less: readonly number[] = [],
): Amount | undefined {
  const sweep = sweepOf([
    ...ks.map((k) => [1, fig.regions[k]!.sweep] as const),
    ...less.map((k) => [-1, fig.regions[k]!.sweep] as const),
  ]);
  const area = settled(fig.d, sweep);
  if (!area)
    problems.push(
      `${path}: arcs of ${ks.length + less.length > 1 ? "the regions" : "the region"} ${loose}`,
    );
  return area;
}

/** chosen are the regions of the colour a question names, or every shaded one. */
function chosen(s: ShadeScene, color: unknown, path: string, problems: Problems): number[] {
  let ks = shadedRegions(s);
  if (color !== undefined) {
    const before = problems.length;
    oneOf(color, colorNames, `${path}.color`, problems);
    ks = ofColor(s, color as string);
    if (problems.length === before && ks.length === 0)
      problems.push(`${path}.color: no region is ${String(color)}`);
  }
  return ks;
}

const noneShaded = "regions: none is shaded; every region is white";

/** partOf reads what larger-by compares: a colour, a region or a list of regions. */
function partOf(s: ShadeScene, ref: unknown, path: string, problems: Problems): number[] {
  if (isColor(ref)) return chosen(s, ref, path, problems);
  const refs = Array.isArray(ref) ? list(ref, path, problems, 1) : [ref];
  return refs.flatMap((one, i) => {
    const k = regionOf(s, one, Array.isArray(ref) ? `${path}[${i}]` : path, problems);
    return k === undefined ? [] : [k];
  });
}

/** largerBy is by how much one part covers more than another. */
function largerBy(s: ShadeScene, fig: Figure, q: Obj, problems: Problems): Measure | undefined {
  const before = problems.length;
  const a = partOf(s, q.a, "question.a", problems);
  const b = partOf(s, q.b, "question.b", problems);
  if (problems.length > before) return undefined;
  const all = [...a, ...b];
  const twice = all.find((k, i) => all.indexOf(k) < i);
  if (twice !== undefined) {
    problems.push(`question.b: regions[${twice}] is named twice; a part holds each region once`);
    return undefined;
  }
  const area = areaOfAll(fig, a, "question.a", problems, b);
  if (!area) return undefined;
  if (amountNumber(fig.d, area) <= 0 || isZeroAmount(area)) {
    problems.push("question.a: does not cover more than b");
    return undefined;
  }
  return { of: "area", area, key: "larger-by" };
}

/** measured is what a question measures in the figure as it is drawn; it records why it cannot be asked. */
function measured(
  s: ShadeScene,
  fig: Figure,
  q: Obj,
  path: string,
  pi: Rat | undefined,
  problems: Problems,
): Measure | undefined {
  const { d } = fig;
  const before = problems.length;
  if (q.ask === "area" || q.ask === "perimeter") {
    const k = regionAsked(s, q.of, path, problems);
    if (k === undefined) return undefined;
    if (q.ask === "area") {
      const area = areaOfAll(fig, [k], `${path}.ask`, problems);
      return area && { of: "area", area, key: `area ${k}` };
    }
    const region = fig.regions[k]!;
    const edge = [region.outer, ...region.holes].flat();
    const terms = termsOf(d, edge);
    if (terms) return { of: "length", terms, key: `line ${lineKey(d, edge)}`, at: `regions[${k}]` };
    problems.push(
      `${path}.ask: an arc of regions[${k}] turns by no whole number of steps of 30° or 45°, so the way round it is no amount`,
    );
    return undefined;
  }
  if (q.ask === "shaded") {
    const ks = chosen(s, q.color, path, problems);
    if (problems.length > before) return undefined;
    if (ks.length === 0) {
      problems.push(noneShaded);
      return undefined;
    }
    const area = areaOfAll(fig, ks, `${path}.ask`, problems);
    return area && { of: "area", area, key: `area ${ks.join(" ")}` };
  }
  if (q.ask === "length") {
    const two = q.of === undefined ? undefined : pointsOf(fig, q.of, `${path}.of`, 2, 2, problems);
    const ends =
      q.of === undefined ? marked(s, fig, problems) : two && { ...two, at: `${path}.of` };
    if (!ends) return undefined;
    const [from, to] = ends.pts as [Pt, Pt];
    const square = length2(d, from, to);
    const key = `line ${lineKey(d, [{ from, to }])}`;
    return { of: "length", terms: [{ times: rat(1), square, round: false }], key, at: ends.at };
  }
  if (q.ask === "path-length") return pathLength(fig, q.path, `${path}.path`, problems);
  if (q.ask === "rolls") return rolls(fig, q, path, pi, problems);
  if (q.ask === "larger-by") return largerBy(s, fig, q, problems);
  return sweptArea(fig, q, problems);
}

/** checkShown refuses the length of a line which a label of the picture tells. */
function checkShown(s: ShadeScene, fig: Figure, asked: string, problems: Problems): void {
  fig.lengths.forEach(({ from, to }, k) => {
    const label = s.lengths![k]!.label;
    if (label !== undefined && label !== "?" && `line ${lineKey(fig.d, [{ from, to }])}` === asked)
      problems.push(`lengths[${k}].label: shows what the question asks`);
  });
}

/** marked are the ends of the length marked "?". */
function marked(
  s: ShadeScene,
  fig: Figure,
  problems: Problems,
): { pts: Pt[]; at: string } | undefined {
  const k = (s.lengths ?? []).findIndex((l) => l.label === "?");
  if (k < 0) {
    problems.push('lengths: no length is marked "?"; length answers one, or the two points of');
    return undefined;
  }
  const { from, to } = fig.lengths[k]!;
  return { pts: [from, to], at: `lengths[${k}]` };
}

/** sized is whether a label of the picture tells how large the figure is. */
const sized = (s: ShadeScene): boolean =>
  [...(s.lengths ?? []).map((l) => l.label), ...s.regions.map((r) => r.label)].some(
    (l) => typeof l === "number" || (typeof l === "string" && l !== "?" && !pointName.test(l)),
  );

/**
 * sizeOf is how many times larger than drawn the figure is: as drawn where a label tells its size,
 * else as the first fact of known that is an area or a length makes it; "open" where nothing tells
 * it. It records the facts that do not hold, and one that tells what the question asks.
 */
function sizeOf(
  s: ShadeScene,
  fig: Figure,
  known: unknown,
  asked: string | undefined,
  pi: Rat | undefined,
  problems: Problems,
): Scale | "open" {
  let scale: Scale | "open" = sized(s) ? asDrawn : "open";
  if (known === undefined) return scale;
  const before = problems.length;
  const keys: (string | undefined)[] = [];
  const facts = list(known, "givens.known", problems, 1, 4).map((fact, i) => {
    const path = `givens.known[${i}]`;
    const start = problems.length;
    if (!isObj(fact)) {
      problems.push(`${path}: must be a fact, as {"ask": "area", "of": "A", "is": 14}`);
      return undefined;
    }
    const ask = oneOf(fact.ask, factAsks, `${path}.ask`, problems);
    if (problems.length > start) return undefined;
    only(fact, ["ask", "is", ...members[ask]], path, problems, `a fact ${ask}`);
    const is = numOf(fact.is, `${path}.is`, problems);
    if (problems.length > start) return undefined;
    const m = measured(s, fig, fact, path, pi, problems);
    if (m && m.key === asked) problems.push(`${path}: tells what the question asks`);
    const first = m ? keys.indexOf(m.key) : -1;
    if (first >= 0) problems.push(`${path}: tells what known[${first}] does; tell a fact once`);
    keys[i] = m?.key;
    return m && { m, is, path };
  });
  if (problems.length > before) return scale;
  const told = facts.map((fact) => fact!);
  const first = scale === "open" ? told.find(({ m }) => m.of !== "turns") : undefined;
  if (first) {
    const found = scaleBy(fig.d, first.m as Exclude<Measure, { of: "turns" }>, first.is, pi);
    if (typeof found === "string") {
      problems.push(`${first.path}: ${found}`);
      return scale;
    }
    scale = found;
  }
  for (const fact of told) {
    if (fact === first) continue;
    const holds = meets(fig.d, fact.m, fact.is, scale === "open" ? asDrawn : scale, pi);
    if (holds !== true) problems.push(`${fact.path}.is: ${holds}`);
  }
  return scale;
}

/** compared is which of two colours covers more. */
function compared(s: ShadeScene, fig: Figure, q: Obj, problems: Problems): Value | undefined {
  if (!Array.isArray(q.of) || q.of.length !== 2 || q.of[0] === q.of[1]) {
    problems.push('question.of: must name two colours of the regions, as ["gray", "white"]');
    return undefined;
  }
  const before = problems.length;
  const [a, b] = (q.of as unknown[]).map((c, i) => {
    if (!isColor(c) || ofColor(s, c).length === 0)
      problems.push(
        `question.of[${i}]: no region is ${String(c)}; the colours are ${colorNames.join(", ")}`,
      );
    return c as string;
  }) as [string, string];
  if (problems.length > before) return undefined;
  const diff = areaOfAll(fig, ofColor(s, a), "question.of", problems, ofColor(s, b));
  if (!diff) return undefined;
  if (isZeroAmount(diff)) return { text: same };
  const larger = amountNumber(fig.d, diff) > 0 ? a : b;
  return { text: colors[larger as keyof typeof colors].word };
}

/** fractionOf is what part of the frame a question's regions cover. */
function fractionOf(s: ShadeScene, fig: Figure, q: Obj, problems: Problems): Value | undefined {
  const before = problems.length;
  if (fig.sheet)
    problems.push(
      "sheet: the sheet of paper is not drawn, so no part of it is asked; ask the area",
    );
  let ks = chosen(s, q.color, "question", problems);
  if (q.of !== undefined) {
    if (q.color !== undefined) problems.push("question.color: of names the region already");
    const k = regionAsked(s, q.of, "question", problems);
    if (k !== undefined) ks = [k];
  }
  if (problems.length > before) return undefined;
  if (ks.length === 0) {
    problems.push(noneShaded);
    return undefined;
  }
  const area = areaOfAll(fig, ks, "question.ask", problems);
  if (!area) return undefined;
  const ratio = ratioOf(area, fig.frameArea, fig.d);
  if (ratio) return { text: sayAmount(ratio, fig.d, true) };
  problems.push("question.ask: the fraction is no number, root and π added up; ask the area");
  return undefined;
}

/** written gives an amount as the questions answer that may answer with a text: a number when it can be one. */
function written(amount: Amount, d: number, pi: Rat | undefined): Value | string {
  if (plain(amount) && decimal(amount.r, 2)) return { number: toNumber(amount.r) };
  if (pi === undefined || plain(amount)) return { text: sayAmount(amount, d) };
  const v = numberWith(amount, pi);
  if (!v)
    return `givens.pi: the answer ${sayAmount(amount, d)} holds √${d}, which π alone cannot make a number`;
  if (!decimal(v, 4))
    return `givens.pi: with π as ${sayRat(pi)} the answer comes to ${sayRat(v)}, no decimal; take π as 3.14`;
  return { number: toNumber(v) };
}

/** turnsRound is how often a wheel turns round a shape told by how often its edge goes into each side. */
function turnsRound(q: Obj, g: Obj, problems: Problems): Value | undefined {
  const before = problems.length;
  only(q, ["ask", "want"], "question", problems, "a question rolls with no scene");
  if (q.want !== "turns") problems.push('question.want: must be "turns" with no scene');
  const sides = list(g.sides, "givens.sides", problems, 3, 6).map((v, i) =>
    int(v, `givens.sides[${i}]`, problems, 1, largestNumber),
  );
  if (problems.length > before) return undefined;
  const sum = sides.reduce((a, b) => a + b, 0);
  if (2 * Math.max(...sides) >= sum) {
    problems.push("givens.sides: no shape has these sides; one is as long as the others together");
    return undefined;
  }
  return { number: sum + 1 };
}

/** givensOf are the members of the givens that a question takes. */
function givensOf(ask: Ask, g: Obj, scene: ShadeScene | undefined): readonly string[] {
  if (ask === "scaled") return ["sizes", "of", "amount", "copies"];
  if (ask === "rolls" && !scene) return ["sides"];
  if (sizeless.includes(ask)) return g.known === undefined ? ["known"] : ["pi", "known"];
  return ask === "rope-area" ? ["rope", "pi", "known"] : ["pi", "known"];
}

/** answer works a question out, recording why it cannot be asked or has no answer. */
function answer(
  question: unknown,
  givens: unknown,
  scene: ShadeScene | undefined,
  problems: Problems,
): Value | undefined {
  const read = askOf(question, members, problems);
  if (!read) return undefined;
  const { q, ask } = read;
  if (givens !== undefined && !isObj(givens)) {
    problems.push("givens: must be an object");
    return undefined;
  }
  const g: Obj = givens ?? {};
  only(g, givensOf(ask, g, scene), "givens", problems, `the givens of ${ask}`);
  if (g.pi !== undefined && pis[String(g.pi)] === undefined)
    problems.push('givens.pi: must be 3, 3.14 or "22/7"');
  if (ask === "scaled") {
    if (scene) problems.push("scene: scaled reads no scene; the statement tells it all");
    const number = scaled(q, g, problems);
    return number === undefined || problems.length > 0 ? undefined : { number };
  }
  if (!scene) {
    if (ask === "rolls" && g.sides !== undefined) return turnsRound(q, g, problems);
    sceneless(ask, "a scene of shade, a shaded figure", problems);
    return undefined;
  }
  const rope = ask === "rope-area" ? numOf(g.rope, "givens.rope", problems) : undefined;
  if (problems.length > 0) return undefined;
  const fig = figureOf(scene, [])!;
  const { d } = fig;
  const pi = g.pi === undefined ? undefined : pis[String(g.pi)];
  const plainly = sizeless.includes(ask);
  const m = plainly || rope ? undefined : measured(scene, fig, q, "question", pi, problems);
  const scale = sizeOf(scene, fig, g.known, m?.key, pi, problems);
  if (m && (ask === "length" || ask === "path-length")) checkShown(scene, fig, m.key, problems);
  if (plainly) {
    const value =
      ask === "compare" ? compared(scene, fig, q, problems) : fractionOf(scene, fig, q, problems);
    return problems.length > 0 ? undefined : value;
  }
  // A number of turns is whole, or a fraction, "8/3".
  if (m?.of === "turns" && problems.length === 0)
    return m.turns.d === 1n ? { number: toNumber(m.turns) } : { text: sayRat(m.turns) };
  if (scale === "open" && ask === "rolls" && q.want !== "way") return undefined;
  if (scale === "open") {
    problems.push(
      `lengths: the picture shows no length or area to fix its size, so ${ask} has no answer; mark one, tell one in givens.known, or ask fraction`,
    );
    return undefined;
  }
  if (problems.length > 0) return undefined;
  const amount = rope
    ? ropeArea(fig, q, rope, scale, problems)
    : amountAt(d, m as Exclude<Measure, { of: "turns" }>, scale);
  if (amount === undefined) return undefined;
  const mayBeText =
    g.known === undefined &&
    (["area", "shaded", "perimeter"].includes(ask) || (ask === "length" && q.of === undefined));
  const found =
    typeof amount === "string"
      ? amount
      : mayBeText
        ? written(amount, d, pi)
        : numberAt(d, amount, pi);
  if (typeof found === "string") {
    problems.push(found);
    return undefined;
  }
  return typeof found === "number" ? { number: found } : found;
}

function check(question: unknown, givens: unknown, scene: ShadeScene | undefined): string[] {
  const problems: Problems = [];
  answer(question, givens, scene, problems);
  return problems;
}

/**
 * facts are the figure the learner has: its frame, every point, curve, region and length, but for
 * what the picture shows no number of and its words leave out, as the coordinates that build it.
 */
function facts(scene: ShadeScene): string[] {
  const left = untold(scene, figureOf(scene, [])!);
  return [
    ...toldFacts(scene.frame, "frame", left),
    ...(scene.points ?? []).flatMap((p, k) => toldFacts(p, `points[${k}]`, left)),
    ...(scene.curves ?? []).flatMap((c, k) => toldFacts(c, `curves[${k}]`, left)),
    ...scene.regions.map((_, k) => `regions[${k}]`),
    ...(scene.lengths ?? []).map((_, k) => `lengths[${k}]`),
  ];
}

function solve(
  scene: ShadeScene | undefined,
  question: ShadeQuestion,
  givens: ShadeGivens | undefined,
): Proof {
  const value = answer(question, givens, scene, []);
  const reads = scene ? facts(scene) : [];
  if (value) return solved(value, reads);
  return scene ? unsolved("the question does not fit the scene", reads) : noScene;
}

export const shadeSolver: Solver<ShadeScene, ShadeQuestion, ShadeGivens | undefined> = {
  name: "shade",
  kinds: ["shade"],
  questions: Object.keys(members),
  check: (question, givens, scene) => check(question, givens, scene),
  facts,
  solve: (scene, question, givens) => solve(scene, question, givens),
};
