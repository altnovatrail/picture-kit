import { isObject } from "../objects.ts";
import { isObj, list, type Obj, only, type Problems, text } from "../read.ts";
import { type ColorName, colorNames, isColor } from "../style.ts";

// The table of a round robin read from a scene, and every way of filling its erased games that
// keeps the points and the goals it shows: the kind proves a table holds together by finding one,
// and the solver answers over all of them.

/** The points for a win, a draw and a loss. */
export const rules = ["3-1-0", "2-1-0", "1-½-0"] as const;
export type Rule = (typeof rules)[number];
/** What a cell shows: the points its row's team got, how that team did, or the score. */
export const shows = ["points", "results", "goals"] as const;
export type Show = (typeof shows)[number];

export type Team = string | { label: string; thing?: string; color?: ColorName };
/** A cell: the points, as 3 or 0.5; "W", "D" or "L"; a score, as "2:1"; "?"; or null, empty. */
export type Cell = number | string | null;
export type TournamentScene = {
  kind: "tournament";
  rule: Rule;
  show: Show;
  teams: Team[];
  cells: Cell[][];
  /** The points of each team: a number, "?", or null for none shown. */
  points?: (number | "?" | null)[];
  /** The goals each team scored and let in, as "7:3", or null. */
  goals?: (string | null)[];
  /** An object of the list drawn in the corner of the table, as "toy.soccer-ball". */
  sport?: string;
  /**
   * The tournament still goes on: an empty cell is a game not played yet, and the words say so —
   * "plays" for "played" — while any game is left out. Each game shown stands in both its cells;
   * the table has no "?", no points and no goals.
   */
  playing?: true;
};

export const fewestTeams = 3;
export const mostTeams = 6;
/** The most characters a team's label has, in any language. */
export const labelMost = 6;
/** The most games the table may leave out, so that every way of filling them can be tried. */
export const mostErased = 10;
/** The most games a table of scores may leave out, each tried with up to nine goals a side. */
export const mostErasedScores = 2;
export const mostGoals = 9;

/** erasedMost is how many games a table that shows them may leave out, by what its cells show. */
export const erasedMost = (show: Show): number =>
  show === "goals" ? mostErasedScores : mostErased;

/** An outcome from the first team's side: it won, drew or lost. */
export type Outcome = "W" | "D" | "L";
/** A game: its outcome for the team of the lower index, and its score, if the table has scores. */
export type Game = { outcome: Outcome; score?: [number, number] };

/** The table read: the games shown, by pair, and the points and goals shown. */
export type Table = {
  n: number;
  rule: Rule;
  show: Show;
  labels: string[];
  /** games[i][j], i < j: the game as a cell shows it, from i's side; undefined when erased. */
  games: (Game | undefined)[][];
  /** The pairs i < j whose game no cell shows. */
  erased: [number, number][];
  points: (number | undefined)[];
  goals: ([number, number] | undefined)[];
  /** Where the question mark stands: a cell or a team's points. */
  asked?: { cell: [number, number] } | { points: number };
};

export const labelOf = (t: Team): string => (typeof t === "string" ? t : t.label);

/** worth is how many points an outcome gives the team it is told for. */
export function worth(rule: Rule, outcome: Outcome): number {
  if (outcome === "W") return Number(rule[0]);
  if (outcome === "D") return rule === "1-½-0" ? 0.5 : 1;
  return 0;
}

const flip = (o: Outcome): Outcome => (o === "W" ? "L" : o === "L" ? "W" : "D");
export const outcomeOf = (a: number, b: number): Outcome => (a > b ? "W" : a < b ? "L" : "D");

/** sayCell writes a cell, or a team's points, as the table shows it: a half point as ½, as in 2½. */
export function sayCell(cell: Cell): string {
  if (typeof cell === "number" && !Number.isInteger(cell))
    return `${cell > 1 ? Math.floor(cell) : ""}½`;
  return String(cell);
}

function readScore(value: unknown, most: number): [number, number] | undefined {
  if (typeof value !== "string") return undefined;
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(value);
  if (!m) return undefined;
  const a = Number(m[1]);
  const b = Number(m[2]);
  return a <= most && b <= most ? [a, b] : undefined;
}

/** gameOf reads a cell as a game from its row's side, or says what is wrong with it. */
function gameOf(cell: unknown, rule: Rule, show: Show): Game | string {
  if (show === "points") {
    const each = (["W", "D", "L"] as const).map((o) => worth(rule, o));
    const at = each.indexOf(cell as number);
    if (typeof cell === "number" && at >= 0) return { outcome: (["W", "D", "L"] as const)[at]! };
    return `must be the points of a game, ${each.map((v) => sayCell(v)).join(", ")}; "?"; or null`;
  }
  if (show === "results") {
    if (cell === "W" || cell === "D" || cell === "L") return { outcome: cell };
    return 'must be "W", "D" or "L"; "?"; or null';
  }
  const score = readScore(cell, mostGoals);
  if (score) return { outcome: outcomeOf(score[0], score[1]), score };
  return `must be a score, the goals of the row's team first, each from 0 to ${mostGoals}, as "2:1"; "?"; or null`;
}

const same = (a: Game, b: Game) =>
  a.outcome === b.outcome &&
  (a.score === undefined || (a.score[0] === b.score![0] && a.score[1] === b.score![1]));
const mirror = (g: Game): Game => ({
  outcome: flip(g.outcome),
  ...(g.score ? { score: [g.score[1], g.score[0]] as [number, number] } : {}),
});

function readTeams(scene: Obj, problems: Problems): string[] {
  const teams = list(scene.teams, "teams", problems, fewestTeams, mostTeams);
  const labels = teams.map((t, i) => {
    const path = `teams[${i}]`;
    if (typeof t === "string") return text(t, path, problems, labelMost);
    if (!isObj(t)) {
      problems.push(
        `${path}: must be a label, as "A", or a team, as {"label": "Owls", "thing": "animal.owl"}`,
      );
      return "";
    }
    only(t, ["label", "thing", "color"], path, problems, "a team");
    if (t.thing !== undefined && !isObject(t.thing))
      problems.push(`${path}.thing: "${String(t.thing)}" is not an object of the list`);
    if (t.color !== undefined && !isColor(t.color))
      problems.push(`${path}.color: must be a colour: ${colorNames.join(", ")}`);
    return text(t.label, `${path}.label`, problems, labelMost);
  });
  labels.forEach((l, i) => {
    if (l !== "" && labels.indexOf(l) < i)
      problems.push(`teams[${i}]: ${l} names another team too`);
  });
  return labels;
}

type Asked = Table["asked"];

function readCells(
  scene: Obj,
  n: number,
  rule: Rule,
  show: Show,
  problems: Problems,
): { seen: (Game | undefined)[][]; asked: Asked } {
  const rows = list(scene.cells, "cells", problems, n, n);
  const seen: (Game | undefined)[][] = Array.from({ length: n }, () => Array(n).fill(undefined));
  let asked: Asked;
  rows.slice(0, n).forEach((row, i) => {
    const cells = list(row, `cells[${i}]`, problems, n, n);
    cells.slice(0, n).forEach((cell, j) => {
      const path = `cells[${i}][${j}]`;
      if (i === j) {
        if (cell !== null)
          problems.push(`${path}: a team plays no game against itself; leave it null`);
        return;
      }
      if (cell === null) return;
      if (cell === "?") {
        if (asked) problems.push(`${path}: the table asks one thing; it asks already`);
        asked = { cell: [i, j] };
        return;
      }
      const g = gameOf(cell, rule, show);
      if (typeof g === "string") problems.push(`${path}: ${g}`);
      else seen[i]![j] = g;
    });
  });
  return { seen, asked };
}

function readColumn<T>(
  scene: Obj,
  name: "points" | "goals",
  n: number,
  read: (v: unknown, path: string) => T | undefined,
  problems: Problems,
  asked: { value: Asked },
): (T | undefined)[] {
  if (scene[name] === undefined) return Array(n).fill(undefined);
  const values = list(scene[name], name, problems, n, n);
  return Array.from({ length: n }, (_, i) => {
    const v = values[i];
    if (v === null || v === undefined) return undefined;
    if (v === "?" && name === "points") {
      if (asked.value) problems.push(`${name}[${i}]: the table asks one thing; it asks already`);
      asked.value = { points: i };
      return undefined;
    }
    return read(v, `${name}[${i}]`);
  });
}

/**
 * tableOf reads a scene's table: its teams, its rule, what its cells show, the games they show,
 * each the same seen from either side, the points and goals, and the one question mark. What is
 * wrong is a problem with its path; the table is undefined then.
 */
export function tableOf(scene: Obj, problems: Problems): Table | undefined {
  const before = problems.length;
  if (!(rules as readonly unknown[]).includes(scene.rule))
    problems.push(
      `rule: must be one of ${rules.join(", ")}, the points for a win, a draw and a loss`,
    );
  if (!(shows as readonly unknown[]).includes(scene.show))
    problems.push(`show: must be one of ${shows.join(", ")}`);
  const labels = readTeams(scene, problems);
  if (scene.sport !== undefined && !isObject(scene.sport))
    problems.push(`sport: "${String(scene.sport)}" is not an object of the list`);
  if (problems.length > before) return undefined;
  const rule = scene.rule as Rule;
  const show = scene.show as Show;
  const n = labels.length;
  const { seen, asked: cellAsked } = readCells(scene, n, rule, show, problems);
  const asked = { value: cellAsked };
  const points = readColumn(
    scene,
    "points",
    n,
    (v, path) => {
      const step = rule === "1-½-0" ? 0.5 : 1;
      const most = (n - 1) * worth(rule, "W");
      if (typeof v !== "number" || !Number.isInteger(v / step) || v < 0 || v > most) {
        problems.push(
          `${path}: must be the points of a team, ${step === 1 ? "a whole number" : "a whole number or a half"} from 0 to ${most}; "?"; or null`,
        );
        return undefined;
      }
      return v;
    },
    problems,
    asked,
  );
  if (scene.goals !== undefined && show !== "goals")
    problems.push('goals: only a table of scores, show "goals", gives the goals');
  const goals = readColumn(
    scene,
    "goals",
    n,
    (v, path) => {
      const g = readScore(v, 99);
      if (!g) problems.push(`${path}: must be the goals scored and let in, as "7:3", or null`);
      return g;
    },
    problems,
    asked,
  );
  if (problems.length > before) return undefined;
  const games: (Game | undefined)[][] = Array.from({ length: n }, () => Array(n).fill(undefined));
  const erased: [number, number][] = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const a = seen[i]![j];
      const b = seen[j]![i];
      if (a && b && !same(a, mirror(b)))
        problems.push(
          `cells[${j}][${i}]: says ${sayGame(b, show, rule)}, but cells[${i}][${j}] says ${sayGame(a, show, rule)}; a game is the same seen from either side`,
        );
      const cell = asked.value && "cell" in asked.value ? asked.value.cell : undefined;
      if (
        cell &&
        ((cell[0] === i && cell[1] === j) || (cell[0] === j && cell[1] === i)) &&
        (a ?? b)
      )
        problems.push(
          `cells[${cell[0]}][${cell[1]}]: asks a game that cells[${cell[1]}][${cell[0]}] shows; leave that one empty`,
        );
      games[i]![j] = a ?? (b ? mirror(b) : undefined);
      if (!games[i]![j]) erased.push([i, j]);
    }
  // Points or goals to keep are proved by trying every way of filling the games left out.
  const most = erasedMost(show);
  const keeps = points.some((p) => p !== undefined) || goals.some((g) => g !== undefined);
  if (keeps && erased.length > most)
    problems.push(
      `cells: ${erased.length} games are left out; at most ${most} beside points or goals, so that every way of filling them can be tried`,
    );
  if (problems.length > before) return undefined;
  return {
    n,
    rule,
    show,
    labels,
    games,
    erased,
    points,
    goals,
    ...(asked.value ? { asked: asked.value } : {}),
  };
}

/**
 * checkPlaying records what a table of a tournament that still goes on may not have: totals, which
 * are those of every game played, a "?", and a game shown in one of its cells alone, whose empty
 * cell would read as a game to come.
 */
export function checkPlaying(s: TournamentScene, t: Table, problems: Problems): void {
  if (s.playing === undefined) return;
  if (s.playing !== true) problems.push("playing: must be true, or left out");
  for (const m of ["points", "goals"] as const)
    if (s[m] !== undefined)
      problems.push(`${m}: the totals are of every game played, and playing leaves some to come`);
  if (t.asked && "cell" in t.asked)
    problems.push(
      `cells[${t.asked.cell[0]}][${t.asked.cell[1]}]: a "?" asks a game that was played, and playing leaves the empty ones to come`,
    );
  s.cells.forEach((row, i) => {
    row.forEach((c, j) => {
      const shown = i < j ? t.games[i]![j] : t.games[j]![i];
      if (i !== j && c === null && shown)
        problems.push(
          `cells[${i}][${j}]: cells[${j}][${i}] shows this game; with playing a game stands in both its cells, for an empty one is a game to come`,
        );
    });
  });
}

function sayGame(g: Game, show: Show, rule: Rule): string {
  if (show === "goals") return `${g.score![0]}:${g.score![1]}`;
  if (show === "results") return g.outcome;
  return sayCell(worth(rule, g.outcome));
}

/** A table filled in: every game, i < j, from i's side. */
export type Filled = Game[][];

/** pointsOf is how many points a team has in a filled table. */
export function pointsOf(t: Table, filled: Filled, team: number): number {
  let sum = 0;
  for (let j = 0; j < t.n; j++) {
    if (j === team) continue;
    const g = team < j ? filled[team]![j]! : mirror(filled[j]![team]!);
    sum += worth(t.rule, g.outcome);
  }
  return sum;
}

/** goalsOf is how many goals a team scored and let in, in a filled table of scores. */
export function goalsOf(t: Table, filled: Filled, team: number): [number, number] {
  const out: [number, number] = [0, 0];
  for (let j = 0; j < t.n; j++) {
    if (j === team) continue;
    const s = team < j ? filled[team]![j]!.score! : mirror(filled[j]![team]!).score!;
    out[0] += s[0];
    out[1] += s[1];
  }
  return out;
}

/** gameAt is the game of a cell, from the side of its row, in a filled table. */
export function gameAt(filled: Filled, [i, j]: [number, number]): Game {
  return i < j ? filled[i]![j]! : mirror(filled[j]![i]!);
}

/** The choices for one erased game: its outcomes, or every score up to nine goals a side. */
function choices(show: Show): Game[] {
  if (show !== "goals") return [{ outcome: "W" }, { outcome: "D" }, { outcome: "L" }];
  const out: Game[] = [];
  for (let a = 0; a <= mostGoals; a++)
    for (let b = 0; b <= mostGoals; b++) out.push({ outcome: outcomeOf(a, b), score: [a, b] });
  return out;
}

/**
 * fillings are every way of filling the erased games that keeps each points and goals shown: at
 * most three outcomes to each of ten games, 59 049 tables, or a hundred scores to each of two.
 */
export function fillings(t: Table): Filled[] {
  const out: Filled[] = [];
  const filled: Filled = t.games.map((row) => row.map((g) => g as Game));
  const options = choices(t.show);
  const keeps = () =>
    t.points.every((p, i) => p === undefined || pointsOf(t, filled, i) === p) &&
    t.goals.every((g, i) => {
      if (g === undefined) return true;
      const [a, b] = goalsOf(t, filled, i);
      return a === g[0] && b === g[1];
    });
  const go = (k: number) => {
    if (k === t.erased.length) {
      if (keeps()) out.push(filled.map((row) => [...row]));
      return;
    }
    const [i, j] = t.erased[k]!;
    for (const g of options) {
      filled[i]![j] = g;
      go(k + 1);
    }
  };
  go(0);
  return out;
}
