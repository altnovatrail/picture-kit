import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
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
import { type Say, tongueOf } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { check, describe, render } from "../src/render.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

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

test("a table still playing says each team plays, and an empty cell is a game to come", () => {
  const words = tournament.describe(gallery[13]!);
  assert.ok(
    words.startsWith(
      "A round-robin table of six teams, Owls, Foxes, Seals, Hares, Wolves and Bears: each team plays each other team once. An empty cell is a game not played yet.",
    ),
    words,
  );
  // The picture is the same with it and without, and only the words change.
  const { playing: _, ...left } = gallery[13]!;
  assert.equal(paint(left).svg, paint(gallery[13]!).svg);
  assert.match(tournament.describe(left), /each team played each other team once\. /);
  assert.doesNotMatch(tournament.describe(left), /not played yet/);
  // Once every game is shown, all of them were played.
  const all: Obj = {
    kind: "tournament",
    rule: "3-1-0",
    show: "results",
    teams: ["A", "B", "C"],
    cells: [
      [null, "W", "D"],
      ["L", null, "L"],
      ["D", "W", null],
    ],
    playing: true,
  };
  assert.deepEqual(refuse(all), []);
  assert.match(tournament.describe(all), /each team played each other team once\. /);
});

test("a table still playing refuses totals, a question mark and a game shown in one cell alone", () => {
  const three = (more: Obj): Obj => ({
    kind: "tournament",
    rule: "3-1-0",
    show: "results",
    teams: ["A", "B", "C"],
    cells: [
      [null, "W", null],
      ["L", null, null],
      [null, null, null],
    ],
    playing: true,
    ...more,
  });
  assert.deepEqual(refuse(three({})), []);
  const cases: [Obj, string][] = [
    [{ playing: false }, "playing: must be true, or left out"],
    [{ points: [3, null, null] }, "points: the totals are of every game played"],
    [
      {
        cells: [
          [null, "?", null],
          [null, null, null],
          [null, null, null],
        ],
      },
      'cells[0][1]: a "?" asks a game that was played',
    ],
    [
      {
        cells: [
          [null, "W", null],
          [null, null, null],
          [null, null, null],
        ],
      },
      "cells[1][0]: cells[0][1] shows this game",
    ],
    [
      {
        cells: [
          [null, null, null],
          [null, null, null],
          ["W", null, null],
        ],
      },
      "cells[0][2]: cells[2][0] shows this game",
    ],
  ];
  for (const [more, problem] of cases)
    assert.ok(
      refuse(three(more)).some((p) => p.startsWith(problem)),
      `${problem}: ${JSON.stringify(refuse(three(more)))}`,
    );
  const scores = three({
    show: "goals",
    cells: [
      [null, "2:1", null],
      ["1:2", null, null],
      [null, null, null],
    ],
  });
  assert.deepEqual(refuse(scores), []);
  assert.ok(
    refuse({ ...scores, goals: ["2:1", null, null] }).some((p) =>
      p.startsWith("goals: the totals are of every game played"),
    ),
  );
});

// The Russian words and the narrow sheet.

const ru: Say = {
  lang: "ru",
  texts: {
    ...{ Owls: "Совы", Foxes: "Лисы", Seals: "Тюлени", Hares: "Зайцы", Wolves: "Волки" },
    ...{ Bears: "Мишки", Lions: "Львы", Reds: "Красн", Blues: "Синие", Greens: "Зелён" },
    ...{ Golds: "Жёлты", North: "Север", South: "Юг", East: "Восток", West: "Запад" },
    ...{ Pandas: "Панды", Frogs: "Жабы", Lee: "Ли", Ed: "Эд", Cat: "Кэт", Eve: "Ив" },
    ...{ Moles: "Кроты", Otters: "Выдры", Swans: "Лебеди", Goats: "Козы" },
    ...{ Bees: "Пчёлы", Crabs: "Крабы", Toads: "Жабы", Wasps: "Осы" },
  },
};
const narrow: Say = { sheet: "narrow" };

test("the Russian words give the teams, the rule and every row, and the cells their letters", () => {
  assert.equal(
    describe(gallery[12], ru),
    "Таблица кругового турнира, 5 команд: «Совы», «Лисы», «Тюлени», «Зайцы» и «Волки». Каждая команда играет с каждой другой один раз. Пустая клетка — игра, которой ещё не было. В углу таблицы нарисовано: футбольный мяч. За победу дают 3 очка, за ничью 1, за поражение 0. В каждой клетке — как сыграла команда этого ряда с командой столбца: В — выиграла, Н — ничья, П — проиграла. Все клетки игр пустые.",
  );
  const four = render(gallery[14], noto, ru);
  assert.match(
    four.alt,
    /Рядом с названиями картинки: «Совы» — сова, «Лисы» — лиса, «Мишки» — медведь и «Львы» — лев\./,
  );
  assert.match(four.alt, /Ряд «Совы»: с «Лисы» — В, с «Мишки» — Н и с «Львы» — пусто\./);
  assert.deepEqual(
    drawnWords(four.svg)
      .filter((w) => /^[ВНП]$/.test(w))
      .join(""),
    "ВНППНВВП",
  );
  const points = render(gallery[0], noto, ru);
  assert.ok(drawnWords(points.svg).includes("Очки"));
  assert.match(
    points.alt,
    /Каждая команда сыграла с каждой другой один раз\. .*Ряд «A»: с «B» — 3, с «C» — знак вопроса/,
  );
  const goals = render(gallery[3], noto, ru);
  assert.ok(drawnWords(goals.svg).includes("Голы"));
  assert.match(
    goals.alt,
    /У названий свой цвет: «Красн» — красный, .*Столбец забитых и пропущенных голов: /,
  );
  assert.match(
    describe(gallery[9], ru),
    /За победу дают 1 очко, за ничью пол-очка, за поражение 0\./,
  );
});

test("every example speaks Russian on both sheets, and every word stays legible on a phone", () => {
  for (const [i, s] of gallery.entries())
    for (const say of [ru, { ...ru, ...narrow }]) {
      assert.deepEqual(check(s, say), [], `example ${i}`);
      const r = render(s, noto, say);
      assert.deepEqual(latin(r.alt), [], `example ${i}`);
      assert.deepEqual(latin(drawnWords(r.svg).join(" ")), [], `example ${i}`);
      const pen = new Pen(new Set(), tongueOf(say));
      const { width } = tournament.draw(s, pen);
      assert.ok(pen.least * Math.min(1, 358 / width) >= 8, `example ${i}: ${width} wide`);
    }
});

test("a team's label longer in Russian is refused with its path, and so is a table it makes too wide", () => {
  const say = (long: string): Say => ({
    lang: "ru",
    texts: Object.fromEntries([..."ABCDEF"].map((l) => [l, `${long}${l.toLowerCase()}`])),
  });
  const table = (thing?: string): Obj => ({
    kind: "tournament",
    rule: "3-1-0",
    show: "goals",
    teams: [..."ABCDEF"].map((label) => (thing ? { label, thing } : label)),
    cells: Array.from({ length: 6 }, (_, i) =>
      Array.from({ length: 6 }, (_, j) => (i === j ? null : "1:1")),
    ),
    points: [5, 5, 5, 5, 5, 5],
    goals: ["5:5", "5:5", "5:5", "5:5", "5:5", "5:5"],
  });
  assert.deepEqual(check(table(), say("Щщщщщщ")), [
    'teams[0]: "Щщщщщщa" has more than 6 characters in ru; give a shorter one',
  ]);
  assert.deepEqual(check(table("animal.fox"), say("Щщщщщщ")), [
    'teams[0].label: "Щщщщщщa" has more than 6 characters in ru; give a shorter one',
  ]);
  assert.deepEqual(check(table("animal.fox")), []);
  const wide = check(table("animal.fox"), say("Щщщщщ"));
  assert.equal(wide.length, 1);
  assert.match(
    wide[0]!,
    /^teams: the table is \d+ px wide, more than 640; give the teams shorter labels$/,
  );
});

test("a table of people still playing calls them no teams, and tells of a draw only where one shows", () => {
  const three = (last: "W" | "D" | null, more: Obj = {}): Obj => ({
    kind: "tournament",
    rule: "3-1-0",
    show: "results",
    teams: ["Ravi", "Noor", "Kian"],
    cells: [
      [null, "W", null],
      ["L", null, last],
      [null, last === "W" ? "L" : last, null],
    ],
    playing: true,
    ...more,
  });
  assert.deepEqual(refuse(three(null)), []);
  assert.equal(
    describe(three(null)),
    "A round-robin table of three: Ravi, Noor and Kian; each plays each of the others once. An empty cell is a game not played yet. Each cell shows how the one named in its row did against the one named in its column: W for a win and L for a loss. Row Ravi: W against Noor and empty against Kian. Row Noor: L against Ravi and empty against Kian. Row Kian: every cell empty.",
  );
  assert.match(describe(three("D")), /: W for a win, D for a draw, L for a loss\. /);
  const ru: Say = { lang: "ru" };
  assert.match(
    describe(three(null), ru),
    /, 3 участника: «Рави», «Нура» и «Киан»\. Каждый участник играет с каждым другим один раз\. .* В — выиграл, П — проиграл\. /,
  );
  assert.match(describe(three("D"), ru), / В — выиграл, Н — ничья, П — проиграл\. /);
  // Teams, and a table that shows points or is over, keep the whole rule.
  for (const scene of [
    three(null, { teams: ["Owls", "Foxes", "Seals"] }),
    { ...three("W"), playing: undefined },
  ])
    assert.match(describe(scene), /A win gives 3 points, a draw 1 and a loss 0\./);
});
