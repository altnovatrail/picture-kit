import { div, isZero, mul, one, type Rat, rat, sayRat, toNumber } from "../kinds/exact.ts";
import { ratSqrt } from "../kinds/shade-parts.ts";
import { int, largestNumber, list, type Obj, oneOf, type Problems } from "../read.ts";

const grows = ["length", "area", "volume"] as const;
type Grows = (typeof grows)[number];
const power: Record<Grows, number> = { length: 1, area: 2, volume: 3 };

const raised = (x: Rat, n: number): Rat =>
  Array.from({ length: n }).reduce<Rat>((y) => mul(y, x), one);

/** rootOf is the root of a fraction — the square root for 2, the cube root for 3 — when it is a fraction. */
function rootOf(x: Rat, n: number): Rat | undefined {
  if (n === 1) return x;
  if (n === 2) return ratSqrt(x);
  const [top, bottom] = [x.n, x.d].map((v) => BigInt(Math.round(Math.cbrt(Number(v)))));
  const root = rat(top!, bottom!);
  const back = raised(root, 3);
  return back.n === x.n && back.d === x.d ? root : undefined;
}

/**
 * scaled is how much goes with things like the second of two things of one form, when so much goes
 * with the first: amount times how many times longer the second is, taken once, twice or three times,
 * times the copies. It records what is wrong with the question and the givens, or why there is no
 * answer.
 */
export function scaled(q: Obj, g: Obj, problems: Problems): number | undefined {
  const before = problems.length;
  const want = oneOf(q.want, grows, "question.want", problems);
  const sizes = list(g.sizes, "givens.sizes", problems, 2, 2).map((v, i) =>
    int(v, `givens.sizes[${i}]`, problems, 1, 1000),
  );
  if (sizes.length === 2 && sizes[0] === sizes[1])
    problems.push("givens.sizes: the two things are equal; give two different sizes");
  const of = g.of === undefined ? "length" : oneOf(g.of, grows, "givens.of", problems);
  const amount =
    g.amount === undefined ? 1 : int(g.amount, "givens.amount", problems, 1, largestNumber);
  const fills = g.copies === "as-much";
  if (!fills && g.copies !== undefined && typeof g.copies !== "number")
    problems.push('givens.copies: must be a whole number or "as-much"');
  const copies =
    typeof g.copies === "number" ? int(g.copies, "givens.copies", problems, 1, 1000) : 1;
  if (problems.length > before) return undefined;
  const longer = rootOf(rat(sizes[1]!, sizes[0]!), power[of]);
  if (!longer) {
    problems.push(
      `givens.sizes: from the ${of}s ${sizes[0]} and ${sizes[1]}, how many times longer one thing is comes to no whole number and no fraction`,
    );
    return undefined;
  }
  const many = fills ? div(one, raised(longer, 3)) : rat(copies);
  if (many.d !== 1n) {
    problems.push(
      `givens.copies: what the first thing holds fills ${sayRat(many)} things like the second, no whole number`,
    );
    return undefined;
  }
  const answer = mul(mul(rat(amount), raised(longer, power[want])), many);
  if (answer.d !== 1n || toNumber(answer) > largestNumber || isZero(answer)) {
    problems.push(
      `givens: the answer comes to ${sayRat(answer)}, and it must be a whole number up to ${largestNumber}`,
    );
    return undefined;
  }
  return toNumber(answer);
}
