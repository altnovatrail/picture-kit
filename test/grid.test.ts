import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { grid } from "../src/kinds/grid.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { colors } from "../src/style.ts";
import { drawnWords, examples, latin, uses } from "./uses.ts";

function problems(scene: Obj): string[] {
  const out: string[] = [];
  grid.check(scene, out);
  return out;
}

function draw(scene: Obj): string {
  assert.deepEqual(problems(scene), []);
  const pen = new Pen();
  const { width, height } = grid.draw(scene, pen);
  assert.ok(width > 0 && width <= 660 && height > 0, `size ${width} × ${height}`);
  return pen.markup();
}

/** cells counts the cells of the board drawn with a fill. */
function cells(svg: string, fill: string): number {
  return svg
    .split(`class="cell"`)
    .filter((part, i) => i > 0 && part.split("/>")[0]!.includes(`fill="${fill}"`)).length;
}

test("every coloured cell is drawn in its colour, and the words count them", () => {
  const R = { fill: "red" };
  const B = { fill: "blue" };
  const scene = {
    kind: "grid",
    cells: [
      [R, B, R, B, R],
      [B, R, "", R, { ask: true }],
    ],
  };
  const svg = draw(scene);
  assert.equal(cells(svg, colors.red.fill), 5);
  assert.equal(cells(svg, colors.blue.fill), 3);
  assert.equal(cells(svg, "#ffffff"), 2);
  assert.match(grid.describe(scene), /Coloured cells: 5 red, 3 blue; 2 not coloured\./);
});

test("every text, thing and ask stands in its cell, and cells left out are not drawn", () => {
  const scene = {
    kind: "grid",
    cells: [
      [null, "4", null],
      ["3", { ask: true }, { thing: "fruit.pear" }],
      [null, { text: "12", fill: "yellow" }, null],
    ],
  };
  const svg = draw(scene);
  assert.equal(svg.split('class="cell"').length - 1, 5);
  for (const t of ["4", "3", "12", "?"]) assert.ok(svg.includes(`>${t}</text>`), t);
  assert.equal(uses(svg, "1f350"), 1);
  const words = grid.describe(scene);
  assert.match(words, /4 of its places left out/);
  assert.match(words, /Row 2 from the left: "3", \?, pear\./);
  assert.match(words, /"12" on yellow/);
});

test("walls are thick, a door is a gap in one, and the words name both", () => {
  const scene = {
    kind: "grid",
    cells: [
      ["1", "2"],
      ["3", "4"],
    ],
    walls: [
      { cell: [1, 1], side: "right" },
      { cell: [2, 1], side: "top" },
      { cell: [2, 2], side: "bottom" },
    ],
    doors: [{ cell: [2, 2], side: "bottom" }],
  };
  const svg = draw(scene);
  assert.equal(svg.split('stroke-width="7"').length - 1, 4);
  const words = grid.describe(scene);
  assert.match(words, /between row 1, column 1 and row 1, column 2/);
  assert.match(words, /Openings in the walls: along the bottom of row 2, column 2\./);
  const all = draw({ kind: "grid", cells: [["1", "2", "3"]], walls: "all" });
  assert.equal(all.split('stroke-width="7"').length - 1, 10);
});

test("a path of jumps draws one arc, one arrow and one label for each jump", () => {
  const scene = {
    kind: "grid",
    cells: [["0", "1", "2", "3", "4", "5", "6", "7"]],
    path: {
      through: [
        [1, 1],
        [1, 3],
        [1, 5],
        [1, 7],
      ],
      style: "jumps",
      labels: ["+2", "+2", "+2"],
    },
  };
  const svg = draw(scene);
  assert.equal(svg.split(">+2</text>").length - 1, 3);
  assert.equal(svg.split("Q").length - 1, 6);
  assert.match(
    grid.describe(scene),
    /3 red jumps: from row 1, column 1 to row 1, column 3, labelled "\+2"/,
  );
});

test("a jump's label covers no number of the table", () => {
  const scene = {
    kind: "grid",
    cells: Array.from({ length: 4 }, (_, r) =>
      Array.from({ length: 4 }, (_, c) => String(r * 4 + c + 1)),
    ),
    path: {
      through: [
        [1, 1],
        [1, 3],
        [3, 3],
        [3, 1],
      ],
      style: "jumps",
      labels: ["2", "2", "2"],
    },
  };
  const svg = draw(scene);
  const pills = [
    ...svg.matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="25"/g),
  ].map((m) => ({ x: Number(m[1]), y: Number(m[2]), w: Number(m[3]) }));
  assert.equal(pills.length, 3);
  const s = 64;
  for (const p of pills)
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        const cx = (c + 0.5) * s;
        const cy = (r + 0.5) * s;
        const inside = p.x < cx + 12 && cx - 12 < p.x + p.w && p.y < cy + 12 && cy - 12 < p.y + 25;
        assert.ok(!inside, `a label covers row ${r + 1}, column ${c + 1}`);
      }
});

test("each limit refuses with its path", () => {
  const row = (k: number) => Array.from({ length: k }, () => "");
  const cases: [Obj, string][] = [
    [
      { kind: "grid", cells: Array.from({ length: 11 }, () => row(2)) },
      "cells: must hold at most 10",
    ],
    [{ kind: "grid", cells: [row(11)] }, "cells[0]: must hold at most 10"],
    [{ kind: "grid", cells: [row(3), row(2)] }, "cells[1]: must hold 3 cells, as cells[0] does"],
    [{ kind: "grid", cells: [["123456789"]] }, "cells[0][0]: at most 8 characters"],
    [
      { kind: "grid", cells: [["?"]] },
      'cells[0][0]: write {"ask": true} for the place the question asks',
    ],
    [{ kind: "grid", cells: [[{ fill: "teal" }]] }, "cells[0][0].fill: must be a colour"],
    [
      { kind: "grid", cells: [[{ text: "1", ask: true }]] },
      "cells[0][0]: holds one of text, thing and ask, not text and ask",
    ],
    [
      { kind: "grid", cells: [[{ thing: "fruit.durian" }]] },
      'cells[0][0].thing: "fruit.durian" is not an object of the list',
    ],
    [{ kind: "grid", cells: [[null]] }, "cells: at least one cell must be on the board"],
    [
      { kind: "grid", cells: [row(2)], walls: [{ cell: [2, 1], side: "top" }] },
      "walls[0].cell[0]: must be from 1 to 1",
    ],
    [
      { kind: "grid", cells: [["", null]], walls: [{ cell: [1, 2], side: "top" }] },
      "walls[0].cell: row 1, column 2 is left out of the board",
    ],
    [
      { kind: "grid", cells: [row(2)], walls: [{ cell: [1, 1], side: "up" }] },
      "walls[0].side: must be one of top, right, bottom, left",
    ],
    [
      {
        kind: "grid",
        cells: [row(2)],
        walls: [
          { cell: [1, 1], side: "right" },
          { cell: [1, 2], side: "left" },
        ],
      },
      "walls[1]: names the same line as an earlier one",
    ],
    [
      { kind: "grid", cells: [row(2)], doors: [{ cell: [1, 1], side: "right" }] },
      'doors: a door needs walls, a list or "all"',
    ],
    [
      {
        kind: "grid",
        cells: [row(2)],
        walls: [{ cell: [1, 1], side: "top" }],
        doors: [{ cell: [1, 1], side: "right" }],
      },
      "doors[0]: must be on a wall",
    ],
    [
      { kind: "grid", cells: [row(2)], path: { through: [[1, 1]] } },
      "path.through: must hold at least 2",
    ],
    [
      {
        kind: "grid",
        cells: [row(2)],
        path: {
          through: [
            [1, 1],
            [1, 1],
          ],
        },
      },
      "path.through[1]: a step must go to another cell",
    ],
    [
      {
        kind: "grid",
        cells: [row(2)],
        path: {
          through: [
            [1, 1],
            [1, 3],
          ],
        },
      },
      "path.through[1][1]: must be from 1 to 2",
    ],
    [
      {
        kind: "grid",
        cells: [row(2)],
        path: {
          through: [
            [1, 1],
            [1, 2],
          ],
          labels: ["+1"],
        },
      },
      'path.labels: only a path of style "jumps" has labels',
    ],
    [
      {
        kind: "grid",
        cells: [row(3)],
        path: {
          through: [
            [1, 1],
            [1, 2],
            [1, 3],
          ],
          style: "jumps",
          labels: ["+1"],
        },
      },
      "path.labels: must hold one label for each jump, 2",
    ],
    [
      {
        kind: "grid",
        cells: [row(2)],
        path: {
          through: [
            [1, 1],
            [1, 2],
          ],
          style: "jumps",
          labels: ["+100000"],
        },
      },
      "path.labels[0]: at most 6 characters",
    ],
    [
      {
        kind: "grid",
        cells: [row(2)],
        path: {
          through: [
            [1, 1],
            [1, 2],
          ],
          style: "hops",
        },
      },
      "path.style: must be one of line, jumps",
    ],
    [{ kind: "grid", cells: [row(2)], rowLabels: ["A", "B"] }, "rowLabels: must hold at most 1"],
    [
      { kind: "grid", cells: [row(2)], colLabels: ["a", "bbbbbbb"] },
      "colLabels[1]: at most 6 characters",
    ],
    [{ kind: "grid", cells: [row(2)], size: 3 }, "scene.size: not a member of this kind"],
  ];
  for (const [scene, problem] of cases) {
    const found = problems(scene);
    assert.ok(
      found.some((p) => p.startsWith(problem)),
      `${JSON.stringify(scene)}: expected "${problem}", got ${JSON.stringify(found)}`,
    );
  }
});

test("every example passes check, draws, and gives the same bytes twice", () => {
  const scenes = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "../examples/scenes/grid.json"), "utf8"),
  ) as Obj[];
  assert.ok(scenes.length >= 20);
  for (const [i, scene] of scenes.entries()) {
    assert.deepEqual(problems(scene), [], `example ${i + 1}`);
    assert.equal(draw(scene), draw(structuredClone(scene)));
    assert.ok(grid.describe(scene).length > 20);
  }
});

test("labels on the right and below stand outside the board, and the words give them", () => {
  const cells = [
    ["1", "2", "3"],
    ["2", "2", "1"],
    ["4", { ask: true }, "1"],
  ];
  const plain = grid.draw({ kind: "grid", cells }, new Pen());
  const scene = {
    kind: "grid",
    cells,
    rightLabels: ["6", "5", "7"],
    bottomLabels: ["7", "?", "5"],
  };
  const svg = draw(scene);
  const size = grid.draw(scene, new Pen());
  assert.ok(size.width > plain.width && size.height > plain.height);
  const right = [
    ...svg.matchAll(/<text x="([\d.]+)" y="[\d.]+"[^>]*text-anchor="start"[^>]*>(\d)</g),
  ];
  assert.deepEqual(
    right.map((m) => m[2]),
    ["6", "5", "7"],
  );
  // the board is 3 cells of 64 wide, placed at the margin and its wall
  for (const m of right) assert.ok(Number(m[1]) > 12 + 3 * 64, `x ${m[1]}`);
  assert.equal(svg.split(">?</text>").length - 1, 1 + 1);
  assert.match(
    grid.describe(scene),
    /On the right of the rows, from the top: 6, 5, 7\. Below the columns, from the left: 7, \?, 5\. Row 1 from the left/,
  );
  // a path that bows out to the right keeps clear of the labels on the right
  const jumps = {
    kind: "grid",
    cells: [[""], [""], [""]],
    path: {
      through: [
        [1, 1],
        [3, 1],
      ],
      style: "jumps",
    },
    rightLabels: ["a", "b", "c"],
  };
  const svg2 = draw(jumps);
  const arc = /<path d="M([\d.]+) [\d.]+Q([\d.]+) [\d.]+ ([\d.]+) /.exec(svg2)!;
  const apex = 0.25 * Number(arc[1]) + 0.5 * Number(arc[2]) + 0.25 * Number(arc[3]);
  const label = /<text x="([\d.]+)"[^>]*text-anchor="start"/.exec(svg2)!;
  assert.ok(Number(label[1]) > apex + 5, `label at ${label[1]}, the arc out to ${apex}`);
});

test("the labels on the right and below hold one for each row and column", () => {
  const cells = [
    ["", ""],
    ["", ""],
    ["", ""],
  ];
  assert.deepEqual(problems({ kind: "grid", cells, rightLabels: ["1", "2"] }), [
    "rightLabels: must hold at least 3",
  ]);
  assert.deepEqual(problems({ kind: "grid", cells, bottomLabels: ["1", "2", "3"] }), [
    "bottomLabels: must hold at most 2",
  ]);
  assert.deepEqual(problems({ kind: "grid", cells, bottomLabels: ["1000000", 2] }), [
    "bottomLabels[0]: at most 6 characters",
    "bottomLabels[1]: must be a text",
  ]);
  assert.deepEqual(problems({ kind: "grid", cells, sideLabels: ["1"] }), [
    "scene.sideLabels: not a member of this kind",
  ]);
});

const ru = new Tongue("ru");

test("the words of a grid in Russian say its cells row by row, its colours and its walls", () => {
  assert.equal(
    grid.describe(
      {
        kind: "grid",
        cells: [
          [null, { text: "4", fill: "blue" }, { thing: "fruit.pear", fill: "red" }],
          [{ fill: "blue" }, { ask: true }, ""],
        ],
        walls: [
          { cell: [1, 2], side: "bottom" },
          { cell: [2, 1], side: "left" },
        ],
        doors: [{ cell: [1, 2], side: "bottom" }],
        path: {
          through: [
            [2, 1],
            [2, 2],
            [2, 3],
          ],
          color: "green",
        },
      },
      ru,
    ),
    "Сетка: 2 ряда, 3 столбца; 1 место вне поля: (ряд 1, столбец 1). Ряд 1 слева направо: нет клетки, «4» на синем, груша на красном. Ряд 2 слева направо: синяя, ?, пустая. Цвета клеток: 2 синие клетки, 1 красная клетка; ещё 2 клетки без цвета. Толстые стены: между клетками (ряд 1, столбец 2) и (ряд 2, столбец 2); по левой стороне клетки (ряд 2, столбец 1). Проходы в стенах: между клетками (ряд 1, столбец 2) и (ряд 2, столбец 2). Зелёная линия со стрелкой идёт от клетки (ряд 2, столбец 1) через клетку (ряд 2, столбец 2) к клетке (ряд 2, столбец 3).",
  );
});

test("the words of a grid in Russian say its labels, its rooms and its jumps", () => {
  assert.equal(
    grid.describe(
      {
        kind: "grid",
        cells: [
          ["", ""],
          ["", ""],
        ],
        walls: "all",
        rowLabels: ["Bo", "B"],
        colLabels: ["1", "2"],
        rightLabels: ["5", "6"],
        bottomLabels: ["7", "8"],
        path: {
          through: [
            [1, 1],
            [1, 2],
            [2, 2],
          ],
          style: "jumps",
          labels: ["+1", "+2"],
        },
      },
      ru,
    ),
    "Сетка: 2 ряда, 2 столбца. Ряды подписаны сверху вниз: Бо, B. Столбцы подписаны слева направо: 1, 2. Справа от рядов, сверху вниз: 5, 6. Под столбцами, слева направо: 7, 8. Все клетки пустые. Каждая клетка — комната со стенами со всех сторон. 2 красных прыжка: из клетки (ряд Бо, столбец 1) в клетку (ряд Бо, столбец 2), с подписью «+1»; из клетки (ряд Бо, столбец 2) в клетку (ряд B, столбец 2), с подписью «+2».",
  );
  assert.match(
    grid.describe(
      {
        kind: "grid",
        cells: [["", ""]],
        path: {
          through: [
            [1, 1],
            [1, 2],
          ],
        },
      },
      ru,
    ),
    /Красная линия со стрелкой идёт от клетки \(ряд 1, столбец 1\) к клетке \(ряд 1, столбец 2\)\.$/,
  );
  assert.match(
    grid.describe(
      {
        kind: "grid",
        cells: [["", "Bo"]],
        path: {
          through: [
            [1, 1],
            [1, 2],
          ],
        },
      },
      ru,
    ),
    /Ряд 1 слева направо: пустая, «Бо»\./,
  );
});

test("a grid draws a name of its labels and cells in Russian, and measures it", () => {
  const scene = {
    kind: "grid",
    cells: [[{ text: "Eli" }, ""]],
    rowLabels: ["Bo"],
    rightLabels: ["Gus"],
    path: {
      through: [
        [1, 1],
        [1, 2],
      ],
      style: "jumps",
      labels: ["Ann"],
    },
  };
  const said = render(scene, noto, { lang: "ru" });
  for (const word of ["Эли", "Бо", "Гас", "Энн"])
    assert.ok(drawnWords(said.svg).includes(word), word);
  assert.deepEqual(latin(drawnWords(said.svg).join(" ")), []);
  const week = render(examples("grid")[16], noto, { lang: "ru" });
  assert.deepEqual(drawnWords(week.svg).slice(-7), ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]);
  assert.throws(
    () => render({ kind: "grid", cells: [["ab"]] }, noto, { lang: "ru" }),
    /"ab": no words in ru/,
  );
  assert.equal(
    render({ kind: "grid", cells: [["ab"]] }, noto, {
      lang: "ru",
      texts: { ab: "аб" },
    }).alt.includes("«аб»"),
    true,
  );
});

test("every example of grids has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("grid").entries()) {
    const said = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(said.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(said.svg).join(" ")), [], `example ${i + 1}`);
  }
});
