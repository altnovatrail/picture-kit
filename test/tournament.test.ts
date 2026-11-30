import assert from "node:assert/strict";
import { test } from "node:test";
import { tournament } from "../src/kinds/tournament.ts";
import {
  fillings,
  gameAt,
  goalsOf,
  pointsOf,
  sayCell,
  tableOf,
  worth,
} from "../src/kinds/tournament-parts.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { examples, uses } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  tournament.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = tournament.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: heads, the shaded cells, the cells written, the rules. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
const texts = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map((m) => m[1]);

const gallery = examples("tournament") as Obj[];

/** Three teams, 3 points a win: A beat B and drew with C; B against C asked, and its mirror empty. */
const base: Obj = {
  kind: "tournament",
  rule: "3-1-0",
  show: "points",
  teams: ["A", "B", "C"],
  cells: [
    [null, 3, 1],
    [0, null, "?"],
    [1, null, null],
  ],
  points: [4, null, 1],
};

/** Three teams with scores: A against C left out, and the goals that fix it. */
const scores: Obj = {
  kind: "tournament",
  rule: "3-1-0",
  show: "goals",
  teams: ["A", "B", "C"],
  cells: [
    [null, "2:1", null],
    ["1:2", null, "0:0"],
    [null, "0:0", null],
  ],
  goals: ["3:1", "1:2", "0:1"],
};

type Draft = { cells: unknown[][]; teams: unknown[]; [member: string]: unknown };

function variant(change: (s: Draft) => void, from: Obj = base): Obj {
  const s = structuredClone(from) as Draft;
  change(s);
  return s;
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  assert.ok(gallery.length >= 9);
  for (const [i, scene] of gallery.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("every head, shaded cell, cell written, rule and picture is drawn once", () => {
  const a = paint(base);
  // Three heads of rows, three of columns and the head of the points.
  assert.equal(drawn(a.svg, "head"), 3 + 3 + 1);
  assert.equal(drawn(a.svg, "self"), 3);
  // Four games, the question mark and two points.
  assert.equal(drawn(a.svg, "cell"), 4 + 1 + 2);
  assert.equal(drawn(a.svg, "rule"), 2);
  assert.equal(drawn(a.svg, "frame"), 1);
  assert.deepEqual(texts(a.svg), [
    "A",
    "A",
    "B",
    "B",
    "C",
    "C",
    "Points",
    "3",
    "1",
    "0",
    "?",
    "1",
    "4",
    "1",
  ]);
  assert.equal(a.width, 12 + 64 + 3 * 54 + 76 + 12);
  const animals = paint(gallery[2]!).svg;
  // Each team's picture beside its name, in its row and its column.
  assert.equal(uses(animals, "1f989"), 2);
  assert.equal(uses(animals, "1f981"), 2);
  assert.equal(uses(paint(gallery[0]!).svg, "26bd"), 1);
  const goals = paint(gallery[3]!).svg;
  assert.equal(drawn(goals, "head"), 4 + 4 + 2);
  assert.ok(texts(goals).includes("Goals"));
  // A coloured head writes its name in the colour that reads on it.
  assert.ok(goals.includes('fill="#e8453c"'));
  const chess = paint(gallery[1]!).svg;
  assert.ok(texts(chess).includes("2½"));
  assert.ok(texts(chess).includes("1½"));
  assert.equal(drawn(paint(gallery[4]!).svg, "cell"), 0);
});

test("a game reads the same from either side, and the points and goals add up", () => {
  const t = tableOf(base, [])!;
  assert.deepEqual(t.labels, ["A", "B", "C"]);
  assert.deepEqual(t.erased, [[1, 2]]);
  assert.deepEqual(t.asked, { cell: [1, 2] });
  assert.deepEqual(t.games[0]![1], { outcome: "W" });
  assert.deepEqual(t.games[0]![2], { outcome: "D" });
  // C's one point is its draw with A, so B beat C.
  const ways = fillings(t);
  assert.equal(ways.length, 1);
  assert.equal(pointsOf(t, ways[0]!, 1), 3);
  assert.deepEqual(gameAt(ways[0]!, [1, 2]), { outcome: "W" });
  assert.deepEqual(gameAt(ways[0]!, [2, 1]), { outcome: "L" });
  const s = tableOf(scores, [])!;
  const filled = fillings(s);
  assert.equal(filled.length, 1);
  assert.deepEqual(gameAt(filled[0]!, [0, 2]), { outcome: "W", score: [1, 0] });
  assert.deepEqual(goalsOf(s, filled[0]!, 2), [0, 1]);
  assert.deepEqual(
    (["W", "D", "L"] as const).map((o) => worth("1-½-0", o)),
    [1, 0.5, 0],
  );
  assert.deepEqual(
    (["W", "D", "L"] as const).map((o) => worth("2-1-0", o)),
    [2, 1, 0],
  );
  assert.deepEqual(
    [0.5, 2.5, 3, "W", "2:1"].map((c) => sayCell(c)),
    ["½", "2½", "3", "W", "2:1"],
  );
});

test("the words say every team, the rule, every cell and the points, and never the game asked", () => {
  assert.equal(
    tournament.describe(base),
    "A round-robin table of three teams, A, B and C: each team played each other team once. A win gives 3 points, a draw 1 and a loss 0. Each cell shows the points the team of its row got against the team of its column. Row A: 3 against B and 1 against C. Row B: 0 against A and a question mark against C. Row C: 1 against A and empty against B. The column of points: A 4, B empty and C 1.",
  );
  assert.equal(
    tournament.describe(gallery[2]!),
    "A round-robin table of four teams, Owls, Foxes, Bears and Lions: each team played each other team once. Beside its name, Owls an owl, Foxes a fox, Bears a bear and Lions a lion. A win gives 3 points, a draw 1 and a loss 0. Each cell shows how the team of its row did against the team of its column: W for a win, D for a draw, L for a loss. Row Owls: W against Foxes, L against Bears and D against Lions. Row Foxes: L against Owls, D against Bears and a question mark against Lions. Row Bears: W against Owls, D against Foxes and L against Lions. Row Lions: D against Owls, empty against Foxes and W against Bears. The column of points: Owls 4, Foxes 4, Bears 4 and Lions 4.",
  );
  assert.equal(
    tournament.describe(scores),
    "A round-robin table of three teams, A, B and C: each team played each other team once. A win gives 3 points, a draw 1 and a loss 0. Each cell shows the score of the game of the team of its row against the team of its column, the goals of the team of its row first. Row A: 2:1 against B and empty against C. Row B: 1:2 against A and 0:0 against C. Row C: empty against A and 0:0 against B. The column of goals scored and let in: A 3:1, B 1:2 and C 0:1.",
  );
  assert.equal(
    tournament.describe(gallery[3]!).split(". ").slice(1, 3).join(". "),
    "The name is coloured: Reds red, Blues blue, Greens green and Golds yellow. The corner of the table shows a football",
  );
  assert.ok(tournament.describe(gallery[4]!).endsWith("Every cell of the games is empty."));
  assert.ok(tournament.describe(gallery[9]!).includes("Row Ned: every cell empty."));
  assert.ok(
    tournament
      .describe(gallery[1]!)
      .includes("A win gives 1 point, a draw half a point and a loss 0."),
  );
  assert.ok(
    tournament.describe(gallery[6]!).includes("A win gives 2 points, a draw 1 and a loss 0."),
  );
  // The words of a table that asks name the question mark, and never what the games make it.
  assert.ok(!tournament.describe(gallery[5]!).includes("West 0"));
});

test("every limit refuses with its path", () => {
  const empty = (k: number) =>
    Array.from({ length: k }, () => Array.from({ length: k }, () => null));
  const cases: [Obj, string][] = [
    [variant((s) => Object.assign(s, { colour: 1 })), "scene.colour: not a member of this kind"],
    [
      variant((s) => Object.assign(s, { rule: "3-0" })),
      "rule: must be one of 3-1-0, 2-1-0, 1-½-0, the points for a win, a draw and a loss",
    ],
    [
      variant((s) => Object.assign(s, { show: "score" })),
      "show: must be one of points, results, goals",
    ],
    [variant((s) => Object.assign(s, { teams: ["A", "B"] })), "teams: must hold at least 3"],
    [variant((s) => Object.assign(s, { teams: [..."ABCDEFG"] })), "teams: must hold at most 6"],
    [variant((s) => Object.assign(s.teams, { 0: "Rangers" })), "teams[0]: at most 6 characters"],
    [
      variant((s) => Object.assign(s.teams, { 0: 3 })),
      'teams[0]: must be a label, as "A", or a team, as {"label": "Owls", "thing": "animal.owl"}',
    ],
    [
      variant((s) => Object.assign(s.teams, { 0: { label: "A", size: 1 } })),
      "teams[0].size: not a member of a team",
    ],
    [
      variant((s) => Object.assign(s.teams, { 0: { label: "A", thing: "animal.yeti" } })),
      'teams[0].thing: "animal.yeti" is not an object of the list',
    ],
    [
      variant((s) => Object.assign(s.teams, { 0: { label: "A", color: "teal" } })),
      "teams[0].color: must be a colour",
    ],
    [variant((s) => Object.assign(s.teams, { 1: "A" })), "teams[1]: A names another team too"],
    [
      variant((s) => Object.assign(s, { sport: "toy.puck" })),
      'sport: "toy.puck" is not an object of the list',
    ],
    [
      variant((s) => Object.assign(s, { cells: s.cells.slice(0, 2) })),
      "cells: must hold at least 3",
    ],
    [variant((s) => Object.assign(s.cells, { 1: [0, null] })), "cells[1]: must hold at least 3"],
    [
      variant((s) => Object.assign(s.cells[0]!, { 0: 3 })),
      "cells[0][0]: a team plays no game against itself; leave it null",
    ],
    [
      variant((s) => Object.assign(s.cells[2]!, { 1: "?" })),
      "cells[2][1]: the table asks one thing; it asks already",
    ],
    [
      variant((s) => Object.assign(s.cells[0]!, { 1: 2 })),
      'cells[0][1]: must be the points of a game, 3, 1, 0; "?"; or null',
    ],
    [
      variant((s) =>
        Object.assign(s, {
          show: "results",
          cells: [
            [null, "W", "X"],
            ["L", null, null],
            [null, null, null],
          ],
          points: undefined,
        }),
      ),
      'cells[0][2]: must be "W", "D" or "L"; "?"; or null',
    ],
    [
      variant((s) => Object.assign(s.cells[0]!, { 1: "12:1" }), scores),
      'cells[0][1]: must be a score, the goals of the row\'s team first, each from 0 to 9, as "2:1"; "?"; or null',
    ],
    [
      variant((s) => Object.assign(s.cells[1]!, { 0: 1 })),
      "cells[1][0]: says 1, but cells[0][1] says 3; a game is the same seen from either side",
    ],
    [
      variant((s) => Object.assign(s.cells[2]!, { 1: 1 })),
      "cells[1][2]: asks a game that cells[2][1] shows; leave that one empty",
    ],
    [
      variant((s) => Object.assign(s, { points: [4.5, null, 1] })),
      'points[0]: must be the points of a team, a whole number from 0 to 6; "?"; or null',
    ],
    [
      variant((s) => Object.assign(s, { rule: "1-½-0", cells: empty(3), points: [2.25, 0, 0] })),
      'points[0]: must be the points of a team, a whole number or a half from 0 to 2; "?"; or null',
    ],
    [variant((s) => Object.assign(s, { points: [4, null] })), "points: must hold at least 3"],
    [
      variant((s) => Object.assign(s, { points: [4, "?", 1] })),
      "points[1]: the table asks one thing; it asks already",
    ],
    [
      variant((s) => Object.assign(s, { goals: ["1:1", null, null] })),
      'goals: only a table of scores, show "goals", gives the goals',
    ],
    [
      variant((s) => Object.assign(s, { goals: ["3-1", "1:2", "0:1"] }), scores),
      'goals[0]: must be the goals scored and let in, as "7:3", or null',
    ],
    [
      variant((s) => Object.assign(s, { goals: ["?", "1:2", "0:1"] }), scores),
      'goals[0]: must be the goals scored and let in, as "7:3", or null',
    ],
    [
      variant((s) => Object.assign(s, { points: [3, null, 1] })),
      "points[0]: says 3, but the games of row A give 4",
    ],
    [
      variant((s) => {
        Object.assign(s.cells[0]!, { 2: "1:0" });
        Object.assign(s, { goals: ["3:2", "1:2", "0:1"] });
      }, scores),
      "goals[0]: says 3:2, but the games of row A give 3:1",
    ],
    [
      variant((s) => {
        Object.assign(s.cells[1]!, { 2: null });
        Object.assign(s, { points: [4, 6, 1] });
      }),
      "cells: no way of filling the empty cells makes the points and the goals add up",
    ],
    [
      {
        kind: "tournament",
        rule: "3-1-0",
        show: "points",
        teams: [..."ABCDEF"],
        cells: empty(6),
        points: [1, null, null, null, null, null],
      },
      "cells: 15 games are left out; at most 10 beside points or goals, so that every way of filling them can be tried",
    ],
    [
      variant((s) => Object.assign(s, { cells: empty(3) }), scores),
      "cells: 3 games are left out; at most 2 beside points or goals, so that every way of filling them can be tried",
    ],
    [
      {
        kind: "tournament",
        rule: "3-1-0",
        show: "goals",
        teams: ["Wolves", "Wombat", "Mmmmmm", "WWWWWW", "Badger", "Herons"].map((label) => ({
          label,
          thing: "animal.fox",
        })),
        cells: Array.from({ length: 6 }, (_, i) =>
          Array.from({ length: 6 }, (_, j) => (i === j ? null : "1:1")),
        ),
        points: [5, 5, 5, 5, 5, 5],
        goals: ["5:5", "5:5", "5:5", "5:5", "5:5", "5:5"],
      },
      "teams: the table is 790 px wide, more than 640; give the teams shorter labels",
    ],
  ];
  for (const [scene, problem] of cases) {
    const problems = refuse(scene);
    assert.ok(
      problems.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(problems)}`,
    );
  }
});
