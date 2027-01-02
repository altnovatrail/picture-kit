// Whole numbers, some of them below zero, by their product: what factors-of of enumerate asks where
// its numbers may begin below 1.

/** Signed is which numbers are looked for: so many, with the product, from one to another, none 0. */
type Signed = {
  product: number;
  sum: number | undefined;
  count: number;
  from: number;
  to: number;
  different: boolean;
  row: boolean;
};

/**
 * signedSets gives every set of whole numbers with a product other than 0, each once and from its
 * smallest number up. The numbers are taken by their size without the sign, the plus after the
 * minus, so that every set comes in one order and what is left tells when to stop.
 */
export function* signedSets(g: Signed): Generator<number[]> {
  const pool: number[] = [];
  for (let n = 1; n <= Math.abs(g.product); n++)
    if (g.product % n === 0) for (const s of [-n, n]) if (s >= g.from && s <= g.to) pool.push(s);
  function* walk(set: readonly number[], at: number, left: number): Generator<number[]> {
    const more = g.count - set.length;
    if (more === 0) {
      if (left !== 1) return;
      const sorted = [...set].sort((a, b) => a - b);
      const sum = sorted.reduce((a, b) => a + b, 0);
      if (g.sum !== undefined && sum !== g.sum) return;
      if (!g.row || sorted.every((n, i) => i === 0 || n === sorted[i - 1]! + 1)) yield sorted;
      return;
    }
    for (let i = at; i < pool.length; i++) {
      const n = pool[i]!;
      if (Math.abs(n) ** more > Math.abs(left)) return;
      if (left % n === 0) yield* walk([...set, n], g.different ? i + 1 : i, left / n);
    }
  }
  yield* walk([], 0, g.product);
}
