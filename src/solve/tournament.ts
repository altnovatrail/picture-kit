import {
  erasedMost,
  type Filled,
  fillings,
  gameAt,
  pointsOf,
  type Table,
  type TournamentScene,
  tableOf,
  worth,
} from "../kinds/tournament-parts.ts";
import type { Obj, Problems } from "../read.ts";
import { listOf } from "../words.ts";
import { noScene, type Proof, type Solver, say, solved, unsolved, type Value } from "./proof.ts";
import { askOf, noGivens, refOf, sceneless } from "./question.ts";

/**
 * The questions about a round robin; none takes givens. Every question but `games` and
 * `games-left` is answered over every way of filling the
 * empty cells that keeps the points and goals the table shows: at most three outcomes to each of
 * ten games left out, 59 049 tables, or a hundred scores, up to nine goals a side, to each of two.
 *
 * - `result`: the game of the cell marked "?", from the side of its row, as the table shows its
 *   games: the points, a number; "win", "draw" or "loss", a text; or the score, its row's goals
 *   first, as "2:1", a text.
 * - `points`: the points of the team `of`, by its index or label, a number; `of` may be left
 *   out when the points of one team show "?".
 * - `most`, `fewest`: the most, or the fewest, points the team `of` can have, a number.
 * - `games`: how many games the round robin has, each team against each other team once, a
 *   number; it reads the teams alone, so a task that asks it leaves every cell empty.
 * - `games-left`: how many games of the round robin the table does not show yet, a number: the
 *   pairs of teams both of whose cells are empty, whatever the number of them. It reads the teams
 *   and every cell that shows a game. Refused: a "?" anywhere, `points` or `goals`, a table that
 *   shows every game or none. The scene is best `playing`, for its words then say that each team
 *   plays each other team once and an empty cell is a game not played yet; without it they say
 *   "played", and the empty cells are games left out.
 * - `total`: the points of all the teams together, a number.
 * - `winner`: the label of the team with the most points, a text; the labels of all those that
 *   share the most, as words list them, "A and C".
 *
 * A question that the ways of filling answer differently is not proved, and names what they
 * answer.
 */
export type TournamentQuestion =
  | { ask: "result" | "games" | "games-left" | "total" | "winner" }
  | { ask: "points" | "most" | "fewest"; of?: number | string };

const members = {
  result: [],
  points: ["of"],
  most: ["of"],
  fewest: ["of"],
  games: [],
  "games-left": [],
  total: [],
  winner: [],
} as const;

const tableIn = (s: TournamentScene): Table => tableOf(s as unknown as Obj, [])!;

/** teamOf is the team a question names, or the one whose points show "?". */
function teamOf(t: Table, of: unknown): number | undefined {
  if (of === undefined) return t.asked && "points" in t.asked ? t.asked.points : undefined;
  if (typeof of === "number") return of;
  return t.labels.indexOf(of as string);
}

/** checkLeft refuses a table that shows more than which games were played, or all of them, or none. */
function checkLeft(s: TournamentScene, t: Table, problems: Problems): void {
  if (t.asked)
    problems.push('question.ask: games-left counts the games not shown, and the table holds a "?"');
  for (const m of ["points", "goals"] as const)
    if (s[m] !== undefined) problems.push(`${m}: games-left reads the games alone; leave them out`);
  if (t.erased.length === 0)
    problems.push("cells: games-left counts the games not shown, and the table shows them all");
  if (t.erased.length === (t.n * (t.n - 1)) / 2)
    problems.push("cells: games-left needs some games shown, and every cell is empty; ask games");
}

function check(question: unknown, givens: unknown, scene: TournamentScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  noGivens(givens, problems);
  if (!scene) {
    sceneless(ask, "a round-robin table", problems);
    return problems;
  }
  const t = tableIn(scene);
  if (ask === "games-left") checkLeft(scene, t, problems);
  else if (ask !== "games" && t.erased.length > erasedMost(t.show))
    problems.push(
      `question.ask: ${ask} tries every way of filling the empty cells, and the table leaves ${t.erased.length} games out; at most ${erasedMost(t.show)}`,
    );
  if (ask === "result" && !(t.asked && "cell" in t.asked))
    problems.push('question.ask: result asks the game marked "?", and no cell holds one');
  if (ask === "points" || ask === "most" || ask === "fewest") {
    if (q.of !== undefined) refOf(q.of, t.labels, "teams", "question.of", problems);
    else if (teamOf(t, undefined) === undefined)
      problems.push('question.of: name the team, by its index or label, or mark its points "?"');
  }
  return problems;
}

/** The facts of a table: its teams, and each cell, points and goals that shows something. */
function facts(s: TournamentScene): string[] {
  const out = ["teams"];
  s.cells.forEach((row, i) => {
    row.forEach((c, j) => {
      if (c !== null) out.push(`cells[${i}][${j}]`);
    });
  });
  (s.points ?? []).forEach((v, i) => {
    if (v !== null) out.push(`points[${i}]`);
  });
  (s.goals ?? []).forEach((v, i) => {
    if (v !== null) out.push(`goals[${i}]`);
  });
  return out;
}

function answerIn(t: Table, question: TournamentQuestion, filled: Filled): Value {
  switch (question.ask) {
    case "result": {
      const at = (t.asked as { cell: [number, number] }).cell;
      const g = gameAt(filled, at);
      if (t.show === "goals") return { text: `${g.score![0]}:${g.score![1]}` };
      if (t.show === "results")
        return { text: g.outcome === "W" ? "win" : g.outcome === "D" ? "draw" : "loss" };
      return { number: worth(t.rule, g.outcome) };
    }
    case "total": {
      let sum = 0;
      for (let i = 0; i < t.n; i++) sum += pointsOf(t, filled, i);
      return { number: sum };
    }
    case "winner": {
      const points = t.labels.map((_, i) => pointsOf(t, filled, i));
      const top = Math.max(...points);
      return { text: listOf(t.labels.filter((_, i) => points[i] === top)) };
    }
    default:
      return {
        number: pointsOf(t, filled, teamOf(t, (question as { of?: unknown }).of)!),
      };
  }
}

function solve(scene: TournamentScene | undefined, question: TournamentQuestion): Proof {
  if (!scene) return noScene;
  const t = tableIn(scene);
  const all = facts(scene);
  const asked =
    t.asked === undefined
      ? undefined
      : "cell" in t.asked
        ? `cells[${t.asked.cell[0]}][${t.asked.cell[1]}]`
        : `points[${t.asked.points}]`;
  if (question.ask === "games") return solved({ number: (t.n * (t.n - 1)) / 2 }, ["teams"]);
  if (question.ask === "games-left") return solved({ number: t.erased.length }, all);
  // Only the question that answers it reads the question mark: the result reads its cell, and a
  // question of a team's points reads that team's.
  const team =
    question.ask === "points" || question.ask === "most" || question.ask === "fewest"
      ? teamOf(t, question.of)
      : undefined;
  const reads = all.filter(
    (f) =>
      f !== asked || question.ask === "result" || (team !== undefined && f === `points[${team}]`),
  );
  const ways = fillings(t);
  if (question.ask === "most" || question.ask === "fewest") {
    const counts = ways.map((w) => pointsOf(t, w, team!));
    return solved(
      { number: question.ask === "most" ? Math.max(...counts) : Math.min(...counts) },
      reads,
    );
  }
  const values = new Map<string, Value>();
  for (const w of ways) {
    const v = answerIn(t, question, w);
    values.set(JSON.stringify(v), v);
  }
  const found = [...values.values()];
  if (found.length === 1) return solved(found[0]!, reads);
  return unsolved(
    `${ways.length} ways of filling the empty cells fit, and they answer ${found.map((v) => say(v)).join(" or ")}`,
    reads,
    found,
  );
}

/** tournamentSolver answers the questions of TournamentQuestion about round-robin tables. */
export const tournamentSolver: Solver<TournamentScene, TournamentQuestion> = {
  name: "tournament",
  kinds: ["tournament"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
