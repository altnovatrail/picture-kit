import type { CubesScene } from "../kinds/cubes.ts";
import { cubesOf } from "../kinds/cubes.ts";
import {
  cellsOf,
  fold,
  type Net,
  type NetFace,
  type NetScene,
  opposite,
  rolled,
  type Side,
} from "../kinds/net.ts";
import { int, isObj, largestNumber, oneOf, only, type Problems } from "../read.ts";
import { type ColorName, colors } from "../style.ts";
import { thingKey, wordOf } from "../things.ts";
import { alike, byCodeUnits, choicesOf } from "./choice-scenes.ts";
import {
  letters,
  noScene,
  type Offered,
  type Proof,
  type Solver,
  several,
  solved,
  unsolved,
} from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * A face of a net: its place among the squares in reading order, left to
 * right and row by row, from 0 to 5; or its name. A name is the English word
 * of the face's thing ("star", or "yellow star" for a drawn shape), else its
 * text, else, for a face that carries neither, the word of its colour
 * ("red"). On a net where every face has pips the name is their number as a
 * text, "5"; the number 5 is the last square.
 */
export type NetFaceRef = number | string;

/** A side of a square of a net, as it lies on the page. */
export type SquareSide = (typeof pageSides)[number];
const pageSides = ["top", "right", "bottom", "left"] as const;

/**
 * The questions about a net folded into a cube with the side the page shows
 * outside: with the first square on top, the square below it on the page is
 * the front and the square to its right the right side. Only
 * `corner-products` takes givens.
 *
 * - `opposite-face`: the face opposite the face `of`. The scene is one net.
 *   The answer is a text, that face's name, or, where every face has pips, a
 *   number, its pips.
 * - `meets`: the face that comes to lie along one side of the square `of`,
 *   `side` its side on the page. Scene and answer as for `opposite-face`. A
 *   side joined to another square of the net already is refused.
 * - `which-net`: the picture option that folds into the cube drawn. The scene
 *   is of cubes, one structure of one cube, of one colour or with faces
 *   painted by `faces`. Each option is a scene of one net with `maybe`; the
 *   right one folds into a cube that, turned some way, has on its top, front
 *   and right just what the drawn cube shows there. A face's look is its
 *   colour, white when it gives none, and what it carries, so a face with a
 *   thing, a text or pips is never a painted face of the cube. The answer is
 *   a letter.
 * - `which-cube`: the picture option that is a cube the net makes. The scene
 *   is one net, each face a colour of its own, white too given as a colour.
 *   Each option is a scene of cubes, one structure of one cube with its top,
 *   front and right all painted by `faces`; the right one shows what the
 *   folded cube, turned some way, shows. The answer is a letter.
 * - `corner-sum`: the sum of the numbers on the three faces that meet at a corner of the cube, with
 *   `want` "largest" or "smallest" over its eight corners, a number. The scene is one net, every face
 *   with a text that is a whole number, 1 to 99, or every face with pips; two faces may hold one number.
 * - `corner-products`: at each of the eight corners of the cube the numbers of its three faces are
 *   multiplied, and the eight products added. `want` "total" is that sum, a number; every face then
 *   holds a number, and there are no givens. `want` "hidden" is what the blank faces add up to, and
 *   "all" what all six do, from givens.total, the sum, 8 to 10 000; one face or more is then blank,
 *   and a blank face holds a whole number from 1, which the picture does not show. The scene is one
 *   net, each face with a text that is a whole number from 1, or blank, coloured or not. The sum is
 *   the product of three sums, one of each pair of opposite faces, so every way to part the total
 *   into three such factors is tried. Refused when none fits; when several do and the answer is not
 *   the same in each, it is not proved.
 *
 * For `which-net` and `which-cube` a mirror image is another cube: the three
 * faces must go the same way round their corner.
 *
 * Refused: more than one net, and a net with `maybe`, in a scene; for
 * `corner-sum`, a "?" and a face with no number, one with pips where another
 * has none too; for `corner-products`, a "?" and a face with anything but a whole number or nothing; for `opposite-face` and `meets`, a "?", a face with no name — blank with no
 * colour, an empty place, or with pips where another has none — and two faces
 * of one name; for `which-net`, a mark on the drawn cube, a "?" on an option
 * and two options with the same squares and the same faces in the same places
 * (a net turned on the page is another picture); for `which-cube`, a face
 * that carries anything, and two options that show one corner, the same
 * colours in the same order round it. When no option is right the proof has
 * no answer, and when two or more are, it names their letters as candidates.
 */
export type NetQuestion =
  | { ask: "opposite-face"; of: NetFaceRef }
  | { ask: "meets"; of: NetFaceRef; side: SquareSide }
  | { ask: "which-net" }
  | { ask: "which-cube" }
  | { ask: "corner-sum"; want: "largest" | "smallest" }
  | { ask: "corner-products"; want: "hidden" | "all" | "total" };

/** The givens of `corner-products` with `want` "hidden" or "all": the sum of the eight products, 8 to 10 000. */
export type NetGivens = { total?: number };

const members = {
  "opposite-face": ["of"],
  meets: ["of", "side"],
  "which-net": [],
  "which-cube": [],
  "corner-sum": ["want"],
  "corner-products": ["want"],
} as const;

/** Where a side of a square on the page lies, as the kind's rolling names it. */
const sideOf: Record<SquareSide, Side> = { top: "N", right: "E", bottom: "S", left: "W" };
/** The step from a square to the one joined along a side. */
const step: Record<SquareSide, [number, number]> = {
  top: [0, -1],
  right: [1, 0],
  bottom: [0, 1],
  left: [-1, 0],
};

const at = (j: number) => `nets[0].faces[${j}]`;

/** asked tells whether a face shows a "?": its own, as a text, or on what it carries. */
const asked = (f: NetFace) =>
  f.ask === true ||
  f.text === "?" ||
  (typeof f.thing === "object" && ("ask" in f.thing || Object.values(f.thing).includes("?")));

/** namesOf are the names of a net's faces, undefined for a face with none. */
function namesOf(net: Net): (string | undefined)[] {
  const dotted = net.faces.every((f) => f.pips !== undefined);
  return net.faces.map((f) => {
    if (f.pips !== undefined) return dotted ? String(f.pips) : undefined;
    if (f.thing !== undefined)
      return typeof f.thing === "object" && "empty" in f.thing ? undefined : wordOf(f.thing);
    return f.text ?? (f.color && colors[f.color].word);
  });
}

/** checkNames holds a net's faces to a name each, all different, and gives the names. */
function checkNames(net: Net, ask: string, problems: Problems): (string | undefined)[] {
  const names = namesOf(net);
  net.faces.forEach((f, j) => {
    const first = names.indexOf(names[j]);
    if (asked(f)) problems.push(`${at(j)}: shows "?", which ${ask} has to read`);
    else if (names[j] === undefined)
      problems.push(
        f.pips === undefined
          ? `${at(j)}: has no name for ${ask}; give it a thing, a text or a colour`
          : `${at(j)}: has pips and another face has none; ${ask} names a face by its pips only where every face has them`,
      );
    else if (first < j)
      problems.push(`${at(j)}: has the same name, "${names[j]}", as ${at(first)}`);
  });
  return names;
}

type Painted = { top: ColorName; front: ColorName; right: ColorName };

/** paintOf is what a scene of one cube shows, or the problem with it. */
function paintOf(scene: CubesScene, path: string, problems: Problems): Painted | undefined {
  const [st] = scene.structures;
  const cubes = scene.structures.length === 1 ? cubesOf(st!) : [];
  if (cubes.length !== 1) {
    problems.push(`${path}structures: must be one structure of one cube`);
    return undefined;
  }
  if (st!.marks !== undefined) {
    problems.push(
      `${path}structures[0].marks: the cube has painted faces alone; a mark's way up is not proved`,
    );
    return undefined;
  }
  const { color, faces } = cubes[0]!;
  return {
    top: faces?.top ?? color,
    front: faces?.front ?? color,
    right: faces?.right ?? color,
  };
}

const marked = ["pips", "text", "thing", "ask"] as const;

/** lookOf names what a face shows; a face painted and no more is the look of its colour. */
const lookOf = (f: NetFace) =>
  thingKey([f.color ?? "white", f.pips ?? null, f.text ?? null, f.thing ?? null]);

/** round names three looks in their order round a corner, whichever is told first. */
function round(three: readonly string[]): string {
  const turns = three.map((_, i) => JSON.stringify([...three.slice(i), ...three.slice(0, i)]));
  return turns.sort(byCodeUnits)[0]!;
}

/** The corner a painted cube shows, its faces clockwise seen from outside: top, right, front. */
const shown = (p: Painted) => round([p.top, p.right, p.front].map((color) => lookOf({ color })));

/**
 * cornersOf are the eight corners of the cube a net folds into, each as shown names one, or none
 * for squares that do not fold into a cube. The squares lie with the side shown up and the cube
 * under them, so the square on the rolled cube's D is the top.
 */
function cornersOf(net: Net): Set<string> {
  const sides = fold(cellsOf(net.rows))!;
  if (new Set(sides).size < 6) return new Set();
  const look = (side: Side) => lookOf(net.faces[sides.indexOf(side)]!);
  return new Set(
    (["D", "U"] as const).flatMap((a) =>
      (["E", "W"] as const).flatMap((b) =>
        (["S", "N"] as const).map((c) => {
          // Top, right, front go clockwise; each face changed for its opposite turns the order round.
          const turned = [a === "U", b === "W", c === "N"].filter(Boolean).length % 2 === 1;
          return round((turned ? [a, c, b] : [a, b, c]).map(look));
        }),
      ),
    ),
  );
}

/** drawnAs names an option's net as it is drawn: its squares from its own top left, and their looks. */
function drawnAs(scene: NetScene): string {
  const [net] = scene.nets;
  const cells = cellsOf(net!.rows);
  const left = Math.min(...cells.map((c) => c.col));
  const top = Math.min(...cells.map((c) => c.row));
  return JSON.stringify([cells.map((c) => [c.col - left, c.row - top]), net!.faces.map(lookOf)]);
}

function checkOfNet(q: Record<string, unknown>, ask: string, net: Net, problems: Problems): void {
  const names = checkNames(net, ask, problems);
  if (problems.length > 0) return;
  const of = refOf(q.of, names, "faces", "question.of", problems);
  if (ask !== "meets" || of === undefined) return;
  const cells = cellsOf(net.rows);
  const { col, row } = cells[of]!;
  const [dc, dr] = step[q.side as SquareSide];
  const j = cells.findIndex((c) => c.col === col + dc && c.row === row + dr);
  if (j >= 0)
    problems.push(
      `question.side: the ${q.side} side of ${names[of]} is joined to ${names[j]} on the net already; ask of a side that is free`,
    );
}

/** numbersOf are the numbers on a net's faces: the pips of all six, or their texts; undefined for none. */
function numbersOf(net: Net): (number | undefined)[] {
  const dotted = net.faces.every((f) => f.pips !== undefined);
  return net.faces.map((f) => {
    if (dotted) return f.pips;
    return f.text !== undefined && /^[1-9]\d?$/.test(f.text) ? Number(f.text) : undefined;
  });
}

function checkNumbers(net: Net, problems: Problems): void {
  const numbers = numbersOf(net);
  net.faces.forEach((f, j) => {
    if (asked(f)) problems.push(`${at(j)}: shows "?", which corner-sum has to read`);
    else if (numbers[j] === undefined)
      problems.push(
        `${at(j)}: has no number for corner-sum; give every face a text from 1 to 99, or every face pips`,
      );
  });
}

/** pairsOf are a net's three pairs of opposite faces, by their places among the squares. */
function pairsOf(net: Net): [number, number][] {
  const sides = fold(cellsOf(net.rows))!;
  return (["U", "N", "E"] as const).map((s) => [sides.indexOf(s), sides.indexOf(opposite[s])]);
}

const blank = (f: NetFace) => marked.every((m) => f[m] === undefined);

/**
 * sumsOf are the sums of all six faces that the eight products allow, each once, the smallest first.
 * A corner takes one face of each pair of opposite faces, in every way, so the products add up to the
 * product of the pairs' sums; a pair with a blank face has any sum its number leaves room for.
 */
function sumsOf(net: Net, total: number): number[] {
  const fits = pairsOf(net).map((pair) => {
    const faces = pair.map((j) => net.faces[j]!);
    const least = faces.reduce((sum, f) => sum + Number(f.text ?? 1), 0);
    return (sum: number) => (faces.some(blank) ? sum >= least : sum === least);
  });
  const found = new Set<number>();
  for (let a = 1; a <= total; a++) {
    if (total % a !== 0 || !fits[0]!(a)) continue;
    for (let b = 1; b <= total / a; b++)
      if ((total / a) % b === 0 && fits[1]!(b) && fits[2]!(total / a / b))
        found.add(a + b + total / a / b);
  }
  return [...found].sort((p, q) => p - q);
}

function checkProducts(want: string, givens: unknown, net: Net, problems: Problems): void {
  net.faces.forEach((f, j) => {
    if (asked(f))
      problems.push(`${at(j)}: shows "?"; corner-products hides a number on a blank face`);
    else if (!blank(f) && !/^[1-9]\d*$/.test(f.text ?? ""))
      problems.push(`${at(j)}: must be blank or carry a whole number from 1 for corner-products`);
  });
  const hidden = net.faces.filter(blank).length;
  if (want === "total") {
    noGivens(givens, problems, "corner-products, want total");
    if (hidden > 0)
      problems.push("nets[0].faces: want total multiplies every face; fill the blank ones");
    return;
  }
  const g = isObj(givens) ? givens : {};
  only(g, ["total"], "givens", problems, `the givens of corner-products, want ${want}`);
  const total = int(g.total, "givens.total", problems, 8, largestNumber);
  if (hidden === 0)
    problems.push(`nets[0].faces: want ${want} finds blank faces, and every one holds a number`);
  if (problems.length === 0 && sumsOf(net, total).length === 0)
    problems.push(`givens.total: no whole numbers on the blank faces make the products ${total}`);
}

function checkColours(net: Net, problems: Problems): void {
  net.faces.forEach((f, j) => {
    const carried = marked.find((m) => f[m] !== undefined);
    const first = net.faces.findIndex((g) => g.color === f.color);
    if (carried)
      problems.push(`${at(j)}.${carried}: which-cube reads a net whose faces carry colours alone`);
    else if (f.color === undefined)
      problems.push(`${at(j)}: which-cube needs a colour on every face`);
    else if (first < j)
      problems.push(`${at(j)}.color: ${f.color} is on ${at(first)} too; give each face its own`);
  });
}

function checkOptions(ask: "which-net" | "which-cube", offered: Offered | undefined): Problems {
  const problems: Problems = [];
  if (ask === "which-net") {
    const nets = choicesOf<NetScene>(
      offered,
      ask,
      "net",
      (choice, path, out) => {
        if (choice.nets.length !== 1) {
          out.push(`${path}.nets: a picture option of which-net is one net`);
          return;
        }
        const [net] = choice.nets;
        if (net!.maybe !== true)
          out.push(
            `${path}.nets[0].maybe: must be true, or the words of the option say that it is a net of a cube`,
          );
        net!.faces.forEach((f, j) => {
          if (asked(f))
            out.push(`${path}.nets[0].faces[${j}]: shows "?", which which-net has to read`);
        });
      },
      problems,
    );
    if (problems.length === 0) alike(nets, drawnAs, problems);
    return problems;
  }
  const cubes = choicesOf<CubesScene>(
    offered,
    ask,
    "cubes",
    (choice, path, out) => {
      if (!paintOf(choice, `${path}.`, out)) return;
      const { faces } = cubesOf(choice.structures[0]!)[0]!;
      if (!faces?.top || !faces.front || !faces.right)
        out.push(`${path}.structures[0]: must paint the top, front and right faces of its cube`);
    },
    problems,
  );
  if (problems.length > 0) return problems;
  const keys = cubes.map((c) => shown(paintOf(c, "", [])!));
  keys.forEach((k, i) => {
    const first = keys.indexOf(k);
    if (first < i)
      problems.push(
        `choices[${i}]: shows the same corner as choices[${first}], the same colours in the same order round it`,
      );
  });
  return problems;
}

function check(
  question: unknown,
  givens: unknown,
  scene: NetScene | CubesScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const products = isObj(question) && question.ask === "corner-products";
  if (!products) noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (ask === "meets") oneOf(q.side, pageSides, "question.side", problems);
  if (ask === "corner-sum") oneOf(q.want, ["largest", "smallest"], "question.want", problems);
  if (ask === "corner-products")
    oneOf(q.want, ["hidden", "all", "total"], "question.want", problems);
  const kind = ask === "which-net" ? "cubes" : "net";
  const what = kind === "net" ? "a scene of one net" : "a scene of one cube";
  if (!scene) sceneless(ask, what, problems);
  else if (scene.kind !== kind) problems.push(`scene.kind: ${ask} reads ${what}, of kind ${kind}`);
  if (!scene || problems.length > 0) return problems;
  if (scene.kind === "cubes") paintOf(scene, "", problems);
  else {
    const [net] = scene.nets;
    if (scene.nets.length !== 1)
      problems.push(`nets: ${ask} reads one net, and the scene shows ${scene.nets.length}`);
    else if (net!.maybe)
      problems.push(
        `nets[0].maybe: ${ask} folds a net of a cube; maybe is for the options of which-net`,
      );
    else if (ask === "which-cube") checkColours(net!, problems);
    else if (ask === "corner-sum") checkNumbers(net!, problems);
    else if (ask === "corner-products") checkProducts(q.want as string, givens, net!, problems);
    else checkOfNet(q, ask, net!, problems);
  }
  if (problems.length === 0 && (ask === "which-net" || ask === "which-cube"))
    problems.push(...checkOptions(ask, offered));
  return problems;
}

/** theOne answers by the letter of the one option that is right. */
function theOne(right: readonly boolean[], reads: string[], what: string): Proof {
  const hits = right.flatMap((r, i) => (r ? [{ letter: letters[i]! }] : []));
  if (hits.length === 1) return solved(hits[0]!, reads);
  return unsolved(
    hits.length === 0
      ? `no picture option is ${what}`
      : `options ${hits.map((h) => h.letter).join(" and ")} are each ${what}`,
    reads,
    hits,
  );
}

/**
 * cornerSum is the largest or the smallest sum round a corner. A corner takes one face of each pair of
 * opposite faces, and the eight corners take them in every way, so the best corner has the best of
 * each pair.
 */
function cornerSum(net: Net, want: "largest" | "smallest"): number {
  const sides = fold(cellsOf(net.rows))!;
  const numbers = numbersOf(net) as number[];
  const best = want === "largest" ? Math.max : Math.min;
  return (["U", "N", "E"] as const).reduce((sum, side) => {
    const [a, b] = [side, opposite[side]].map((s) => numbers[sides.indexOf(s)]!);
    return sum + best(a!, b!);
  }, 0);
}

function solveProducts(
  net: Net,
  want: "hidden" | "all" | "total",
  givens: NetGivens | undefined,
  reads: string[],
): Proof {
  const shown = net.faces.map((f) => Number(f.text ?? 0));
  if (want === "total") {
    const number = pairsOf(net).reduce((all, [a, b]) => all * (shown[a]! + shown[b]!), 1);
    return solved({ number }, reads);
  }
  const less = want === "hidden" ? shown.reduce((sum, v) => sum + v, 0) : 0;
  const sums = sumsOf(net, givens!.total!).map((sum) => sum - less);
  if (sums.length === 1) return solved({ number: sums[0]! }, reads);
  return several(sums, "the blank faces can be filled in ways that add up to", reads);
}

function solve(
  scene: NetScene | CubesScene | undefined,
  question: NetQuestion,
  givens: NetGivens | undefined,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const choices = offered?.choices ?? [];
  if (scene.kind === "cubes") {
    const corner = shown(paintOf(scene, "", [])!);
    const right = (choices as NetScene[]).map((c) => cornersOf(c.nets[0]!).has(corner));
    return theOne(right, ["structures[0]"], "a net of the cube drawn");
  }
  const net = scene.nets[0]!;
  const reads = ["nets[0].faces"];
  if (question.ask === "which-cube") {
    const corners = cornersOf(net);
    const right = (choices as CubesScene[]).map((c) => corners.has(shown(paintOf(c, "", [])!)));
    return theOne(right, reads, "a cube the net makes");
  }
  if (question.ask === "corner-sum")
    return solved({ number: cornerSum(net, question.want) }, reads);
  if (question.ask === "corner-products") return solveProducts(net, question.want, givens, reads);
  const { of, ask } = question as Extract<NetQuestion, { of: NetFaceRef }>;
  const names = namesOf(net);
  const lies = rolled(cellsOf(net.rows))!;
  const cube = lies[typeof of === "number" ? of : names.indexOf(of)]!;
  const side =
    ask === "meets" ? cube[sideOf[(question as { side: SquareSide }).side]] : opposite[cube.D];
  const j = lies.findIndex((c) => c.D === side);
  const { pips } = net.faces[j]!;
  return solved(pips === undefined ? { text: names[j]! } : { number: pips }, reads);
}

/** The facts are each face of each net, or each structure of cubes. */
function facts(scene: NetScene | CubesScene): string[] {
  if (scene.kind === "cubes") return scene.structures.map((_, i) => `structures[${i}]`);
  return scene.nets.flatMap((one, i) => one.faces.map((_, j) => `nets[${i}].faces[${j}]`));
}

/** netSolver folds nets into cubes: the questions of NetQuestion. */
export const netSolver: Solver<NetScene | CubesScene, NetQuestion, NetGivens | undefined> = {
  name: "net",
  kinds: ["net", "cubes"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
