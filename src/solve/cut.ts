import {
  bordering,
  type CutScene,
  figureOf,
  gridOf,
  marksIn,
  partShapes,
  sameMarks,
} from "../kinds/cut.ts";
import {
  areaOf,
  mirrored,
  neighboursOf,
  normal,
  posesOf,
  type Quarter,
  quarterKey,
  quarterOrder,
  type Shape,
  sameShape,
  shapeKey,
  shapeOf,
  turned,
} from "../kinds/cut-parts.ts";
import type { PiecesScene } from "../kinds/pieces.ts";
import { int, type Problems } from "../read.ts";
import { thingKey } from "../things.ts";
import { alike, byCodeUnits, choicesOf, pick } from "./choice-scenes.ts";
import { checkFewest, fewestSquares } from "./cut-squares.ts";
import { onePiece, shapeOf as pieceShape } from "./pieces.ts";
import { noScene, type Offered, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, flagOf, noGivens, sceneless } from "./question.ts";

/**
 * The questions of a figure on squared paper and its cuts. Parts are equal
 * when each is another turned — and, when the question says flip, turned
 * over too — and every part holds the same things: as many of each kind,
 * a grey square counting as a thing. A cut the question looks for runs along
 * the grid lines; when a piece stands beside the figure, every part is the
 * shape of the piece, and k is the figure's area over the piece's.
 *
 * Of the figure:
 *
 * - `area`: how many squares the figure covers, a half square counting a
 *   half, a number; with `of`, the area of the part of that letter, its
 *   letter drawn.
 * - `can-cut`: whether the figure can be cut into `k` equal parts, a truth.
 * - `part-size`: how many squares each of `k` equal parts covers, a number;
 *   it has no answer when no such cut exists.
 * - `count-ways`: in how many ways the figure can be cut into `k` equal
 *   parts, a number; with `alike`, ways that a turn or a flip of the whole
 *   figure lays on each other count once.
 *
 * Of the cut drawn:
 *
 * - `equal-parts`: whether its parts are equal, a truth.
 * - `can-assemble`: whether its parts, each once, cover the target figure
 *   drawn beside with no gap and no overlap, laid turned, or turned over too
 *   with flip, a truth.
 * - `fewest-colours`: the fewest colours that paint the parts so that no two
 *   parts that share a side, or part of one, share a colour, a number.
 * - `neighbours`: how many parts share a side, or part of one, with the part
 *   of the letter `of`, a number.
 *
 * Of a strip or a rectangle to be parted into its single squares by straight
 * cuts along its lines:
 *
 * - `fewest-cuts`: the fewest such cuts, a number. A cut goes through one
 *   piece, from edge to edge, so there are as many as the squares less 1; with
 *   `stack` the pieces are laid on one another or side by side, and one cut
 *   goes through as many of them as one likes, each along a line of its own:
 *   then a side of n squares takes the least number of cuts that doubles 1 to n
 *   or past it, and the two sides add up — 4 rows of 6 take 23, stacked 5. The
 *   scene is `cells` alone, a full rectangle of whole squares, 1 to 10 rows of
 *   1 to 12, 2 squares or more. Refused: a figure of any other shape, half
 *   squares, lines along diagonals, a cut, a piece, a target, things and grey
 *   squares.
 *
 * Of a figure to be cut into squares along its grid lines:
 *
 * - `fewest-squares`: the fewest squares, of any whole sides, into which the
 *   figure falls with nothing left over, a number, by trying every way: 6
 *   rows of 7 give 5. The scene is `cells` alone, whole squares, one figure
 *   with no hole, at most 8 rows and 8 columns and not a square itself.
 *   Refused: any other figure, half squares, lines along diagonals, a cut, a
 *   piece, a target, things and grey squares.
 *
 * Of picture options, each a cut of the figure of the scene:
 *
 * - `right-cut`: the letter of the one option whose parts are equal, and
 *   `k` of them when the question names k.
 * - `makes-target`: the letter of the one option whose parts, each once,
 *   cover the target figure of the scene with no gap and no overlap, laid
 *   turned, or turned over too with flip; the parts need not be equal. The
 *   scene is the figure uncut and its target, with no piece, things or grey
 *   squares; an option is the same `cells`, and the same `lines`, with
 *   `parts` and with no target, piece or equal. Two options of one cut,
 *   whatever the letters of its parts, are refused.
 *
 * Of picture options, each a scene of pieces of one piece and no board:
 *
 * - `part-shape`: the letter of the one option whose piece is the shape of
 *   each of `k` equal parts, k always named, 2 to 16: the figure is cut into
 *   exactly k copies of the piece, laid turned, or turned over too with flip,
 *   each holding the same things, by the search can-cut makes with a piece.
 *   The scene is the figure uncut, its things and grey squares read, with no
 *   piece, target or lines along diagonals. Two options of one shape are
 *   refused; without flip a mirror image is another shape. The colour of a
 *   piece is not read.
 *
 * For both, no option that is right has no answer; two or more have no proof,
 * their letters the candidates; and when the search of any option stops at
 * its bound there is no proof, whatever the others are.
 *
 * The cuts are searched part by part: the part that holds the first square,
 * each of its shapes once, then copies of it laid from the first square
 * still bare; the searches of a cut, of laying the parts into the target, of
 * the fewest squares and of the colours try at most 2 000 000 placings in all, or, for a question
 * of picture options, for each option. A search that stops at its bound has
 * no proof.
 */
export type CutQuestion =
  | { ask: "area"; of?: string }
  | { ask: "can-cut" | "part-size"; k?: number; flip?: boolean }
  | { ask: "count-ways"; k?: number; flip?: boolean; alike?: boolean }
  | { ask: "equal-parts" | "can-assemble"; flip?: boolean }
  | { ask: "right-cut"; k?: number; flip?: boolean }
  | { ask: "makes-target"; flip?: boolean }
  | { ask: "part-shape"; k: number; flip?: boolean }
  | { ask: "fewest-colours" }
  | { ask: "neighbours"; of: string }
  | { ask: "fewest-cuts"; stack?: boolean }
  | { ask: "fewest-squares" };

const members = {
  area: ["of"],
  "can-cut": ["k", "flip"],
  "part-size": ["k", "flip"],
  "count-ways": ["k", "flip", "alike"],
  "equal-parts": ["flip"],
  "can-assemble": ["flip"],
  "right-cut": ["k", "flip"],
  "makes-target": ["flip"],
  "part-shape": ["k", "flip"],
  "fewest-colours": [],
  neighbours: ["of"],
  "fewest-cuts": ["stack"],
  "fewest-squares": [],
} as const;
type Ask = keyof typeof members;

/** The most placings a search tries. */
export const bounds = { tries: 2_000_000 };

const letters = "ABCDEFGHIJKLMNOP";
const mostK = 16;
const searching: readonly Ask[] = ["can-cut", "part-size", "count-ways"];
const drawn: readonly Ask[] = ["equal-parts", "can-assemble", "fewest-colours", "neighbours"];

// --- the check --------------------------------------------------------------------------------

function checkOf(q: Record<string, unknown>, s: CutScene, problems: Problems): void {
  if (!s.parts) {
    problems.push(`parts: ${String(q.ask)} names a part, and the scene draws no cut`);
    return;
  }
  const count = partShapes(s).length;
  if (typeof q.of !== "string" || !letters.slice(0, count).includes(q.of) || q.of.length !== 1)
    problems.push(`question.of: must be the letter of a part, A to ${letters[count - 1]}`);
  else if (!s.labels)
    problems.push(`labels: ${String(q.ask)} names a part, and its letter is not drawn`);
}

function checkSearch(q: Record<string, unknown>, ask: Ask, s: CutScene, problems: Problems): void {
  if (s.lines === "diagonals")
    problems.push(`lines: ${ask} searches cuts along the grid lines alone`);
  if (s.parts) problems.push(`parts: ${ask} searches the cuts itself; draw the figure uncut`);
  if (s.target) problems.push(`target: ${ask} lays no part into a target`);
  if (s.piece) {
    if (q.k !== undefined)
      problems.push("question.k: the piece beside the figure sets k; leave it out");
  } else if (q.k === undefined) problems.push(`question.k: ${ask} cuts into k parts; name k`);
  else int(q.k, "question.k", problems, 2, mostK);
  flagOf(q.alike, "question.alike", problems);
}

function checkChoices(
  s: CutScene,
  ask: "right-cut" | "makes-target",
  offered: Offered | undefined,
  problems: Problems,
): CutScene[] {
  if (s.parts)
    problems.push(`parts: ${ask} reads the cuts of its picture options; draw the figure uncut`);
  const same = (c: CutScene) =>
    thingKey([c.cells, c.marks, c.shaded, c.lines]) ===
    thingKey([s.cells, s.marks, s.shaded, s.lines]);
  const choices = choicesOf<CutScene>(
    offered,
    ask,
    "cut",
    (c, path, ps) => {
      if (!c.parts) ps.push(`${path}.parts: a picture option draws a cut`);
      if (!same(c))
        ps.push(
          `${path}: must cut the figure of the scene, its squares, things and grey squares alike`,
        );
      for (const m of ["equal", "piece", "target"] as const)
        if (c[m] !== undefined) ps.push(`${path}.${m}: a picture option draws the cut alone`);
    },
    problems,
  );
  return choices;
}

/** cutKey names a cut by its parts where they lie, whatever their letters and their order. */
const cutKey = (c: CutScene) =>
  partShapes(c)
    .map((p) => p.map((q) => quarterKey(q)).join(" "))
    .sort(byCodeUnits)
    .join(" | ");

function checkTarget(s: CutScene, offered: Offered | undefined, problems: Problems): void {
  if (!s.target)
    problems.push("target: makes-target lays the parts into the target, and the scene draws none");
  for (const m of ["piece", "marks", "shaded"] as const)
    if (s[m] !== undefined)
      problems.push(`${m}: makes-target reads the figure and its target alone`);
  const choices = checkChoices(s, "makes-target", offered, problems);
  if (problems.length === 0) alike(choices, cutKey, problems);
}

function checkPartShape(
  q: Record<string, unknown>,
  s: CutScene,
  offered: Offered | undefined,
  problems: Problems,
): void {
  if (q.k === undefined) problems.push("question.k: part-shape cuts into k parts; name k");
  else int(q.k, "question.k", problems, 2, mostK);
  if (s.lines === "diagonals")
    problems.push("lines: part-shape searches cuts along the grid lines alone");
  for (const m of ["parts", "piece", "target"] as const)
    if (s[m] !== undefined)
      problems.push(`${m}: part-shape reads the figure alone; its picture options are the pieces`);
  const choices = choicesOf<PiecesScene>(offered, "part-shape", "pieces", onePiece, problems);
  if (problems.length > 0) return;
  const shapes = choices.map((c) => pieceShape(c.pieces[0]!.cells));
  shapes.forEach((a, i) => {
    const first = shapes.findIndex((b) => sameShape(a, b, q.flip === true));
    if (first < i)
      problems.push(
        `choices[${i}]: has the shape of choices[${first}], ${q.flip === true ? "turned or turned over" : "turned"}`,
      );
  });
}

function checkGrid(q: Record<string, unknown>, s: CutScene, problems: Problems): void {
  flagOf(q.stack, "question.stack", problems);
  if (s.lines === "diagonals") problems.push("lines: fewest-cuts cuts along the grid lines alone");
  for (const m of ["marks", "shaded", "parts", "piece", "target"] as const)
    if (s[m] !== undefined) problems.push(`${m}: fewest-cuts reads the uncut rectangle alone`);
  const { grid, shape } = figureOf(s);
  if (shape.length !== 4 * grid.rows * grid.cols)
    problems.push("cells: fewest-cuts reads a full rectangle of whole squares");
  else if (shape.length === 4) problems.push("cells: is a single square, and there is no cut");
}

function checkFor(
  ask: Ask,
  q: Record<string, unknown>,
  s: CutScene,
  offered: Offered | undefined,
  problems: Problems,
): void {
  flagOf(q.flip, "question.flip", problems);
  if (ask === "area" && q.of !== undefined) checkOf(q, s, problems);
  if (searching.includes(ask)) checkSearch(q, ask, s, problems);
  if (drawn.includes(ask) && !s.parts)
    problems.push(`parts: ${ask} reads the cut, and the scene draws none`);
  if (ask === "equal-parts" && s.equal)
    problems.push("equal: the scene says the parts are equal, which answers equal-parts");
  if (ask === "can-assemble" && !s.target)
    problems.push("target: can-assemble lays the parts into the target, and the scene draws none");
  if (ask === "neighbours") checkOf(q, s, problems);
  if (ask === "right-cut") {
    if (q.k !== undefined) int(q.k, "question.k", problems, 2, mostK);
    alike(checkChoices(s, ask, offered, problems), (c) => thingKey(c), problems);
  }
  if (ask === "makes-target") checkTarget(s, offered, problems);
  if (ask === "fewest-cuts") checkGrid(q, s, problems);
  if (ask === "fewest-squares") checkFewest(s, problems);
  if (ask === "part-shape") checkPartShape(q, s, offered, problems);
}

function check(
  question: unknown,
  givens: unknown,
  scene: CutScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  noGivens(givens, problems);
  const read = askOf(question, members, problems);
  if (!read) return problems;
  if (!scene) {
    sceneless(read.ask, "a figure on squared paper", problems);
    return problems;
  }
  checkFor(read.ask, read.q, scene, offered, problems);
  return problems;
}

// --- the search of cuts -----------------------------------------------------------------------

/** A square of the figure, or half of one: its quarters, its area in quarters and its marks. */
type Unit = { quarters: Quarter[]; marks: Map<string, number> };

/** The ways found: how many, the cuts when kept, and whether the search stopped at its bound. */
export type Ways = { count: number; cuts: Shape[][]; stopped: boolean };

type Search = {
  units: Unit[];
  unitOf: Map<string, number>;
  owner: number[];
  /** What each part holds of each kind of mark. */
  share: Map<string, number>;
  tries: number;
  most: number;
};

function unitsOf(s: CutScene): Unit[] {
  const by = new Map<string, Quarter[]>();
  for (const q of figureOf(s).shape) {
    const key = `${q[0]},${q[1]}`;
    by.set(key, [...(by.get(key) ?? []), q]);
  }
  return [...by.values()].map((quarters) => ({ quarters, marks: marksIn(s, quarters) }));
}

/** holds adds a unit's marks to a count of marks. */
function holds(into: Map<string, number>, unit: Unit): void {
  for (const [k, v] of unit.marks) into.set(k, (into.get(k) ?? 0) + v);
}

const sameCount = (a: Map<string, number>, b: Map<string, number>) =>
  a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);

/**
 * placing lays a pose with its first quarter on the quarter `at`: the units
 * it covers, each whole and bare, or undefined when it does not fit or its
 * marks are not a part's share.
 */
function placing(x: Search, pose: Shape, at: Quarter): number[] | undefined {
  const a = pose[0]!;
  if (a[2] !== at[2]) return undefined;
  const count = new Map<number, number>();
  for (const q of pose) {
    const u = x.unitOf.get(quarterKey([q[0] - a[0] + at[0], q[1] - a[1] + at[1], q[2]]));
    if (u === undefined || x.owner[u] !== -1) return undefined;
    count.set(u, (count.get(u) ?? 0) + 1);
  }
  const marks = new Map<string, number>();
  for (const [u, k] of count) {
    if (k !== x.units[u]!.quarters.length) return undefined;
    holds(marks, x.units[u]!);
  }
  return sameCount(marks, x.share) ? [...count.keys()] : undefined;
}

/** tile counts the ways copies of the poses cover the bare units, each laid from the first bare unit. */
function tile(
  x: Search,
  poses: readonly Shape[],
  part: number,
  found: (owner: number[]) => boolean,
): boolean {
  const first = x.owner.indexOf(-1);
  if (first < 0) return found(x.owner);
  const at = x.units[first]!.quarters[0]!;
  for (const pose of poses) {
    if (++x.tries > x.most) return false;
    const units = placing(x, pose, at);
    if (!units) continue;
    for (const u of units) x.owner[u] = part;
    const going = tile(x, poses, part + 1, found);
    for (const u of units) x.owner[u] = -1;
    if (!going) return false;
  }
  return true;
}

/**
 * firstParts tries every part of the given area that holds the first unit,
 * each set of units once: it grows the part only by units after the ones it
 * passed over, so that no set is tried twice.
 */
function firstParts(
  x: Search,
  area: number,
  adjacent: number[][],
  each: (units: number[]) => boolean,
): boolean {
  const inPart = new Set<number>([0]);
  const passed = new Set<number>();
  const grow = (units: number[], size: number, frontier: number[]): boolean => {
    if (size === area) return each(units);
    for (let i = 0; i < frontier.length; i++) {
      const u = frontier[i]!;
      const weight = x.units[u]!.quarters.length;
      if (size + weight > area) continue;
      if (++x.tries > x.most) return false;
      const before = frontier.slice(0, i);
      for (const v of before) passed.add(v);
      inPart.add(u);
      const next = [
        ...frontier.slice(i + 1),
        ...adjacent[u]!.filter((v) => !inPart.has(v) && !passed.has(v) && !frontier.includes(v)),
      ];
      const going = grow([...units, u], size + weight, next);
      inPart.delete(u);
      for (const v of before) passed.delete(v);
      if (!going) return false;
    }
    return true;
  };
  return grow([0], x.units[0]!.quarters.length, adjacent[0]!);
}

/**
 * waysOf searches the cuts of a scene's figure along the grid lines into k
 * equal parts, or into copies of its piece, or of the `piece` given: how many,
 * and the cuts too when `keep`, each a list of its parts; `enough` stops at so
 * many.
 */
export function waysOf(
  s: CutScene,
  k: number | undefined,
  flip: boolean,
  options: { keep?: boolean; enough?: number; most?: number; piece?: Shape } = {},
): Ways {
  const units = unitsOf(s);
  const unitOf = new Map<string, number>();
  units.forEach((u, i) => {
    for (const q of u.quarters) unitOf.set(quarterKey(q), i);
  });
  const total = units.reduce((a, u) => a + u.quarters.length, 0);
  const piece =
    options.piece ?? (s.piece ? shapeOf(gridOf(s.piece, "#."), (v) => v === "#") : undefined);
  const parts = piece ? total / piece.length : k!;
  const all = new Map<string, number>();
  for (const u of units) holds(all, u);
  const ways: Ways = { count: 0, cuts: [], stopped: false };
  if (total % parts !== 0 || [...all.values()].some((v) => v % parts !== 0)) return ways;
  const share = new Map([...all].map(([key, v]) => [key, v / parts]));
  const x: Search = {
    units,
    unitOf,
    owner: units.map(() => -1),
    share,
    tries: 0,
    most: options.most ?? bounds.tries,
  };
  const found = (owner: number[]) => {
    ways.count++;
    if (options.keep) ways.cuts.push(cutOf(units, owner));
    return ways.count < (options.enough ?? Number.POSITIVE_INFINITY);
  };
  let done: boolean;
  if (piece) done = tile(x, posesOf(piece, flip), 0, found);
  else {
    const adjacent = units.map((u) => [
      ...new Set(
        u.quarters.flatMap((q) =>
          neighboursOf(q).flatMap((m) => {
            const v = unitOf.get(quarterKey(m));
            return v === undefined || v === unitOf.get(quarterKey(q)) ? [] : [v];
          }),
        ),
      ),
    ]);
    done = firstParts(x, total / parts, adjacent, (chosen) => {
      const marks = new Map<string, number>();
      for (const u of chosen) holds(marks, units[u]!);
      if (!sameCount(marks, share)) return true;
      const shape = chosen.flatMap((u) => units[u]!.quarters).sort(quarterOrder);
      for (const u of chosen) x.owner[u] = 0;
      const going = tile(x, posesOf(shape, flip), 1, found);
      for (const u of chosen) x.owner[u] = -1;
      return going;
    });
  }
  const reachedEnough = ways.count >= (options.enough ?? Number.POSITIVE_INFINITY);
  ways.stopped = !done && !reachedEnough;
  return ways;
}

/** cutOf turns the owner of each unit into the parts, each a list of its quarters. */
function cutOf(units: readonly Unit[], owner: readonly number[]): Shape[] {
  const out: Shape[] = [];
  owner.forEach((p, u) => {
    out[p] = [...(out[p] ?? []), ...units[u]!.quarters];
  });
  return out;
}

/**
 * symmetriesOf lists the turns and flips that lay the figure on itself,
 * each as a map of a quarter to where it goes.
 */
function symmetriesOf(figure: Shape): ((q: Quarter) => string)[] {
  const want = shapeKey(figure);
  const out: ((q: Quarter) => string)[] = [];
  const moves: ((s: Shape) => Shape)[] = [];
  for (const flip of [false, true])
    for (let k = 0; k < 4; k++)
      moves.push((s) => {
        let t = flip ? mirrored(s) : s;
        for (let j = 0; j < k; j++) t = turned(t);
        return t;
      });
  for (const move of moves) {
    const moved = move(figure);
    if (shapeKey(moved) !== want) continue;
    const r0 = Math.min(...moved.map((q) => q[0]));
    const c0 = Math.min(...moved.map((q) => q[1]));
    out.push((q) => {
      const [m] = move([q]);
      return quarterKey([m![0] - r0, m![1] - c0, m![2]]);
    });
  }
  return out;
}

/** differentCuts counts the cuts no turn or flip of the figure lays on another. */
function differentCuts(figure: Shape, cuts: readonly Shape[][]): number {
  const symmetries = symmetriesOf(normal(figure));
  const r0 = Math.min(...figure.map((q) => q[0]));
  const c0 = Math.min(...figure.map((q) => q[1]));
  const keys = cuts.map(
    (parts) =>
      symmetries
        .map((move) =>
          parts
            .map((p) =>
              p
                .map((q) => move([q[0] - r0, q[1] - c0, q[2]]))
                .sort((a, b) => a.localeCompare(b))
                .join(" "),
            )
            .sort((a, b) => a.localeCompare(b))
            .join("|"),
        )
        .sort((a, b) => a.localeCompare(b))[0]!,
  );
  return new Set(keys).size;
}

// --- the parts drawn --------------------------------------------------------------------------

/** equalParts tells whether every part of a cut is part A, turned, or turned over too with flip, and holds what A holds. */
export function equalParts(s: CutScene, parts: readonly Shape[], flip: boolean): boolean {
  return parts.every((p) => sameShape(p, parts[0]!, flip) && sameMarks(s, p, parts[0]!));
}

/**
 * assemble tells whether the parts, each once, cover the target with no gap
 * and no overlap, each laid from the first quarter still bare; undefined
 * when it stops at `most` placings.
 */
export function assemble(
  parts: readonly Shape[],
  target: Shape,
  flip: boolean,
  most = bounds.tries,
): boolean | undefined {
  const bare = new Set(target.map((q) => quarterKey(q)));
  const order = [...target].sort(quarterOrder);
  const poses = parts.map((p) => posesOf(p, flip));
  const used = parts.map(() => false);
  let tries = 0;
  const lay = (): boolean | undefined => {
    const first = order.find((q) => bare.has(quarterKey(q)));
    if (!first) return true;
    for (const [i, each] of poses.entries()) {
      if (used[i]) continue;
      for (const pose of each) {
        if (++tries > most) return undefined;
        const a = pose[0]!;
        if (a[2] !== first[2]) continue;
        const at = pose.map((q) =>
          quarterKey([q[0] - a[0] + first[0], q[1] - a[1] + first[1], q[2]]),
        );
        if (!at.every((k) => bare.has(k))) continue;
        for (const k of at) bare.delete(k);
        used[i] = true;
        const done = lay();
        used[i] = false;
        for (const k of at) bare.add(k);
        if (done !== false) return done;
      }
    }
    return false;
  };
  return lay();
}

/** fewestColours finds the fewest colours for the parts so that no two neighbours share one. */
export function fewestColours(near: readonly Set<number>[]): number {
  const colour = near.map(() => -1);
  const paint = (k: number, colours: number): boolean => {
    if (k === near.length) return true;
    for (let c = 0; c < colours; c++) {
      if ([...near[k]!].some((m) => colour[m] === c)) continue;
      colour[k] = c;
      if (paint(k + 1, colours)) return true;
      colour[k] = -1;
    }
    return false;
  };
  let colours = 1;
  while (!paint(0, colours)) colours++;
  return colours;
}

/**
 * halvings is the fewest cuts that part a strip of n squares when a cut goes through every piece at
 * once: each at most halves the longest piece, rounded up. A rectangle takes those of both its
 * sides, for a cut shortens one side of a piece alone.
 */
function halvings(n: number): number {
  let cuts = 0;
  for (let reach = 1; reach < n; reach *= 2) cuts++;
  return cuts;
}

// --- the answers ------------------------------------------------------------------------------

function readsOf(s: CutScene, ...more: string[]): string[] {
  const out = ["cells", ...(s.lines ? ["lines"] : []), ...more];
  return out;
}

const markReads = (s: CutScene) => [...(s.marks ? ["marks"] : []), ...(s.shaded ? ["shaded"] : [])];
const partReads = (s: CutScene) => ["parts", ...(s.apart ? ["apart"] : [])];

function searchProof(
  s: CutScene,
  q: { ask: Ask; k?: number; flip?: boolean; alike?: boolean },
): Proof {
  const reads = readsOf(s, ...markReads(s), ...(s.piece ? ["piece"] : []));
  const flip = q.flip === true;
  const ways = waysOf(s, q.k, flip, {
    keep: q.alike === true,
    enough: q.ask === "count-ways" ? Number.POSITIVE_INFINITY : 1,
  });
  if (ways.stopped) return unsolved(`the search stops at ${bounds.tries} placings`, reads);
  if (q.ask === "can-cut") return solved({ truth: ways.count > 0 }, reads);
  const { shape } = figureOf(s);
  if (q.ask === "part-size") {
    if (ways.count === 0) return unsolved(`no cut makes ${q.k} equal parts`, reads);
    return solved({ number: areaOf(shape) / q.k! }, reads);
  }
  return solved({ number: q.alike ? differentCuts(shape, ways.cuts) : ways.count }, reads);
}

/** targetOf reads the target figure of a scene that draws one. */
const targetOf = (s: CutScene): Shape => shapeOf(gridOf(s.target!, "#."), (v) => v === "#");

/** pickSearched answers by the letter of the one option its search finds right, undefined a search stopped. */
function pickSearched(
  right: readonly (boolean | undefined)[],
  reads: string[],
  what: string,
): Proof {
  if (right.includes(undefined))
    return unsolved(`the search stops at ${bounds.tries} placings`, reads);
  return pick(right, "right", (r) => (r ? "right" : "wrong"), reads, what);
}

/** isPart tells whether the figure is cut into k copies of the piece; undefined when the search stops. */
function isPart(s: CutScene, piece: Shape, k: number, flip: boolean): boolean | undefined {
  if (piece.length * k !== figureOf(s).shape.length) return false;
  const ways = waysOf(s, undefined, flip, { piece, enough: 1 });
  return ways.stopped ? undefined : ways.count > 0;
}

function drawnProof(s: CutScene, q: CutQuestion): Proof {
  const parts = partShapes(s);
  const flip = "flip" in q && q.flip === true;
  if (q.ask === "equal-parts")
    return solved(
      { truth: equalParts(s, parts, flip) },
      readsOf(s, ...partReads(s), ...markReads(s)),
    );
  if (q.ask === "can-assemble") {
    const reads = readsOf(s, ...partReads(s), "target");
    const done = assemble(parts, targetOf(s), flip);
    if (done === undefined) return unsolved(`the search stops at ${bounds.tries} placings`, reads);
    return solved({ truth: done }, reads);
  }
  if (q.ask === "fewest-colours")
    return solved({ number: fewestColours(bordering(s)) }, readsOf(s, ...partReads(s)));
  const of = letters.indexOf((q as { of: string }).of);
  return solved({ number: bordering(s)[of]!.size }, readsOf(s, ...partReads(s), "labels"));
}

function solve(
  scene: CutScene | undefined,
  question: CutQuestion,
  _givens: unknown,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const q = question;
  switch (q.ask) {
    case "area": {
      if (q.of === undefined)
        return solved({ number: areaOf(figureOf(scene).shape) }, readsOf(scene));
      const part = partShapes(scene)[letters.indexOf(q.of)]!;
      return solved({ number: areaOf(part) }, readsOf(scene, ...partReads(scene), "labels"));
    }
    case "fewest-cuts": {
      const { rows, cols } = figureOf(scene).grid;
      const cuts = q.stack ? halvings(rows) + halvings(cols) : rows * cols - 1;
      return solved({ number: cuts }, readsOf(scene));
    }
    case "fewest-squares": {
      const fewest = fewestSquares(scene, bounds.tries);
      if (fewest !== undefined) return solved({ number: fewest }, readsOf(scene));
      return unsolved(`the search stops at ${bounds.tries} placings`, readsOf(scene));
    }
    case "can-cut":
    case "part-size":
    case "count-ways":
      return searchProof(scene, q);
    case "right-cut": {
      const reads = readsOf(scene, ...markReads(scene));
      const choices = (offered?.choices ?? []) as CutScene[];
      const right = (c: CutScene) => {
        const parts = partShapes(c);
        return (q.k === undefined || parts.length === q.k) && equalParts(c, parts, q.flip === true);
      };
      return pick(
        choices,
        "right",
        (c) => (right(c) ? "right" : "wrong"),
        reads,
        "a cut into equal parts",
      );
    }
    case "makes-target": {
      const target = targetOf(scene);
      const choices = (offered?.choices ?? []) as CutScene[];
      return pickSearched(
        choices.map((c) => assemble(partShapes(c), target, q.flip === true)),
        readsOf(scene, "target"),
        "parts that cover the target",
      );
    }
    case "part-shape": {
      const choices = (offered?.choices ?? []) as PiecesScene[];
      return pickSearched(
        choices.map((c) => isPart(scene, pieceShape(c.pieces[0]!.cells), q.k, q.flip === true)),
        readsOf(scene, ...markReads(scene)),
        `the shape of each of ${q.k} equal parts`,
      );
    }
    default:
      return drawnProof(scene, q);
  }
}

/** The facts of a figure: its squares, the lines allowed, its things and grey squares, the cut and what stands beside. */
function facts(scene: CutScene): string[] {
  return (
    ["cells", "lines", "marks", "shaded", "parts", "labels", "piece", "target", "apart"] as const
  ).filter((m) => scene[m] !== undefined && scene[m] !== false);
}

/** cutSolver answers the questions of a figure on squared paper and its cuts: CutQuestion. */
export const cutSolver: Solver<CutScene, CutQuestion, Record<string, never>> = {
  name: "cut",
  kinds: ["cut"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
