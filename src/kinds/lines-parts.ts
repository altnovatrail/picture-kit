// The reckoning of points and lines: where points stand in a row, where drawn lines cross, the
// ways to fill slots so that lines add up, and the ways to move points' names that keep every
// line a line. Places are in squares of the picture's grid; a test of "on a line" allows only the
// error of floating point, so that a point drawn near a line, and not on it, is never taken for one.

/** A place in squares: x to the right, y down. */
export type XY = { x: number; y: number };

/** The error of floating point a test of places allows: far below what any picture shows. */
export const exact = 1e-6;

export function distance(a: XY, b: XY): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** cross is twice the signed area of the triangle a, b, c: 0 when c is in a row with a and b. */
function cross(a: XY, b: XY, c: XY): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

/** offLine is how far p lies from the straight line through a and b, both ways without end. */
export function offLine(a: XY, b: XY, p: XY): number {
  return Math.abs(cross(a, b, p)) / distance(a, b);
}

/** along is where p falls along the line from a to b: 0 at a, 1 at b. */
export function along(a: XY, b: XY, p: XY): number {
  const d = distance(a, b);
  return ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (d * d);
}

/** offSegment is how far p lies from the segment from a to b. */
export function offSegment(a: XY, b: XY, p: XY): number {
  const t = Math.max(0, Math.min(1, along(a, b, p)));
  return distance(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
}

/** meeting is where the segments a–b and c–d cross, strictly between the ends of both. */
export function meeting(a: XY, b: XY, c: XY, d: XY): XY | undefined {
  const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
  if (Math.abs(den) < exact) return undefined;
  const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den;
  const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / den;
  if (t <= exact || t >= 1 - exact || u <= exact || u >= 1 - exact) return undefined;
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
}

/**
 * rowsOf is every row the points make: each greatest set of at least least points on one
 * straight line, as their indices in order. Every pair of points is tried once.
 */
export function rowsOf(points: readonly XY[], least: number): number[][] {
  const seen = new Set<string>();
  const rows: number[][] = [];
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++) {
      const row = points.flatMap((p, k) =>
        offLine(points[i]!, points[j]!, p) <= exact ? [k] : [],
      );
      const key = row.join(",");
      if (row.length < least || seen.has(key)) continue;
      seen.add(key);
      rows.push(row);
    }
  return rows;
}

// --- filling slots so that lines add up --------------------------------------------------------

/**
 * A puzzle of slots: the value each slot shows, or undefined where it is open; the lines, each
 * the slots on it and the sum it adds up to, or undefined for the sum all such lines share; that
 * shared sum when it is known; and the cards the open slots take, each once, if any.
 */
export type Puzzle = {
  values: readonly (number | undefined)[];
  lines: readonly { slots: readonly number[]; sum?: number }[];
  shared?: number;
  pool?: readonly number[];
};

/** A filling is a value for every slot, and the shared sum it gives, if any line shares one. */
export type Filling = { values: number[]; shared?: number };

/** boundOf is the most an open slot may hold with no pool: the least known sum of its lines. */
export function boundOf(p: Puzzle, slot: number): number | undefined {
  const sums = p.lines.flatMap((l) =>
    l.slots.includes(slot) ? [l.sum ?? p.shared ?? Number.NaN] : [],
  );
  const known = sums.filter((s) => !Number.isNaN(s));
  return known.length > 0 ? Math.min(...known) : undefined;
}

/**
 * sharedKnown is the sum the lines with no sum of their own share, as a puzzle tells it before any
 * slot is filled: the shared sum given, or the sum of such a line whose slots all show numbers.
 */
export function sharedKnown(p: Puzzle): number | undefined {
  if (p.shared !== undefined) return p.shared;
  const full = p.lines.find(
    (l) => l.sum === undefined && l.slots.every((i) => p.values[i] !== undefined),
  );
  return full?.slots.reduce((s, i) => s + p.values[i]!, 0);
}

/**
 * fillings tries every way to fill the open slots, slot by slot, the slot that closes a line
 * soonest first, pruning a line that passes its sum; visit sees each filling under which every
 * line adds up. With no pool, an open slot takes each whole number from 0 to the least known sum
 * of its lines. It stops after tries tries and says whether it stopped.
 */
export function fillings(p: Puzzle, tries: number, visit: (f: Filling) => void): boolean {
  const values = p.values.map((v) => v ?? 0);
  const open = p.values.flatMap((v, i) => (v === undefined ? [i] : []));
  const on = p.values.map((_, i) => p.lines.flatMap((l, k) => (l.slots.includes(i) ? [k] : [])));
  const total = p.lines.map((l) => l.slots.reduce((s, i) => s + values[i]!, 0));
  const empty = p.lines.map((l) => l.slots.filter((i) => p.values[i] === undefined).length);
  const order = orderOf(p, open, empty);
  const used = p.pool?.map(() => false);
  let shared = sharedKnown(p);
  let left = tries;
  let stopped = false;
  const fits = (k: number) => {
    const want = p.lines[k]!.sum ?? shared;
    if (want === undefined) return true;
    return empty[k] === 0 ? total[k] === want : total[k]! <= want;
  };
  // With the shared sum unknown, the first line of it that fills up sets it.
  const settle = (lines: readonly number[]) => {
    if (shared !== undefined) return;
    const full = lines.find((k) => empty[k] === 0 && p.lines[k]!.sum === undefined);
    if (full !== undefined) shared = total[full];
  };
  const put = (i: number, v: number, sign: 1 | -1) => {
    values[i] = sign === 1 ? v : 0;
    for (const k of on[i]!) {
      total[k]! += sign * v;
      empty[k]! -= sign;
    }
  };
  const choicesOf = (i: number): [number, number | undefined][] => {
    const pool = p.pool;
    if (pool)
      return pool.flatMap((card, c): [number, number | undefined][] =>
        used![c] || pool.slice(0, c).some((d, b) => !used![b] && d === card) ? [] : [[card, c]],
      );
    const most = boundOf({ ...p, ...(shared === undefined ? {} : { shared }) }, i) ?? 0;
    return Array.from({ length: most + 1 }, (_, v): [number, number | undefined] => [v, undefined]);
  };
  const go = (at: number): void => {
    if (at === order.length) {
      visit({ values: [...values], ...(shared === undefined ? {} : { shared }) });
      return;
    }
    const i = order[at]!;
    for (const [v, c] of choicesOf(i)) {
      if (--left < 0) {
        stopped = true;
        return;
      }
      put(i, v, 1);
      if (c !== undefined) used![c] = true;
      const before = shared;
      settle(on[i]!);
      if (on[i]!.every((k) => fits(k))) go(at + 1);
      shared = before;
      if (c !== undefined) used![c] = false;
      put(i, v, -1);
      if (stopped) return;
    }
  };
  // A line with no open slot adds up from the start, or never.
  if (p.lines.every((_, k) => empty[k]! > 0 || fits(k))) go(0);
  return stopped;
}

/** orderOf puts the open slots in the order the search fills them: lines closed soonest first. */
function orderOf(p: Puzzle, open: readonly number[], empty: readonly number[]): number[] {
  const left = [...empty];
  const todo = new Set(open);
  const order: number[] = [];
  while (todo.size > 0) {
    let best = -1;
    let score = Number.POSITIVE_INFINITY;
    for (const i of todo) {
      const lines = p.lines.flatMap((l, k) => (l.slots.includes(i) ? [left[k]!] : []));
      const s = lines.length > 0 ? Math.min(...lines) : Number.POSITIVE_INFINITY;
      if (s < score) {
        score = s;
        best = i;
      }
    }
    if (best < 0) best = Math.min(...todo);
    order.push(best);
    todo.delete(best);
    p.lines.forEach((l, k) => {
      if (l.slots.includes(best)) left[k]!--;
    });
  }
  return order;
}

// --- moving the names among the points ---------------------------------------------------------

/**
 * relabellings counts the ways to move the points among their places so that the points of each
 * line stay the points of a line — the picture as it is counted too. It assigns the points one by
 * one, a point only to a place on as many lines, and drops an assignment as soon as two points of
 * a line land on no line together. It stops after tries tries and says whether it stopped.
 */
export function relabellings(
  count: number,
  lines: readonly (readonly number[])[],
  tries: number,
): { ways: number; stopped: boolean } {
  const keys = new Set(lines.map((l) => [...l].sort((a, b) => a - b).join(",")));
  const degree = Array.from({ length: count }, (_, i) => lines.filter((l) => l.includes(i)).length);
  const together = (a: number, b: number) => lines.some((l) => l.includes(a) && l.includes(b));
  const image: number[] = [];
  const taken = Array.from({ length: count }, () => false);
  let ways = 0;
  let left = tries;
  let stopped = false;
  const go = (i: number): void => {
    if (i === count) {
      const all = lines.every((l) =>
        keys.has(
          l
            .map((j) => image[j]!)
            .sort((a, b) => a - b)
            .join(","),
        ),
      );
      if (all) ways++;
      return;
    }
    for (let to = 0; to < count; to++) {
      if (taken[to] || degree[to] !== degree[i]) continue;
      if (--left < 0) {
        stopped = true;
        return;
      }
      // Two points on a line together go to places on a line together, and apart go apart.
      let fits = true;
      for (let j = 0; j < i && fits; j++)
        if (together(i, j) !== together(to, image[j]!)) fits = false;
      if (!fits) continue;
      image[i] = to;
      taken[to] = true;
      go(i + 1);
      taken[to] = false;
      if (stopped) return;
    }
  };
  go(0);
  return { ways, stopped };
}
