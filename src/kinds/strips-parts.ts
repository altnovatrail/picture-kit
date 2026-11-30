// Folding a strip of cells: the strip, flat or folded, is a row of columns, each a stack of
// cells from the top layer down. A fold turns the part that moves over, so its stacks come
// upside down, and lays it on the part that stays, on top or underneath.

/** A column of the strip: the cells, by their place in the flat strip from 0, top layer first. */
export type Stack = readonly number[];
/** A strip, flat or folded: its columns from left to right. */
export type Strip = readonly Stack[];

export const moves = ["left", "right"] as const;
export type Move = (typeof moves)[number];
export const ways = ["over", "under"] as const;
export type Way = (typeof ways)[number];

/**
 * A half fold along the line after the strip's `line`-th column — its middle when left out —,
 * the part on the side `move` turned over onto the other part, laid on top of it ("over") or
 * underneath ("under"); a longer part that moves reaches past the end of the shorter one.
 */
export type HalfFold = { line?: number; move?: Move; way?: Way };
/**
 * A fan fold, like a fan or a zigzag: the strip parted into `fan` equal parts, each folded
 * back on the one before, so the first part stays on top ("under", each next part going
 * underneath) or at the bottom ("over", each next part laid on top).
 */
export type FanFold = { fan: number; way?: Way };
export type Fold = HalfFold | FanFold;

export function isFan(f: Fold): f is FanFold {
  return "fan" in f;
}

/** flat is a strip of n cells, not folded. */
export function flat(n: number): Strip {
  return Array.from({ length: n }, (_, i) => [i]);
}

/** lineOf is the line a half fold folds along: after so many columns. */
export function lineOf(strip: Strip, f: HalfFold): number {
  return f.line ?? strip.length / 2;
}

const upsideDown = (s: Stack | undefined): number[] => (s ? [...s].reverse() : []);

function halfFold(strip: Strip, f: HalfFold): Strip {
  const k = lineOf(strip, f);
  const over = (f.way ?? "over") === "over";
  const left = strip.slice(0, k);
  const right = strip.slice(k);
  const lay = (stays: Stack | undefined, moved: Stack | undefined): Stack => {
    const m = upsideDown(moved);
    const s = stays ?? [];
    return over ? [...m, ...s] : [...s, ...m];
  };
  if ((f.move ?? "left") === "left")
    return Array.from({ length: Math.max(left.length, right.length) }, (_, p) =>
      lay(right[p], left[k - 1 - p]),
    );
  const extra = Math.max(0, right.length - left.length);
  return Array.from({ length: left.length + extra }, (_, p) =>
    lay(left[p - extra], right[k - 1 - p + extra]),
  );
}

function fanFold(strip: Strip, f: FanFold): Strip {
  const size = strip.length / f.fan;
  const parts = Array.from({ length: f.fan }, (_, i) => i);
  if ((f.way ?? "under") === "over") parts.reverse();
  return Array.from({ length: size }, (_, p) =>
    parts.flatMap((i) =>
      i % 2 === 0 ? [...strip[i * size + p]!] : upsideDown(strip[i * size + size - 1 - p]),
    ),
  );
}

/** foldOnce folds a strip once; the check has held the fold to the strip. */
export function foldOnce(strip: Strip, f: Fold): Strip {
  return isFan(f) ? fanFold(strip, f) : halfFold(strip, f);
}

/** foldAll is the strip of n cells flat and after each fold in turn: one more strip than folds. */
export function foldAll(n: number, folds: readonly Fold[]): Strip[] {
  const out: Strip[] = [flat(n)];
  for (const f of folds) out.push(foldOnce(out[out.length - 1]!, f));
  return out;
}

/** cellsIn are the cells of some columns of a strip, in their order in the flat strip. */
export function cellsIn(strip: Strip, columns: readonly number[]): number[] {
  return columns.flatMap((c) => [...strip[c]!]).sort((a, b) => a - b);
}

/**
 * piecesAfter is how many pieces a strip comes apart into, cut across the middle of some
 * columns of it folded: every cell of those columns is cut once, so each is one cut more.
 */
export function piecesAfter(strip: Strip, columns: readonly number[]): number {
  return cellsIn(strip, columns).length + 1;
}
