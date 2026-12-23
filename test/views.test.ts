import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import { cubesOf, pictureOf } from "../src/kinds/cubes.ts";
import { views } from "../src/kinds/views.ts";
import {
  bounded,
  completions,
  fewest,
  fits,
  hidden,
  highest,
  lakesOf,
  readViews,
  sameView,
  sum,
  viewOf,
  waterOf,
} from "../src/kinds/views-parts.ts";
import { Tongue } from "../src/lang.ts";
import { Pen } from "../src/pen.ts";
import type { Obj } from "../src/read.ts";
import { render } from "../src/render.ts";
import { drawnWords, examples, latin } from "./uses.ts";

function refuse(scene: Obj): string[] {
  const problems: string[] = [];
  views.check(scene, problems);
  return problems;
}

function paint(scene: Obj): { svg: string; width: number; height: number } {
  assert.deepEqual(refuse(scene), []);
  const pen = new Pen();
  const size = views.draw(scene, pen);
  return { svg: pen.markup(), ...size };
}

/** drawn counts the elements of a class: squares of views, stacks of a plan, asked views. */
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;

/** every lists each building of a grid of rows by places, each stack from 0 to most cubes. */
function every(rows: number, places: number, most: number): number[][][] {
  const out: number[][][] = [];
  const now = Array.from({ length: rows * places }, () => 0);
  for (;;) {
    out.push(Array.from({ length: rows }, (_, y) => now.slice(y * places, (y + 1) * places)));
    let i = 0;
    while (i < now.length && now[i] === most) now[i++] = 0;
    if (i === now.length) return out;
    now[i]! += 1;
  }
}

test("every example scene passes the check, keeps its width and draws the same bytes twice", () => {
  const scenes = examples("views") as Obj[];
  assert.ok(scenes.length >= 9);
  for (const [i, scene] of scenes.entries()) {
    const a = paint(scene);
    assert.ok(a.width <= 640, `example ${i}: ${a.width} wide`);
    assert.equal(a.svg, paint(structuredClone(scene)).svg, `example ${i}`);
  }
});

test("each square of a view, each stack of a plan and the asked view is drawn once", () => {
  const building = paint({
    kind: "views",
    heights: [
      [2, 1],
      [1, 0],
    ],
    views: [{ from: "front" }, { from: "top" }, { from: "right", ask: true }],
  }).svg;
  // From the front, columns 2 and 1; from above, three squares of four.
  assert.equal(drawn(building, "square"), 3 + 3);
  assert.equal(drawn(building, "ask"), 1);
  assert.equal(drawn(building, "floor"), 1);
  assert.equal(drawn(building, "arrow"), 1);
  const plan = paint({
    kind: "views",
    heights: [
      [2, 0, "?"],
      [1, 3, 0],
    ],
    plan: true,
    views: [{ from: "front", shows: [2, 3, 2] }],
  }).svg;
  assert.equal(drawn(plan, "stack"), 4);
  assert.equal(drawn(plan, "square"), 7);
  assert.equal(drawn(plan, "floor"), 0);
  assert.ok(plan.includes(">?</text>"));
  // A picture option is one view, alone.
  const option = paint({ kind: "views", views: [{ shows: [1, 3, 2] }] });
  assert.equal(drawn(option.svg, "square"), 6);
  assert.ok(option.width < 120);
});

test("the edge of a filled square is drawn over the empty square beside it", () => {
  const views = [
    { from: "front", shows: [1, 3, 2] },
    { from: "right", shows: [3, 1] },
  ];
  const { svg } = paint({ kind: "views", views });
  const order = [...svg.matchAll(/<rect [^>]*>/g)]
    .map((m) => (m[0].includes('class="square"') ? "filled " : "empty "))
    .join("");
  // In each of the two views, every empty square stands before the first filled one.
  assert.match(order, /^(empty ){3}(filled ){6}(empty ){2}(filled ){4}$/);
});

test("a building shows each side as one standing there sees it", () => {
  const h = [
    [1, 3, 0],
    [2, 0, 1],
  ];
  assert.deepEqual(viewOf(h, "front"), [2, 3, 1]);
  assert.deepEqual(viewOf(h, "back"), [1, 3, 2]);
  assert.deepEqual(viewOf(h, "left"), [3, 2]);
  assert.deepEqual(viewOf(h, "right"), [2, 3]);
  assert.deepEqual(viewOf(h, "top"), [
    [1, 1, 0],
    [1, 0, 1],
  ]);
  assert.ok(sameView([1, 2], [1, 2]));
  assert.ok(!sameView([1, 2], [2, 1]));
});

test("views read as bounds; opposite views must be mirror images, and sizes agree", () => {
  assert.deepEqual(
    readViews([
      { side: "back", view: [1, 3, 2] },
      { side: "right", view: [2, 3] },
    ]),
    { rows: 2, places: 3, front: [2, 3, 1], side: [3, 2] },
  );
  assert.equal(
    readViews([
      { side: "front", view: [2, 3, 1] },
      { side: "back", view: [2, 3, 1] },
      { side: "left", view: [1, 1] },
    ]),
    "the views from the front and the back must be mirror images",
  );
  assert.equal(
    readViews([
      { side: "left", view: [3, 1] },
      { side: "right", view: [3, 1] },
      { side: "front", view: [1, 1] },
    ]),
    "the views from the left and the right must be mirror images",
  );
  assert.match(readViews([{ side: "front", view: [2, 3, 1] }]) as string, /size .* unknown/);
  assert.equal(
    readViews([
      { side: "front", view: [2, 3, 1] },
      { side: "top", view: [[1, 1]] },
    ]),
    "the views disagree on how many places wide the building is",
  );
  assert.equal(
    readViews([
      { side: "left", view: [2, 3, 1] },
      { side: "top", view: [[1, 1]] },
    ]),
    "the views disagree on how many rows deep the building is",
  );
  const b = readViews([{ side: "top", view: [[1, 0]] }]);
  assert.ok(typeof b !== "string" && !bounded(b));
});

test("the most and the fewest cubes are those of every building tried that shows the views", () => {
  const sets = [
    ["front", "left"],
    ["back", "right", "top"],
    ["front", "top"],
    ["right", "top"],
  ] as const;
  for (const sides of sets) {
    const groups = new Map<string, number[]>();
    for (const h of every(2, 3, 3)) {
      if (sum(h) === 0) continue;
      const key = JSON.stringify(sides.map((side) => viewOf(h, side)));
      groups.set(key, [...(groups.get(key) ?? []), sum(h)]);
    }
    for (const [key, counts] of groups) {
      const shown = JSON.parse(key) as number[][];
      const b = readViews(sides.map((side, i) => ({ side, view: shown[i]! })));
      assert.ok(typeof b !== "string" && bounded(b), key);
      const most = highest(b);
      assert.ok(fits(most, b), key);
      assert.equal(sum(most), Math.max(...counts), `${sides} ${key}`);
      assert.equal(fewest(b), Math.min(...counts), `${sides} ${key}`);
    }
  }
});

test("the fewest under a building are those of every building got by taking cubes off it", () => {
  const sides = ["front", "left", "top"] as const;
  for (const h of every(2, 3, 2).filter((_, i) => i % 5 === 0)) {
    if (sum(h) === 0) continue;
    for (const k of [1, 2, 3]) {
      const b = readViews(sides.slice(0, k).map((side) => ({ side, view: viewOf(h, side) })));
      if (typeof b === "string") continue;
      const under = every(2, 3, 2).filter(
        (g) => g.every((row, y) => row.every((v, x) => v <= h[y]![x]!)) && fits(g, b),
      );
      assert.equal(fewest(b, h), Math.min(...under.map((h) => sum(h))), JSON.stringify([h, k]));
    }
  }
  // A view that no stack can give has no fewest.
  const b = { rows: 1, places: 2, front: [2, 1], side: [1] };
  assert.equal(fewest(b), undefined);
  assert.equal(fewest({ rows: 2, places: 1, front: [1], side: [1, 2] }), undefined);
  assert.equal(fewest({ rows: 1, places: 1, side: [2], top: [[0]] }), undefined);
});

test("completions fill the stacks marked ? and keep those that pass", () => {
  assert.equal(completions([["?", "?"]], () => true).length, 49);
  const b = readViews([
    { side: "front", view: [2, 3] },
    { side: "left", view: [3] },
  ]) as Exclude<ReturnType<typeof readViews>, string>;
  assert.deepEqual(
    completions([["?", 3]], (h) => fits(h, b)),
    [[[2, 3]]],
  );
});

test("hidden finds a stack the picture does not show, and every two buildings drawn alike", () => {
  assert.deepEqual(
    hidden([
      [0, 2],
      [2, 0],
    ]),
    { y: 0, x: 0, h: 1 },
  );
  assert.equal(
    hidden([
      [3, 2],
      [2, 1],
    ]),
    undefined,
  );
  const key = (h: number[][]) =>
    JSON.stringify([...pictureOf(cubesOf({ heights: h }))].sort(([a], [b]) => a.localeCompare(b)));
  const groups = new Map<string, number>();
  const all = every(2, 3, 2);
  for (const h of all) groups.set(key(h), (groups.get(key(h)) ?? 0) + 1);
  for (const h of all)
    if (groups.get(key(h))! > 1) assert.notEqual(hidden(h), undefined, JSON.stringify(h));
});

test("water stands up to the lowest way out, and pools apart are lakes", () => {
  const h = [
    [3, 3, 3, 3],
    [3, 0, 1, 3],
    [3, 3, 3, 2],
  ];
  assert.deepEqual(waterOf(h), [
    [0, 0, 0, 0],
    [0, 3, 2, 0],
    [0, 0, 0, 0],
  ]);
  assert.equal(lakesOf(waterOf(h)), 1);
  const leak = [
    [2, 2, 2],
    [2, 0, 2],
    [2, 1, 2],
    [2, 2, 2],
  ];
  assert.deepEqual(sum(waterOf(leak)), 2 + 1);
  const two = [
    [2, 2, 2, 2, 2],
    [2, 0, 3, 1, 2],
    [2, 2, 2, 2, 2],
  ];
  assert.equal(lakesOf(waterOf(two)), 2);
  assert.equal(sum(waterOf([[1, 0, 1]])), 0);
});

test("the check refuses each limit with its path", () => {
  const cases: [Obj, string[]][] = [
    [{ kind: "views" }, ["scene: give the building's heights, its views, or both"]],
    [
      { kind: "views", heights: [], size: 1 },
      ["scene.size: not a member of this kind", "heights: must hold at least 1"],
    ],
    [
      { kind: "views", heights: [[1, 2], [1]] },
      ["heights[1]: must hold 2 places, as heights[0] does"],
    ],
    [{ kind: "views", heights: [[1, 7]] }, ["heights[0][1]: must be from 0 to 6"]],
    [{ kind: "views", heights: [[0, 0]] }, ["heights: must hold at least 1 cube"]],
    [
      { kind: "views", heights: [["?", "?", "?", "?", "?"]], plan: true },
      ['heights: at most 4 stacks marked "?"'],
    ],
    [{ kind: "views", heights: [[1]], plan: false }, ["plan: must be true, or left out"]],
    [
      { kind: "views", views: [{ from: "front", shows: [1] }], plan: true },
      ["plan: there are no heights to draw"],
    ],
    [
      { kind: "views", heights: [[1]], color: "teal" },
      [
        `color: must be a colour: red, orange, yellow, green, blue, purple, pink, brown, gray, white, black`,
      ],
    ],
    [{ kind: "views", views: [] }, ["views: must hold at least 1"]],
    [
      { kind: "views", heights: [[1]], views: [1] },
      ['views[0]: must be a view, as {"from": "front"}'],
    ],
    [
      { kind: "views", heights: [[1]], views: [{ from: "under", ask: 1, label: "AB3" }] },
      [
        "views[0].from: must be one of front, back, left, right, top",
        "views[0].ask: must be true, or left out",
        "views[0].label: at most 2 characters",
        "views[0].label: a view from a named side is captioned by its side",
      ],
    ],
    [
      { kind: "views", views: [{ from: "top", shows: [1, 1] }] },
      ["views[0].shows: a view from above is rows of 1 and 0, as [[1, 1], [1, 0]]"],
    ],
    [
      { kind: "views", views: [{ from: "left", shows: [[1]] }] },
      ["views[0].shows: a view from a side is a list of column heights, as [2, 3, 1]"],
    ],
    [
      { kind: "views", views: [{ shows: "tall" }] },
      [
        "views[0].shows: must be a list of column heights, or, from above, rows of 1 and 0 for each place",
      ],
    ],
    [
      { kind: "views", views: [{ shows: [[1, 2], [1]] }] },
      [
        "views[0].shows[0][1]: must be 1 or 0",
        "views[0].shows[1]: must hold as many places as views[0].shows[0]",
      ],
    ],
    [
      { kind: "views", views: [{ shows: [0, 0] }] },
      ["views[0].shows: an empty view; a building shows at least one square"],
    ],
    [{ kind: "views", views: [{ shows: [1, 9] }] }, ["views[0].shows[1]: must be from 0 to 6"]],
  ];
  for (const [scene, problems] of cases)
    assert.deepEqual(refuse(scene), problems, JSON.stringify(scene));
});

test("the check holds the views to the building", () => {
  const h = [
    [2, 1],
    [1, 1],
  ];
  const cases: [Obj, string[]][] = [
    [
      { kind: "views", heights: [[1, "?"]] },
      ['heights[0][1]: a stack marked "?" is drawn on a plan; set plan: true'],
    ],
    [
      {
        kind: "views",
        heights: h,
        views: [
          { from: "front", ask: true },
          { from: "top", ask: true },
        ],
      },
      ["views[1].ask: one view at most is asked"],
    ],
    [
      { kind: "views", heights: h, views: [{ from: "front" }, { from: "front" }] },
      ["views[1].from: views[0] is from there already"],
    ],
    [
      { kind: "views", heights: h, views: [{ ask: true, shows: [2, 1] }] },
      ["views[0].from: name the side asked", "views[0].shows: an asked view shows a question mark"],
    ],
    [
      { kind: "views", heights: h, views: [{ from: "front", shows: [2, 1] }] },
      ["views[0].shows: the building shows this view already; leave shows out"],
    ],
    [
      { kind: "views", heights: h, views: [{}] },
      ["views[0].shows: a view with no side named shows its squares"],
    ],
    [
      { kind: "views", heights: h, views: [{ shows: [3, 1] }] },
      ["views[0].shows: the building shows this from no side"],
    ],
    [
      { kind: "views", heights: h, views: [{ shows: [2, 1] }, { shows: [1, 2], label: "B" }] },
      ["views[0].label: label each view whose side is for the reader to find"],
    ],
    [
      { kind: "views", heights: [[1, "?"]], plan: true, views: [{ ask: true }, { from: "top" }] },
      [
        "views[0].ask: only a view of a building told whole can be asked",
        "views[0].from: name the side of each view of a building not told whole",
        "views[1].shows: a building not told whole shows its views",
      ],
    ],
    [
      { kind: "views", views: [{ from: "front", shows: [1] }, { shows: [1] }] },
      ["views[1].from: name the side of each view of a building not told whole"],
    ],
    [
      { kind: "views", views: [{ from: "front", shows: [2, 1] }] },
      [
        "views: the views leave the size of the building unknown: give the view from above, or a view from the front or the back and one from a side",
      ],
    ],
    [
      {
        kind: "views",
        views: [
          { from: "front", shows: [2, 1] },
          { from: "left", shows: [1, 1] },
        ],
      },
      ["views: no building of cubes shows all of them"],
    ],
    [
      {
        kind: "views",
        heights: [[1, "?"]],
        plan: true,
        views: [
          { from: "front", shows: [1, 2, 1] },
          { from: "left", shows: [2] },
        ],
      },
      ["views: they show a building of 1 row of 3 places, and the plan has 1 row of 2 places"],
    ],
    [
      {
        kind: "views",
        heights: [[3, "?"]],
        plan: true,
        views: [
          { from: "front", shows: [2, 2] },
          { from: "left", shows: [2] },
        ],
      },
      ["heights: no stacks in place of the question marks give these views"],
    ],
  ];
  for (const [scene, problems] of cases)
    assert.deepEqual(refuse(scene), problems, JSON.stringify(scene));
});

test("the check refuses a building it could not draw so that each stack shows", () => {
  assert.deepEqual(
    refuse({
      kind: "views",
      heights: [
        [0, 2],
        [2, 0],
      ],
    }),
    [
      "heights[0][0]: the picture would look the same with 1 cube here; lower the stacks in front of it, or draw the plan, with plan: true",
    ],
  );
  assert.deepEqual(
    refuse({
      kind: "views",
      heights: [
        [0, 2],
        [2, 0],
      ],
      plan: true,
    }),
    [],
  );
  const tall = Array.from({ length: 5 }, () => [6, 6, 6, 6, 6]);
  assert.deepEqual(refuse({ kind: "views", heights: tall }), [
    "heights: at most 40 cubes are drawn; draw the plan, with plan: true",
  ]);
  // Views too wide to stand beside the building stand under it.
  const under = paint({
    kind: "views",
    heights: [
      [6, 5, 4, 3, 2],
      [1, 1, 1, 1, 1],
    ],
    views: [{ from: "front" }, { from: "back" }, { from: "left" }, { from: "top" }],
  });
  assert.ok(under.width <= 640 && under.height > 400, `${under.width} by ${under.height}`);
  // The most views of the most squares fit side by side.
  assert.deepEqual(
    refuse({
      kind: "views",
      views: [
        { from: "front", shows: [6, 6, 6, 6, 6] },
        { from: "back", shows: [6, 6, 6, 6, 6] },
        { from: "left", shows: [6, 6, 6, 6, 6] },
        { from: "right", shows: [6, 6, 6, 6, 6] },
      ],
    }),
    [],
  );
});

test("the words say the building, its plan and each view, and never an asked view", () => {
  assert.equal(
    views.describe({
      kind: "views",
      heights: [
        [2, 1],
        [1, 0],
      ],
      views: [{ from: "front" }, { from: "top" }, { from: "right", ask: true }],
      color: "red",
    }),
    "A building of red cubes on a floor of 2 rows of 2 squares, seen from the front, the right and above, an arrow marking the front; how many cubes are stacked on each square, from the back row to the front row and from left to right: 2, 1; 1, 0. Beside it, views of it: from the front, columns 2 and 1 squares high, from left to right; from above, 2 rows of squares from the back to the front, from left to right, 1 for a filled square and 0 for an empty one: 1, 1; 1, 0; from the right, a box with a question mark.",
  );
  assert.equal(
    views.describe({
      kind: "views",
      heights: [[3, "?"]],
      plan: true,
      views: [{ from: "left", shows: [3] }],
    }),
    "The plan of a building of white cubes, the front at the bottom: a grid of 1 row of 2 squares, each with the number of cubes stacked on it, an empty square for none; from the back row to the front row and from left to right: 3, a question mark. Beside it, a view of it: from the left, one column 3 squares high.",
  );
  assert.equal(
    views.describe({ kind: "views", heights: [[1, 2]], views: [{ shows: [2, 1], label: "A" }] }),
    "A building of white cubes on a floor of 1 row of 2 squares, seen from the front, the right and above, an arrow marking the front; how many cubes are stacked on each square, from the back row to the front row and from left to right: 1, 2. Beside it, a view of it: a view marked A, columns 2 and 1 squares high, from left to right.",
  );
  assert.equal(
    views.describe({ kind: "views", heights: [[1, 2]], plan: true }),
    "The plan of a building of white cubes, the front at the bottom: a grid of 1 row of 2 squares, each with the number of cubes stacked on it, an empty square for none; from the back row to the front row and from left to right: 1, 2.",
  );
  assert.equal(
    views.describe({ kind: "views", views: [{ shows: [[1, 0]] }] }),
    "A view of a building of cubes: 1 row of squares from the back to the front, from left to right, 1 for a filled square and 0 for an empty one: 1, 0.",
  );
  assert.equal(
    views.describe({
      kind: "views",
      views: [
        { from: "back", shows: [1, 2] },
        { from: "right", shows: [2] },
      ],
    }),
    "Views of a building of cubes: from the back, columns 1 and 2 squares high, from left to right; from the right, one column 2 squares high.",
  );
  assert.equal(
    views
      .describe({ kind: "views", heights: [[1]], views: [{ shows: [1] }] })
      .includes("a view, one column 1 square high"),
    true,
  );
});

test("the words of views in Russian say the building, the plan and each view", () => {
  const ru = new Tongue("ru");
  assert.equal(
    views.describe(
      { kind: "views", heights: [[1, 2, 1]], color: "red", views: [{ from: "top", ask: true }] },
      ru,
    ),
    "Постройка из красных кубиков на полу из 1 ряда по 3 клетки, видна спереди, справа и сверху, стрелка показывает переднюю сторону; сколько кубиков стоит на каждой клетке, от заднего ряда к переднему и слева направо: 1, 2, 1. Рядом её вид: вид сверху, рамка со знаком вопроса.",
  );
  assert.equal(
    views.describe({ kind: "views", heights: [[1]] }, ru),
    "Постройка из белых кубиков на полу из 1 ряда по 1 клетке, видна спереди, справа и сверху, стрелка показывает переднюю сторону; сколько кубиков стоит на каждой клетке, от заднего ряда к переднему и слева направо: 1.",
  );
  assert.equal(
    views.describe(
      {
        kind: "views",
        heights: [
          [1, "?"],
          [3, 0],
        ],
        plan: true,
        views: [
          { from: "front", shows: [3, 2] },
          { from: "left", shows: [2, 3] },
        ],
      },
      ru,
    ),
    "План постройки из белых кубиков, передняя сторона внизу: сетка из 2 рядов по 2 клетки, в каждой клетке число кубиков на ней, пустая клетка — ни одного; от заднего ряда к переднему и слева направо: 1, знак вопроса; 3, 0. Рядом её виды: вид спереди, высота столбцов в клетках слева направо: 3 и 2; вид слева, высота столбцов в клетках слева направо: 2 и 3.",
  );
  assert.equal(
    views.describe(
      { kind: "views", heights: [[1, 2]], views: [{ shows: [2, 1], label: "A" }] },
      ru,
    ),
    "Постройка из белых кубиков на полу из 1 ряда по 2 клетки, видна спереди, справа и сверху, стрелка показывает переднюю сторону; сколько кубиков стоит на каждой клетке, от заднего ряда к переднему и слева направо: 1, 2. Рядом её вид: вид A, высота столбцов в клетках слева направо: 2 и 1.",
  );
  assert.equal(
    views.describe({ kind: "views", views: [{ shows: [[1, 0]] }] }, ru),
    "Вид постройки из кубиков: 1 ряд клеток, от заднего к переднему, слева направо, 1 — закрашенная клетка, 0 — пустая: 1, 0.",
  );
  assert.equal(
    views.describe(
      {
        kind: "views",
        views: [
          { from: "back", shows: [1, 2] },
          { from: "right", shows: [5] },
        ],
      },
      ru,
    ),
    "Виды постройки из кубиков: вид сзади, высота столбцов в клетках слева направо: 1 и 2; вид справа, один столбец высотой 5 клеток.",
  );
  assert.ok(
    views
      .describe({ kind: "views", heights: [[1]], views: [{ shows: [1] }] }, ru)
      .endsWith("Рядом её вид: вид, один столбец высотой 1 клетка."),
  );
});

test("every example of views has its words in Russian, in the picture and in its text", () => {
  for (const [i, scene] of examples("views").entries()) {
    const ru = render(scene, noto, { lang: "ru" });
    assert.deepEqual(latin(ru.alt), [], `example ${i + 1}`);
    assert.deepEqual(latin(drawnWords(ru.svg).join(" ")), [], `example ${i + 1}`);
    assert.ok(Number(/viewBox="0 0 ([\d.]+)/.exec(ru.svg)![1]) <= 640, `example ${i + 1}`);
  }
  const drawn = drawnWords(render(examples("views")[0], noto, { lang: "ru" }).svg);
  assert.deepEqual(
    drawn.filter((w) => w.length > 1),
    ["спереди", "вид спереди", "вид справа", "вид сверху"],
  );
  assert.ok(drawnWords(render(examples("views")[1], noto, { lang: "ru" }).svg).includes("спереди"));
});
