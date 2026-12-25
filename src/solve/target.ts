import { type Board, type Score, sumOf, type TargetScene } from "../kinds/target.ts";
import { int, isObj, largestNumber, only, type Problems } from "../read.ts";
import { noScene, type Offered, type Proof, type Solver, solved, unsolved } from "./proof.ts";
import { askOf, refOf, sceneless } from "./question.ts";

/** A board of a scene of targets, by its index in targets or by its label. */
export type BoardRef = number | string;

/**
 * The questions about boards that darts hit: rings from the centre out,
 * zones with a bull's-eye or not, or pegs that hoops land on. Each dart
 * scores the score of the ring or the zone it hits, each hoop the score of
 * its peg, as the kind adds them for a board's total. A board is the one
 * board, or the one board names, by its index or its label.
 *
 * - `score`: what the darts or hoops of a board score, a number. A board
 *   that shows its total already, has nothing on it, or has a dart in a ring
 *   whose score is asked, is refused.
 * - `impossible-total`: which of the totals the task's options offer, each
 *   a number, the darts the statement names, givens.darts, cannot score all
 *   together on a board of rings or zones, every dart hitting it: a number.
 *   Every way the darts can land is tried, at most 4 darts. A board with a
 *   dart drawn shows what the task does not need.
 * - `ways-to-score`: in how many ways so many darts, givens.darts, 1 to 4,
 *   score givens.total, 1 to 10 000, all together on a board of rings or
 *   zones, every dart hitting it: a number. Two ways differ when some score is
 *   hit a different number of times, so the order of the darts does not count,
 *   and parts with one score, the bull's-eye too, are one. A board of pegs,
 *   with a dart drawn or with a score asked is refused. No way at all has no
 *   answer.
 * - `which-holder-most`, `which-holder-fewest`: the board whose darts or
 *   hoops score the most or the fewest, named by its label as a text; there
 *   are two boards or more, each with a label of its own. A tie has no answer.
 *
 * Only impossible-total and ways-to-score take givens.
 */
export type TargetQuestion =
  | { ask: "score"; board?: BoardRef }
  | { ask: "impossible-total" | "ways-to-score"; board?: BoardRef }
  | { ask: "which-holder-most" | "which-holder-fewest" };

export type TargetGivens = {
  /** How many darts the statement says hit the board, for impossible-total and ways-to-score. */
  darts?: number;
  /** What the darts score together, for ways-to-score. */
  total?: number;
};

const members = {
  score: ["board"],
  "impossible-total": ["board"],
  "ways-to-score": ["board"],
  "which-holder-most": [],
  "which-holder-fewest": [],
} as const;

/** The givens of the questions that take some. */
const givensOf: Partial<Record<keyof typeof members, readonly string[]>> = {
  "impossible-total": ["darts"],
  "ways-to-score": ["darts", "total"],
};

const mostDarts = 4;

const shown = (s: Score): number | undefined =>
  typeof s === "number" ? s : s.ask ? undefined : s.score;

/** regionsOf names the members of a board that give scores, and the paths of those that show one. */
function regionsOf(b: Board, at: string): string[] {
  const out: string[] = [];
  for (const m of ["rings", "zones"] as const)
    if (b[m]?.some((s) => shown(s) !== undefined)) out.push(`${at}.${m}`);
  if (b.bull !== undefined && shown(b.bull) !== undefined) out.push(`${at}.bull`);
  if (b.pegs?.some((p) => p.score !== undefined || (p.hoops ?? 0) > 0)) out.push(`${at}.pegs`);
  return out;
}

/** boardFacts are what a board shows: its scores, its darts and a total that is a number. */
function boardFacts(b: Board, i: number): string[] {
  const at = `targets[${i}]`;
  return [
    ...regionsOf(b, at),
    ...((b.hits?.length ?? 0) > 0 ? [`${at}.hits`] : []),
    ...(typeof b.total === "number" ? [`${at}.total`] : []),
  ];
}

/** boardOf reads the board a question names, or the one board, and gives its index. */
function boardOf(q: { board?: unknown }, scene: TargetScene, ask: string, problems: Problems) {
  const labels = scene.targets.map((b) => b.label);
  if (q.board !== undefined) return refOf(q.board, labels, "targets", "question.board", problems);
  if (scene.targets.length === 1) return 0;
  problems.push(`question.board: ${ask} reads one board of ${scene.targets.length}; name it`);
  return undefined;
}

/** asked lists, for a board, why a question that adds its score cannot read it. */
function unreadable(b: Board, at: string): string[] {
  if (b.pegs)
    return b.pegs.flatMap((p, j) =>
      p.ask && (p.hoops ?? 0) > 0 ? [`${at}.pegs[${j}]: holds hoops, and its score is asked`] : [],
    );
  return (b.hits ?? []).flatMap((h, j) => {
    const s = h === "bull" ? b.bull! : (b.rings ?? b.zones)![h - 1]!;
    return shown(s) === undefined
      ? [`${at}.hits[${j}]: lands where the score is asked, which the question has to read`]
      : [];
  });
}

/** totalsOf are the totals the options offer, each once. */
const totalsOf = (offered: Offered | undefined) => [
  ...new Set((offered?.options ?? []).flatMap((o) => ("number" in o ? [o.number] : []))),
];

function check(
  question: unknown,
  givens: unknown,
  scene: TargetScene | undefined,
  offered?: Offered,
): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  const ask = read?.ask;
  if (givens !== undefined) {
    if (!isObj(givens)) problems.push("givens: must be an object");
    else {
      only(
        givens,
        (ask && givensOf[ask]) ?? [],
        "givens",
        problems,
        `the givens of ${ask ?? "targets"}`,
      );
      if (givens.darts !== undefined) int(givens.darts, "givens.darts", problems, 1, mostDarts);
    }
  }
  const counts = ask === "impossible-total" || ask === "ways-to-score";
  if (counts && (!isObj(givens) || givens.darts === undefined))
    problems.push(`givens.darts: ${ask} needs the number of darts the statement names`);
  if (ask === "ways-to-score") {
    if (!isObj(givens) || givens.total === undefined)
      problems.push("givens.total: ways-to-score needs the total the statement names");
    else int(givens.total, "givens.total", problems, 1, largestNumber);
  }
  if (ask === "impossible-total") {
    (offered?.options ?? []).forEach((o, i) => {
      if (!("number" in o) || !Number.isInteger(o.number) || o.number < 0)
        problems.push(`options[${i}]: impossible-total offers totals, each a whole number`);
    });
    if (totalsOf(offered).length < 2)
      problems.push(
        "options: impossible-total asks which of the totals offered; offer two or more",
      );
  }
  if (!read) return problems;
  if (!scene) {
    sceneless(read.ask, "a scene of targets", problems);
    return problems;
  }
  const { q } = read;
  if (ask === "score") {
    const i = boardOf(q, scene, ask, problems);
    if (i === undefined) return problems;
    const b = scene.targets[i]!;
    const at = `targets[${i}]`;
    if (typeof b.total === "number") problems.push(`${at}.total: shows the score already`);
    const things = b.pegs ? b.pegs.reduce((s, p) => s + (p.hoops ?? 0), 0) : (b.hits?.length ?? 0);
    if (things === 0) problems.push(`${at}: has no ${b.pegs ? "hoops" : "darts"} to score`);
    problems.push(...unreadable(b, at));
  }
  if (counts) {
    const i = boardOf(q, scene, ask, problems);
    if (i === undefined) return problems;
    const b = scene.targets[i]!;
    const at = `targets[${i}]`;
    if (b.pegs) problems.push(`${at}: ${ask} counts darts on rings or zones, not hoops`);
    else {
      const scores = [...(b.rings ?? b.zones ?? []), ...(b.bull !== undefined ? [b.bull] : [])];
      if (scores.some((s) => shown(s) === undefined))
        problems.push(`${at}: a score is asked, and ${ask} adds every score`);
      if (ask === "ways-to-score" && (b.hits?.length ?? 0) > 0)
        problems.push(`${at}.hits: ways-to-score reads a board with no dart on it`);
    }
  }
  if (ask === "which-holder-most" || ask === "which-holder-fewest") {
    const labels = scene.targets.map((b) => b.label);
    if (labels.length < 2) problems.push(`question.ask: ${ask} needs two boards or more`);
    const bare = labels.indexOf(undefined);
    if (bare >= 0)
      problems.push(
        `question.ask: ${ask} names a board by its label, and targets[${bare}] has none`,
      );
    else if (new Set(labels).size < labels.length)
      problems.push(`question.ask: ${ask} names a board by its label, and two boards share one`);
    scene.targets.forEach((b, i) => {
      problems.push(...unreadable(b, `targets[${i}]`));
    });
  }
  return problems;
}

/** scoresOf lists the different scores of a round board. */
const scoresOf = (b: Board): number[] => [
  ...new Set(
    [...(b.rings ?? b.zones ?? []), ...(b.bull !== undefined ? [b.bull] : [])].map(
      (s) => shown(s)!,
    ),
  ),
];

/** waysTo counts the ways so many darts score a total, by how many of them hit each score. */
function waysTo(scores: readonly number[], darts: number, total: number): number {
  if (darts === 0) return total === 0 ? 1 : 0;
  // The next dart hits one of these scores, and the rest none before it: no way is counted twice.
  return scores.reduce((ways, s, i) => ways + waysTo(scores.slice(i), darts - 1, total - s), 0);
}

/** totals lists every total so many darts score on a board, each landing anywhere on it. */
function totals(b: Board, darts: number): Set<number> {
  const scores = scoresOf(b);
  let sums = new Set([0]);
  for (let d = 0; d < darts; d++)
    sums = new Set([...sums].flatMap((t) => scores.map((s) => t + s)));
  return sums;
}

function solve(
  scene: TargetScene | undefined,
  question: TargetQuestion,
  givens: TargetGivens = {},
  offered?: Offered,
): Proof {
  if (!scene) return noScene;
  const labels = scene.targets.map((b) => b.label);
  const index = (ref: BoardRef | undefined) =>
    ref === undefined ? 0 : typeof ref === "number" ? ref : labels.indexOf(ref);
  switch (question.ask) {
    case "score": {
      const i = index(question.board);
      const b = scene.targets[i]!;
      return solved({ number: sumOf(b)! }, boardFacts(b, i));
    }
    case "impossible-total": {
      const i = index(question.board);
      const b = scene.targets[i]!;
      const reads = regionsOf(b, `targets[${i}]`);
      const can = totals(b, givens.darts!);
      const offers = totalsOf(offered);
      const cannot = offers.filter((t) => !can.has(t));
      if (cannot.length === 1) return solved({ number: cannot[0]! }, reads);
      const why =
        cannot.length === 0
          ? `the darts can score every one of ${offers.join(", ")}`
          : `the darts can score none of ${cannot.join(", ")}`;
      return unsolved(why, reads);
    }
    case "ways-to-score": {
      const i = index(question.board);
      const b = scene.targets[i]!;
      const reads = regionsOf(b, `targets[${i}]`);
      const { darts, total } = givens as Required<TargetGivens>;
      const ways = waysTo(scoresOf(b), darts, total);
      if (ways === 0) return unsolved(`${darts} darts cannot score ${total}`, reads);
      return solved({ number: ways }, reads);
    }
    case "which-holder-most":
    case "which-holder-fewest": {
      const reads = scene.targets.flatMap((b, i) => [...boardFacts(b, i), `targets[${i}].label`]);
      const values = scene.targets.map((b) => sumOf(b)!);
      const best = question.ask === "which-holder-most" ? Math.max(...values) : Math.min(...values);
      const at = labels.filter((_, i) => values[i] === best) as string[];
      if (at.length === 1) return solved({ text: at[0]! }, reads);
      return unsolved(`${at.join(" and ")} score ${best} each, a tie`, reads);
    }
  }
}

/** The facts of a scene of targets are, board by board, its scores, its darts or hoops, and a total shown. */
function facts(scene: TargetScene): string[] {
  return scene.targets.flatMap((board, i) => boardFacts(board, i));
}

/** targetSolver scores the darts of a scene of targets: the questions of TargetQuestion. */
export const targetSolver: Solver<TargetScene, TargetQuestion, TargetGivens> = {
  name: "target",
  kinds: ["target"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
