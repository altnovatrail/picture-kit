import type { Board, Half, PiecesScene, Square } from "../kinds/pieces.ts";
import type { Apart, Placed, TangramScene } from "../kinds/tangram.ts";
import type { TilesScene } from "../kinds/tiles.ts";
import { oneOf, type Problems } from "../read.ts";
import { colors } from "../style.ts";
import { choicesOf } from "./choice-scenes.ts";
import {
  letters,
  noScene,
  type Offered,
  type Proof,
  type Solver,
  solved,
  unsolved,
} from "./proof.ts";
import { askOf, flagOf, sceneless } from "./question.ts";

/**
 * The questions about pieces cut from squared paper or from a tangram. A
 * piece may be laid turned and is still the same piece; flipped over, a
 * mirror image, it is the same only when the question says flip, as the
 * statement does when pieces may be turned over. Pieces of squared paper lie
 * square on square, a half square — a square cut along a diagonal — on a
 * half square; the colour of a piece is never its shape.
 *
 * - `fills-gap`: which of the options covers the gap exactly, the one that
 *   fits. In a tangram figure the gap is its missing piece and the options
 *   are its pieces apart, each with a label, the answer a text; a piece fits
 *   when it is the same piece, the parallelogram the same way round unless
 *   flip. On a floor of square tiles in a grid, its tiles plain, the gap is
 *   its empty places and the options the task's picture options, pieces
 *   scenes of one piece each with no board, the answer a letter. None or two
 *   options that fit have no answer.
 * - `how-many-cover`: how many copies of the one piece of a scene of pieces
 *   cover its board with no gap and no overlap, a number; a board they
 *   cannot cover has no answer. The search tries every way to lay the
 *   copies, and runs on a board of at most 36 squares.
 * - `which-piece-covers`: the one piece, of three to six labelled pieces and
 *   a board of at most 36 squares, whose copies, as many as it takes, cover
 *   the board with no gap and no overlap, as a text, its label. Every way to
 *   lay the copies of each piece is tried. No such piece has no answer; two or
 *   more, two pieces of one shape among them, have no proof, their labels the
 *   candidates. An option may be a text no label is, as "None of them".
 * - `most-copies`: the most copies of the one piece that lie on the board
 *   along its lines with no overlap, squares left bare allowed, a number. The
 *   board has at most 49 squares, and board and piece hold no half squares.
 *   The squares of the board shared by those of the piece, the rest dropped,
 *   are the bound: the search tries to lay that many, then one fewer, until
 *   it can; past 2 000 000 placings in all it stops, and there is no proof. 6
 *   rows of 6 and a strip of 4 give 8, though the bound is 9. Refused too: a
 *   piece that fits the board in no place.
 * - `fewest-hits`: the fewest squares of the board to hit so that the one
 *   piece, wherever it lies along the lines, turned too, lies on a hit square,
 *   a number; with `want` "free" the most squares that can be left so, all the
 *   others, which is how many can be coloured with no place of the piece all
 *   coloured; "hit", as when it is left out, asks for the hits. The board has
 *   at most 36 squares, and board and piece hold no half squares. Every way to
 *   hit is tried, from as many hits as there are places found with no square in
 *   common; past 2 000 000 steps there is no proof. 4 rows of 5 and a strip of
 *   3 give 6. Refused too: a piece that fits the board in no place.
 * - `which-pair`: the two pieces, of a scene of labelled pieces and a board,
 *   that together cover the board with no gap and no overlap, as a text,
 *   their labels in the order of the scene joined by "and": "A and B". Every
 *   pair is tried, and none or two pairs that cover it have no answer.
 * - `left-over`: the one piece, of three to six labelled pieces and a board
 *   of at most 36 squares, that is not needed: all the others, each used
 *   once, cover the board with no gap and no overlap, as a text, its label.
 *   Each piece is left out in turn and every way to lay the others tried. No
 *   piece that can be left over has no answer; two or more, two pieces of one
 *   shape among them, have no proof, their labels the candidates.
 * - `odd-one-out`: the one piece, of three labelled pieces or more, whose
 *   shape is not that of the others, which all have one shape, as a text,
 *   its label; otherwise no answer. Pieces of more than one colour are
 *   refused unless the question says anyColor, as the statement does when
 *   the colour does not count.
 *
 * Every question reads every piece, and the board or the gap. None takes
 * givens.
 */
export type PiecesQuestion =
  | { ask: "fills-gap"; flip?: boolean }
  | { ask: "how-many-cover"; flip?: boolean }
  | { ask: "which-piece-covers"; flip?: boolean }
  | { ask: "most-copies"; flip?: boolean }
  | { ask: "fewest-hits"; flip?: boolean; want?: "hit" | "free" }
  | { ask: "which-pair"; flip?: boolean }
  | { ask: "left-over"; flip?: boolean }
  | { ask: "odd-one-out"; flip?: boolean; anyColor?: boolean };

/** The givens of pieces: none. */
export type PiecesGivens = Record<string, never>;

type Scene = PiecesScene | TangramScene | TilesScene;

const members = {
  "fills-gap": ["flip"],
  "how-many-cover": ["flip"],
  "which-piece-covers": ["flip"],
  "most-copies": ["flip"],
  "fewest-hits": ["flip", "want"],
  "which-pair": ["flip"],
  "left-over": ["flip"],
  "odd-one-out": ["flip", "anyColor"],
} as const;

/** The largest board how-many-cover, which-piece-covers and left-over lay pieces on, in squares. */
const mostCovered = 36;
/** The most pieces left-over tries to leave out, and which-piece-covers to lay, one by one. */
const mostLeft = 6;
/** The largest board most-copies lays pieces on, in squares. */
const mostPacked = 49;

/** The most placings most-copies tries, and the most steps of fewest-hits. */
export const bounds = { tries: 2_000_000 };

// A shape is a set of quarters of squares: each square is cut along both diagonals into its top,
// right, bottom and left quarter, so that a half square is two quarters and a turned or flipped
// shape is again a set of quarters on the same squares.

/** A quarter: [row, column, side], the side 0 top, 1 right, 2 bottom, 3 left. */
type Quarter = [number, number, number];
type Shape = Quarter[];

const quartersOf: Record<Half | "full", number[]> = {
  full: [0, 1, 2, 3],
  nw: [0, 3],
  ne: [0, 1],
  sw: [2, 3],
  se: [1, 2],
};

/** shapeOf reads the squares of a piece as its quarters. */
export function shapeOf(cells: readonly Square[]): Shape {
  return cells.flatMap((s) => quartersOf[s[2] ?? "full"].map((q): Quarter => [s[0], s[1], q]));
}

function boardShape(board: Board): Shape {
  if (board.cells) return shapeOf(board.cells);
  const out: Square[] = [];
  for (let r = 0; r < board.rows!; r++) for (let c = 0; c < board.cols!; c++) out.push([r, c]);
  return shapeOf(out);
}

const order = (a: Quarter, b: Quarter) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const keyOf = (q: Quarter) => `${q[0]},${q[1]},${q[2]}`;

/** normal moves a shape so that its top row and left column are 0, and sorts its quarters. */
function normal(shape: Shape): Shape {
  const r0 = Math.min(...shape.map((q) => q[0]));
  const c0 = Math.min(...shape.map((q) => q[1]));
  return shape.map((q): Quarter => [q[0] - r0, q[1] - c0, q[2]]).sort(order);
}

const turned = (shape: Shape): Shape => shape.map((q): Quarter => [q[1], -q[0], (q[2] + 1) % 4]);
const mirrored = (shape: Shape): Shape =>
  shape.map((q): Quarter => [q[0], -q[1], q[2] % 2 === 1 ? 4 - q[2] : q[2]]);

/** poses lists the different ways a shape lies, each normal: turned, and flipped too if flip. */
function poses(shape: Shape, flip: boolean): Shape[] {
  const out = new Map<string, Shape>();
  for (const start of flip ? [shape, mirrored(shape)] : [shape]) {
    let s = start;
    for (let k = 0; k < 4; k++) {
      const n = normal(s);
      out.set(n.map(keyOf).join(" "), n);
      s = turned(s);
    }
  }
  return [...out.values()];
}

/** sameShape tells whether a shape lies as another, turned, and flipped too if flip. */
function sameShape(a: Shape, b: Shape, flip: boolean): boolean {
  if (a.length !== b.length) return false;
  const target = normal(b).map(keyOf).join(" ");
  return poses(a, flip).some((p) => p.map(keyOf).join(" ") === target);
}

/**
 * cover tells whether copies of the pieces, each of its poses, lay on the board with no gap and
 * no overlap: the first quarter still bare, in the order of rows, columns and sides, is always a
 * piece's own first quarter, so every way of laying is tried once. counts says how many of each
 * piece to lay, or undefined for as many as it takes: what is bare then says all that is left to
 * do, and a rest found hopeless is not tried again.
 */
function cover(board: Shape, pieces: readonly Shape[][], counts?: number[]): boolean {
  const bare = new Set(board.map(keyOf));
  const sorted = [...board].sort(order);
  const left = counts ? [...counts] : undefined;
  const hopeless = new Set<string>();
  const lay = (): boolean => {
    const first = sorted.find((q) => bare.has(keyOf(q)));
    if (!first) return !left || left.every((k) => k === 0);
    const rest = left ? "" : sorted.map((q) => (bare.has(keyOf(q)) ? 1 : 0)).join("");
    if (hopeless.has(rest)) return false;
    for (let i = 0; i < pieces.length; i++) {
      if (left && left[i] === 0) continue;
      for (const pose of pieces[i]!) {
        const a = pose[0]!;
        if (a[2] !== first[2]) continue;
        const at = pose.map((q) => keyOf([q[0] - a[0] + first[0], q[1] - a[1] + first[1], q[2]]));
        if (!at.every((k) => bare.has(k))) continue;
        for (const k of at) bare.delete(k);
        if (left) left[i]!--;
        const done = lay();
        if (left) left[i]!++;
        for (const k of at) bare.add(k);
        if (done) return true;
      }
    }
    if (!left) hopeless.add(rest);
    return false;
  };
  return lay();
}

/** squaresIn lists the squares of a shape of whole squares, row by row. */
const squaresIn = (shape: Shape): [number, number][] =>
  shape.filter((q) => q[2] === 0).map((q): [number, number] => [q[0], q[1]]);

/**
 * placesOn lists the ways a piece of whole squares lies on a board: for each square of the board,
 * in order, the squares covered by each copy whose first square it is, all by their number.
 */
function placesOn(board: Shape, piece: Shape, flip: boolean): number[][][] {
  const squares = squaresIn([...board].sort(order));
  const numbers = new Map(squares.map(([r, c], i) => [`${r},${c}`, i]));
  const lies = poses(piece, flip).map(squaresIn);
  return squares.map(([r, c]) =>
    lies.flatMap((pose) => {
      const [r0, c0] = pose[0]!;
      const at = pose.map(([y, x]) => numbers.get(`${y - r0 + r},${x - c0 + c}`));
      return at.includes(undefined) ? [] : [at as number[]];
    }),
  );
}

/**
 * mostCopies is the most copies that lie on a board with no overlap, by the places of each square:
 * it tries the bound of the count, then one fewer. The first square left is covered by a copy that
 * begins there, or left bare while bare squares may be spent; what is left with so many to spend
 * and found hopeless is not tried again. undefined when it stops at `tries` placings.
 */
function mostCopies(
  places: readonly number[][][],
  size: number,
  tries: number,
): number | undefined {
  const taken = places.map(() => false);
  /** For the squares taken, as a sum of powers of 2, the most bare squares that were not enough. */
  const hopeless = new Map<number, number>();
  let laid = 0;
  const lay = (left: number, spare: number, key: number): boolean => {
    if (left === 0) return true;
    if (spare <= (hopeless.get(key) ?? -1)) return false;
    const first = taken.indexOf(false);
    for (const at of places[first]!) {
      if (++laid > tries) return false;
      if (at.some((k) => taken[k])) continue;
      for (const k of at) taken[k] = true;
      const done = lay(
        left - 1,
        spare,
        at.reduce((sum, k) => sum + 2 ** k, key),
      );
      for (const k of at) taken[k] = false;
      if (done) return true;
    }
    if (spare > 0) {
      taken[first] = true;
      const done = lay(left, spare - 1, key + 2 ** first);
      taken[first] = false;
      if (done) return true;
    }
    hopeless.set(key, spare);
    return false;
  };
  for (let n = Math.floor(places.length / size); ; n--) {
    if (lay(n, places.length - n * size, 0)) return n;
    if (laid > tries) return undefined;
  }
}

/** Some squares of a board of 36 at most, a bit for each, halved for numbers hold no more bits. */
type Bits = readonly [number, number];
const halfBits = 18;
const bitOf = (k: number): Bits => (k < halfBits ? [1 << k, 0] : [0, 1 << (k - halfBits)]);

/**
 * fewestHits is the fewest squares that touch every place of a piece, each place a list of squares
 * by number. It tries the count of places found apart from one another, then one more, until so many
 * hits are enough. The place with the fewest squares left to hit is hit next, each of its squares in
 * turn; a square once tried is left alone after it. undefined when it stops at `tries` steps.
 */
function fewestHits(
  places: readonly (readonly number[])[],
  size: number,
  tries: number,
): number | undefined {
  const squares = Array.from({ length: size }, (_, k) => bitOf(k));
  /** What is still to hit: the places with so many squares that may be hit, by that count. */
  type Still = readonly (readonly Bits[])[];
  const most = places[0]!.length;
  const all: Still = Array.from({ length: most + 1 }, (_, n) =>
    n < most
      ? []
      : places.map((at): Bits => {
          const sum = (half: 0 | 1) => at.reduce((bits, k) => bits | squares[k]![half], 0);
          return [sum(0), sum(1)];
        }),
  );
  let steps = 0;
  const apart = (still: Still) => {
    let [low, high, count] = [0, 0, 0];
    for (const some of still)
      for (const at of some) {
        if ((at[0] & low) | (at[1] & high)) continue;
        low |= at[0];
        high |= at[1];
        count++;
      }
    return count;
  };
  const hit = (still: Still, more: number): boolean => {
    const next = still.find((some) => some.length > 0)?.[0];
    if (!next) return true;
    if (++steps > tries || apart(still) > more) return false;
    let now = still;
    for (const [low, high] of squares) {
      if (!((next[0] & low) | (next[1] & high))) continue;
      const on = (at: Bits) => ((at[0] & low) | (at[1] & high)) !== 0;
      const off = now.map((some) => some.filter((at) => !on(at)));
      if (hit(off, more - 1)) return true;
      now = off.map((some, n) => [
        ...some,
        ...(now[n + 1] ?? []).filter(on).map((at): Bits => [at[0] & ~low, at[1] & ~high]),
      ]);
    }
    return false;
  };
  for (let n = apart(all); ; n++) {
    if (hit(all, n)) return n;
    if (steps > tries) return undefined;
  }
}

const isPieces = (scene: Scene): scene is PiecesScene => scene.kind === "pieces";
const isTangram = (scene: Scene): scene is TangramScene => scene.kind === "tangram";

/** The only piece of a tangram whose mirror image no turn gives. */
const handed = "parallelogram";

function fitsGap(gap: Placed, piece: Apart, flip: boolean): boolean {
  if (gap.piece !== piece.piece) return false;
  return flip || gap.piece !== handed || (gap.flip === true) === (piece.flip === true);
}

/** holeOf is the shape of the empty places of a floor of tiles in a grid. */
function holeOf(scene: TilesScene): Shape {
  const cols = scene.columns ?? 3;
  return shapeOf(
    scene.tiles.flatMap((t, i): Square[] => (t.empty ? [[Math.floor(i / cols), i % cols]] : [])),
  );
}

function checkLabels(
  labels: readonly (string | undefined)[],
  list_: string,
  ask: string,
  problems: Problems,
): void {
  const bare = labels.indexOf(undefined);
  if (bare >= 0) problems.push(`${list_}[${bare}].label: ${ask} names a piece by its label`);
  else if (new Set(labels).size < labels.length)
    problems.push(`${list_}: ${ask} names a piece by its label, and two pieces share one`);
}

/** onePiece refuses a picture option that is not one piece with no board. */
export function onePiece(o: PiecesScene, path: string, problems: Problems): void {
  if (o.pieces.length !== 1) problems.push(`${path}.pieces: an option is one piece`);
  if (o.board !== undefined) problems.push(`${path}.board: an option is a piece with no board`);
}

function checkTiles(scene: TilesScene, offered: Offered | undefined, problems: Problems): void {
  if (scene.shape !== "square" || scene.layout !== "grid")
    problems.push("scene: fills-gap reads a floor of square tiles in a grid");
  const plain = ["fill", "empty"];
  scene.tiles.forEach((t, i) => {
    for (const m of Object.keys(t))
      if (!plain.includes(m))
        problems.push(`tiles[${i}].${m}: fills-gap reads a floor of plain tiles and its gap`);
  });
  if (!scene.tiles.some((t) => t.empty))
    problems.push("tiles: fills-gap needs the gap, empty places of the floor");
  choicesOf(offered, "fills-gap", "pieces", onePiece, problems);
}

function checkFor(
  ask: string,
  scene: Scene,
  offered: Offered | undefined,
  q: Record<string, unknown>,
) {
  const problems: Problems = [];
  if (ask === "fills-gap") {
    if (isPieces(scene)) {
      problems.push("scene.kind: fills-gap reads a tangram figure or a floor of tiles");
      return problems;
    }
    if (!isTangram(scene)) {
      checkTiles(scene, offered, problems);
      return problems;
    }
    if ((offered?.choices ?? []).length > 0)
      problems.push("choices: fills-gap on a tangram figure reads its pieces apart, labelled");
    const gaps = (scene.pieces ?? []).filter((p) => p.missing).length;
    if (gaps !== 1) problems.push(`pieces: fills-gap needs exactly one missing piece, not ${gaps}`);
    const apart = scene.apart ?? [];
    if (apart.length < 2) problems.push("apart: fills-gap needs two pieces apart or more");
    else
      checkLabels(
        apart.map((p) => p.label),
        "apart",
        ask,
        problems,
      );
    return problems;
  }
  if (!isPieces(scene)) {
    problems.push(`scene.kind: ${ask} reads a scene of pieces`);
    return problems;
  }
  const pieces = scene.pieces;
  const labels = pieces.map((p) => p.label);
  if (ask === "how-many-cover") {
    if (pieces.length !== 1) problems.push("pieces: how-many-cover counts copies of one piece");
    if (!scene.board) problems.push("board: how-many-cover needs the board to cover");
    else if (boardShape(scene.board).length > 4 * mostCovered)
      problems.push(
        `board: how-many-cover lays copies on a board of at most ${mostCovered} squares`,
      );
  }
  if (ask === "most-copies" || ask === "fewest-hits") {
    const packs = ask === "most-copies";
    const most = packs ? mostPacked : mostCovered;
    const lays = packs ? "lays copies" : "hits a piece";
    if (pieces.length !== 1)
      problems.push(
        `pieces: ${packs ? "most-copies lays copies of" : "fewest-hits reads"} one piece`,
      );
    if (!scene.board)
      problems.push(`board: ${ask} needs the board to lay the ${packs ? "copies" : "piece"} on`);
    if (problems.length > 0) return problems;
    const [board, piece] = [boardShape(scene.board!), shapeOf(pieces[0]!.cells)];
    if (scene.board!.cells?.some((s) => s[2]))
      problems.push(`board.cells: ${ask} reads whole squares, and one is a half`);
    if (pieces[0]!.cells.some((s) => s[2]))
      problems.push(`pieces[0].cells: ${ask} reads whole squares, and one is a half`);
    if (board.length > 4 * most)
      problems.push(`board: ${ask} ${lays} on a board of at most ${most} squares`);
    if (problems.length > 0) return problems;
    if (placesOn(board, piece, q.flip === true).every((p) => p.length === 0))
      problems.push("pieces[0]: fits the board in no place");
  }
  if (ask === "which-piece-covers") {
    if (pieces.length < 3 || pieces.length > mostLeft)
      problems.push(`pieces: which-piece-covers reads three to six pieces, not ${pieces.length}`);
    if (!scene.board) problems.push("board: which-piece-covers needs the board to cover");
    else if (boardShape(scene.board).length > 4 * mostCovered)
      problems.push(
        `board: which-piece-covers lays copies on a board of at most ${mostCovered} squares`,
      );
    checkLabels(labels, "pieces", ask, problems);
  }
  if (ask === "which-pair") {
    if (pieces.length < 2) problems.push("pieces: which-pair needs two pieces or more");
    if (!scene.board) problems.push("board: which-pair needs the board the two pieces cover");
    checkLabels(labels, "pieces", ask, problems);
  }
  if (ask === "left-over") {
    if (pieces.length < 3 || pieces.length > mostLeft)
      problems.push(`pieces: left-over reads three to six pieces, not ${pieces.length}`);
    if (!scene.board) problems.push("board: left-over needs the board the other pieces cover");
    else if (boardShape(scene.board).length > 4 * mostCovered)
      problems.push(`board: left-over lays pieces on a board of at most ${mostCovered} squares`);
    checkLabels(labels, "pieces", ask, problems);
  }
  if (ask === "odd-one-out") {
    if (pieces.length < 3) problems.push("pieces: odd-one-out needs three pieces or more");
    checkLabels(labels, "pieces", ask, problems);
    const first = pieces[0]!.color;
    const other = pieces.findIndex((p) => p.color !== first);
    if (other >= 0 && q.anyColor !== true)
      problems.push(
        `pieces[${other}].color: is ${colors[pieces[other]!.color].word}, not ${colors[first].word}; a piece of another colour stands out, unless the question says anyColor`,
      );
  }
  return problems;
}

function check(
  question: unknown,
  givens: unknown,
  scene: Scene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  if (givens !== undefined) problems.push(`givens: ${read.ask} takes none`);
  flagOf(read.q.flip, "question.flip", problems);
  flagOf(read.q.anyColor, "question.anyColor", problems);
  if (read.q.want !== undefined) oneOf(read.q.want, ["hit", "free"], "question.want", problems);
  if (scene) problems.push(...checkFor(read.ask, scene, offered, read.q));
  else sceneless(read.ask, "a scene of pieces, a tangram or a floor of tiles", problems);
  return problems;
}

/** fitting proves the one option that fits the gap; none, or two or more, have no answer. */
function fitting(fit: readonly string[], reads: string[], value: "text" | "letter"): Proof {
  if (fit.length === 1)
    return solved(value === "text" ? { text: fit[0]! } : { letter: fit[0]! }, reads);
  if (fit.length === 0) return unsolved("no option fills the gap exactly", reads);
  return unsolved(`${fit.join(" and ")} all fill the gap exactly`, reads);
}

function solve(
  scene: Scene | undefined,
  question: PiecesQuestion,
  _givens: PiecesGivens,
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const flip = question.flip === true;
  if (isTangram(scene)) {
    const figure = scene.pieces ?? [];
    const apart = scene.apart ?? [];
    const gap = figure.find((p) => p.missing)!;
    const reads = [...figure.map((_, i) => `pieces[${i}]`), ...apart.map((_, j) => `apart[${j}]`)];
    const fit = apart.filter((p) => fitsGap(gap, p, flip)).map((p) => p.label!);
    return fitting(fit, reads, "text");
  }
  if (!isPieces(scene)) {
    const hole = holeOf(scene);
    const reads = scene.tiles.map((_, i) => `tiles[${i}]`);
    const fit = ((offered?.choices ?? []) as PiecesScene[]).flatMap((o, i) =>
      sameShape(shapeOf(o.pieces[0]!.cells), hole, flip) ? [letters[i]!] : [],
    );
    return fitting(fit, reads, "letter");
  }
  const shapes = scene.pieces.map((p) => shapeOf(p.cells));
  const reads = [...scene.pieces.map((_, i) => `pieces[${i}]`), ...(scene.board ? ["board"] : [])];
  const labels = scene.pieces.map((p) => p.label!);
  switch (question.ask) {
    case "how-many-cover": {
      const board = boardShape(scene.board!);
      const piece = shapes[0]!;
      if (board.length % piece.length !== 0 || !cover(board, [poses(piece, flip)]))
        return unsolved("copies of the piece cannot cover the board with no gap", reads);
      return solved({ number: board.length / piece.length }, reads);
    }
    case "most-copies": {
      const places = placesOn(boardShape(scene.board!), shapes[0]!, flip);
      const number = mostCopies(places, squaresIn(shapes[0]!).length, bounds.tries);
      if (number === undefined)
        return unsolved(`the search stops at ${bounds.tries} placings`, reads);
      return solved({ number }, reads);
    }
    case "fewest-hits": {
      const places = placesOn(boardShape(scene.board!), shapes[0]!, flip);
      const hits = fewestHits(places.flat(), places.length, bounds.tries);
      if (hits === undefined) return unsolved(`the search stops at ${bounds.tries} steps`, reads);
      return solved({ number: question.want === "free" ? places.length - hits : hits }, reads);
    }
    case "which-piece-covers": {
      const board = boardShape(scene.board!);
      const covers = labels.filter(
        (_, i) => board.length % shapes[i]!.length === 0 && cover(board, [poses(shapes[i]!, flip)]),
      );
      if (covers.length === 1) return solved({ text: covers[0]! }, reads);
      if (covers.length === 0)
        return unsolved("copies of no one piece cover the board with no gap", reads);
      return unsolved(
        `copies of ${covers.join(", ")} each cover the board`,
        reads,
        covers.map((text) => ({ text })),
      );
    }
    case "which-pair": {
      const board = boardShape(scene.board!);
      const pairs: string[] = [];
      shapes.forEach((a, i) => {
        shapes.forEach((b, j) => {
          if (j <= i || a.length + b.length !== board.length) return;
          if (cover(board, [poses(a, flip), poses(b, flip)], [1, 1]))
            pairs.push(`${labels[i]} and ${labels[j]}`);
        });
      });
      if (pairs.length === 1) return solved({ text: pairs[0]! }, reads);
      if (pairs.length === 0) return unsolved("no two pieces cover the board with no gap", reads);
      return unsolved(`${pairs.join("; ")} each cover the board`, reads);
    }
    case "left-over": {
      const board = boardShape(scene.board!);
      const area = shapes.reduce((sum, s) => sum + s.length, 0);
      const spare = labels.filter((_, i) => {
        if (area - shapes[i]!.length !== board.length) return false;
        const others = shapes.filter((_, j) => j !== i);
        return cover(
          board,
          others.map((s) => poses(s, flip)),
          others.map(() => 1),
        );
      });
      if (spare.length === 1) return solved({ text: spare[0]! }, reads);
      if (spare.length === 0)
        return unsolved("no piece can be left over: the others never cover the board", reads);
      return unsolved(
        `${spare.join(", ")} can each be left over`,
        reads,
        spare.map((text) => ({ text })),
      );
    }
    default: {
      const kinds: number[][] = [];
      shapes.forEach((s, i) => {
        const same = kinds.find((k) => sameShape(shapes[k[0]!]!, s, flip));
        if (same) same.push(i);
        else kinds.push([i]);
      });
      const odd = kinds.length === 2 ? kinds.find((k) => k.length === 1) : undefined;
      if (odd) return solved({ text: labels[odd[0]!]! }, reads);
      if (kinds.length === 1) return unsolved("every piece has the same shape", reads);
      const each = kinds.map((k) => k.map((i) => labels[i]).join(" ")).join("; ");
      return unsolved(
        `the pieces have ${kinds.length} shapes (${each}); no one piece alone differs`,
        reads,
      );
    }
  }
}

/**
 * The facts of a scene of pieces are its pieces and its board; of a tangram, the pieces of its
 * figure and those apart; of a floor of tiles, its tiles and its centre.
 */
function facts(scene: Scene): string[] {
  if (isPieces(scene))
    return [...scene.pieces.map((_, i) => `pieces[${i}]`), ...(scene.board ? ["board"] : [])];
  if (isTangram(scene))
    return [
      ...(scene.pieces ?? []).map((_, i) => `pieces[${i}]`),
      ...(scene.apart ?? []).map((_, j) => `apart[${j}]`),
    ];
  return [...scene.tiles.map((_, i) => `tiles[${i}]`), ...(scene.centre ? ["centre"] : [])];
}

/** piecesSolver fits pieces of squared paper and of a tangram: the questions of PiecesQuestion. */
export const piecesSolver: Solver<Scene, PiecesQuestion, PiecesGivens> = {
  name: "pieces",
  kinds: ["pieces", "tangram", "tiles"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
