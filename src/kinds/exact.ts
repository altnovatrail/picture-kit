// Exact numbers for the kinds that prove their labels by arithmetic, bars and shade: fractions of
// big integers, which never round, and the equations they make, solved by elimination.

/** Rat is a fraction n/d in lowest terms, d above 0. */
export type Rat = { readonly n: bigint; readonly d: bigint };

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) [x, y] = [y, x % y];
  return x === 0n ? 1n : x;
}

/** rat makes the fraction n/d in lowest terms; d must not be 0. */
export function rat(n: bigint | number, d: bigint | number = 1n): Rat {
  let p = BigInt(n);
  let q = BigInt(d);
  if (q < 0n) {
    p = -p;
    q = -q;
  }
  const g = gcd(p, q);
  return { n: p / g, d: q / g };
}

export const zero = rat(0);
export const one = rat(1);

export const add = (a: Rat, b: Rat): Rat => rat(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Rat, b: Rat): Rat => rat(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Rat, b: Rat): Rat => rat(a.n * b.n, a.d * b.d);
export const div = (a: Rat, b: Rat): Rat => rat(a.n * b.d, a.d * b.n);
export const neg = (a: Rat): Rat => ({ n: -a.n, d: a.d });
export const isZero = (a: Rat): boolean => a.n === 0n;
export const same = (a: Rat, b: Rat): boolean => a.n === b.n && a.d === b.d;
/** sign is -1, 0 or 1. */
export const sign = (a: Rat): number => (a.n < 0n ? -1 : a.n > 0n ? 1 : 0);
export const less = (a: Rat, b: Rat): boolean => a.n * b.d < b.n * a.d;

/** ofDecimal reads a number with at most a few decimals exactly: 2.25 is 9/4, not the double nearest it. */
export function ofDecimal(value: number): Rat {
  const [whole, part = ""] = String(value).split(".");
  const scale = 10n ** BigInt(part.length);
  const digits = BigInt(`${whole!.replace("-", "")}${part}`);
  return rat(value < 0 ? -digits : digits, scale);
}

/** toNumber is the double nearest a fraction: for one with a short decimal, the number itself. */
export function toNumber(a: Rat): number {
  return Number(a.n) / Number(a.d);
}

/** decimal tells whether a fraction ends as a decimal with at most places places. */
export function decimal(a: Rat, places: number): boolean {
  return (a.n * 10n ** BigInt(places)) % a.d === 0n;
}

/** sayRat writes a fraction: "12", "-3", "3/4". */
export function sayRat(a: Rat): string {
  return a.d === 1n ? String(a.n) : `${a.n}/${a.d}`;
}

/**
 * An equation of unknowns, each known by its name: the sum of the
 * coefficients times the unknowns equals the right side.
 */
export type Equation = { terms: Map<string, Rat>; value: Rat };

/** equation builds one from pairs of a name and a coefficient; a name given twice adds up. */
export function equation(terms: readonly [string, Rat][], value: Rat): Equation {
  const out = new Map<string, Rat>();
  for (const [name, c] of terms) out.set(name, add(out.get(name) ?? zero, c));
  for (const [name, c] of [...out]) if (isZero(c)) out.delete(name);
  return { terms: out, value };
}

/**
 * Solved is a set of equations brought to reduced form: each kept row has a
 * leading unknown, its pivot, with coefficient 1 and in no other row; clash
 * when the equations contradict one another.
 */
export type Solved = { rows: Equation[]; pivots: string[]; clash: boolean };

/** reduce brings equations to reduced form by elimination, exactly, unknowns taken in the order of order. */
export function reduce(equations: readonly Equation[], order: readonly string[]): Solved {
  const rows = equations.map((e) => ({ terms: new Map(e.terms), value: e.value }));
  const pivots: string[] = [];
  let r = 0;
  for (const name of order) {
    const at = rows.findIndex((row, i) => i >= r && row.terms.has(name));
    if (at < 0) continue;
    [rows[r], rows[at]] = [rows[at]!, rows[r]!];
    const lead = rows[r]!.terms.get(name)!;
    const row = rows[r]!;
    for (const [k, c] of row.terms) row.terms.set(k, div(c, lead));
    row.value = div(row.value, lead);
    rows.forEach((other, i) => {
      const f = other.terms.get(name);
      if (i === r || f === undefined) return;
      for (const [k, c] of row.terms) {
        const v = sub(other.terms.get(k) ?? zero, mul(f, c));
        if (isZero(v)) other.terms.delete(k);
        else other.terms.set(k, v);
      }
      other.value = sub(other.value, mul(f, row.value));
    });
    pivots.push(name);
    r++;
  }
  const clash = rows.slice(r).some((row) => !isZero(row.value));
  return { rows: rows.slice(0, r), pivots, clash };
}

/**
 * restOf writes a sum of unknowns by the free ones alone, each pivot by its row: what is left of the
 * sum, and a number.
 */
function restOf(solved: Solved, target: readonly [string, Rat][]): Equation {
  const terms = equation(target, zero).terms;
  let value = zero;
  solved.pivots.forEach((name, i) => {
    const f = terms.get(name);
    if (f === undefined) return;
    const row = solved.rows[i]!;
    for (const [k, c] of row.terms) {
      const v = sub(terms.get(k) ?? zero, mul(f, c));
      if (isZero(v)) terms.delete(k);
      else terms.set(k, v);
    }
    value = add(value, mul(f, row.value));
  });
  return { terms, value };
}

/**
 * fixedBy is what reduced equations say of a sum of unknowns, given as
 * pairs of a name and a coefficient: a fraction when they fix it, undefined
 * when they leave it open.
 */
export function fixedBy(solved: Solved, target: readonly [string, Rat][]): Rat | undefined {
  const { terms, value } = restOf(solved, target);
  return terms.size === 0 ? value : undefined;
}

/**
 * ratioBy is how many times a whole, a sum of unknowns, goes into another by reduced equations, or
 * undefined when they leave it open: a part may be a fifth of a bar although no equation tells how
 * much either is.
 */
export function ratioBy(
  solved: Solved,
  target: readonly [string, Rat][],
  whole: readonly [string, Rat][],
): Rat | undefined {
  const a = restOf(solved, target);
  const b = restOf(solved, whole);
  const [name, lead] = [...b.terms][0] ?? [undefined, b.value];
  if (isZero(lead)) return undefined;
  const ratio = div(name === undefined ? a.value : (a.terms.get(name) ?? zero), lead);
  const kept = [...new Set([...a.terms.keys(), ...b.terms.keys()])].every((k) =>
    same(a.terms.get(k) ?? zero, mul(ratio, b.terms.get(k) ?? zero)),
  );
  return kept && same(a.value, mul(ratio, b.value)) ? ratio : undefined;
}
