import type { LineScene } from "../kinds/line.ts";
import type { NecklaceScene } from "../kinds/necklace.ts";
import { int, isObj, type Obj, only, type Problems } from "../read.ts";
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
 *   what the question asks. A fence, a row or a strip whose middle is not
 *   shown has as many points as `points` of the givens tells, or as the label
 *   of its last point says when its labels number the points from the first.
 * - `points`: how many points stand on a line, a number. On a number line,
 *   the first two points stand at its two marks of one thing, and the others
 *   go on at the same step up to `to` of the givens, both ends counted. On a
 *   fence, a row or a strip, the points between the places `between` names,
 *   counted from the left, the two not counted; or every point — the line's
 *   own, or, where its middle is not shown, one more than `gaps` of the givens.
 * - `cuts`: how many cuts a log's cut lines make, a number, or that count
 *   times `per` of the givens, the minutes a cut takes; `pieces` of the
 *   givens, where the statement tells them, are one more than the cuts.
 * - `pieces`: how many pieces a log's cut lines make, a number; `cuts` of the
 *   givens, where the statement tells them, are the log's cut lines. Pieces
 *   that each show "?" are the ones the question counts.
 *
 * A length that is no whole number of steps has no answer.
 */
export type GapsQuestion =
  | { ask: "gaps" }
  | { ask: "points"; between?: [number, number] }
  | { ask: "cuts" }
  | { ask: "pieces" };

/** What the statement tells besides the picture; which a question takes is in GapsQuestion. */
export type GapsGivens = {
  per?: number;
  points?: number;
  gaps?: number;
  to?: number;
  pieces?: number;
  cuts?: number;
};

export type GapsScene = LineScene | NecklaceScene;

const members = { gaps: [], points: ["between"], cuts: [], pieces: [] } as const;
type Ask = keyof typeof members;

const takes: Record<Ask, readonly (keyof GapsGivens)[]> = {
  gaps: ["per", "points"],
  points: ["gaps", "to"],
  cuts: ["per", "pieces"],
  pieces: ["cuts"],
};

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
  const m = /^(\d{1,3})(?: ?[A-Za-z]+)?$/.exec(label);
  return m ? Number(m[1]) : undefined;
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
  const last = Number(labels[shown - 1]);
  if (!/^\d{1,2}$/.test(labels[shown - 1] ?? "") || last <= shown) return undefined;
  const fits = labels.every(
    (l, i) => l === "" || l === String(i < s.unseen! ? i + 1 : last - (shown - 1 - i)),
  );
  return fits ? last : undefined;
}

function givensOf(givens: unknown, ask: Ask, problems: Problems): Obj {
  if (givens === undefined) return {};
  if (!isObj(givens)) {
    problems.push("givens: must be an object");
    return {};
  }
  only(givens, takes[ask], "givens", problems, `the givens of ${ask}`);
  const limits: Record<keyof GapsGivens, [number, number]> = {
    per: [1, 20],
    points: [2, 20],
    gaps: [1, 20],
    to: [0, 999],
    pieces: [2, 13],
    cuts: [1, 12],
  };
  for (const key of takes[ask])
    if (givens[key] !== undefined) int(givens[key], `givens.${key}`, problems, ...limits[key]);
  return givens;
}

function checkGaps(s: GapsScene, g: Obj, problems: Problems): void {
  if (s.kind === "necklace") {
    if (g.points !== undefined)
      problems.push("givens.points: a necklace shows every bead; leave points out");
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
  if (s.total !== undefined && s.total !== "?")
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
    if (JSON.stringify(marks[0]!.thing) !== JSON.stringify(marks[1]!.thing))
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
  if (g.pieces !== undefined && g.pieces !== s.count! + 1)
    problems.push(
      `givens.pieces: ${g.pieces}, and the log's ${s.count} cut lines make ${s.count! + 1}`,
    );
  if (g.cuts !== undefined && g.cuts !== s.count)
    problems.push(`givens.cuts: ${g.cuts}, and the log has ${s.count} cut lines`);
}

function check(question: unknown, givens: unknown, scene: GapsScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  const g = givensOf(givens, ask, problems);
  if (!scene) {
    sceneless(ask, "a line, a necklace or a log", problems);
    return problems;
  }
  if (ask === "gaps") checkGaps(scene, g, problems);
  else if (ask === "points") checkPoints(scene, q, g, problems);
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
  return solved({ number: (points - 1) * (g.per ?? amount ?? 1) }, reads);
}

function solvePoints(scene: LineScene, q: GapsQuestion & { ask: "points" }, g: GapsGivens): Proof {
  if (scene.style === "numbers") {
    const [first, second] = scene.marks!;
    const reads = ["count", "marks[0]", "marks[1]"];
    const step = second!.at - first!.at;
    const span = g.to! - first!.at;
    if (span % step !== 0)
      return unsolved(`from ${first!.at} to ${g.to} is no whole number of steps of ${step}`, reads);
    return solved({ number: span / step + 1 }, reads);
  }
  const reads = pointReads(scene);
  if (q.between) {
    if (scene.labels?.some((l) => l !== "")) reads.push("labels");
    return solved({ number: q.between[1] - q.between[0] - 1 }, reads);
  }
  if (scene.unseen !== undefined) return solved({ number: g.gaps! + 1 }, [...reads, "unseen"]);
  return solved({ number: drawn(scene) }, reads);
}

function solve(scene: GapsScene | undefined, question: GapsQuestion, givens?: GapsGivens): Proof {
  if (!scene) return noScene;
  const g = givens ?? {};
  if (question.ask === "gaps") return solveGaps(scene, g);
  const line = scene as LineScene;
  if (question.ask === "points") return solvePoints(line, question, g);
  if (question.ask === "cuts") return solved({ number: line.count! * (g.per ?? 1) }, ["count"]);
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
