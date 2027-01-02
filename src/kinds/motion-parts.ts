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

/** Wait is a stand on a mover's way: when it gets there, and how long it stands. */
export type Wait = { readonly at: Q; readonly for: Q };

/**
 * Run is how a mover goes: it waits at p0 until s, then moves at the velocity u — a signed speed,
 * to the right or clockwise when above 0 — until e, if it stops, and stands where it stopped. On a
 * ring a place is not brought round: p0 + u t grows past the length, lap after lap. waits, in
 * their order, are where it stands on its way and goes on; e counts them in. turns, in place of e,
 * are the ends of a road it goes between: first, where it turns and comes back as fast, and back,
 * where it turns again, unless the road runs on there.
 */
export type Run = {
  readonly p0: Q;
  readonly u: Q;
  readonly s: Q;
  readonly e?: Q;
  readonly waits?: readonly Wait[];
  readonly turns?: { readonly first: Q; readonly back?: Q };
};

/** at is where a run is at the time t. */
export function at(run: Run, t: Q): Q {
  if (cmp(t, run.s) <= 0) return run.p0;
  if (run.turns) return turned(run, run.turns, sub(t, run.s));
  let moved = sub(run.e !== undefined && cmp(t, run.e) > 0 ? run.e : t, run.s);
  for (const w of run.waits ?? [])
    if (cmp(t, w.at) > 0) moved = sub(moved, min(w.for, sub(t, w.at)));
  return add(run.p0, mul(run.u, moved));
}

/** turned is where a run between two ends is once it has moved so long. */
function turned(run: Run, { first, back }: NonNullable<Run["turns"]>, moved: Q): Q {
  const past = sub(mul(run.u, moved), sub(first, run.p0));
  const way = q(sign(run.u));
  if (sign(mul(past, way)) <= 0) return add(run.p0, mul(run.u, moved));
  if (back === undefined) return sub(first, past);
  const road = abs(sub(first, back));
  const round = mod(mul(past, way), add(road, road));
  return sub(first, mul(way, cmp(round, road) <= 0 ? round : sub(add(road, road), round)));
}

/** Piece is a stretch of a run at one velocity from a time on, until the next; loop, one that comes round again. */
type Piece = { t: Q; u: Q; loop?: boolean };

/** pieces are the stretches of a run in their order, without an end when it goes between two ends. */
function* pieces(run: Run): Generator<Piece, undefined> {
  yield { t: zero, u: zero };
  yield { t: run.s, u: run.u };
  for (const w of run.waits ?? []) {
    yield { t: w.at, u: zero };
    yield { t: add(w.at, w.for), u: run.u };
  }
  if (run.e !== undefined) yield { t: run.e, u: zero };
  if (!run.turns) return;
  const { first, back } = run.turns;
  let t = add(run.s, div(sub(first, run.p0), run.u));
  let u = neg(run.u);
  yield { t, u, loop: back !== undefined };
  if (back === undefined) return;
  const road = div(abs(sub(first, back)), abs(u));
  for (;;) {
    t = add(t, road);
    u = neg(u);
    yield { t, u, loop: true };
  }
}

/** Both is a stretch of time in which neither of two runs changes its velocity. */
type Both = { from: Q; to: Q | undefined; x: Piece; y: Piece };

/** sideBySide cuts the time from 0 at every change of either of two runs. */
function* sideBySide(a: Run, b: Run): Generator<Both, undefined> {
  const [as, bs] = [pieces(a), pieces(b)];
  let x = as.next().value!;
  let y = bs.next().value!;
  let nextX = as.next().value;
  let nextY = bs.next().value;
  for (let from = zero; ; ) {
    const to: Q | undefined = nextX && nextY ? min(nextX.t, nextY.t) : (nextX ?? nextY)?.t;
    yield { from, to, x, y };
    if (to === undefined) return;
    if (nextX && same(nextX.t, to)) {
      x = nextX;
      nextX = as.next().value;
    }
    if (nextY && same(nextY.t, to)) {
      y = nextY;
      nextY = bs.next().value;
    }
    from = to;
  }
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
  const out: Q[] = [];
  for (const { from: t0, to, x, y } of sideBySide(a, b)) {
    if (out.length >= most || (until !== undefined && cmp(t0, until) >= 0)) break;
    if (to !== undefined && same(t0, to)) continue;
    const t1 = until !== undefined && (to === undefined || cmp(to, until) > 0) ? until : to;
    const r = sub(x.u, y.u);
    const d0 = sub(at(a, t0), at(b, t0));
    if (sign(r) === 0) {
      // Two that turn at the same ends, once side by side, never part again.
      if (x.loop && y.loop && sign(d0) === 0) break;
      continue;
    }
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

/** Share is a run and how many times where it is counts in a sum. */
export type Share = { readonly run: Run; readonly times: number };

/** sumAt is a sum of runs at the time t, each so many times. */
export function sumAt(sum: readonly Share[], t: Q): Q {
  return sum.reduce((all, { run, times }) => add(all, mul(at(run, t), q(times))), zero);
}

/**
 * firstNought is when a sum of runs first comes to nought after being off it, above 0; "always" when
 * it is never off it, and undefined when it does not come to it. None of the runs turns.
 */
export function firstNought(sum: readonly Share[]): Q | "always" | undefined {
  const cuts = sum.flatMap(({ run }) => [...pieces(run)].map((p) => p.t));
  cuts.sort(cmp);
  let off = false;
  for (const [i, from] of cuts.entries()) {
    const d = sumAt(sum, from);
    const next = cuts[i + 1];
    // After the last change any later time tells the steady speed.
    const to = next ?? add(from, q(1));
    if (same(from, to)) continue;
    const u = div(sub(sumAt(sum, to), d), sub(to, from));
    if (sign(d) !== 0 || sign(u) !== 0) off = true;
    if (sign(d) * sign(u) >= 0) continue;
    const t = sub(from, div(d, u));
    if (next === undefined || cmp(t, next) <= 0) return t;
  }
  return off ? undefined : "always";
}

/**
 * firstAt is when a run first gets to a place after it sets off: on a road the place must lie
 * ahead before it stops, or on its way back when it turns; on a ring it comes round to it, and to
 * its own start after a lap. Where it stands on its way, it is there when it gets there.
 */
export function firstAt(run: Run, place: Q, ring: Q | undefined): Q | undefined {
  if (sign(run.u) === 0) return undefined;
  if (ring === undefined) {
    if (run.turns) return firstTurning(run, run.turns, place);
    const t = div(sub(place, run.p0), run.u);
    if (sign(t) <= 0) return undefined;
    let when = add(run.s, t);
    for (const w of run.waits ?? []) if (cmp(when, w.at) > 0) when = add(when, w.for);
    if (run.e !== undefined && cmp(when, run.e) > 0) return undefined;
    return when;
  }
  const way = mod(mul(sub(place, run.p0), q(sign(run.u))), ring);
  const gap = sign(way) === 0 ? ring : way;
  return add(run.s, div(gap, abs(run.u)));
}

/** firstTurning is when a run that turns first gets to a place: before it turns, or on its way back. */
function firstTurning(
  run: Run,
  { first, back }: NonNullable<Run["turns"]>,
  place: Q,
): Q | undefined {
  const way = q(sign(run.u));
  const along = (from: Q, to: Q) => mul(sub(to, from), way);
  const [ahead, end] = [along(run.p0, place), along(run.p0, first)];
  if (cmp(ahead, end) > 0) return undefined;
  if (back !== undefined && sign(along(back, place)) < 0) return undefined;
  const far = sign(ahead) > 0 ? ahead : sub(add(end, end), ahead);
  return add(run.s, div(far, abs(run.u)));
}
