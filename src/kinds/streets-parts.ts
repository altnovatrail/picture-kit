// The streets of a grid as a walker reads them: which crossing a step leads to from each, along a
// street that is there, open, and not one way against the step; and how far each crossing is.

/** A crossing: its column from the left and its row from the top, both from 0. */
export type At = [number, number];
/** A piece of street between two neighbouring crossings. */
export type Street = [At, At];

/** keyOf names a crossing. */
export function keyOf(at: At): string {
  return `${at[0]},${at[1]}`;
}

/** pieceOf names a piece of street, the same whichever end comes first. */
export function pieceOf(a: At, b: At): string {
  const [p, q] = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? [a, b] : [b, a];
  return `${keyOf(p)}-${keyOf(q)}`;
}

/** isStreet tells a piece of street, two crossings, from one crossing. */
export function isStreet(at: At | Street): at is Street {
  return Array.isArray(at[0]);
}

/**
 * The ways a walker may go: each crossing by its index, row by row from the
 * top left, with the indexes one step leads to; and every piece of street
 * that is there, open or closed.
 */
export type Walks = {
  cols: number;
  rows: number;
  next: number[][];
  pieces: Set<string>;
};

export type Streets = {
  cols: number;
  rows: number;
  missing?: Street[];
  closed?: Street[];
  oneway?: Street[];
};

export function indexOf(cols: number, at: At): number {
  return at[1] * cols + at[0];
}

export function atOf(cols: number, i: number): At {
  return [i % cols, Math.floor(i / cols)];
}

/**
 * walksOf finds where each step may go: to a neighbouring crossing, along a
 * piece of street that is not missing, not closed, and if one way, only
 * from its first crossing to its second.
 */
export function walksOf(s: Streets): Walks {
  const missing = new Set((s.missing ?? []).map(([a, b]) => pieceOf(a, b)));
  const closed = new Set((s.closed ?? []).map(([a, b]) => pieceOf(a, b)));
  const against = new Set((s.oneway ?? []).map(([a, b]) => `${keyOf(b)}>${keyOf(a)}`));
  const pieces = new Set<string>();
  const next: number[][] = [];
  for (let i = 0; i < s.cols * s.rows; i++) {
    const at = atOf(s.cols, i);
    const ways: number[] = [];
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ] as const) {
      const to: At = [at[0] + dx, at[1] + dy];
      if (to[0] < 0 || to[1] < 0 || to[0] >= s.cols || to[1] >= s.rows) continue;
      const piece = pieceOf(at, to);
      if (missing.has(piece)) continue;
      pieces.add(piece);
      if (closed.has(piece) || against.has(`${keyOf(at)}>${keyOf(to)}`)) continue;
      ways.push(indexOf(s.cols, to));
    }
    next.push(ways);
  }
  return { cols: s.cols, rows: s.rows, next, pieces };
}

/** distancesFrom is how many pieces of street the shortest walk from a crossing takes to each, or -1. */
export function distancesFrom(walks: Walks, from: number): number[] {
  const far = walks.next.map(() => -1);
  far[from] = 0;
  const todo = [from];
  for (let i = 0; i < todo.length; i++) {
    const here = todo[i]!;
    for (const to of walks.next[here]!)
      if (far[to] === -1) {
        far[to] = far[here]! + 1;
        todo.push(to);
      }
  }
  return far;
}
