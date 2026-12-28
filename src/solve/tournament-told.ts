// Tournaments a statement tells and no table shows: a round robin of many teams by its rule and
// its sums, a knock-out, groups that send their first teams into one, and from how many points on a
// place is a team's.

import { type Rule, worth } from "../kinds/tournament-parts.ts";
import { int, isObj, largestNumber, list, type Obj, oneOf, only, type Problems } from "../read.ts";
import { type Proof, solved, unsolved } from "./proof.ts";
import { flagOf } from "./question.ts";

/**
 * What the statement of a task with no table tells; which a question takes is in
 * TournamentQuestion: `total` teams, rule, draws and twice; `draws-from-points` teams, rule, points
 * and twice; `knock-out` teams, or groups and on, and third; `points-for-place` teams and rule.
 */
export type TournamentGivens = {
  teams?: number;
  /** The points for a win, a draw and a loss. */
  rule?: "3-1-0" | "2-1-0";
  /** The points of all the teams together. */
  points?: number;
  /** How many matches were drawn. */
  draws?: number;
  /** Each two teams meet twice. */
  twice?: boolean;
  /** The teams in each group. */
  groups?: number[];
  /** How many teams of each group go on. */
  on?: number;
  /** One more match, for the third place. */
  third?: boolean;
};

export type ToldQuestion =
  | { ask: "total" | "draws-from-points" }
  | { ask: "knock-out"; of?: "games" | "rounds" }
  | { ask: "points-for-place"; place: number; sure: boolean };
type ToldAsk = ToldQuestion["ask"];

const examples: Record<ToldAsk, string> = {
  total: '{"teams": 10, "rule": "3-1-0", "draws": 12}',
  "draws-from-points": '{"teams": 6, "rule": "3-1-0", "points": 41}',
  "knock-out": '{"teams": 37} or {"groups": [4, 4, 4, 4], "on": 2}',
  "points-for-place": '{"teams": 4, "rule": "3-1-0"}',
};

/** isToldAsk tells whether a question can be asked with no table, of what the statement tells. */
export const isToldAsk = (ask: string): ask is ToldAsk => ask in examples;
/** isToldAlone tells whether a question reads the statement alone, and never a table. */
export const isToldAlone = (ask: string): boolean =>
  ask === "knock-out" || ask === "points-for-place";

const toldRules = ["3-1-0", "2-1-0"] as const;
const teamsMost = 20;
const outMost = 1000;
const placedMost = 5;

const pairsOf = (teams: number): number => (teams * (teams - 1)) / 2;
const matchesOf = (g: TournamentGivens): number => pairsOf(g.teams!) * (g.twice ? 2 : 1);

// --- the check --------------------------------------------------------------------------------

function checkRound(ask: "total" | "draws-from-points", g: Obj, problems: Problems): void {
  const sums = ask === "total" ? "draws" : "points";
  only(g, ["teams", "rule", sums, "twice"], "givens", problems, `the givens of ${ask}`);
  int(g.teams, "givens.teams", problems, 2, teamsMost);
  flagOf(g.twice, "givens.twice", problems);
  if (ask === "draws-from-points") {
    if (g.rule === "2-1-0")
      problems.push(
        "givens.rule: with 2-1-0 every match gives 2 points, so the points of all do not tell the draws",
      );
    else oneOf(g.rule, ["3-1-0"], "givens.rule", problems);
    int(g.points, "givens.points", problems, 0, largestNumber);
    return;
  }
  oneOf(g.rule, toldRules, "givens.rule", problems);
  if (problems.length > 0 || (g.draws === undefined && g.rule === "2-1-0")) return;
  int(g.draws, "givens.draws", problems, 0, matchesOf(g));
}

/** checkGroups reads the groups and how many go on from each. */
function checkGroups(g: Obj, problems: Problems): void {
  only(g, ["groups", "on", "third"], "givens", problems, "the givens that groups tells");
  const before = problems.length;
  const groups = list(g.groups, "givens.groups", problems, 2, 8);
  groups.forEach((k, i) => {
    int(k, `givens.groups[${i}]`, problems, 3, 8);
  });
  if (problems.length > before) return;
  const smallest = Math.min(...(groups as number[]));
  if (int(g.on, "givens.on", problems, 1, 8) >= smallest)
    problems.push(
      `givens.on: must be below ${smallest}, the teams of the smallest group, or the group sends no one home`,
    );
}

function checkKnockOut(q: Obj, g: Obj, problems: Problems): void {
  flagOf(g.third, "givens.third", problems);
  const before = problems.length;
  if (g.groups !== undefined) checkGroups(g, problems);
  else {
    only(g, ["teams", "third"], "givens", problems, "the givens of knock-out with no groups");
    int(g.teams, "givens.teams", problems, 2, outMost);
  }
  if (q.of !== undefined) oneOf(q.of, ["games", "rounds"], "question.of", problems);
  if (q.of === "rounds")
    for (const m of ["groups", "third"] as const)
      if (g[m] !== undefined && g[m] !== false)
        problems.push(`givens.${m}: rounds counts those of the knock-out alone; leave ${m} out`);
  if (problems.length === before && g.third === true && enter(g) < 4)
    problems.push(
      `givens.third: ${enter(g)} teams are in the knock-out, and a match for the third place needs 4`,
    );
}

function checkPlace(q: Obj, g: Obj, problems: Problems): void {
  only(g, ["teams", "rule"], "givens", problems, "the givens of points-for-place");
  const before = problems.length;
  const teams = int(g.teams, "givens.teams", problems, 3, placedMost);
  if (problems.length === before) int(q.place, "question.place", problems, 1, teams - 1);
  oneOf(g.rule, toldRules, "givens.rule", problems);
  if (typeof q.sure !== "boolean")
    problems.push(
      "question.sure: must be true, the place is the team's in every table, or false, in some table",
    );
}

/** checkTold checks a question asked with no table: its members and its givens. */
export function checkTold(ask: ToldAsk, q: Obj, givens: unknown, problems: Problems): void {
  if (!isObj(givens)) {
    problems.push(`givens: ${ask} with no table needs them, as ${examples[ask]}`);
    return;
  }
  if (ask === "knock-out") checkKnockOut(q, givens, problems);
  else if (ask === "points-for-place") checkPlace(q, givens, problems);
  else checkRound(ask, givens, problems);
}

// --- the answers ------------------------------------------------------------------------------

/** enter is how many teams the knock-out starts with. */
const enter = (g: TournamentGivens): number => (g.groups ? g.groups.length * g.on! : g.teams!);

function knockOut(of: "games" | "rounds", g: TournamentGivens): number {
  const teams = enter(g);
  if (of === "rounds") {
    let rounds = 0;
    for (let left = teams; left > 1; left = Math.ceil(left / 2)) rounds++;
    return rounds;
  }
  const inGroups = (g.groups ?? []).reduce((sum, k) => sum + pairsOf(k), 0);
  return inGroups + teams - 1 + (g.third ? 1 : 0);
}

/**
 * rivals gives, for every number of points the first team can end with, the most and the fewest of
 * the others that have as many or more, over every table of the round robin. The teams are alike,
 * so what holds for the first holds for any.
 */
export function rivals(teams: number, rule: Rule): Map<number, { most: number; fewest: number }> {
  const out = new Map<number, { most: number; fewest: number }>();
  const pairs: [number, number][] = [];
  for (let i = 0; i < teams; i++) for (let j = i + 1; j < teams; j++) pairs.push([i, j]);
  const points = Array.from({ length: teams }, () => 0);
  const ways = (["W", "D", "L"] as const).map((o, k) => [
    worth(rule, o),
    worth(rule, (["L", "D", "W"] as const)[k]!),
  ]);
  const go = (k: number): void => {
    if (k === pairs.length) {
      const own = points[0]!;
      const above = points.filter((p, i) => i > 0 && p >= own).length;
      const seen = out.get(own) ?? { most: above, fewest: above };
      out.set(own, {
        most: Math.max(seen.most, above),
        fewest: Math.min(seen.fewest, above),
      });
      return;
    }
    const [i, j] = pairs[k]!;
    for (const [a, b] of ways) {
      points[i]! += a!;
      points[j]! += b!;
      go(k + 1);
      points[i]! -= a!;
      points[j]! -= b!;
    }
  };
  go(0);
  return out;
}

/** solveTold answers a question checkTold passed. */
export function solveTold(question: ToldQuestion, g: TournamentGivens): Proof {
  if (question.ask === "knock-out")
    return solved({ number: knockOut(question.of ?? "games", g) }, []);
  if (question.ask === "points-for-place") {
    // More points never make a place less sure: a team that wins what it did not win only passes
    // others. So the least number that does is the one from which on they all do.
    const enough = [...rivals(g.teams!, g.rule!)]
      .filter(([, r]) => (question.sure ? r.most : r.fewest) < question.place)
      .map(([points]) => points);
    return solved({ number: Math.min(...enough) }, []);
  }
  const matches = matchesOf(g);
  if (question.ask === "total")
    return solved(
      { number: matches * worth(g.rule!, "W") - (g.rule === "3-1-0" ? g.draws! : 0) },
      [],
    );
  const draws = 3 * matches - g.points!;
  if (draws < 0 || draws > matches)
    return unsolved(
      `${matches} matches give from ${2 * matches} to ${3 * matches} points in all, not ${g.points}`,
      [],
    );
  return solved({ number: draws }, []);
}
