// Exact numbers and the water of a tank: a tank's numbers are whole or decimal, and what they
// give — a level, a volume, a time — is a fraction, so it is kept as one, never rounded, and the
// check and the solver compare it exactly.

/** Q is a fraction n / d in lowest terms, d above 0. */
export type Q = { readonly n: bigint; readonly d: bigint };

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) [x, y] = [y, x % y];
  return x;
}

/** rat is the fraction n / d, put in lowest terms. */
export function rat(n: bigint | number, d: bigint | number = 1n): Q {
  let nn = BigInt(n);
  let dd = BigInt(d);
  if (dd < 0n) [nn, dd] = [-nn, -dd];
  const g = gcd(nn, dd) || 1n;
  return { n: nn / g, d: dd / g };
}

export const zero = rat(0);

/** fromNumber is the exact fraction of a number of at most six decimal places, as a scene writes it. */
export function fromNumber(x: number): Q {
  return rat(BigInt(Math.round(x * 1e6)), 1_000_000n);
}

export function add(a: Q, b: Q): Q {
  return rat(a.n * b.d + b.n * a.d, a.d * b.d);
}

export function sub(a: Q, b: Q): Q {
  return rat(a.n * b.d - b.n * a.d, a.d * b.d);
}

export function mul(a: Q, b: Q): Q {
  return rat(a.n * b.n, a.d * b.d);
}

export function div(a: Q, b: Q): Q {
  return rat(a.n * b.d, a.d * b.n);
}

/** cmp is below 0, 0 or above 0 as a is less than, equal to or more than b. */
export function cmp(a: Q, b: Q): number {
  const x = a.n * b.d - b.n * a.d;
  return x < 0n ? -1 : x > 0n ? 1 : 0;
}

export function same(a: Q, b: Q): boolean {
  return a.n === b.n && a.d === b.d;
}

export function toNumber(a: Q): number {
  return Number(a.n) / Number(a.d);
}

/**
 * places is how many decimal places write a fraction exactly — 0 for a whole number, 2 for 7.25 —,
 * or undefined when no decimal ends, as for 22/3.
 */
export function places(a: Q): number | undefined {
  let d = a.d;
  let twos = 0;
  let fives = 0;
  while (d % 2n === 0n) {
    d /= 2n;
    twos += 1;
  }
  while (d % 5n === 0n) {
    d /= 5n;
    fives += 1;
  }
  return d === 1n ? Math.max(twos, fives) : undefined;
}

/** say writes a fraction as a decimal when one ends, "7.25", or as "22/3". */
export function say(a: Q): string {
  return places(a) === undefined ? `${a.n}/${a.d}` : String(toNumber(a));
}

/**
 * Body is a block standing on the bottom of a tank: the area it stands on and its height. A body
 * may stand out of the water; a stone never does, so stones count by their volume alone.
 */
export type Body = { foot: Q; height: Q };
/** Load is what stands in a tank: blocks, and the stones' volume all together. */
export type Load = { blocks: readonly Body[]; stones: Q };

export const noLoad: Load = { blocks: [], stones: zero };

/** waterAt is the water in a tank whose bottom has the area base when it stands at a level. */
export function waterAt(base: Q, load: Load, level: Q): Q {
  let v = mul(base, level);
  for (const b of load.blocks) v = sub(v, mul(b.foot, cmp(level, b.height) < 0 ? level : b.height));
  return sub(v, load.stones);
}

/**
 * levelOf is the level an amount of water reaches in a tank of so much base with a load, its
 * blocks leaving less room up to their tops; it may be above the tank's top, where the water
 * would spill. The blocks stand on less than the whole bottom, as the check holds.
 */
export function levelOf(base: Q, load: Load, water: Q): Q {
  const tops = load.blocks.map((b) => b.height).sort((a, b) => cmp(a, b));
  let need = add(water, load.stones);
  let from = zero;
  for (const z of tops) {
    if (cmp(z, from) <= 0) continue;
    const area = load.blocks.reduce((a, b) => (cmp(b.height, from) > 0 ? sub(a, b.foot) : a), base);
    const room = mul(area, sub(z, from));
    if (cmp(need, room) <= 0) return add(from, div(need, area));
    need = sub(need, room);
    from = z;
  }
  return add(from, div(need, base));
}

/** Filled is where water stands in a tank with a load, and what spilled over its top. */
export type Filled = { level: Q; spill: Q };

/** fill pours an amount of water into a tank of a base and a height with a load. */
export function fill(base: Q, height: Q, load: Load, water: Q): Filled {
  const level = levelOf(base, load, water);
  if (cmp(level, height) <= 0) return { level, spill: zero };
  return { level: height, spill: sub(water, waterAt(base, load, height)) };
}

/** The cubic units of length in a litre: 1000 cubic centimetres, 1 cubic decimetre, a thousandth of a cubic metre. */
export const litre: Record<"cm" | "dm" | "m", Q> = {
  cm: rat(1000),
  dm: rat(1),
  m: rat(1, 1000),
};
