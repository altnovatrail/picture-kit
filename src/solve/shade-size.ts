import {
  add,
  decimal,
  div,
  isZero,
  mul,
  one,
  type Rat,
  rat,
  same,
  sayRat,
  toNumber,
  zero,
} from "../kinds/exact.ts";
import {
  type Amount,
  addAmount,
  amountOf,
  type F,
  fDiv,
  fIsZero,
  fMul,
  fOf,
  fSame,
  fScale,
  length2,
  noAmount,
  type Piece,
  plain,
  sayAmount,
  sqrtF,
} from "../kinds/shade-parts.ts";

// What a question of shade measures in the figure as it is drawn, and how large the figure is: as
// its labels say, or as many times larger as a fact of the statement makes it.

/** A straight length or a round one: times times the root of square, times π where round. */
export type Term = { times: Rat; square: F; round: boolean };

/**
 * What a question measures in the figure as it is drawn: an area, a length as its terms, or a number
 * of turns, which no size changes. key is one text for one thing measured, whatever names it; at is
 * the member whose length it is, for a refusal.
 */
export type Measure =
  | { of: "area"; area: Amount; key: string }
  | { of: "length"; terms: readonly Term[]; key: string; at: string }
  | { of: "turns"; turns: Rat; key: string };

/**
 * How many times larger than drawn the figure is, by its areas: areas / π^pi. pi is 1 where an area
 * with π, and 2 where a length with π, is told and the givens do not say what π is taken as.
 */
export type Scale = { areas: F; pi: 0 | 1 | 2 };

/** termsOf are the lengths of a way's pieces, or undefined where an arc of it is loose. */
export function termsOf(d: number, pieces: readonly Piece[]): Term[] | undefined {
  if (pieces.some((piece) => piece.arc?.loose)) return undefined;
  return pieces.map(({ from, to, arc }) =>
    arc
      ? { times: rat(Math.abs(arc.degrees), 180), square: arc.r2, round: true }
      : { times: one, square: length2(d, from, to), round: false },
  );
}

/** lengthOf adds terms at a scale: undefined where one is no fraction nor such a multiple of the field's root. */
export function lengthOf(d: number, terms: readonly Term[], scale: Scale): Amount | undefined {
  if (scale.pi === 1) return undefined;
  let sum = noAmount;
  for (const { times, square, round } of terms) {
    const root = sqrtF(d, fMul(d, square, scale.areas));
    if (!root) return undefined;
    const { a, b } = fScale(root, times);
    if (round === (scale.pi === 2)) sum = addAmount(sum, amountOf(a, b));
    else if (round && isZero(b)) sum = addAmount(sum, amountOf(zero, zero, a));
    else return undefined;
  }
  return sum;
}

/** areaAt is an area at a scale, or undefined where it is no amount the kind writes. */
export function areaAt(d: number, area: Amount, scale: Scale): Amount | undefined {
  const straight = fOf(area.r, area.s);
  const round = fScale(scale.areas, area.p);
  if (scale.pi === 0) {
    const { a, b } = fMul(d, straight, scale.areas);
    return isZero(round.b) ? amountOf(a, b, round.a) : undefined;
  }
  return scale.pi === 1 && fIsZero(straight) ? amountOf(round.a, round.b) : undefined;
}

/** withPi is an amount with π taken as the givens say, or itself where they do not say. */
export const withPi = (x: Amount, pi: Rat | undefined): Amount =>
  pi === undefined ? x : amountOf(add(x.r, mul(x.p, pi)), x.s);

/**
 * scaleBy is how many times larger than drawn the figure is when what is measured, an area or a
 * length, comes to is; or why that cannot be told.
 */
export function scaleBy(
  d: number,
  m: Exclude<Measure, { of: "turns" }>,
  is: Rat,
  pi: Rat | undefined,
): Scale | string {
  if (m.of === "length" && m.terms.length === 1 && !m.terms[0]!.round) {
    const { times, square } = m.terms[0]!;
    const side = div(is, times);
    return { areas: fDiv(d, fOf(mul(side, side)), square), pi: 0 };
  }
  const drawn = m.of === "area" ? m.area : lengthOf(d, m.terms, asDrawn);
  if (!drawn)
    return "its length in the drawn figure is no number, fraction or root to compare with";
  const at = withPi(drawn, pi);
  const whole = (x: F) => (m.of === "area" ? x : fMul(d, x, x));
  if (isZero(at.p)) return { areas: whole(fDiv(d, fOf(is), fOf(at.r, at.s))), pi: 0 };
  if (isZero(at.r) && isZero(at.s))
    return { areas: whole(fOf(div(is, at.p))), pi: m.of === "area" ? 1 : 2 };
  return "the drawn figure makes it a number and a part of π together; say in givens.pi what π is taken as";
}

/** asDrawn is the scale of a figure whose labels tell its size. */
export const asDrawn: Scale = { areas: fOf(one), pi: 0 };

/** amountAt is what is measured at a scale, an area or a length, or why it is no amount. */
export function amountAt(
  d: number,
  m: Exclude<Measure, { of: "turns" }>,
  scale: Scale,
): Amount | string {
  const found = m.of === "area" ? areaAt(d, m.area, scale) : lengthOf(d, m.terms, scale);
  if (found) return found;
  if (scale.pi > 0) return "givens.pi: say what π is taken as, for known tells an amount with π";
  return m.of === "area"
    ? `question.ask: the area is no number, fraction or multiple of √${d} or π`
    : `${m.at}: a side of it is no whole number, fraction or multiple of √${d} long, nor an arc of such a radius`;
}

/** numberAt is an amount as a number with π taken as the givens say; or why it is none a task can ask. */
export function numberAt(d: number, x: Amount, pi: Rat | undefined): number | string {
  const at = withPi(x, pi);
  if (!isZero(at.p))
    return `givens.pi: the answer ${sayAmount(x, d)} holds π; say what π is taken as`;
  if (!plain(at))
    return `question.ask: the answer ${sayAmount(x, d)} holds √${d}, so it is no number`;
  if (!decimal(at.r, 4))
    return `question.ask: the answer comes to ${sayRat(at.r)}, no decimal${isZero(x.p) ? "" : "; take π as 3.14"}`;
  return toNumber(at.r);
}

/** meets tells whether what is measured comes to is at a scale; or why that cannot be told. */
export function meets(
  d: number,
  m: Measure,
  is: Rat,
  scale: Scale,
  pi: Rat | undefined,
): true | string {
  const tells = (x: string) => `the figure makes it ${x}, not ${sayRat(is)}`;
  if (m.of === "turns") return same(m.turns, is) || tells(sayRat(m.turns));
  if (m.of === "length" && m.terms.length === 1 && !m.terms[0]!.round && scale.pi === 0) {
    const { times, square } = m.terms[0]!;
    const side = div(is, times);
    return (
      fSame(fMul(d, square, scale.areas), fOf(mul(side, side))) ||
      "the figure makes it another length"
    );
  }
  const found = amountAt(d, m, scale);
  if (typeof found === "string") return found.slice(found.indexOf(": ") + 2);
  const at = withPi(found, pi);
  if (!isZero(at.p))
    return `the figure makes it ${sayAmount(at, d)}; say in givens.pi what π is taken as`;
  return (plain(at) && same(at.r, is)) || tells(sayAmount(at, d));
}
