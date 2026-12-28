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
import {
  checkTold,
  isToldAlone,
  isToldAsk,
  solveTold,
  type ToldQuestion,
  type TournamentGivens,
} from "./tournament-told.ts";

/**
 * The questions about a tournament: of the table of a round robin, which take no givens, and of
 * what a statement tells with no table, by its givens.
 *
 * Of a table, every question but `games` and `games-left` is answered over every way of filling
 * the empty cells that keeps the points and goals the table shows: at most three outcomes to each of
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
 * - `draws-from-points`: how many games were drawn, a number, whatever the rule. It reads the teams,
 *   every cell, and the points and goals shown; a team's points may be null. Refused: a "?"
 *   anywhere, and a table still `playing`.
 * - `winner`: the label of the team with the most points, a text; the labels of all those that
 *   share the most, as words list them, "A and C".
 *
 * A question that the ways of filling answer differently is not proved, and names what they
 * answer.
 *
 * With no table, by the givens, which are refused beside a table; each two teams meet once, or
 * twice with `twice` true:
 *
 * - `total`: the points of all the teams together, a number. Givens `teams`, 2 to 20; `rule`,
 *   "3-1-0" or "2-1-0"; `draws`, how many matches were drawn, 0 to the number of matches, which
 *   "2-1-0" may leave out, for every match gives 2 points there; and `twice`.
 * - `draws-from-points`: how many matches were drawn, a number: three points a match, less one for
 *   each draw. Givens `teams`, 2 to 20; `rule`, "3-1-0" alone; `points`, those of all the teams
 *   together, 0 to 10 000; and `twice`. It has no answer where the points are more than 3 or fewer
 *   than 2 a match.
 * - `knock-out`: how many matches are played until one team is left, each match sending its loser
 *   out, a number; or with `of` "rounds" ("games" when left out) how many rounds, where in each
 *   round the teams left meet in twos and one with no partner waits. It never reads a table. Givens
 *   `teams`, 2 to 1000; or `groups`, the teams in each of 2 to 8 groups, 3 to 8 a group, which play
 *   each other once within it, and `on`, how many of each group go on to the knock-out, 1 or more
 *   and below the smallest group: the matches of the groups count too. `third` true adds a match
 *   for the third place. Refused: "rounds" beside groups or third, and third where fewer than 4
 *   teams are in the knock-out.
 * - `points-for-place`: from how many points on a team is among the first `place` teams, a number,
 *   `place` 1 to the teams less one. With `sure` true it is the least number of points with which,
 *   in every table, fewer than `place` other teams have as many points or more; with `sure` false,
 *   the least with which that is so in some table. Both members are needed. It never reads a table;
 *   it tries every one, at most 59 049. Givens `teams`, 3 to 5, and `rule`, "3-1-0" or "2-1-0".
 */
export type TournamentQuestion =
  | { ask: "result" | "games" | "games-left" | "total" | "winner" | "draws-from-points" }
  | { ask: "knock-out"; of?: "games" | "rounds" }
  | { ask: "points-for-place"; place: number; sure: boolean }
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
  "draws-from-points": [],
  "knock-out": ["of"],
  "points-for-place": ["place", "sure"],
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

/** checkDraws refuses a table that asks something, or whose games are not all played. */
function checkDraws(s: TournamentScene, t: Table, problems: Problems): void {
  if (t.asked)
    problems.push('question.ask: draws-from-points reads no "?"; leave what is not shown null');
  if (s.playing)
    problems.push("playing: draws-from-points counts the draws of a tournament that is over");
}

function check(question: unknown, givens: unknown, scene: TournamentScene | undefined): string[] {
  const problems: Problems = [];
  const read = askOf(question, members, problems);
  if (!read) return problems;
  const { q, ask } = read;
  if (isToldAsk(ask) && !(scene && !isToldAlone(ask))) {
    if (scene) problems.push(`scene: ${ask} reads no table; the statement tells it all`);
    checkTold(ask, q, givens, problems);
    return problems;
  }
  noGivens(givens, problems, "a task with a table");
  if (!scene) {
    sceneless(ask, "a round-robin table", problems);
    return problems;
  }
  const t = tableIn(scene);
  if (ask === "draws-from-points") checkDraws(scene, t, problems);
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
    case "draws-from-points":
      return {
        number: filled.flatMap((row, i) => row.filter((g, j) => j > i && g.outcome === "D")).length,
      };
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

function solve(
  scene: TournamentScene | undefined,
  question: TournamentQuestion,
  givens: TournamentGivens = {},
): Proof {
  if (!scene)
    return isToldAsk(question.ask) ? solveTold(question as ToldQuestion, givens) : noScene;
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

/** tournamentSolver answers the questions of TournamentQuestion about tournaments, by a table or told. */
export const tournamentSolver: Solver<TournamentScene, TournamentQuestion, TournamentGivens> = {
  name: "tournament",
  kinds: ["tournament"],
  questions: Object.keys(members),
  check,
  facts,
  solve,
};
