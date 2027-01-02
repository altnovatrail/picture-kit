// Whole numbers that make told sums: whether there are any within bounds, found by narrowing the
// bounds and by splitting them in turn.

/** Sum is a linear equation: each unknown, by its index, so many times, which make value together. */
export type Sum = { terms: readonly (readonly [number, number])[]; value: number };

/** The bounds of each unknown, both included. */
export type Bounds = { least: number[]; most: number[] };

/** The most narrowings before the search gives up. */
const worksMost = 4000;

/** narrow tightens the bounds by every sum until nothing moves; false where a sum cannot be made. */
function narrow(sums: readonly Sum[], { least, most }: Bounds, work: { left: number }): boolean {
  for (let moved = true; moved; ) {
    if (work.left-- <= 0) return true;
    moved = false;
    for (const { terms, value } of sums) {
      let low = 0;
      let high = 0;
      for (const [i, by] of terms) {
        low += by * (by > 0 ? least[i]! : most[i]!);
        high += by * (by > 0 ? most[i]! : least[i]!);
      }
      if (low > value || high < value) return false;
      for (const [i, by] of terms) {
        // What is left for this unknown when all the others take the most, or the least, they can.
        const [a, b] = by > 0 ? [least[i]!, most[i]!] : [most[i]!, least[i]!];
        const up = Math.floor((value - low) / Math.abs(by));
        const down = Math.floor((high - value) / Math.abs(by));
        const [first, last] = by > 0 ? [b - down, a + up] : [a - up, b + down];
        if (first > least[i]!) {
          low += by > 0 ? by * (first - least[i]!) : 0;
          high += by < 0 ? by * (first - least[i]!) : 0;
          least[i] = first;
          moved = true;
        }
        if (last < most[i]!) {
          high -= by > 0 ? by * (most[i]! - last) : 0;
          low -= by < 0 ? by * (most[i]! - last) : 0;
          most[i] = last;
          moved = true;
        }
        if (least[i]! > most[i]!) return false;
      }
    }
  }
  return true;
}

/** shareOf is what an unknown takes of a sum when those still open share it equally, or its least. */
function shareOf(at: number, sums: readonly Sum[], { least, most }: Bounds): number {
  let share = most[at]! - least[at]!;
  let found = false;
  for (const { terms, value } of sums) {
    if (terms.some(([, by]) => by < 0) || !terms.some(([i]) => i === at)) continue;
    const rest = value - terms.reduce((all, [i, by]) => all + by * least[i]!, 0);
    const count = terms.reduce((all, [i, by]) => all + (most[i]! > least[i]! ? by : 0), 0);
    share = Math.min(share, Math.floor(rest / count));
    found = true;
  }
  return least[at]! + (found ? share : 0);
}

/**
 * fill finds whole numbers within the bounds that make every sum: the numbers, "none" where there
 * are none, or "unsure" where the search gave up.
 */
export function fill(sums: readonly Sum[], bounds: Bounds): number[] | "none" | "unsure" {
  const work = { left: worksMost };
  const search = (b: Bounds): number[] | "none" | "unsure" => {
    if (!narrow(sums, b, work)) return "none";
    if (work.left <= 0) return "unsure";
    let at = -1;
    b.least.forEach((low, i) => {
      const width = b.most[i]! - low;
      if (width > 0 && (at < 0 || width < b.most[at]! - b.least[at]!)) at = i;
    });
    if (at < 0) return b.least;
    const share = shareOf(at, sums, b);
    for (const [low, high] of [
      [share, share],
      [b.least[at]!, share - 1],
      [share + 1, b.most[at]!],
    ] as const) {
      if (low > high) continue;
      const next = { least: [...b.least], most: [...b.most] };
      next.least[at] = low;
      next.most[at] = high;
      const found = search(next);
      if (found !== "none") return found;
    }
    return "none";
  };
  return search({ least: [...bounds.least], most: [...bounds.most] });
}
