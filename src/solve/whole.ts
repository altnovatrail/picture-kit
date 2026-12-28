/** Row is a sum of unknowns, each so many times, and a number: what an equation makes it equal, or a bound at least. */
export type Row = { by: readonly bigint[]; value: bigint };

/** The most bounds kept while one unknown after another is taken out of them. */
const rowsMost = 4000;

const sizeOf = (a: bigint) => (a < 0n ? -a : a);
const dot = (a: readonly bigint[], b: readonly bigint[]) =>
  a.reduce((sum, v, i) => sum + v * b[i]!, 0n);

/** down is a/b rounded down, and up rounded up. */
function down(a: bigint, b: bigint): bigint {
  const q = a / b;
  return a % b !== 0n && a < 0n !== b < 0n ? q - 1n : q;
}
const up = (a: bigint, b: bigint) => -down(-a, b);

/** Every whole solution of equations is at, and each of ways a whole number of times. */
type Solutions = { at: bigint[]; ways: bigint[][] };

/** solutionsOf gives every solution of equations in whole numbers, below zero too, or nothing when there is none. */
function solutionsOf(equations: readonly Row[], count: number): Solutions | undefined {
  let at = Array.from({ length: count }, () => 0n);
  let ways: bigint[][] = at.map((_, i) => at.map((_zero, j) => (i === j ? 1n : 0n)));
  for (const { by, value } of equations) {
    const still = ways.filter((w) => dot(by, w) === 0n);
    let moving = ways.filter((w) => dot(by, w) !== 0n);
    // Euclid's steps leave one way that changes the sum, by what divides every change of it.
    while (moving.length > 1) {
      const least = moving.reduce(
        (m, w) => (sizeOf(dot(by, w)) < sizeOf(dot(by, m)) ? w : m),
        moving[0]!,
      );
      const step = dot(by, least);
      const left = [least];
      for (const w of moving) {
        if (w === least) continue;
        const times = dot(by, w) / step;
        const rest = w.map((v, i) => v - times * least[i]!);
        (dot(by, rest) === 0n ? still : left).push(rest);
      }
      moving = left;
    }
    const off = value - dot(by, at);
    const way = moving[0];
    if (way === undefined ? off !== 0n : off % dot(by, way) !== 0n) return undefined;
    if (way) {
      const times = off / dot(by, way);
      at = at.map((v, i) => v + times * way[i]!);
    }
    ways = still;
  }
  return { at, ways };
}

/** tidy keeps the strongest of the bounds on one sum, each divided by what divides all its unknowns. */
function tidy(rows: readonly Row[]): Row[] {
  const out = new Map<string, Row>();
  for (const { by, value } of rows) {
    let common = 0n;
    for (const v of by) {
      let [a, b] = [common, sizeOf(v)];
      while (b !== 0n) [a, b] = [b, a % b];
      common = a;
    }
    const row =
      common > 1n ? { by: by.map((v) => v / common), value: up(value, common) } : { by, value };
    const name = row.by.join();
    const known = out.get(name);
    if (!known || known.value < row.value) out.set(name, row);
  }
  return [...out.values()];
}

/** Step is an unknown and the bounds on it and on the unknowns that have their numbers before it. */
type Step = { at: number; rows: Row[] };

/**
 * stepsOf takes the unknowns out of bounds one by one, each time adding every pair of a bound from
 * below and one from above so that it falls out, and gives the steps with the last taken out first.
 * Numbers that keep the bounds of a step leave room, among fractions, for those of the next.
 */
function stepsOf(bounds: readonly Row[], count: number): Step[] | "none" | "stopped" {
  const steps: Step[] = [];
  const open = new Set(Array.from({ length: count }, (_, i) => i));
  let rows = tidy(bounds);
  while (open.size > 0) {
    const pairs = (k: number) =>
      rows.filter((r) => r.by[k]! > 0n).length * rows.filter((r) => r.by[k]! < 0n).length;
    let at = -1;
    for (const k of open) if (at < 0 || pairs(k) < pairs(at)) at = k;
    if (pairs(at) > rowsMost) return "stopped";
    steps.unshift({ at, rows });
    open.delete(at);
    const below = rows.filter((r) => r.by[at]! > 0n);
    const above = rows.filter((r) => r.by[at]! < 0n);
    const joined = below.flatMap((lo) =>
      above.map((hi): Row => {
        const [p, q] = [-hi.by[at]!, lo.by[at]!];
        return {
          by: lo.by.map((v, i) => p * v + q * hi.by[i]!),
          value: p * lo.value + q * hi.value,
        };
      }),
    );
    rows = tidy([...rows.filter((r) => r.by[at] === 0n), ...joined]);
  }
  return rows.some((r) => r.value > 0n) ? "none" : steps;
}

/** within gives the whole numbers between two bounds, or from the one there is, or outward from 0. */
function* within(low: bigint | undefined, high: bigint | undefined): Generator<bigint> {
  if (low !== undefined) for (let v = low; high === undefined || v <= high; v++) yield v;
  else if (high !== undefined) for (let v = high; ; v--) yield v;
  else for (let v = 0n; ; v = v > 0n ? -v : 1n - v) yield v;
}

/**
 * someWhole tells whether whole numbers make every equation hold and every bound: "some" or "none",
 * whatever the order of the unknowns and however large the numbers; or "stopped", when so many tries
 * have not told. The equations are solved over whole numbers, which leaves the bounds alone to try, and
 * each number tried is one the bounds leave room for, so the first tries nearly always tell.
 */
export function someWhole(
  equations: readonly Row[],
  bounds: readonly Row[],
  count: number,
  tries: number,
): "some" | "none" | "stopped" {
  const all = solutionsOf(equations, count);
  if (!all) return "none";
  const { at, ways } = all;
  const steps = stepsOf(
    bounds.map(({ by, value }) => ({
      by: ways.map((w) => dot(by, w)),
      value: value - dot(by, at),
    })),
    ways.length,
  );
  if (typeof steps === "string") return steps;
  const times = ways.map(() => 0n);
  let left = tries;
  const go = (d: number): boolean => {
    const step = steps[d];
    if (!step) return true;
    let low: bigint | undefined;
    let high: bigint | undefined;
    times[step.at] = 0n;
    for (const { by, value } of step.rows) {
      const own = by[step.at]!;
      if (own === 0n) continue;
      const rest = value - dot(by, times);
      if (own > 0n) {
        const v = up(rest, own);
        if (low === undefined || v > low) low = v;
      } else {
        const v = down(rest, own);
        if (high === undefined || v < high) high = v;
      }
    }
    for (const v of within(low, high)) {
      if (--left < 0) return false;
      times[step.at] = v;
      if (go(d + 1)) return true;
    }
    times[step.at] = 0n;
    return false;
  };
  if (go(0)) return "some";
  return left < 0 ? "stopped" : "none";
}
