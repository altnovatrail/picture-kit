import type { LineScene } from "../kinds/line.ts";
import type { NecklaceScene } from "../kinds/necklace.ts";
import { int, isObj, largestNumber, type Obj, only, type Problems, wholeOf } from "../read.ts";
import { thingKey } from "../things.ts";
import { noScene, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, sceneless } from "./question.ts";

/**
 * The questions of points and the gaps between them: posts of a fence,
 * things in a row, holes of a strip, beads round a necklace or along a
 * string, cuts across a log, flags on a number line. In a line there is one
 * gap fewer than points, round a closed necklace as many gaps as beads, and a
 * log has one piece more than its cut lines.
 *
 * - `gaps`: how many gaps the points make, a number — of the line, or of
 *   every necklace of the scene added up —, or that count times the amount
 *   each gap stands for, in metres or minutes. The amount is `per` of the
 *   givens, or the one the picture writes on the gaps it labels, every one the
 *   same; with both, they agree. A whole length the picture shows is "?",
 *   what the question asks. With `rows` of the givens the line is one of that
 *   many equal rows, every other given is of one row, and the answer is one
 *   row's times `rows`: seven firs, per 3 and rows 2, make 36; a whole length
 *   shown would be one row's, so it is refused. A fence, a row or a strip whose
 *   middle is not shown has as many points as `points` of the givens tells, or as the label
 *   of its last point says when its labels number the points from the first.
 * - `points`: how many points stand on a line, a number. On a number line,
 *   the first two points stand at its two marks of one thing, and the others
 *   go on at the same step up to `to` of the givens, both ends counted. On a
 *   fence, a row or a strip, the points between the places `between` names,
 *   counted from the left, the two not counted; or every point — the line's
 *   own, or, where its middle is not shown, one more than `gaps` of the givens.
 *   With `rows`, but not with `between`, the line, a number line too, is one of
 *   that many equal rows, `to` and `gaps` are of one row, and the answer is one
 *   row's times `rows`: marks at 0 and 20, to 120 and rows 2 make 14.
 * - `cuts`: how many cuts a log's cut lines make, a number, or that count
 *   times `per` of the givens, the minutes a cut takes; `pieces` of the
 *   givens, where the statement tells them, are one more than the cuts. With
 *   `logs` of the givens the log is one of that many sawn alike: the cuts are
 *   those of all of them, and `pieces` the pieces of all of them, `logs` times
 *   one more than the cut lines: 3 cut lines, logs 3, pieces 12, per 4 make 36.
 * - `pieces`: how many pieces a log's cut lines make, a number; `cuts` of the
 *   givens, where the statement tells them, are the log's cut lines. Pieces
 *   that each show "?" are the ones the question counts.
 * - `gap-worth`: what the gaps between the two places `to` are worth, a
 *   number, when those between the two places `from` are worth `worth` in
 *   all, every gap the same: `worth` shared by the gaps of `from`, times the
 *   gaps of `to`. A pair is the places of two points, counted from 1 at the
 *   left, the smaller first; on one closed necklace they are counted
 *   clockwise from the top, the first bead, and the way goes clockwise from
 *   the first of the pair to the second, past the top for [5, 1]; there
 *   `to` may be "round", every gap of the ring. On a log the places are its
 *   pieces, one more than its cut lines, and the gaps between them its cuts,
 *   so that [1, 4] is a log of 4 pieces. No answer where `worth` is no whole
 *   number of times the gaps of `from`. With `logs` of the givens, on a log,
 *   `from` is of one log and the worth of `to` is taken that many times: from
 *   [1, 4] worth 18, to [1, 3] and logs 5 make 60. With `rows` and `points`,
 *   always the two together, the line is one of that many equal rows and
 *   `points` counts the points of them all: a row has `points` ÷ `rows`, and one
 *   of `from` and `to` may be "row", the whole of one row, with one gap fewer:
 *   rows 2, points 42, "row" worth 1000, to [3, 8] make 250. Refused: points
 *   that `rows` does not share evenly or that leave a row fewer than 2, a line
 *   shown whole with another count, or drawn with as many as a row has or more
 *   where its middle is not shown, a label past the middle that tells another
 *   count, and a place past the row's last.
 * - `reaches`: the place, a number, that lies `far` on from the first place
 *   of `from`, with `from` and `worth` as in gap-worth; on a log, the number
 *   of pieces, and `from` begins at 1. No answer where a gap's worth or the
 *   count of gaps is no whole number, or where the place would stand past the
 *   last one.
 *
 * gap-worth and reaches read a fence, a row or a strip, one necklace or
 * string — reaches no closed necklace —, or a log. On a line whose middle is
 * not shown a place goes up to 10 000, or up to the last point where a number
 * past the middle tells its place. A number that a label, a card or a
 * thing's own label shows is its point's place, or the question is refused;
 * so are labels on the gaps, lengths and a whole length.
 *
 * `rows` reads a fence, a row, a strip and, for points, a number line; a
 * necklace and a log with it are refused, and so is `logs` with any scene but a
 * log. They never stand together.
 *
 * A length that is no whole number of steps has no answer.
 */
export type GapsQuestion =
  | { ask: "gaps" }
  | { ask: "points"; between?: [number, number] }
  | { ask: "cuts" }
  | { ask: "pieces" }
  | { ask: "gap-worth" }
  | { ask: "reaches" };

/**
 * What the statement tells besides the picture; which a question takes is in
 * GapsQuestion: gaps takes per, rows, and points, from 2; points takes gaps,
 * rows, and to, a number of the line; cuts takes per, logs, and pieces, 2 to 13,
 * or to 130 with logs; pieces takes cuts, 1 to 12; gap-worth takes from, worth,
 * and to, two places or "round", all three told, and logs, or rows with points,
 * the points of all rows, from 4, and then "row" for one of from and to;
 * reaches takes from, worth and far, all three told. rows and logs are whole
 * numbers from 2 to 10. A number with no bound of its own here is a whole one up
 * to 10 000.
 */
export type GapsGivens = {
  per?: number;
  points?: number;
  gaps?: number;
  to?: number | [number, number] | "round" | "row";
  pieces?: number;
  cuts?: number;
  from?: [number, number] | "row";
  rows?: number;
  logs?: number;
  worth?: number;
  far?: number;
};

export type GapsScene = LineScene | NecklaceScene;

const members = {
  gaps: [],
  points: ["between"],
  cuts: [],
  pieces: [],
  "gap-worth": [],
  reaches: [],
} as const;
type Ask = keyof typeof members;

const takes: Record<Ask, readonly (keyof GapsGivens)[]> = {
  gaps: ["per", "points", "rows"],
  points: ["gaps", "to", "rows"],
  cuts: ["per", "pieces", "logs"],
  pieces: ["cuts"],
  "gap-worth": ["from", "worth", "to", "rows", "points", "logs"],
  reaches: ["from", "worth", "far"],
};

/** The furthest place gap-worth and reaches name on a line whose middle is not shown. */
const farthest = largestNumber;

/** The most equal rows, or logs sawn alike, that a statement tells of. */
const mostAlike = 10;

/** The styles of line whose points have gaps between them. */
const pointed = ["fence", "row", "belt"] as const;

const isPointed = (s: LineScene) => (pointed as readonly string[]).includes(s.style);

/** drawn is how many points a line draws: posts, things, cut lines, ticks, steps or holes. */
function drawn(s: LineScene): number {
  return s.style === "row" ? s.things!.length : s.count!;
}

/** pointReads are the paths of a line's points: each thing of a row, or the count of the others. */
function pointReads(s: LineScene): string[] {
  return s.style === "row" ? s.things!.map((_, i) => `things[${i}]`) : ["count"];
}

/**
 * lineFacts are the members of a line that show a fact: its points — each
 * thing of a row, or the count of posts, holes, cut lines, ticks or steps —,
 * the labels on its points and on its gaps where one is written, the lengths
 * of its gaps, its whole length, each jump and each mark, and the middle it
 * does not show.
 */
export function lineFacts(s: LineScene): string[] {
  const out = pointReads(s);
  if (s.labels?.some((l) => l !== "")) out.push("labels");
  if (s.gaps?.some((g) => g !== "")) out.push("gaps");
  for (const member of ["lengths", "total", "unseen"] as const)
    if (s[member] !== undefined) out.push(member);
  (s.jumps ?? []).forEach((_, k) => {
    out.push(`jumps[${k}]`);
  });
  (s.marks ?? []).forEach((_, k) => {
    out.push(`marks[${k}]`);
  });
  return out;
}

/** necklaceFacts are each bead of every necklace, and its label and its cut where it has one. */
export function necklaceFacts(s: NecklaceScene): string[] {
  return s.necklaces.flatMap((k, i) => [
    ...k.beads.map((_, j) => `necklaces[${i}].beads[${j}]`),
    ...(k.label !== undefined ? [`necklaces[${i}].label`] : []),
    ...(k.cut !== undefined ? [`necklaces[${i}].cut`] : []),
  ]);
}

/** amountOf reads a gap's label as the amount it stands for: "2 m", "3 min", "4". */
function amountOf(label: string): number | undefined {
  const m = /^(\d+)(?: ?[A-Za-z]+)?$/.exec(label);
  return m ? wholeOf(m[1]!) : undefined;
}

/** labelled is the amount the labelled gaps of a line stand for, if any are labelled. */
function labelled(s: LineScene): number | undefined {
  const labels = (s.gaps ?? []).filter((g) => g !== "");
  return labels.length > 0 ? amountOf(labels[0]!) : undefined;
}

/**
 * numbered is how many points a line whose middle is not shown has, when its
 * labels number the points from the first: the labels at the left end are
 * their places, and those at the right end count on to the last, whose label
 * is the count.
 */
function numbered(s: LineScene): number | undefined {
  const labels = s.labels;
  if (!labels || s.unseen === undefined) return undefined;
  const shown = drawn(s);
  const last = wholeOf(labels[shown - 1] ?? "");
  if (last === undefined || last <= shown) return undefined;
  const fits = labels.every(
    (l, i) => l === "" || l === String(i < s.unseen! ? i + 1 : last - (shown - 1 - i)),
  );
  return fits ? last : undefined;
}

const noRows = "givens.rows: a row is a line of points; leave rows out";

function givensOf(givens: unknown, ask: Ask, problems: Problems): Obj {
  if (givens === undefined) return {};
  if (!isObj(givens)) {
    problems.push("givens: must be an object");
    return {};
  }
  only(givens, takes[ask], "givens", problems, `the givens of ${ask}`);
  for (const key of ["rows", "logs"] as const)
    if (givens[key] !== undefined && takes[ask].includes(key))
      int(givens[key], `givens.${key}`, problems, 2, mostAlike);
  if (ask === "gap-worth" || ask === "reaches") {
    // The pairs of places are read against the scene, which has the places.
    int(givens.worth, "givens.worth", problems, 1, largestNumber);
    if (ask === "reaches") int(givens.far, "givens.far", problems, 1, largestNumber);
    else if (givens.points !== undefined)
      int(givens.points, "givens.points", problems, 4, largestNumber);
    return givens;
  }
  const limits: Record<string, [number, number]> = {
    per: [1, largestNumber],
    points: [2, largestNumber],
    gaps: [1, largestNumber],
    to: [0, largestNumber],
    pieces: [2, givens.logs === undefined ? 13 : 13 * mostAlike],
    cuts: [1, 12],
  };
  for (const key of takes[ask])
    if (givens[key] !== undefined && limits[key])
      int(givens[key], `givens.${key}`, problems, ...limits[key]);
  return givens;
}

function checkGaps(s: GapsScene, g: Obj, problems: Problems): void {
  if (s.kind === "necklace") {
    if (g.points !== undefined)
      problems.push("givens.points: a necklace shows every bead; leave points out");
    if (g.rows !== undefined) problems.push(noRows);
    return;
  }
  if (!isPointed(s)) {
    problems.push(
      `style: gaps reads a fence, a row or a strip; a ${s.style} is read by ${s.style === "log" ? "cuts and pieces" : "points"}`,
    );
    return;
  }
  if (s.lengths !== undefined)
    problems.push("lengths: gaps counts gaps that are all the same; leave lengths out");
  const labels = (s.gaps ?? []).map((l, i) => ({ l, i })).filter(({ l }) => l !== "");
  for (const { l, i } of labels)
    if (amountOf(l) === undefined)
      problems.push(`gaps[${i}]: "${l}" is no amount a gap stands for, as "2 m"`);
  const amounts = new Set(labels.map(({ l }) => amountOf(l)));
  if (amounts.size > 1)
    problems.push("gaps: the labelled gaps differ; gaps counts gaps that are all the same");
  const amount = labelled(s);
  if (amount !== undefined && g.per !== undefined && g.per !== amount)
    problems.push(`givens.per: ${g.per}, and the picture labels a gap ${amount}`);
  if (s.total !== undefined && g.rows !== undefined)
    problems.push(
      "total: is the length of one row, and with rows the question asks all; leave it out",
    );
  else if (s.total !== undefined && s.total !== "?")
    problems.push('total: shows the whole length the question asks; write "?" or leave it out');
  if (s.unseen === undefined) {
    if (g.points !== undefined)
      problems.push("givens.points: the line shows every point; leave points out");
    return;
  }
  const told = numbered(s);
  if (g.points === undefined && told === undefined)
    problems.push(
      "givens.points: the line's middle is not shown, so the statement tells how many points it has",
    );
  if (g.points !== undefined && (g.points as number) <= drawn(s))
    problems.push(
      `givens.points: must be more than the ${drawn(s)} drawn, for the middle not shown holds more`,
    );
  if (g.points !== undefined && told !== undefined && g.points !== told)
    problems.push(`givens.points: ${g.points}, and the label of the last point says ${told}`);
}

function checkPoints(s: GapsScene, q: Obj, g: Obj, problems: Problems): void {
  if (s.kind === "necklace") {
    problems.push("scene.kind: points reads a line: a number line, a fence, a row or a strip");
    return;
  }
  if (s.style === "numbers") {
    if (q.between !== undefined)
      problems.push("question.between: a number line's points are counted up to givens.to");
    if (g.gaps !== undefined) problems.push("givens.gaps: a number line takes to, not gaps");
    const marks = s.marks ?? [];
    if (marks.length !== 2) {
      problems.push("marks: points reads the first two points of a number line, two marks");
      return;
    }
    if (thingKey(marks[0]!.thing) !== thingKey(marks[1]!.thing))
      problems.push("marks[1].thing: the two first points are marks of one thing");
    if (marks[1]!.at <= marks[0]!.at)
      problems.push("marks[1].at: the second point stands further along than the first");
    const ticks = Array.from({ length: s.count! }, (_, i) => (s.start ?? 0) + i * (s.by ?? 1));
    if (g.to === undefined)
      problems.push("givens.to: the statement tells where the last point stands");
    else if (!ticks.includes(g.to as number))
      problems.push(`givens.to: ${g.to} is not on the line`);
    else if ((g.to as number) <= marks[1]!.at)
      problems.push(`givens.to: the last point stands past the second, at ${marks[1]!.at}`);
    return;
  }
  if (!isPointed(s)) {
    problems.push(`style: points reads a number line, a fence, a row or a strip, not a ${s.style}`);
    return;
  }
  if (g.to !== undefined) problems.push("givens.to: only a number line takes to");
  const shown = drawn(s);
  if (q.between !== undefined) {
    const two = Array.isArray(q.between) ? q.between : [];
    if (
      two.length !== 2 ||
      !two.every((p) => Number.isInteger(p) && p >= 1 && p <= shown) ||
      two[0] >= two[1]
    )
      problems.push(
        `question.between: must be two places from 1 to ${shown}, the first to the left, as [3, 8]`,
      );
    if (s.unseen !== undefined)
      problems.push("unseen: points between two places counts them, so the line shows its middle");
    if (g.gaps !== undefined)
      problems.push("givens.gaps: points between two places reads the places, not gaps");
    if (g.rows !== undefined)
      problems.push("givens.rows: points between two places are of one row; leave rows out");
    return;
  }
  if (s.unseen === undefined && g.gaps !== undefined)
    problems.push("givens.gaps: the line shows every point; leave gaps out");
  if (s.unseen !== undefined) {
    if (g.gaps === undefined)
      problems.push(
        "givens.gaps: the line's middle is not shown, so the statement tells how many gaps it has",
      );
    else if ((g.gaps as number) < shown)
      problems.push(`givens.gaps: must be at least ${shown}, for the middle not shown holds more`);
  }
}

function checkLog(s: GapsScene, ask: "cuts" | "pieces", g: Obj, problems: Problems): void {
  if (s.kind === "necklace" || s.style !== "log") {
    problems.push(`style: ${ask} reads a log, style log`);
    return;
  }
  const logs = (g.logs as number | undefined) ?? 1;
  const made = logs * (s.count! + 1);
  if (g.pieces !== undefined && g.pieces !== made)
    problems.push(
      `givens.pieces: ${g.pieces}, and the ${logs === 1 ? "log's" : `${logs} logs'`} ${s.count} cut lines ${logs === 1 ? "" : "each "}make ${made}`,
    );
  if (g.cuts !== undefined && g.cuts !== s.count)
    problems.push(`givens.cuts: ${g.cuts}, and the log has ${s.count} cut lines`);
}

/**
 * numbersAt are the numbers a point shows, each with its path: its label's, its card's or the one
 * a thing carries as a label of its own.
 */
function numbersAt(s: GapsScene, i: number): { value: number; path: string }[] {
  const out: { value: number; path: string }[] = [];
  const add = (shown: string | undefined, path: string) => {
    if (shown !== undefined && /^\d+$/.test(shown)) out.push({ value: Number(shown), path });
  };
  if (s.kind === "line") add(s.labels?.[i], `labels[${i}]`);
  const thing = s.kind === "line" ? s.things?.[i] : s.necklaces[0]!.beads[i];
  const path = s.kind === "line" ? `things[${i}]` : `necklaces[0].beads[${i}]`;
  if (typeof thing === "object") {
    if ("card" in thing) add(thing.card, `${path}.card`);
    else if ("label" in thing) add(thing.label, `${path}.label`);
  }
  return out;
}

/**
 * lastPlace is the last place that a pair may name: the last point, a log's pieces, or, on a line
 * whose middle is not shown, the last point as a number past the middle tells it, or as `row` does,
 * the points of one of equal rows, the furthest one where neither does. It records each number a
 * point shows that is not its place.
 */
function lastPlace(s: GapsScene, problems: Problems, row?: number): number {
  if (s.kind === "line" && s.style === "log") return s.count! + 1;
  const shown = s.kind === "line" ? drawn(s) : s.necklaces[0]!.beads.length;
  const middle = s.kind === "line" ? s.unseen : undefined;
  let last: number | undefined;
  for (let i = 0; i < shown; i++)
    for (const { value, path } of numbersAt(s, i)) {
      if (i < (middle ?? shown)) {
        if (value !== i + 1)
          problems.push(`${path}: shows ${value}, and it stands at place ${i + 1}`);
        continue;
      }
      const tells = value + shown - 1 - i;
      last ??= tells;
      if (tells <= shown || tells !== last)
        problems.push(`${path}: ${value} is no place counted on past the middle not shown`);
    }
  return middle === undefined ? shown : Math.min(last ?? row ?? farthest, farthest);
}

/** rowOf is how many points one row has, when the statement tells the points of all equal rows. */
const rowOf = (g: Obj | GapsGivens): number | undefined =>
  g.rows === undefined ? undefined : (g.points as number) / (g.rows as number);

/** checkRows reads the rows, with their points, and the logs of gap-worth against the scene. */
function checkRows(s: GapsScene, g: Obj, problems: Problems): void {
  const log = s.kind === "line" && s.style === "log";
  if (g.logs !== undefined && !log)
    problems.push("givens.logs: only a log is sawn; leave logs out");
  if (g.rows !== undefined && (log || s.kind === "necklace")) {
    problems.push(noRows);
    return;
  }
  if ((g.rows === undefined) !== (g.points === undefined)) {
    problems.push(
      g.rows === undefined
        ? "givens.points: are the points of all rows together; give rows, or leave points out"
        : `givens.points: tell the points of all ${g.rows} rows together`,
    );
    return;
  }
  if (g.rows === undefined || problems.length > 0) return;
  const row = rowOf(g)!;
  const shown = drawn(s as LineScene);
  if (!Number.isInteger(row))
    problems.push(`givens.points: ${g.rows} equal rows do not share ${g.points} points evenly`);
  else if (row < 2)
    problems.push(`givens.points: ${g.points} leave a row ${row} point; a row has 2 at least`);
  else if ((s as LineScene).unseen === undefined) {
    if (row !== shown)
      problems.push(
        `givens.points: ${g.points} make rows of ${row}, and the line shown whole has ${shown}`,
      );
  } else if (row <= shown)
    problems.push(
      `givens.points: ${g.points} make rows of ${row}; the line draws ${shown}, and its middle not shown holds more`,
    );
}

/** closed tells whether a scene goes round: its one necklace is no string. */
const closed = (s: GapsScene) => s.kind === "necklace" && s.necklaces[0]!.open !== true;

function checkPair(
  value: unknown,
  path: string,
  last: number,
  ring: boolean,
  problems: Problems,
): void {
  if (!Array.isArray(value) || value.length !== 2) {
    problems.push(`${path}: must be two places, as [1, 5]`);
    return;
  }
  const before = problems.length;
  value.forEach((v, i) => {
    int(v, `${path}[${i}]`, problems, 1, last);
  });
  if (problems.length > before) return;
  if (value[0] === value[1]) problems.push(`${path}: names place ${value[0]} twice`);
  else if (!ring && value[0] > value[1])
    problems.push(
      `${path}: the smaller place comes first; only a closed necklace goes past the top`,
    );
}

function checkWorth(s: GapsScene, ask: "gap-worth" | "reaches", g: Obj, problems: Problems): void {
  if (s.kind === "necklace") {
    if (s.necklaces.length > 1) {
      problems.push(`necklaces: ${ask} reads one, and there are ${s.necklaces.length}`);
      return;
    }
    if (ask === "reaches" && closed(s)) {
      problems.push(
        "necklaces[0]: reaches reads a line, a string or a log; a closed necklace comes round again",
      );
      return;
    }
  } else {
    if (!isPointed(s) && s.style !== "log") {
      problems.push(`style: ${ask} reads a fence, a row, a strip or a log, not a ${s.style}`);
      return;
    }
    if (s.gaps?.some((l) => l !== ""))
      problems.push(`gaps: ${ask} is told what gaps are worth by givens.worth; leave gaps out`);
    if (s.lengths !== undefined)
      problems.push(`lengths: ${ask} reads gaps that are all the same; leave lengths out`);
    if (s.total !== undefined)
      problems.push(`total: ${ask} is told what gaps are worth by givens.worth; leave total out`);
  }
  if (ask === "gap-worth") {
    const before = problems.length;
    checkRows(s, g, problems);
    if (problems.length > before || (g.rows !== undefined && before > 0)) return;
  }
  const row = ask === "gap-worth" ? rowOf(g) : undefined;
  const last = lastPlace(s, problems, row);
  if (row !== undefined && last !== row)
    problems.push(
      `givens.points: make rows of ${row}, and the label past the middle tells ${last}`,
    );
  const ring = closed(s);
  if (row !== undefined && g.from === "row") {
    if (g.to === "row") problems.push('givens.to: is "row", as from is; one of them is, at most');
  } else checkPair(g.from, "givens.from", last, ring, problems);
  if (ask === "reaches") {
    if (s.kind === "line" && s.style === "log" && Array.isArray(g.from) && g.from[0] !== 1)
      problems.push("givens.from: on a log reaches counts its pieces, so from begins at 1");
  } else if (g.to === "row" && row !== undefined) return;
  else if (g.to !== "round") checkPair(g.to, "givens.to", last, ring, problems);
  else if (!ring)
    problems.push('givens.to: "round" is every gap of a closed necklace; name two places');
}

function check(question: unknown, givens: unknown, scene: GapsScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  // gap-worth and reaches need their givens, so givens left out are read as none told.
  const needs = ask === "gap-worth" || ask === "reaches";
  const g = givensOf(needs ? (givens ?? {}) : givens, ask, problems);
  if (!scene) {
    sceneless(ask, "a line, a necklace or a log", problems);
    return problems;
  }
  if (ask === "gaps") checkGaps(scene, g, problems);
  else if (ask === "points") checkPoints(scene, q, g, problems);
  else if (ask === "gap-worth" || ask === "reaches") checkWorth(scene, ask, g, problems);
  else checkLog(scene, ask, g, problems);
  return problems;
}

function solveGaps(scene: GapsScene, g: GapsGivens): Proof {
  if (scene.kind === "necklace") {
    const count = scene.necklaces.reduce((sum, k) => sum + k.beads.length - (k.open ? 1 : 0), 0);
    const reads = scene.necklaces.flatMap((k, i) =>
      k.beads.map((_, j) => `necklaces[${i}].beads[${j}]`),
    );
    return solved({ number: count * (g.per ?? 1) }, reads);
  }
  const reads = pointReads(scene);
  let points = drawn(scene);
  if (scene.unseen !== undefined) {
    reads.push("unseen");
    const told = numbered(scene);
    if (told !== undefined) reads.push("labels");
    points = g.points ?? told!;
  }
  const amount = labelled(scene);
  if (amount !== undefined) reads.push("gaps");
  if (scene.total !== undefined) reads.push("total");
  return solved({ number: (points - 1) * (g.per ?? amount ?? 1) * (g.rows ?? 1) }, reads);
}

function solvePoints(scene: LineScene, q: GapsQuestion & { ask: "points" }, g: GapsGivens): Proof {
  if (scene.style === "numbers") {
    const [first, second] = scene.marks!;
    const reads = ["count", "marks[0]", "marks[1]"];
    const step = second!.at - first!.at;
    const span = (g.to as number) - first!.at;
    if (span % step !== 0)
      return unsolved(`from ${first!.at} to ${g.to} is no whole number of steps of ${step}`, reads);
    return solved({ number: (span / step + 1) * (g.rows ?? 1) }, reads);
  }
  const rows = g.rows ?? 1;
  const reads = pointReads(scene);
  if (q.between) {
    if (scene.labels?.some((l) => l !== "")) reads.push("labels");
    return solved({ number: q.between[1] - q.between[0] - 1 }, reads);
  }
  if (scene.unseen !== undefined)
    return solved({ number: (g.gaps! + 1) * rows }, [...reads, "unseen"]);
  return solved({ number: drawn(scene) * rows }, reads);
}

/** solveWorth finds what one gap is worth, and what the gaps asked are worth or the place reached. */
function solveWorth(scene: GapsScene, ask: "gap-worth" | "reaches", g: GapsGivens): Proof {
  const reads =
    scene.kind === "necklace"
      ? scene.necklaces[0]!.beads.map((_, j) => `necklaces[0].beads[${j}]`)
      : pointReads(scene);
  if (scene.kind === "line") {
    if (scene.unseen !== undefined) reads.push("unseen");
    if (scene.labels?.some((l) => l !== "")) reads.push("labels");
  }
  const last = lastPlace(scene, [], rowOf(g));
  // Only on a ring is the second place before the first: the way goes on past the top.
  const between = ([a, b]: [number, number]) => (b > a ? b - a : b - a + last);
  const shared = g.from === "row" ? last - 1 : between(g.from!);
  if (g.worth! % shared !== 0)
    return unsolved(`${g.worth} shared by ${shared} gaps is no whole number`, reads);
  const one = g.worth! / shared;
  if (ask === "gap-worth") {
    const whole = { round: last, row: last - 1 };
    const asked = typeof g.to === "string" ? whole[g.to] : between(g.to as [number, number]);
    return solved({ number: one * asked * (g.logs ?? 1) }, reads);
  }
  if (g.far! % one !== 0) return unsolved(`${g.far} is no whole number of gaps of ${one}`, reads);
  const place = (g.from![0] as number) + g.far! / one;
  if (place > last)
    return unsolved(`the places end at ${last}, and ${g.far} on would be place ${place}`, reads);
  return solved({ number: place }, reads);
}

function solve(scene: GapsScene | undefined, question: GapsQuestion, givens?: GapsGivens): Proof {
  if (!scene) return noScene;
  const g = givens ?? {};
  if (question.ask === "gaps") return solveGaps(scene, g);
  if (question.ask === "gap-worth" || question.ask === "reaches")
    return solveWorth(scene, question.ask, g);
  const line = scene as LineScene;
  if (question.ask === "points") return solvePoints(line, question, g);
  if (question.ask === "cuts")
    return solved({ number: line.count! * (g.logs ?? 1) * (g.per ?? 1) }, ["count"]);
  // Pieces each marked "?" ask for what the question counts.
  const asked = (line.gaps ?? []).length > 0 && line.gaps!.every((l) => l === "?");
  return solved({ number: line.count! + 1 }, asked ? ["count", "gaps"] : ["count"]);
}

function facts(scene: GapsScene): string[] {
  return scene.kind === "necklace" ? necklaceFacts(scene) : lineFacts(scene);
}

/** gapsSolver counts points, gaps, cuts and pieces: the questions of GapsQuestion. */
export const gapsSolver: Solver<GapsScene, GapsQuestion, GapsGivens> = {
  name: "gaps",
  kinds: ["line", "necklace"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
