// The question gap of axes: one line tells how far apart two people are, and the speeds of both are
// solved from all its pieces.

import {
  add,
  div,
  type Equation,
  equation,
  fixedBy,
  isZero,
  less,
  mul,
  neg,
  one,
  type Rat,
  rat,
  reduce,
  type Solved,
  same,
  sayRat,
  sign,
  sub,
  zero,
} from "../kinds/exact.ts";
import { int, largestNumber, list, oneOf } from "../read.ts";
import {
  type Asked,
  bendsOf,
  type Found,
  graphOf,
  halfOf,
  most,
  numberOf,
  type Piece,
  piecesOf,
  size,
} from "./axes-parts.ts";

const wants = ["speed", "road", "faster-by"] as const;
type Want = (typeof wants)[number];

/** An unknown is a speed: of the first person or the second, the usual one or the second one. */
const nameOf = (who: number, move: number) => `${who} ${Math.abs(move)}`;

/**
 * gapsOf gives every way the second may be ahead at the bends, above 0, or behind, below it: the
 * line tells how far apart they are, and after a bend at 0 either may be ahead.
 */
function gapsOf(pieces: readonly Piece[], start: Rat): Rat[][] {
  let ways: Rat[][] = [[start]];
  for (const { to } of pieces)
    ways = ways.flatMap((way) => {
      const last = sign(way.at(-1)!);
      if (isZero(to.h)) return [[...way, zero]];
      return (last === 0 ? [1, -1] : [last]).map((s) => [...way, s > 0 ? to.h : neg(to.h)]);
    });
  return ways;
}

/** A bound is a sum of unknowns and a number, which is above 0. */
type Bound = { terms: Map<string, Rat>; value: Rat };

/** canBeAbove tells whether unknowns above 0 keep reduced equations, taking one free unknown out after another. */
function canBeAbove(solved: Solved, names: readonly string[]): boolean {
  let bounds: Bound[] = names.map((name) => {
    const at = solved.pivots.indexOf(name);
    if (at < 0) return { terms: new Map([[name, one]]), value: zero };
    const row = solved.rows[at]!;
    const terms = [...row.terms].filter(([k]) => k !== name);
    return { terms: new Map(terms.map(([k, c]) => [k, neg(c)])), value: row.value };
  });
  for (const name of names) {
    const by = (b: Bound) => sign(b.terms.get(name) ?? zero);
    const joined = bounds
      .filter((b) => by(b) > 0)
      .flatMap((low) =>
        bounds
          .filter((b) => by(b) < 0)
          .map((high): Bound => {
            const [p, q] = [neg(high.terms.get(name)!), low.terms.get(name)!];
            const sum = equation(
              [
                ...[...low.terms].map(([k, c]): [string, Rat] => [k, mul(p, c)]),
                ...[...high.terms].map(([k, c]): [string, Rat] => [k, mul(q, c)]),
              ],
              add(mul(p, low.value), mul(q, high.value)),
            );
            return { terms: sum.terms, value: sum.value };
          }),
      );
    bounds = [...bounds.filter((b) => by(b) === 0), ...joined];
  }
  return bounds.every((b) => sign(b.value) > 0);
}

/** roadOf is the longest way a person goes one way, a rest on it no end, by the speeds found. */
function roadOf(
  pieces: readonly Piece[],
  moves: readonly number[],
  speed: (m: number) => Rat,
): Rat {
  let longest = zero;
  let way = zero;
  let heading = 0;
  moves.forEach((m, k) => {
    if (m === 0) return;
    if (Math.sign(m) !== heading) way = zero;
    heading = Math.sign(m);
    way = add(way, mul(speed(m), pieces[k]!.long));
    longest = most(longest, way);
  });
  return longest;
}

/** readMoves reads for each of the two what they do in every piece of the line. */
function readMoves({ givens, problems }: Asked, pieces: number): number[][] {
  const moves = list(givens.moves, "givens.moves", problems, 2, 2).map((of, who) =>
    list(of, `givens.moves[${who}]`, problems).map((m, k) =>
      int(m, `givens.moves[${who}][${k}]`, problems, -2, 2),
    ),
  );
  moves.forEach((m, who) => {
    if (m.length !== pieces)
      problems.push(
        `givens.moves[${who}]: has ${m.length} moves, and the line has ${pieces} pieces`,
      );
  });
  return moves;
}

export function gap(asked: Asked): Found | undefined {
  const { q, givens, scene, problems } = asked;
  const want: Want = oneOf(q.want, wants, "question.want", problems);
  const who = want === "speed" ? int(q.of, "question.of", problems, 0, 1) : 0;
  for (const m of ["of", "second"])
    if (want !== "speed" && q[m] !== undefined)
      problems.push(`question.${m}: only speed takes it; leave it out`);
  if (want === "speed" && q.second !== undefined && q.second !== true)
    problems.push("question.second: must be true, or left out");
  const start = halfOf(givens.start ?? 0, "givens.start", problems, 0);
  if (!graphOf(asked, "apart", 1) || problems.length > 0 || !start) return undefined;
  const bends = bendsOf(scene!, 0);
  const pieces = piecesOf(bends);
  const moves = readMoves(asked, pieces.length);
  if (!same(start, bends[0]!.h))
    problems.push(
      `givens.start: is ${sayRat(start)}, and the line begins at ${sayRat(bends[0]!.h)}`,
    );
  if (problems.length > 0) return undefined;
  const names = [
    ...new Set(moves.flatMap((of, i) => of.filter((m) => m !== 0).map((m) => nameOf(i, m)))),
  ].sort();

  const told: Equation[] = [];
  if (givens.told !== undefined)
    list(givens.told, "givens.told", problems, 2, 2).forEach((v, i) => {
      if (v === null) return;
      const speed = halfOf(v, `givens.told[${i}]`, problems, 0.5, largestNumber);
      if (!names.includes(nameOf(i, 1)))
        problems.push(`givens.told[${i}]: this person never goes at that speed`);
      if (speed) told.push(equation([[nameOf(i, 1), one]], speed));
    });
  const asks =
    want === "speed"
      ? [nameOf(who, q.second === true ? 2 : 1)]
      : want === "faster-by"
        ? [nameOf(0, 1), nameOf(1, 1)]
        : names;
  for (const name of asks)
    if (!names.includes(name))
      problems.push(`givens.moves[${name[0]}]: never goes at the speed the question asks`);
  if (problems.length > 0) return undefined;

  const answers: Rat[] = [];
  for (const way of gapsOf(pieces, start)) {
    const equations = pieces.map(({ long }, k) =>
      equation(
        moves.flatMap((of, i): [string, Rat][] => {
          const m = of[k]!;
          if (m === 0) return [];
          return [[nameOf(i, m), rat(Math.sign(m) * (i === 0 ? -1 : 1))]];
        }),
        div(sub(way[k + 1]!, way[k]!), long),
      ),
    );
    const solved = reduce([...equations, ...told], names);
    if (solved.clash || !canBeAbove(solved, names)) continue;
    const speeds = new Map(names.map((name) => [name, fixedBy(solved, [[name, one]])]));
    if (asks.some((name) => speeds.get(name) === undefined)) {
      problems.push("givens.moves: more than one pair of speeds fits the line; tell one of them");
      return undefined;
    }
    const speed = (i: number, m: number) => speeds.get(nameOf(i, m))!;
    answers.push(
      want === "speed"
        ? speeds.get(asks[0]!)!
        : want === "faster-by"
          ? size(sub(speed(0, 1), speed(1, 1)))
          : moves.map((of, i) => roadOf(pieces, of, (m) => speed(i, m))).reduce(most),
    );
  }
  if (answers.length === 0) {
    problems.push("givens.moves: no two steady speeds fit every piece of the line");
    return undefined;
  }
  const other = answers.find((a) => !same(a, answers[0]!));
  if (other) {
    const [a, b] = [answers[0]!, other].sort((x, y) => (less(x, y) ? -1 : 1));
    problems.push(
      `givens.moves: two pairs of speeds fit the line, and the answer would be ${sayRat(a!)} or ${sayRat(b!)}`,
    );
    return undefined;
  }
  if (isZero(answers[0]!)) {
    problems.push("question.want: both go as fast as each other, so neither is faster");
    return undefined;
  }
  return numberOf(answers[0]!, ["lines[0]"], problems);
}
