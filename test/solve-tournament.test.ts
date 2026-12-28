import assert from "node:assert/strict";
import { test } from "node:test";
import type { TournamentScene } from "../src/kinds/tournament.ts";
import { SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { type Option, unread, type Value } from "../src/solve/proof.ts";
import { tournamentSolver } from "../src/solve/tournament.ts";
import { examples, turns } from "./uses.ts";

const gallery = examples("tournament") as TournamentScene[];
const ask = (scene: unknown, question: unknown, givens?: unknown) =>
  prove("tournament", scene, question, givens);
const answer = (scene: unknown, question: unknown) => {
  const proof = ask(scene, question);
  assert.ok(proof.proved, `${JSON.stringify(question)}: ${JSON.stringify(proof)}`);
  return proof.answer;
};
const refuses = (scene: unknown, question: unknown, givens: unknown, problem: string) => {
  try {
    prove("tournament", scene, question, givens);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    assert.ok(
      error.problems.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(error.problems)}`,
    );
    return;
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const text = (t: string): Value => ({ text: t });
const number = (n: number): Value => ({ number: n });
const texts = (...ts: string[]) => ts.map((t) => text(t));
const numbers = (...ns: number[]) => ns.map((n) => number(n));
const undecided: Option = { undecided: true };
const result = { ask: "result" };

/** The task each gallery scene was drawn for: its question, its answer and four wrong options. */
const tasks: [number, object, Value, Option[]][] = [
  [0, result, number(1), [...numbers(0, 2, 3), undecided]],
  [1, { ask: "points" }, number(3), numbers(2, 2.5, 3.5, 4)],
  [2, result, text("win"), [...texts("draw", "loss", "no game played"), undecided]],
  [3, result, text("3:1"), [...texts("1:3", "2:1", "3:2"), undecided]],
  [4, { ask: "games" }, number(15), numbers(6, 12, 30, 36)],
  [5, { ask: "points" }, number(0), [...numbers(1, 2, 3), undecided]],
  [6, { ask: "most", of: "C" }, number(5), numbers(3, 4, 6, 8)],
  [7, { ask: "winner" }, text("Di"), [...texts("Ada", "Bo", "Bo and Di"), undecided]],
  [8, { ask: "total" }, number(27), numbers(20, 24, 25, 30)],
  [9, { ask: "most", of: "Ned" }, number(2), numbers(1, 1.5, 2.5, 3)],
  [10, result, number(0.5), [...numbers(0, 1, 1.5), undecided]],
  [11, result, text("1:1"), [...texts("0:0", "1:2", "2:1"), undecided]],
  [12, { ask: "games" }, number(10), numbers(5, 15, 20, 25)],
  [13, { ask: "games-left" }, number(9), numbers(6, 15, 18, 24)],
  [14, { ask: "games-left" }, number(2), numbers(1, 3, 4, 6)],
  [15, { ask: "points" }, number(2), numbers(1, 3, 4, 6)],
  [16, { ask: "draws-from-points" }, number(2), numbers(1, 3, 4, 6)],
];

test("the task of every gallery scene is proved, and the gate holds its key among five options in every order", () => {
  assert.equal(tasks.length, gallery.length);
  for (const [n, question, key, others] of tasks) {
    assert.deepEqual(answer(gallery[n], question), key, `scene ${n}`);
    const task = {
      solver: "tournament",
      scene: gallery[n],
      question,
      options: [key, ...others],
      key: 0,
    };
    for (const t of turns(task)) assert.deepEqual(checkTask(t), [], `scene ${n}`);
  }
});

test("the points of a team, the fewest it can have, the winner and all the points", () => {
  assert.deepEqual(answer(gallery[6], { ask: "fewest", of: "C" }), number(1));
  assert.deepEqual(answer(gallery[6], { ask: "most" }), number(5));
  assert.deepEqual(answer(gallery[9], { ask: "fewest", of: 3 }), number(0));
  assert.deepEqual(answer(gallery[7], { ask: "points", of: "Di" }), number(10));
  assert.deepEqual(answer(gallery[8], { ask: "winner" }), text("P, Q and T"));
  assert.deepEqual(answer(gallery[0], { ask: "total" }), number(16));
  assert.deepEqual(answer(gallery[9], { ask: "winner" }), text("Kim"));
  assert.deepEqual(answer(gallery[3], { ask: "points", of: "Golds" }), number(7));
  // A question of another team's points leaves the question mark unread, and the gate refuses it.
  const task = {
    solver: "tournament",
    scene: gallery[5],
    question: { ask: "points", of: "North" },
    options: numbers(9, 6, 3, 0, 1),
    key: 0,
  };
  assert.deepEqual(checkTask(task), [
    "scene: points[3] is a fact the solver did not read; the task does not need it",
  ]);
  // How many games reads the teams alone, so a table with games shown is refused.
  const games = {
    ...task,
    scene: gallery[0],
    question: { ask: "games" },
    options: numbers(6, 4, 8, 12, 3),
  };
  assert.ok(
    checkTask(games).includes(
      "scene: cells[0][1] is a fact the solver did not read; the task does not need it",
    ),
  );
});

test("what the ways of filling answer differently is not proved, and names what they answer", () => {
  const open = ask(gallery[6], { ask: "points", of: "C" });
  assert.ok(!open.proved);
  assert.deepEqual(open.candidates, numbers(5, 4, 3, 2, 1));
  assert.equal(
    open.why,
    "27 ways of filling the empty cells fit, and they answer 5 or 4 or 3 or 2 or 1",
  );
  const task = {
    solver: "tournament",
    scene: gallery[6],
    question: { ask: "points" },
    options: [undecided, ...numbers(1, 3, 5, 7)],
    key: 0,
  };
  for (const t of turns(task)) assert.deepEqual(checkTask(t), []);
  const ned = ask(gallery[9], { ask: "points", of: "Ned" });
  assert.ok(!ned.proved);
});

test("each wrong question or givens is refused with its path", () => {
  const cases: [unknown, unknown, unknown, string][] = [
    [gallery[0], { ask: "score" }, undefined, "question.ask: must be one of"],
    [gallery[0], { ask: "result", of: "A" }, undefined, "question.of: not a member"],
    [gallery[0], result, 3, "givens: must be an object"],
    [
      gallery[8],
      result,
      undefined,
      'question.ask: result asks the game marked "?", and no cell holds one',
    ],
    [
      gallery[8],
      { ask: "points" },
      undefined,
      'question.of: name the team, by its index or label, or mark its points "?"',
    ],
    [
      gallery[8],
      { ask: "most", of: "Zed" },
      undefined,
      "question.of: none of teams is labelled Zed",
    ],
    [gallery[8], { ask: "fewest", of: 9 }, undefined, "question.of: there is no teams[9]"],
    [
      gallery[4],
      { ask: "total" },
      undefined,
      "question.ask: total tries every way of filling the empty cells, and the table leaves 15 games out; at most 10",
    ],
  ];
  for (const [scene, question, givens, problem] of cases) refuses(scene, question, givens, problem);
});

test("a task with no scene is refused by every question that reads the table alone", () => {
  const told = ["total", "draws-from-points", "knock-out", "points-for-place"];
  for (const ask of tournamentSolver.questions.filter((q) => !told.includes(q)))
    assert.ok(
      tournamentSolver
        .check({ ask }, undefined, undefined)
        .includes(`scene: ${ask} reads a round-robin table, and the task has none`),
      ask,
    );
  assert.equal(tournamentSolver.solve(undefined, { ask: "games" }, {}).proved, false);
});

test("the reads cover every fact: the teams, each cell written, and the points and goals", () => {
  for (const [n, question] of tasks) {
    const proof = ask(gallery[n], question);
    assert.deepEqual(unread(tournamentSolver.facts(gallery[n]!), proof.reads), [], `scene ${n}`);
  }
  assert.deepEqual(tournamentSolver.facts(gallery[3]!), [
    "teams",
    "cells[0][1]",
    "cells[0][2]",
    "cells[1][0]",
    "cells[1][2]",
    "cells[2][0]",
    "cells[2][1]",
    "cells[2][3]",
    "cells[3][0]",
    "cells[3][2]",
    "points[0]",
    "points[1]",
    "points[2]",
    "points[3]",
    "goals[0]",
    "goals[1]",
    "goals[2]",
    "goals[3]",
  ]);
  assert.deepEqual(ask(gallery[4], { ask: "games" }).reads, ["teams"]);
});

/** round is a table of results of teams A, B, … with the games shown a win of the first named. */
const round = (teams: number, games: [number, number][], both = true): TournamentScene => {
  const cells: (string | null)[][] = Array.from({ length: teams }, () => Array(teams).fill(null));
  for (const [i, j] of games) {
    cells[i]![j] = "W";
    if (both) cells[j]![i] = "L";
  }
  return {
    kind: "tournament",
    rule: "3-1-0",
    show: "results",
    teams: [..."ABCDEF"].slice(0, teams),
    cells,
  } as TournamentScene;
};
const left = { ask: "games-left" };

test("the games left are the pairs of teams no cell shows, by a count of its own over every size", () => {
  for (let teams = 3; teams <= 6; teams++) {
    const pairs: [number, number][] = [];
    for (let i = 0; i < teams; i++) for (let j = i + 1; j < teams; j++) pairs.push([i, j]);
    for (let shown = 1; shown < pairs.length; shown++) {
      // The games shown are taken from the end and by both sides in turn, so no corner is favoured.
      const games = pairs
        .slice(-shown)
        .map(([i, j], k): [number, number] => (k % 2 ? [i, j] : [j, i]));
      for (const both of [true, false])
        assert.deepEqual(
          answer(round(teams, games, both), left),
          number(pairs.length - shown),
          `${teams} teams, ${shown} shown`,
        );
      assert.deepEqual(
        answer({ ...round(teams, games), playing: true }, left),
        number(pairs.length - shown),
      );
    }
  }
  // More empty games than the other questions can try are no hindrance to a count.
  const one = round(6, [[0, 1]]);
  assert.deepEqual(answer(one, left), number(14));
  refuses(one, { ask: "total" }, undefined, "question.ask: total tries every way");
});

test("games-left refuses a table that shows every game, none, a question mark or totals", () => {
  const all: [number, number][] = [
    [0, 1],
    [0, 2],
    [1, 2],
  ];
  refuses(round(3, all), left, undefined, "cells: games-left counts the games not shown");
  refuses(round(3, []), left, undefined, "cells: games-left needs some games shown");
  refuses(round(3, [[0, 1]]), { ...left, of: "A" }, undefined, "question.of: not a member");
  refuses(round(3, [[0, 1]]), left, { teams: 3 }, "givens.teams: not a member");
  const asked = round(3, [[0, 1]]);
  asked.cells[0]![2] = "?";
  refuses(asked, left, undefined, "question.ask: games-left counts the games not shown");
  refuses(
    { ...round(3, [[0, 1]]), points: [3, null, null] },
    left,
    undefined,
    "points: games-left reads the games alone",
  );
  refuses(gallery[5], left, undefined, "points: games-left reads the games alone");
});
