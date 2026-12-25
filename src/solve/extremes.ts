// The least and the most that some of a few unknown whole numbers add up to, when sums of them are
// told: a small integer programme, solved exactly. The lists of whole numbers that keep the sums
// are the points of a lattice, one of them and steps from it; their limits, 0 and a top, cut out of
// it a body with corners, every one of which is tried. A value is reached when the lattice that
// keeps it too has a point in its body: a corner of whole numbers, or, one unknown fixed at each
// value its corners leave it, a point of a lattice with a step less.

/** A sum that is told: the unknowns it adds, by their places from 0, and what they add up to. */
export type ToldSum = { of: readonly number[]; total: number };

/** The least and the most a sum of unknowns takes; none when no whole numbers keep the sums told. */
export type Extremes = { least: number; most: number } | "none";

/** The lattices tried before the search gives up; the sums of three circles take far fewer. */
const triesMost = 5000;

type Lattice = { at: number[]; steps: number[][] };

/**
 * latticeOf finds every list of n whole numbers, below 0 too, that keeps the sums: one of them, and
 * the steps that lead from it to all the others; undefined when none does. It clears each sum's row
 * by whole steps between columns, so that nothing is lost to a common factor.
 */
function latticeOf(n: number, sums: readonly ToldSum[]): Lattice | undefined {
  // A column holds what it adds to each sum, and then to each unknown.
  const columns = Array.from({ length: n }, (_, k) => [
    ...sums.map((s) => (s.of.includes(k) ? 1 : 0)),
    ...Array.from({ length: n }, (_, i) => (i === k ? 1 : 0)),
  ]);
  const at = [...sums.map(() => 0), ...Array.from({ length: n }, () => 0)];
  const add = (to: number[], from: readonly number[], times: number) => {
    for (let i = 0; i < to.length; i++) to[i]! += from[i]! * times;
  };
  for (const [row, { total }] of sums.entries()) {
    let live = columns.filter((c) => c[row] !== 0);
    while (live.length > 1) {
      const pivot = live.reduce(
        (a, b) => (Math.abs(b[row]!) < Math.abs(a[row]!) ? b : a),
        live[0]!,
      );
      for (const c of live) if (c !== pivot) add(c, pivot, -Math.trunc(c[row]! / pivot[row]!));
      live = live.filter((c) => c[row] !== 0);
    }
    const left = total - at[row]!;
    if (live.length === 0) {
      if (left !== 0) return undefined;
      continue;
    }
    const times = left / live[0]![row]!;
    if (!Number.isInteger(times)) return undefined;
    add(at, live[0]!, times);
    columns.splice(columns.indexOf(live[0]!), 1);
  }
  return { at: at.slice(sums.length), steps: columns.map((c) => c.slice(sums.length)) };
}

/**
 * A way to name corners: the unknowns that stand at a limit, and how each unknown follows them,
 * by × (limit - at) / over.
 */
type Frame = { ends: number[]; by: number[][]; over: number };

/** frameOf solves a lattice's steps for the unknowns of ends, in whole numbers; undefined when they do not tell the others. */
function frameOf({ steps }: Lattice, ends: number[]): Frame | undefined {
  const d = steps.length;
  const rows = steps.map((step) => [...ends.map((k) => step[k]!), ...step]);
  let over = 1;
  for (let c = 0; c < d; c++) {
    const p = rows.findIndex((row, r) => r >= c && row[c] !== 0);
    if (p < 0) return undefined;
    [rows[c], rows[p]] = [rows[p]!, rows[c]!];
    const pivot = rows[c]!;
    for (let r = 0; r < d; r++)
      if (r !== c) {
        const factor = rows[r]![c]!;
        // Every such quotient is whole: the fraction-free elimination of Bareiss and Edmonds.
        rows[r] = rows[r]!.map((v, j) => (pivot[c]! * v - factor * pivot[j]!) / over);
      }
    over = pivot[c]!;
  }
  const sign = over < 0 ? -1 : 1;
  return { ends, by: rows.map((row) => row.slice(d).map((v) => v * sign)), over: over * sign };
}

/** choose lists every choice of k of the places 0 to n - 1. */
function choose(n: number, k: number, from = 0): number[][] {
  if (k === 0) return [[]];
  const out: number[][] = [];
  for (let i = from; i <= n - k; i++)
    for (const rest of choose(n, k - 1, i + 1)) out.push([i, ...rest]);
  return out;
}

const divisor = (a: number, b: number): number => (b === 0 ? Math.abs(a) : divisor(b, a % b));

/** A corner: each unknown, times over. */
type Corner = { x: number[]; over: number };

/** cornersOf lists the corners of the points of a lattice whose unknowns are from 0 to top, whole or not. */
function cornersOf(lattice: Lattice, top: number): Corner[] {
  const { at, steps } = lattice;
  const corners: Corner[] = [];
  for (const ends of choose(at.length, steps.length)) {
    const frame = frameOf(lattice, ends);
    if (!frame) continue;
    const { by, over } = frame;
    for (let limits = 0; limits < 1 << ends.length; limits++) {
      const off = ends.map((k, j) => ((limits >> j) & 1 ? top : 0) - at[k]!);
      const x = at.map((v, i) => v * over + off.reduce((s, o, j) => s + o * by[j]![i]!, 0));
      if (x.every((v) => v >= 0 && v <= top * over)) corners.push({ x, over });
    }
  }
  return corners;
}

/** Values from first to last, apart by a step; a step of 0 is the one value first. */
type Range = { first: number; last: number; step: number };

/** rangeOf gives the values a sum of unknowns takes at points of the lattice between its corners; undefined when none. */
function rangeOf(
  { at, steps }: Lattice,
  corners: readonly Corner[],
  of: readonly number[],
): Range | undefined {
  const add = (x: readonly number[]) => of.reduce((s, i) => s + x[i]!, 0);
  const base = add(at);
  const step = steps.map(add).reduce((a, b) => divisor(a, b), 0);
  if (step === 0) return { first: base, last: base, step };
  const count = (round: (v: number) => number) =>
    corners.map(({ x, over }) => round((add(x) - base * over) / (over * step)));
  const [low, high] = [Math.min(...count(Math.ceil)), Math.max(...count(Math.floor))];
  return low > high ? undefined : { first: base + low * step, last: base + high * step, step };
}

const lengthOf = ({ first, last, step }: Range) => (step === 0 ? 1 : (last - first) / step + 1);

/**
 * extremes finds the least and the most that the asked of n unknowns add up to, each unknown a
 * whole number from 0 to top, when every sum told holds; undefined when it gives up, past tries.
 */
export function extremes(
  n: number,
  sums: readonly ToldSum[],
  asked: readonly number[],
  top: number,
  tries = triesMost,
): Extremes | undefined {
  let left = tries;
  // Whether whole numbers from 0 to top keep the sums; undefined when it gives up.
  const holds = (told: readonly ToldSum[]): boolean | undefined => {
    if (left-- === 0) return undefined;
    const lattice = latticeOf(n, told);
    const corners = lattice ? cornersOf(lattice, top) : [];
    if (!lattice || corners.length === 0) return false;
    if (corners.some(({ x, over }) => x.every((v) => v % over === 0))) return true;
    // The unknown with the fewest values left, tried from the middle, where there is most room.
    let fewest: { k: number; range: Range } | undefined;
    for (let k = 0; k < n; k++) {
      const range = rangeOf(lattice, corners, [k]);
      if (!range) return false;
      if (range.step > 0 && (!fewest || lengthOf(range) < lengthOf(fewest.range)))
        fewest = { k, range };
    }
    const { k, range } = fewest!;
    const many = lengthOf(range);
    for (let i = 0; i < many; i++) {
      const place = Math.floor(many / 2) + (i % 2 === 0 ? i / 2 : -(i + 1) / 2);
      const kept = holds([...told, { of: [k], total: range.first + place * range.step }]);
      if (kept !== false) return kept;
    }
    return false;
  };
  const lattice = latticeOf(n, sums);
  const corners = lattice ? cornersOf(lattice, top) : [];
  const range = lattice && corners.length > 0 && rangeOf(lattice, corners, asked);
  if (!range) return "none";
  // The first value from one end that some point has: the end itself, or one near it.
  const first = (from: number, step: number): number | "none" | undefined => {
    for (let i = 0; i < lengthOf(range); i++) {
      const total = from + i * step;
      const kept = holds([...sums, { of: asked, total }]);
      if (kept !== false) return kept && total;
    }
    return "none";
  };
  const least = first(range.first, range.step);
  if (least === undefined || least === "none") return least;
  const most = first(range.last, -range.step);
  return most === undefined || most === "none" ? undefined : { least, most };
}
