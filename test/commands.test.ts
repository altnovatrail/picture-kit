import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { commands } from "../src/kinds/commands.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function checked(scene: Obj): string[] {
  const problems: string[] = [];
  commands.check(scene, problems);
  return problems;
}

function drawn(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(checked(scene), []);
  const pen = new Pen();
  const size = commands.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** parts counts the elements of a class in a picture. */
function parts(svg: string, name: string): number {
  return svg.split(`class="${name}"`).length - 1;
}

/** uses counts how many times a picture places an emoji. */
function uses(svg: string, code: string): number {
  return svg.split(`href="#e${code}"`).length - 1;
}

const robot = "1f916";
const rock = "1faa8";

test("every command is a tile of its own, blocks frames round theirs", () => {
  for (const k of [1, 5, 12, 24]) {
    const cmds = Array.from({ length: k }, (_, i) => ["up", "right", "down", "left"][i % 4]);
    const { svg, width } = drawn({ kind: "commands", commands: cmds });
    assert.equal(parts(svg, "command"), k);
    assert.ok(width <= 640, `${k} commands: ${width} wide`);
  }
  const scene = {
    kind: "commands",
    commands: [
      "step",
      { repeat: 3, do: ["step", { ask: true }, { if: "nature.rock", yes: ["jump"] }] },
      { if: "nature.tulip", yes: ["turn-left", "step"], no: ["turn-right"] },
      { repeat: { ask: true }, do: [{ repeat: 2, do: ["step"] }] },
    ],
  };
  const { svg } = drawn(scene);
  assert.equal(parts(svg, "command"), 8);
  assert.equal(parts(svg, "repeat"), 3);
  assert.equal(parts(svg, "if"), 2);
  assert.equal(svg.split(">3</text>").length - 1, 1);
  assert.equal(svg.split(">2</text>").length - 1, 1);
  assert.equal(svg.split(">?</text>").length - 1, 2);
  assert.equal(uses(svg, rock), 1);
  assert.equal(uses(svg, "1f337"), 1);
});

test("a board draws the walker once, every obstacle, thing, target and mark in its cell", () => {
  const scene = {
    kind: "commands",
    start: { at: [3, 1], facing: "up" },
    board: {
      rows: 3,
      cols: 4,
      target: { at: [1, 4], thing: "veg.carrot" },
      obstacles: [{ at: [2, 2] }, { at: [2, 3] }, { at: [1, 1], thing: "nature.tree" }],
      things: [
        { at: [3, 3], thing: "thing.coin" },
        { at: [3, 4], thing: "thing.coin" },
      ],
      marks: [
        { at: [1, 2], label: "A" },
        { at: [2, 4], label: "B" },
      ],
    },
    commands: ["step", "turn-right", "step"],
  };
  const { svg } = drawn(scene);
  assert.equal(uses(svg, robot), 1);
  assert.equal(parts(svg, "facing"), 1);
  assert.equal(parts(svg, "obstacle"), 3);
  assert.equal(uses(svg, rock), 2);
  assert.equal(uses(svg, "1f333"), 1);
  assert.equal(parts(svg, "thing"), 2);
  assert.equal(uses(svg, "1fa99"), 2);
  assert.equal(parts(svg, "target"), 1);
  assert.equal(uses(svg, "1f955"), 1);
  assert.equal(parts(svg, "mark"), 2);
  assert.equal(parts(svg, "command"), 3);
  for (const [rows, cols] of [
    [1, 2],
    [1, 8],
    [8, 8],
    [5, 3],
  ] as const) {
    const s = { kind: "commands", start: { at: [1, 1] }, board: { rows, cols } };
    const { svg: board, width } = drawn(s);
    assert.equal(board.split('stroke-width="1.6"').length - 1, rows - 1 + cols - 1);
    assert.equal(parts(board, "facing"), 0);
    assert.ok(width <= 640);
  }
});

test("a path is one line through the start and each of its cells, with one arrow", () => {
  const scene = {
    kind: "commands",
    walker: "animal.ladybug",
    start: { at: [1, 1] },
    board: {
      rows: 3,
      cols: 3,
      path: [
        [1, 2],
        [2, 2],
        [3, 2],
        [3, 3],
      ],
    },
  };
  const { svg } = drawn(scene);
  assert.equal(parts(svg, "path"), 1);
  const group = svg.split('class="path">')[1]!.split("</g>")[0]!;
  const line = /d="([^"]+)"/.exec(group)![1]!;
  assert.equal(line.split("L").length - 1, 4);
  assert.equal(uses(svg, "1f41e"), 1);
});

test("each limit refuses with its path", () => {
  const board = (extra: Obj = {}): Obj => ({
    kind: "commands",
    start: { at: [1, 1] },
    board: { rows: 4, cols: 4, ...extra },
  });
  const ifs = { if: "nature.rock", yes: ["up", "up", "up", "up"] };
  const cases: [Obj, string][] = [
    [{ kind: "commands", commands: ["forward"] }, 'commands[0]: "forward" is not a command'],
    [
      { kind: "commands", commands: Array.from({ length: 25 }, () => "up") },
      "commands: must hold at most 24",
    ],
    [
      {
        kind: "commands",
        commands: Array.from({ length: 5 }, () => ({
          repeat: 2,
          do: ["up", "up", "up", "up", "up"],
        })),
      },
      "commands: at most 24 commands in all, those inside blocks counted; there are 25",
    ],
    [
      { kind: "commands", commands: [{ repeat: 1, do: ["up"] }] },
      "commands[0].repeat: must be from 2 to 9",
    ],
    [
      { kind: "commands", commands: [{ repeat: 2, do: Array.from({ length: 7 }, () => "up") }] },
      "commands[0].do: must hold at most 6",
    ],
    [
      { kind: "commands", commands: [{ if: "nature.rock", yes: ["up", "up", "up", "up", "up"] }] },
      "commands[0].yes: must hold at most 4",
    ],
    [
      {
        kind: "commands",
        commands: [{ repeat: 2, do: [{ repeat: 2, do: [{ repeat: 2, do: ["up"] }] }] }],
      },
      "commands[0].do[0].do[0]: a block inside a block holds no block of its own",
    ],
    [
      { kind: "commands", commands: [{ if: { empty: true }, yes: ["up"] }] },
      'commands[0].if: must be a thing to check, or {"ask": true}',
    ],
    [
      { kind: "commands", commands: [{ if: "nature.volcano", yes: ["up"] }] },
      'commands[0].if: "nature.volcano" is not an object of the list',
    ],
    [
      { kind: "commands", commands: [{ repeat: 2, do: ["up"], times: 3 }] },
      "commands[0].times: not a member of this kind",
    ],
    [
      { kind: "commands", commands: [{ repeat: 2, do: [ifs, ifs] }] },
      "commands[0]: 648 px wide, more than 616; put fewer commands in this block",
    ],
    [
      { kind: "commands", commands: ["up", "step"] },
      "commands: use arrows (up, down, left, right) or blocks",
    ],
    [
      { kind: "commands", start: { facing: "up" }, commands: ["up"] },
      "start.facing: arrows move the same way whatever way the walker faces; leave facing out",
    ],
    [
      { ...board(), commands: ["step"] },
      "start.facing: steps and turns need the way the walker faces: up, right, down or left",
    ],
    [
      { kind: "commands", start: { facing: "north" }, commands: ["step"] },
      "start.facing: must be one of up, right, down, left",
    ],
    [
      { kind: "commands", start: { at: [1, 1] }, commands: ["up"] },
      "start.at: only a board has places; add a board or leave at out",
    ],
    [
      { kind: "commands", board: { rows: 2, cols: 2 } },
      "start.at: a board needs the walker's place, [row, column]",
    ],
    [{ ...board(), start: { at: [5, 1] } }, "start.at[0]: must be from 1 to 4"],
    [
      { kind: "commands", start: { at: [1, 1] }, board: { rows: 9, cols: 2 } },
      "board.rows: must be from 1 to 8",
    ],
    [
      { kind: "commands", start: { at: [1, 1] }, board: { rows: 1, cols: 1 } },
      "board: must hold at least 2 cells",
    ],
    [
      board({ obstacles: [{ at: [1, 1] }] }),
      "board.obstacles[0].at: row 1, column 1 holds the walker already; a cell holds one thing",
    ],
    [
      board({
        target: { at: [2, 2], thing: "veg.carrot" },
        things: [{ at: [2, 2], thing: "thing.coin" }],
      }),
      "board.things[0].at: row 2, column 2 holds the target already; a cell holds one thing",
    ],
    [
      board({ target: { at: [5, 2], thing: "veg.carrot" } }),
      "board.target.at[0]: must be from 1 to 4",
    ],
    [board({ things: [{ at: [2, 2] }] }), "board.things[0].thing: must be an object id or a thing"],
    [
      board({ marks: [{ at: [2, 2], label: "ABC" }] }),
      "board.marks[0].label: at most 2 characters",
    ],
    [
      board({ marks: [{ at: [2, 2], label: "?" }] }),
      'board.marks[0].label: a mark is a letter or a number, not "?"',
    ],
    [
      board({
        marks: Array.from({ length: 9 }, (_, i) => ({
          at: [2 + (i % 3), 1 + Math.floor(i / 3)],
          label: "A",
        })),
      }),
      "board.marks: must hold at most 8",
    ],
    [
      board({
        path: [
          [1, 2],
          [3, 3],
        ],
      }),
      "board.path[1]: row 3, column 3 is not beside row 1, column 2; a path goes from a cell to one beside it",
    ],
    [
      board({ obstacles: [{ at: [2, 1] }], path: [[2, 1]] }),
      "board.path[0]: row 2, column 1 holds an obstacle; a path goes round obstacles",
    ],
    [
      board({
        path: [
          [1, 2],
          [1, 1],
        ],
      }),
      "board.path[1]: the path came to row 1, column 1 before; it visits a cell once",
    ],
    [board({ size: 3 }), "board.size: not a member of this kind"],
    [
      board({ target: { at: [2, 2], thing: { card: "100" } } }),
      "board.target.thing.card: its text would be 12.5 px, less than 14; write it on a card of one or two characters instead",
    ],
    [
      {
        kind: "commands",
        start: { at: [1, 1] },
        board: {
          rows: 8,
          cols: 8,
          things: [{ at: [2, 2], thing: { shape: "star", color: "yellow", label: "1" } }],
        },
      },
      "board.things[0].thing.label: its text would be 12.6 px, less than 14",
    ],
    [
      { kind: "commands", commands: [{ if: { card: "A" }, yes: ["up"] }] },
      "commands[0].if.card: its text would be 12.4 px, less than 14; check for a thing with no text on it",
    ],
    [{ ...board(), walker: "animal.yeti" }, "walker: must be an object of the list"],
    [{ kind: "commands" }, "scene: needs commands, a board, or both"],
    [
      { kind: "commands", commands: ["up"], color: "red" },
      "scene.color: not a member of this kind",
    ],
  ];
  for (const [scene, problem] of cases) {
    const found = checked(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("the words say the board, the walker, every thing and every command, and no outcome", () => {
  const scene = {
    kind: "commands",
    walker: "animal.rabbit",
    start: { at: [3, 1], facing: "right" },
    board: {
      rows: 3,
      cols: 4,
      target: { at: [1, 4], thing: "veg.carrot" },
      obstacles: [{ at: [2, 2] }, { at: [2, 3] }],
      things: [{ at: [3, 4], thing: "fruit.apple" }],
      marks: [{ at: [1, 2], label: "A" }],
      path: [
        [3, 2],
        [3, 3],
      ],
    },
    commands: [
      "step",
      { repeat: 2, do: ["turn-left", { ask: true }] },
      { if: "nature.rock", yes: ["jump"], no: ["step"] },
      { repeat: { ask: true }, do: ["step"] },
    ],
  };
  assert.equal(
    commands.describe(scene),
    "A board of 3 rows and 4 columns. The rabbit stands at row 3, column 1, facing right. The target, a carrot, is at row 1, column 4. Obstacles: rocks at row 2, column 2; row 2, column 3. An apple at row 3, column 4. Cells marked with letters: A at row 1, column 2. A red line with an arrow goes from the rabbit through row 3, column 2 to row 3, column 3. The program, read from the left: step forward, repeat 2 times (turn left, a question mark), check for a rock: if yes (jump two cells forward, over the cell ahead), if no (step forward), a repeat whose count is a question mark (step forward).",
  );
  assert.equal(
    commands.describe({ kind: "commands", walker: "animal.cat", commands: ["up", "left"] }),
    "The cat runs the program. The program, read from the left: arrow up, arrow left.",
  );
  assert.equal(
    commands.describe({ kind: "commands", commands: [{ if: { ask: true }, yes: ["step"] }] }),
    "The program, read from the left: check for a question mark: if yes (step forward), if no (nothing).",
  );
});

test("every example passes, keeps to its width and draws the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/commands.json"), "utf8"),
  ) as Obj[];
  const grades = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/grades/commands.json"), "utf8"),
  ) as { grade: number; why: string }[];
  assert.ok(scenes.length >= 11);
  assert.equal(grades.length, scenes.length);
  for (const [i, scene] of scenes.entries()) {
    const a = drawn(scene);
    assert.ok(a.width <= 640, `example ${i + 1}: ${a.width} wide`);
    assert.equal(a.svg, drawn(structuredClone(scene)).svg, `example ${i + 1}`);
    const words = commands.describe(scene);
    assert.ok(words.length > 40, `example ${i + 1}`);
    for (const m of a.svg.matchAll(/font-size="([\d.]+)"/g))
      assert.ok(Number(m[1]) >= 14, `example ${i + 1}: text of ${m[1]} px`);
    assert.doesNotMatch(words, /\b(ends|stops|reaches|arrives|lands)\b/, `example ${i + 1}`);
    const g = grades[i]!;
    assert.ok(Number.isInteger(g.grade) && g.grade >= 1 && g.grade <= 6, `example ${i + 1}`);
    assert.ok(g.why.split(" ").length <= 12, `example ${i + 1}: ${g.why}`);
  }
});

test("walls stand on the edges between cells, a path goes round them, and the words name each", () => {
  const scene = {
    kind: "commands",
    walker: "animal.mouse",
    start: { at: [3, 1] },
    board: {
      rows: 3,
      cols: 4,
      target: { at: [1, 4], thing: "food.cheese" },
      walls: [
        [
          [3, 1],
          [3, 2],
        ],
        [
          [2, 3],
          [2, 2],
        ],
        [
          [2, 4],
          [3, 4],
        ],
      ],
      path: [
        [2, 1],
        [2, 2],
        [1, 2],
        [1, 3],
        [1, 4],
      ],
    },
  };
  const { svg } = drawn(scene);
  assert.equal(parts(svg, "wall"), 3);
  // Each wall is the whole edge two cells share: the cells are 56 px, the board's corner at 12.
  const walls = [
    ...svg.matchAll(/<path d="([^"]+)" stroke="#1d2433" stroke-width="7" class="wall"/g),
  ].map((m) => m[1]);
  assert.deepEqual(walls, ["M68 124V180", "M124 68V124", "M180 124H236"]);
  assert.equal(
    commands.describe(scene),
    "A board of 3 rows and 4 columns. The mouse stands at row 3, column 1. The target, a piece of cheese, is at row 1, column 4. Walls stand between row 3, column 1 and row 3, column 2; between row 2, column 3 and row 2, column 2; between row 2, column 4 and row 3, column 4. A red line with an arrow goes from the mouse through row 2, column 1, then row 2, column 2, then row 1, column 2, then row 1, column 3 to row 1, column 4.",
  );
  const board = (walls: unknown, path?: unknown) => ({
    kind: "commands",
    start: { at: [1, 1] },
    board: { rows: 2, cols: 3, walls, ...(path ? { path } : {}) },
  });
  const cases: [Obj, string][] = [
    [
      board([[[1, 1]]]),
      "board.walls[0]: must be two cells beside each other, [[row, column], [row, column]]",
    ],
    [board("wall"), "board.walls: must be a list"],
    [
      board([
        [
          [1, 1],
          [2, 2],
        ],
      ]),
      "board.walls[0]: row 1, column 1 and row 2, column 2 are not beside each other; a wall stands between two cells that share a side",
    ],
    [
      board([
        [
          [1, 1],
          [1, 4],
        ],
      ]),
      "board.walls[0][1][1]: must be from 1 to 3",
    ],
    [
      board([
        [
          [1, 1],
          [1, 2],
        ],
        [
          [1, 2],
          [1, 1],
        ],
      ]),
      "board.walls[1]: another wall stands between row 1, column 2 and row 1, column 1",
    ],
    [
      board(
        [
          [
            [1, 2],
            [1, 3],
          ],
        ],
        [
          [1, 2],
          [1, 3],
        ],
      ),
      "board.path[1]: a wall stands between row 1, column 2 and row 1, column 3; a path goes round walls",
    ],
  ];
  for (const [s, problem] of cases)
    assert.ok(checked(s).includes(problem), `${problem}\n got: ${checked(s).join(" | ")}`);
});

test("a jump's tile shows a hop from a cell over the next, with a bar on it, to the cell after", () => {
  const { svg } = drawn({ kind: "commands", commands: ["jump"] });
  // the floor of three cells, the bar on the middle one, and the hop's arrow landing on the last
  assert.match(svg, /<path d="M15 51H53M27.5 47V51M40.5 47V51"/);
  assert.match(svg, /<rect x="30.5" y="39" width="7" height="12"/);
  assert.match(svg, /C21 17 47 17 47 35/);
});

const boardRu: Obj = {
  kind: "commands",
  walker: "animal.rabbit",
  start: { at: [3, 1], facing: "up" },
  board: {
    rows: 3,
    cols: 4,
    target: { at: [1, 4], thing: "veg.carrot" },
    obstacles: [{ at: [2, 2] }, { at: [2, 3] }, { at: [3, 3], thing: "nature.tree" }],
    things: [{ at: [1, 1], thing: "fruit.apple" }],
    marks: [{ at: [3, 4], label: "A" }],
    walls: [
      [
        [1, 2],
        [1, 3],
      ],
      [
        [3, 1],
        [3, 2],
      ],
    ],
    path: [
      [2, 1],
      [1, 1],
      [1, 2],
    ],
  },
  commands: ["step", "turn-right", { repeat: 3, do: ["step"] }],
};

test("the words of a program in Russian say the board, the walker, each thing and each command", () => {
  assert.deepEqual(checked(boardRu), []);
  assert.equal(
    commands.describe(boardRu, new Tongue("ru")),
    "Клетчатое поле: 3 ряда и 4 столбца. Кролик стоит в ряду 3, столбце 1 и смотрит вверх. Цель — морковка в ряду 1, столбце 4. Препятствия: камни в ряду 2, столбце 2; в ряду 2, столбце 3; дерево в ряду 3, столбце 3. Яблоко в ряду 1, столбце 1. Клетки с буквами: A в ряду 3, столбце 4. Стены стоят между клетками ряд 1, столбец 2 и ряд 1, столбец 3; между клетками ряд 3, столбец 1 и ряд 3, столбец 2. Красная линия со стрелкой идёт из клетки, где стоит кролик, через клетки ряд 2, столбец 1; затем ряд 1, столбец 1 — и кончается в ряду 1, столбце 2. Программа, слева направо: шаг вперёд, поворот направо, повторить 3 раза (шаг вперёд).",
  );
  const one = {
    kind: "commands",
    walker: "animal.ladybug",
    start: { at: [1, 1] },
    board: {
      rows: 2,
      cols: 2,
      walls: [
        [
          [1, 1],
          [1, 2],
        ],
      ],
      path: [[2, 1]],
    },
  };
  assert.deepEqual(checked(one), []);
  assert.equal(
    commands.describe(one, new Tongue("ru")),
    "Клетчатое поле: 2 ряда и 2 столбца. Божья коровка стоит в ряду 1, столбце 1. Стена стоит между клетками ряд 1, столбец 1 и ряд 1, столбец 2. Красная линия со стрелкой идёт из клетки, где стоит божья коровка, и кончается в ряду 2, столбце 1.",
  );
  const blocks = {
    kind: "commands",
    walker: "animal.turtle",
    start: { facing: "right" },
    commands: [
      "jump",
      "turn-left",
      { ask: true },
      { repeat: { ask: true }, do: ["step"] },
      { repeat: 5, do: ["step", "jump"] },
      { if: { ball: "red" }, yes: ["step"], no: ["turn-left"] },
      { if: { ask: true }, yes: ["jump"] },
    ],
  };
  assert.deepEqual(checked(blocks), []);
  assert.equal(
    commands.describe(blocks, new Tongue("ru")),
    "Черепаха смотрит вправо и выполняет программу. Программа, слева направо: прыжок на две клетки вперёд через клетку впереди, поворот налево, знак вопроса, повтор со знаком вопроса вместо числа раз (шаг вперёд), повторить 5 раз (шаг вперёд, прыжок на две клетки вперёд через клетку впереди), проверка, есть ли красный шарик: если да (шаг вперёд), если нет (поворот налево), проверка, есть ли знак вопроса: если да (прыжок на две клетки вперёд через клетку впереди), если нет (ничего).",
  );
  assert.equal(
    commands.describe(
      { kind: "commands", walker: "toy.robot", commands: ["up", "down", "left", "right"] },
      new Tongue("ru"),
    ),
    "Робот выполняет программу. Программа, слева направо: стрелка вверх, стрелка вниз, стрелка влево, стрелка вправо.",
  );
});

test("every example of commands has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("commands").entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
    assert.equal(
      ru.svg.replace(/<title>.*?<\/title>/, ""),
      render(scene, noto).svg.replace(/<title>.*?<\/title>/, ""),
    );
  }
});
