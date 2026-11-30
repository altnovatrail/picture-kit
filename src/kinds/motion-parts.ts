// The exact arithmetic of motion: rational numbers of bigints, and the runs of movers on a road or
// a ring, from which the kind and its solver both take where a mover is, when it first gets to a
// place and when two movers come together. Nothing here rounds: a time or a place is a fraction.

/** Q is a rational number, its denominator positive and the two prime to each other. */
export type Q = { readonly n: bigint; readonly d: bigint };

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) [x, y] = [y, x % y];
  return x;
}

/** q is the fraction n / d, brought to its lowest terms. */
export function q(n: bigint | number, d: bigint | number = 1n): Q {
  let top = BigInt(n);
  let bottom = BigInt(d);
  if (bottom === 0n) throw new RangeError("a fraction over 0");
  if (bottom < 0n) {
    top = -top;
    bottom = -bottom;
  }
  const g = gcd(top, bottom) || 1n;
  return { n: top / g, d: bottom / g };
}

/** hundredths tells whether a number has at most two decimals, as a picture writes it. */
export function hundredths(x: number): boolean {
  return Number.isFinite(x) && Math.abs(Math.round(x * 100) / 100 - x) < 1e-9;
}

/** dec is a number of at most two decimals as an exact fraction. */
export function dec(x: number): Q {
  return q(Math.round(x * 100), 100);
}

export const zero = q(0);
export const add = (a: Q, b: Q): Q => q(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Q, b: Q): Q => q(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Q, b: Q): Q => q(a.n * b.n, a.d * b.d);
export const div = (a: Q, b: Q): Q => q(a.n * b.d, a.d * b.n);
export const neg = (a: Q): Q => q(-a.n, a.d);
export const sign = (a: Q): number => (a.n > 0n ? 1 : a.n < 0n ? -1 : 0);
export const cmp = (a: Q, b: Q): number => sign(sub(a, b));
export const same = (a: Q, b: Q): boolean => a.n === b.n && a.d === b.d;
export const abs = (a: Q): Q => (a.n < 0n ? neg(a) : a);
export const min = (a: Q, b: Q): Q => (cmp(a, b) <= 0 ? a : b);

/** floor is the greatest whole number not above a fraction. */
export function floor(a: Q): bigint {
  if (a.n >= 0n) return a.n / a.d;
  return -((-a.n + a.d - 1n) / a.d);
}

/** ceil is the least whole number not below a fraction. */
export function ceil(a: Q): bigint {
  return -floor(neg(a));
}

/** mod brings a fraction into [0, m): a place on a ring of length m. */
export function mod(a: Q, m: Q): Q {
  return sub(a, mul(m, q(floor(div(a, m)))));
}

/** toNumber is a fraction as a number, for drawing only: it may round. */
export function toNumber(a: Q): number {
  return Number(a.n) / Number(a.d);
}

/** decimal tells whether a fraction has a decimal that ends: its denominator has no prime but 2 and 5. */
export function decimal(a: Q): boolean {
  let d = a.d;
  while (d % 2n === 0n) d /= 2n;
  while (d % 5n === 0n) d /= 5n;
  return d === 1n;
}

/**
 * write writes a fraction as a decimal, every digit it has, or as n/d when no decimal ends; a
 * number of a value whose decimal ends is the same number a learner's option writes.
 */
export function write(a: Q): string {
  if (!decimal(a)) return `${a.n}/${a.d}`;
  const minus = a.n < 0n ? "-" : "";
  let rest = a.n < 0n ? -a.n : a.n;
  const whole = rest / a.d;
  rest %= a.d;
  let digits = "";
  while (rest !== 0n) {
    rest *= 10n;
    digits += String(rest / a.d);
    rest %= a.d;
  }
  return `${minus}${whole}${digits ? `.${digits}` : ""}`;
}

/** number is a fraction whose decimal ends as the number it writes; a value that is a number of an answer. */
export function number(a: Q): number {
  return Number(write(a));
}

// --- runs -------------------------------------------------------------------------------------

/**
 * Run is how a mover goes: it waits at p0 until s, then moves at the velocity u — a signed speed,
 * to the right or clockwise when above 0 — until e, if it stops, and stands where it stopped. On a
 * ring a place is not brought round: p0 + u t grows past the length, lap after lap.
 */
export type Run = { readonly p0: Q; readonly u: Q; readonly s: Q; readonly e?: Q };

/** at is where a run is at the time t. */
export function at(run: Run, t: Q): Q {
  if (cmp(t, run.s) <= 0) return run.p0;
  const end = run.e !== undefined && cmp(t, run.e) > 0 ? run.e : t;
  return add(run.p0, mul(run.u, sub(end, run.s)));
}

/** moving tells the velocity of a run between two neighbouring times of its changes. */
function velocity(run: Run, from: Q, to: Q | undefined): Q {
  if (cmp(from, run.s) < 0) return zero;
  if (run.e !== undefined && (to === undefined || cmp(to, run.e) > 0)) return zero;
  return run.u;
}

/**
 * meetings lists the times two runs come together after being apart, in order: each a time t
 * above 0 at which they stand at one place — on a ring, places a whole number of laps apart —
 * while just before t they stood apart. Two that wait together and set off apart do not meet
 * then; two that move together do not meet again until they part. It stops after until, if given,
 * and after most times.
 */
export function meetings(
  a: Run,
  b: Run,
  ring: Q | undefined,
  until: Q | undefined,
  most: number,
): Q[] {
  const marks = [zero, a.s, b.s, ...(a.e ? [a.e] : []), ...(b.e ? [b.e] : [])]
    .filter((t) => sign(t) >= 0)
    .sort((x, y) => cmp(x, y))
    .filter((t, i, all) => i === 0 || !same(t, all[i - 1]!));
  const out: Q[] = [];
  for (let i = 0; i < marks.length && out.length < most; i++) {
    const t0 = marks[i]!;
    if (until !== undefined && cmp(t0, until) >= 0) break;
    let t1: Q | undefined = marks[i + 1];
    if (until !== undefined && (t1 === undefined || cmp(t1, until) > 0)) t1 = until;
    const r = sub(velocity(a, t0, marks[i + 1]), velocity(b, t0, marks[i + 1]));
    if (sign(r) === 0) continue;
    const d0 = sub(at(a, t0), at(b, t0));
    if (ring === undefined) {
      const t = sub(t0, div(d0, r));
      if (cmp(t, t0) > 0 && (t1 === undefined || cmp(t, t1) <= 0)) out.push(t);
      continue;
    }
    // d0 + r (t - t0) = k L, for t in (t0, t1]: k L lies strictly past d0 the way r goes.
    const up = sign(r) > 0;
    let k = up ? floor(div(d0, ring)) + 1n : ceil(div(d0, ring)) - 1n;
    for (;;) {
      if (out.length >= most) break;
      const t = add(t0, div(sub(mul(q(k), ring), d0), r));
      if (t1 !== undefined && cmp(t, t1) > 0) break;
      out.push(t);
      k += up ? 1n : -1n;
    }
  }
  return out;
}

/**
 * firstAt is when a run first gets to a place after it sets off: on a road the place must lie
 * ahead before it stops; on a ring it comes round to it, and to its own start after a lap.
 */
export function firstAt(run: Run, place: Q, ring: Q | undefined): Q | undefined {
  if (sign(run.u) === 0) return undefined;
  if (ring === undefined) {
    const t = div(sub(place, run.p0), run.u);
    if (sign(t) <= 0) return undefined;
    const when = add(run.s, t);
    if (run.e !== undefined && cmp(when, run.e) > 0) return undefined;
    return when;
  }
  const way = mod(mul(sub(place, run.p0), q(sign(run.u))), ring);
  const gap = sign(way) === 0 ? ring : way;
  return add(run.s, div(gap, abs(run.u)));
}
