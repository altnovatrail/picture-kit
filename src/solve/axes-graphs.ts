// The questions of axes about a graph over time: one walk, two walks, and the way as the area under
// a line of speed.

import { askedHeight } from "../kinds/axes-parts.ts";
import {
  add,
  div,
  isZero,
  less,
  mul,
  type Rat,
  rat,
  same,
  sayRat,
  sign,
  sub,
  zero,
} from "../kinds/exact.ts";
import { list, oneOf } from "../read.ts";
import {
  type Asked,
  type Bend,
  bendsOf,
  type Found,
  firstRoot,
  graphOf,
  half,
  halfOf,
  heightAt,
  least,
  most,
  numberOf,
  type Piece,
  piecesOf,
  size,
  timesOf,
} from "./axes-parts.ts";
import { refOf } from "./question.ts";

const sumOf = (all: readonly Rat[]): Rat => all.reduce(add, zero);

// --- walk ---------------------------------------------------------------------------

const walkWants = ["fastest", "slowest", "way", "rest", "without-rest"] as const;

export function walk(asked: Asked): Found | undefined {
  const { q, scene, problems } = asked;
  const want = oneOf(q.want, walkWants, "question.want", problems);
  if (!graphOf(asked, "from home", 1) || problems.length > 0) return undefined;
  const reads = ["lines[0]"];
  const pieces = piecesOf(bendsOf(scene!, 0));
  const level = pieces.filter((p) => isZero(p.rise));
  const going = pieces.filter((p) => !isZero(p.rise));
  const speed = (p: Piece) => div(size(p.rise), p.long);
  if (going.length === 0) {
    problems.push("lines[0]: is level all along, so nobody walks");
    return undefined;
  }
  if (want === "rest") {
    if (level.length > 0) return numberOf(sumOf(level.map((p) => p.long)), reads, problems);
    problems.push("lines[0]: is never level, so nobody rests");
    return undefined;
  }
  const way = sumOf(going.map((p) => size(p.rise)));
  if (want === "way") return numberOf(way, reads, problems);
  if (want !== "without-rest")
    return numberOf(going.map(speed).reduce(want === "fastest" ? most : least), reads, problems);
  const first = pieces[0]!;
  if (isZero(first.rise)) {
    problems.push("lines[0].points[1]: the first piece is level, so it gives no speed to go on at");
    return undefined;
  }
  const saved = sub(sumOf(pieces.map((p) => p.long)), div(way, speed(first)));
  if (sign(saved) > 0) return numberOf(saved, reads, problems);
  problems.push("lines[0]: at the speed of the first piece the end would come no earlier");
  return undefined;
}

// --- two-walks ----------------------------------------------------------------------

const twoWants = ["meet", "farthest", "least-speed", "most-speed"] as const;

/** apartAt is how much higher the first of two lines is than the second at a time. */
const apartAt = ([a, b]: readonly Bend[][], t: Rat): Rat => sub(heightAt(a!, t), heightAt(b!, t));

/** meetsAt is the first time two lines are as high after they were not, in a stretch of time. */
function meetsAt(both: readonly Bend[][], from: Rat, to: Rat): Rat | undefined {
  const times = timesOf(both, from, to);
  let parted = false;
  for (const [k, t] of times.entries()) {
    const now = apartAt(both, t);
    if (k > 0) {
      const last = times[k - 1]!;
      const was = apartAt(both, last);
      if (parted && (isZero(now) || sign(now) !== sign(was)))
        return add(last, div(mul(sub(t, last), was), sub(was, now)));
    }
    parted ||= !isZero(now);
  }
  return undefined;
}

/** farthestAt are the times at which two lines are farthest apart, each a bend. */
function farthestAt(both: readonly Bend[][], from: Rat, to: Rat): Rat[] {
  const times = timesOf(both, from, to);
  const gaps = times.map((t) => size(apartAt(both, t)));
  const widest = gaps.reduce(most);
  return isZero(widest) ? [] : times.filter((_, i) => same(gaps[i]!, widest));
}

function bothWalks(asked: Asked, want: "meet" | "farthest"): Found | undefined {
  const { scene, problems } = asked;
  if (!graphOf(asked, "from home", 2)) return undefined;
  const both = [bendsOf(scene!, 0), bendsOf(scene!, 1)];
  const starts = both.map((b) => b[0]!.t);
  const ends = both.map((b) => b.at(-1)!.t);
  // Whoever sets off later is at home until then, or the picture leaves it open: the answer has to
  // be the same where both lines are drawn and with each of the two standing still beyond its own.
  const drawn = [starts.reduce(most), ends.reduce(least)] as const;
  const whole = [starts.reduce(least), ends.reduce(most)] as const;
  const reads = ["lines[0]", "lines[1]"];
  if (!less(drawn[0], drawn[1])) {
    problems.push("lines[1]: the two lines are never drawn at one time");
    return undefined;
  }
  const open = () => {
    problems.push(
      `lines: where only one of them is drawn, the other may change the answer; draw both from ${sayRat(whole[0])} to ${sayRat(whole[1])}`,
    );
    return undefined;
  };
  if (want === "meet") {
    const at = meetsAt(both, ...drawn);
    const beyond = meetsAt(both, ...whole);
    if (!at && !beyond) return { none: "the two never meet after the start", reads };
    return at && beyond && same(at, beyond) ? numberOf(at, reads, problems) : open();
  }
  const at = farthestAt(both, ...drawn);
  const beyond = farthestAt(both, ...whole);
  if (at.length > 1 || at.length === 0)
    problems.push(
      at.length === 0
        ? "lines: the two are never apart"
        : `lines: the two are farthest apart at ${at.length} bends, at ${at.map(sayRat).join(" and ")}`,
    );
  if (at.length !== 1) return undefined;
  return beyond.length === 1 && same(at[0]!, beyond[0]!)
    ? numberOf(at[0]!, reads, problems)
    : open();
}

/**
 * The one who sets off later goes at one speed from home and comes to the line on its first level
 * piece away from home: at its end at the least speed, at its beginning at the most.
 */
export function twoWalks(asked: Asked): Found | undefined {
  const { q, givens, scene, problems } = asked;
  const want = oneOf(q.want, twoWants, "question.want", problems);
  if (problems.length > 0) return undefined;
  if (want === "meet" || want === "farthest") {
    if (givens.start === undefined) return bothWalks(asked, want);
    problems.push(`givens.start: ${want} reads two lines; leave it out`);
    return undefined;
  }
  const start = halfOf(givens.start, "givens.start", problems, 0);
  if (!graphOf(asked, "from home", 1) || !start) return undefined;
  const bends = bendsOf(scene!, 0);
  const level = piecesOf(bends).find((p) => isZero(p.rise) && sign(p.from.h) > 0);
  if (!level) {
    problems.push("lines[0]: has no level piece away from home to come to");
    return undefined;
  }
  const at = want === "least-speed" ? level.to.t : level.from.t;
  if (!less(start, at)) {
    problems.push(
      `givens.start: must be before ${sayRat(at)}, ${want === "least-speed" ? "the end" : "the beginning"} of the level piece`,
    );
    return undefined;
  }
  const speed = div(level.from.h, sub(at, start));
  // Between two bends neither turns, so the later one is behind all the way if it is at each bend.
  const between = timesOf([bends], start, at).slice(1, -1);
  const behind = (t: Rat) => less(mul(speed, sub(t, start)), heightAt(bends, t));
  if (!between.every(behind) || (between.length === 0 && isZero(heightAt(bends, start)))) {
    problems.push("givens.start: at that speed the two meet before the level piece");
    return undefined;
  }
  return numberOf(speed, ["lines[0]"], problems);
}

// --- under --------------------------------------------------------------------------

const underWants = ["way", "height", "when", "level", "lost"] as const;
type UnderWant = (typeof underWants)[number];

/** What each want takes of the question and of the givens. */
const underTakes: Record<UnderWant, { question: readonly string[]; givens: readonly string[] }> = {
  way: { question: ["of", "from", "until"], givens: [] },
  height: { question: ["of"], givens: ["way"] },
  when: { question: ["of"], givens: ["part"] },
  level: { question: ["of"], givens: [] },
  lost: { question: ["of"], givens: [] },
};

/** areaOf is the area under a line between two times on it. */
const areaOf = (bends: readonly Bend[], from: Rat, to: Rat): Rat => {
  const times = timesOf([bends], from, to);
  return sumOf(
    times.slice(1).map((t, i) => {
      const last = times[i]!;
      return mul(mul(half, sub(t, last)), add(heightAt(bends, t), heightAt(bends, last)));
    }),
  );
};

/**
 * evenAt is the first time after the first at which an amount that grows at a rate is 0 after it was
 * not: the rate runs straight between two times, so the amount is a square there.
 */
function evenAt(
  times: readonly Rat[],
  rate: (t: Rat) => Rat,
  start: Rat,
): Rat | "irrational" | undefined {
  let amount = start;
  for (const [i, t] of times.slice(1).entries()) {
    const last = times[i]!;
    const long = sub(t, last);
    const [d0, d1] = [rate(last), rate(t)];
    const bend = div(mul(half, sub(d1, d0)), long);
    if (!(isZero(amount) && isZero(d0) && isZero(d1))) {
      const root = firstRoot(bend, d0, amount, long);
      if (root === "irrational") return root;
      if (root) return add(last, root);
    }
    amount = add(amount, mul(mul(half, long), add(d0, d1)));
  }
  return undefined;
}

function partOf(value: unknown): Rat | undefined {
  const read = typeof value === "string" ? /^([1-9]\d{0,2})\/([1-9]\d{0,2})$/.exec(value) : null;
  const part = read ? rat(Number(read[1]), Number(read[2])) : undefined;
  return part && less(part, rat(1)) ? part : undefined;
}

/** linesAsked reads of: one line, or for level two, left out where the scene has no others. */
function linesAsked({ q, scene, problems }: Asked, count: number): number[] | undefined {
  const lines = scene!.lines!;
  if (q.of === undefined) {
    if (lines.length === count) return lines.map((_, i) => i);
    problems.push(
      count === 1
        ? `question.of: the scene has ${lines.length} lines; name the one asked by its index or label`
        : "question.of: must name two lines by their indexes or labels",
    );
    return undefined;
  }
  const refs = count === 1 ? [q.of] : list(q.of, "question.of", problems, 2, 2);
  const at = refs.map((r, i) =>
    refOf(
      r,
      lines.map((l) => l.label),
      "lines",
      count === 1 ? "question.of" : `question.of[${i}]`,
      problems,
    ),
  );
  if (problems.length > 0) return undefined;
  if (count === 2 && at[0] === at[1]) {
    problems.push("question.of: names one line twice");
    return undefined;
  }
  return at as number[];
}

/** metresOf refuses an area that is no way: metres each second over minutes, say. */
function metresOf({ ask, scene, problems }: Asked): boolean {
  const unit = { seconds: "second", minutes: "minute", hours: "hour" }[scene!.across.title!];
  if (scene!.up.title!.endsWith(`each ${unit}`)) return true;
  problems.push(
    `up.title: ${ask} reads a way, and ${scene!.up.title} over ${scene!.across.title} is none; give both lines one unit of time`,
  );
  return false;
}

export function under(asked: Asked): Found | undefined {
  const { q, givens, scene, problems } = asked;
  const want = oneOf(q.want, underWants, "question.want", problems);
  if (problems.length > 0) return undefined;
  const takes = underTakes[want];
  for (const m of ["of", "from", "until"])
    if (q[m] !== undefined && !takes.question.includes(m))
      problems.push(`question.${m}: ${want} does not take it; leave it out`);
  for (const m of ["way", "part"])
    if (givens[m] !== undefined && !takes.givens.includes(m))
      problems.push(`givens.${m}: ${want} does not take it; leave it out`);
  if (!graphOf(asked, "each", 0, want === "height") || problems.length > 0) return undefined;
  const of = linesAsked(asked, want === "level" ? 2 : 1);
  if (!of) return undefined;
  const reads = of.map((i) => `lines[${i}]`);
  const bends = bendsOf(scene!, of[0]!);
  const [begin, end] = [bends[0]!.t, bends.at(-1)!.t];

  if (want === "way") {
    if (!metresOf(asked)) return undefined;
    const from = q.from === undefined ? begin : halfOf(q.from, "question.from", problems, 0);
    const until = q.until === undefined ? end : halfOf(q.until, "question.until", problems, 0);
    if (!from || !until) return undefined;
    if (less(from, begin) || less(end, until) || !less(from, until)) {
      problems.push(
        `question.from: from and until must be two times on the line, from ${sayRat(begin)} to ${sayRat(end)}, the first before the second`,
      );
      return undefined;
    }
    return numberOf(areaOf(bends, from, until), reads, problems);
  }

  if (want === "height") {
    const way = halfOf(givens.way, "givens.way", problems, 1);
    if (!metresOf(asked) || !way) return undefined;
    const height = askedHeight(scene!);
    if (height === undefined || !scene!.lines![of[0]!]!.points.some(([, y]) => y === height)) {
      problems.push(`ask: height reads the "?" of this line, and it has none`);
      return undefined;
    }
    // Every bend is at 0 or at the height asked, so the area grows with the height.
    const drawn = rat(height * 2, 2);
    const found = mul(drawn, div(way, areaOf(bends, begin, end)));
    if (!same(found, drawn)) {
      problems.push(
        `givens.way: makes the height ${sayRat(found)}, and the scene draws it at ${height}`,
      );
      return undefined;
    }
    return numberOf(found, reads, problems);
  }

  if (want === "when") {
    const part = partOf(givens.part);
    if (!part) {
      problems.push('givens.part: must be a part of the way, as "1/2"');
      return undefined;
    }
    const whole = areaOf(bends, begin, end);
    if (isZero(whole)) {
      problems.push(`${reads[0]}: is at 0 all along, so there is no way`);
      return undefined;
    }
    const times = bends.map((b) => b.t);
    const at = evenAt(times, (t) => heightAt(bends, t), sub(zero, mul(part, whole)));
    if (at === undefined || at === "irrational") return oddTime(asked);
    // Standing still just then, the part is done at every moment of the rest.
    const next = times.find((t) => less(at, t));
    if (next && isZero(heightAt(bends, at)) && isZero(heightAt(bends, next))) {
      problems.push(`${reads[0]}: the part is done as it stands still, at no one time`);
      return undefined;
    }
    return numberOf(at, reads, problems);
  }

  if (want === "level") {
    const other = bendsOf(scene!, of[1]!);
    if (!same(other[0]!.t, begin)) {
      problems.push(`${reads[1]}: must begin when ${reads[0]} does; draw a wait at 0`);
      return undefined;
    }
    const times = timesOf([bends, other], begin, least(end, other.at(-1)!.t));
    const at = evenAt(times, (t) => sub(heightAt(bends, t), heightAt(other, t)), zero);
    if (at === "irrational") return oddTime(asked);
    if (at) return numberOf(at, reads, problems);
    return { none: "the two ways are never equal again on the graph", reads };
  }

  const height = bends[0]!.h;
  if (isZero(height) || !same(bends.at(-1)!.h, height) || bends.some((b) => less(height, b.h))) {
    problems.push(
      `${reads[0]}: lost reads a line that begins above 0, goes no higher and ends as high as it began`,
    );
    return undefined;
  }
  const missing = sub(mul(height, sub(end, begin)), areaOf(bends, begin, end));
  if (isZero(missing)) {
    problems.push(`${reads[0]}: never falls below its first height, so nothing is lost`);
    return undefined;
  }
  return numberOf(div(missing, height), reads, problems);
}

function oddTime({ problems }: Asked): undefined {
  problems.push("question: the time is no fraction; axes answers whole numbers and halves alone");
  return undefined;
}
