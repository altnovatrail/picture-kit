import assert from "node:assert/strict";
import { test } from "node:test";
import { noto } from "../src/emoji.ts";
import type { AnglesScene, At } from "../src/kinds/angles.ts";
import { turnOf } from "../src/kinds/angles-grid.ts";
import { figureOf } from "../src/kinds/angles-parts.ts";
import type { Obj } from "../src/read.ts";
import { check, describe, render, SceneError } from "../src/render.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { examples } from "./uses.ts";

const gallery = examples("angles") as AnglesScene[];
const four = gallery[19]!;
const sheet = (points: object, more: object = {}): Obj => ({
  kind: "angles",
  grid: true,
  points,
  ...more,
});
/** A corner O at the middle of the left edge of a sheet, its two rays and a mark between them. */
const corner = (a: number[], b: number[], mark: object = { label: "?" }): Obj =>
  sheet(
    { O: [0, 6], A: a, B: b },
    {
      lines: [
        ["O", "A"],
        ["O", "B"],
      ],
      angles: [{ at: ["A", "O", "B"], ...mark }],
    },
  );
const drawn = (svg: string, what: string) => svg.split(`class="${what}"`).length - 1;
const refused = (scene: unknown, question: unknown): string[] => {
  try {
    prove("angles", scene, question);
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};

test("squared paper lies behind the figure, a square a unit, and every letter reads on a phone", () => {
  const { svg, width } = render(four, noto);
  assert.equal(drawn(svg, "paper"), 1);
  // 14 lines down and 9 across: the paper ends a square past the farthest points.
  const lines = /class="paper" d="([^"]+)"/.exec(svg)![1]!;
  assert.equal(lines.split("M").length - 1, 14 + 9);
  assert.equal(drawn(svg, "arc"), 4);
  assert.ok((16 * 390) / width >= 9);
  // The widest and highest sheet, its letters too.
  const wide = render(sheet({ A: [0, 0], B: [16, 12] }), noto, { sheet: "narrow" });
  assert.ok((18 * 390) / wide.width >= 9);
  // A fill lies under the lines of the paper, and a letter on it gets no white ground.
  const table = gallery.at(-1)!;
  const filled = render(table, noto).svg;
  assert.ok(filled.indexOf('class="shape"') < filled.indexOf('class="paper"'));
  const bare = { ...table, shapes: [{ corners: ["A", "B", "C", "D"] }] };
  assert.equal(drawn(render(bare, noto).svg, "shape"), 0);
  // A figure that stands on the edge fills the paper to its last point.
  assert.match(
    describe(sheet({ A: [0, 3], B: [5, 0] })),
    /^Squared paper, 5 squares across and 3 down/,
  );
  assert.match(
    describe(sheet({ A: [0, 3], B: [0, 5] })),
    /^Squared paper, 1 square across and 6 down/,
  );
});

test("the words tell the ends of a marked angle from its corner, and every other point from the edges", () => {
  const gate = sheet(
    { H: [1, 6], A: [4, 6], B: [1, 3], T: [6, 0], e: [0, 1] },
    {
      lines: [
        ["H", "A"],
        ["H", "B"],
        ["T", "e"],
      ],
      angles: [{ at: ["A", "H", "B"], right: true }],
    },
  );
  assert.deepEqual(check(gate), []);
  assert.equal(
    describe(gate),
    "Squared paper, 6 squares across and 6 down, with the lettered points A, B, H and T, and a figure of straight lines; every point stands where two lines of the paper cross. Segments HA and HB are drawn. Angle AHB is a right angle, with its square mark. H stands 1 square from the left edge of the paper and 6 squares from the top edge; from H, A is 3 squares to the right and B is 3 squares up. T stands 6 squares from the left edge of the paper and on the top edge. A line runs from T to a point with no letter, on the left edge of the paper and 1 square from the top edge.",
  );
  assert.equal(
    describe(gate, { lang: "ru" }),
    "Клетчатая бумага, 6 клеток в ширину и 6 в высоту, на ней точки с буквами A, B, H и T и фигура из прямых линий; каждая точка стоит на пересечении линий бумаги. Проведены отрезки от H до A и от H до B. Угол с вершиной H между лучами к A и к B — прямой, отмечен квадратиком. Точка H — в 1 клетке от левого края бумаги и в 6 клетках от верхнего края; от неё до A — 3 клетки вправо, до B — 3 клетки вверх. Точка T — в 6 клетках от левого края бумаги и на верхнем краю. Линия идёт от T до точки без буквы на левом краю бумаги и в 1 клетке от верхнего края.",
  );
  const alone = sheet({ A: [2, 3], b: [4, 4] });
  assert.equal(
    describe(alone),
    "Squared paper, 5 squares across and 5 down, with the lettered point A; every point stands where two lines of the paper cross. A stands 2 squares from the left edge of the paper and 3 squares from the top edge.",
  );
  assert.match(describe(alone, { lang: "ru" }), /на ней точка с буквой A;/);
  const loose = sheet({ a: [2, 3], b: [4, 4] }, { lines: [["a", "b"]] });
  assert.match(
    describe(loose),
    /with a figure of straight lines; .* A line runs from a point with no letter, 2 squares .* from the top edge, to a point with no letter, 4 squares/,
  );
  assert.match(describe(loose, { lang: "ru" }), /на ней фигура из прямых линий;/);
});

test("the sum of angles on squared paper is exact: a multiple of 45° where it is one, and only there", () => {
  const fig = (points: object) => figureOf(sheet(points), [])!;
  let whole = 0;
  for (let ax = 1; ax <= 8; ax++)
    for (let ay = 0; ay <= 6; ay++)
      for (let bx = 1; bx <= 8; bx++)
        for (let by = 7; by <= 12; by++) {
          const at: At = ["A", "O", "B"];
          const turn = turnOf(fig({ O: [0, 6], A: [ax, ay], B: [bx, by] }), [at]);
          const size = ((Math.atan2(by - 6, bx) - Math.atan2(ay - 6, ax)) * 180) / Math.PI;
          const nearest = Math.round(size / 45) * 45;
          assert.equal(turn.eighths, Math.abs(size - nearest) < 1e-9, `${[ax, ay, bx, by]}`);
          assert.ok(Math.abs(turn.degrees - size) < 1e-9);
          if (turn.eighths) whole++;
        }
  assert.ok(whole > 50);
  const answer = (scene: unknown, question: object) => {
    const proof = prove("angles", scene, question);
    return proof.proved && proof.answer;
  };
  assert.deepEqual(answer(four, { ask: "sum" }), { number: 90 });
  // 1 right and 2 up, 1 right and 3 up: together 135.
  const steep = sheet(
    { O: [1, 4], A: [2, 4], B: [2, 2], P: [4, 4], Q: [5, 4], R: [5, 1] },
    {
      lines: [
        ["O", "A"],
        ["O", "B"],
        ["P", "Q"],
        ["P", "R"],
      ],
      angles: [{ at: ["A", "O", "B"] }, { at: ["Q", "P", "R"], arcs: 1 }],
    },
  );
  assert.deepEqual(answer(steep, { ask: "sum" }), { number: 135 });
  assert.deepEqual(answer(corner([2, 5], [3, 7]), { ask: "angle" }), { number: 45 });
  assert.deepEqual(answer(gallery[20], { ask: "angle", at: ["A", "O", "B"] }), { number: 45 });
  assert.deepEqual(refused(corner([2, 5], [4, 7]), { ask: "angle" }), [
    "question.ask: on squared paper the answer must be a whole multiple of 45°, and it is about 40.6°",
  ]);
  const odd = structuredClone(steep) as { points: Record<string, number[]> };
  odd.points.R = [5, 2];
  assert.match(
    refused(odd, { ask: "sum" })[0]!,
    /^question\.ask: on squared paper .* about 126\.87°$/,
  );
  assert.match(refused(steep, { ask: "length", of: ["O", "B"] })[0]!, /^scene\.grid: length reads/);
});

test("a point on no line is a fact no question of angles reads", () => {
  const key = { solver: "angles", question: { ask: "sum" }, key: 0 };
  const options = [90, 45, 75, 80, 135].map((number) => ({ number }));
  assert.deepEqual(checkTask({ ...key, scene: four, options }), []);
  const more = { ...four, points: { ...four.points, T: [11, 1] } };
  assert.deepEqual(checkTask({ ...key, scene: more, options }), [
    "scene: points.T is a fact the solver did not read; the task does not need it",
  ]);
});

test("an angle from 7° up takes its arc, farther out the narrower it is", () => {
  const radius = (scene: Obj) =>
    Number(/class="arc" d="M\S+ [^A]+A([\d.]+)/.exec(render(scene, noto).svg)![1]);
  const narrow = radius(corner([7, 6], [7, 5], {}));
  const wider = radius(corner([7, 6], [7, 4], {}));
  assert.ok(narrow > wider && wider > radius(corner([7, 6], [7, 0], {})));
  assert.deepEqual(check(corner([8, 6], [8, 5], {})), []);
  assert.deepEqual(check(corner([9, 6], [9, 5], {})), [
    "angles[0].at: the angle is drawn 6.34°, too thin to mark; draw it at least 7°",
  ]);
  // Two angles that share a ray keep their arcs apart.
  const both = sheet(
    { O: [0, 4], A: [6, 4], B: [6, 2], C: [6, 0] },
    {
      lines: [
        ["O", "A"],
        ["O", "B"],
        ["O", "C"],
      ],
      angles: [{ at: ["A", "O", "B"] }, { at: ["B", "O", "C"] }],
    },
  );
  const radii = [...render(both, noto).svg.matchAll(/class="arc" d="M\S+ [^A]+A([\d.]+)/g)];
  assert.ok(Math.abs(Number(radii[0]![1]) - Number(radii[1]![1])) >= 7.9);
});

test("beside squared paper what it shows already is refused, and a mark its points do not bear out", () => {
  const scene = corner([3, 6], [3, 3], {});
  const cases: [Obj, string][] = [
    [{ ...scene, grid: false }, "grid: must be true"],
    [sheet({ A: [1.5, 2], B: [3, 3] }), "points.A[0]: must be a whole number"],
    [sheet({ A: [17, 2], B: [3, 13] }), "points.A[0]: must be from 0 to 16"],
    [sheet({ A: [1, 2], B: [3, 13] }), "points.B[1]: must be from 0 to 12"],
    [
      corner([3, 6], [3, 3], { label: "45°" }),
      'angles[0].label: on squared paper the points make the angle; a label there is "?" alone',
    ],
    [corner([3, 6], [3, 3], { label: "x" }), "angles[0].label: on squared paper the points make"],
    [
      corner([3, 6], [3, 3], { arcs: 2 }),
      "angles[0].arcs: on squared paper an angle takes one arc",
    ],
    // Drawn 89.4°, which reads as a right angle.
    [
      sheet(
        { O: [2, 1], A: [11, 1], C: [11, 2], D: [1, 11] },
        {
          lines: [
            ["O", "A"],
            ["O", "D"],
            ["O", "C"],
          ],
          angles: [{ at: ["C", "O", "D"], right: true }],
        },
      ),
      "angles[0].right: its points do not make a right angle",
    ],
    [
      {
        ...scene,
        parallel: [
          [
            ["O", "A"],
            ["O", "B"],
          ],
        ],
      },
      "parallel: squared paper shows it by its squares; leave it out",
    ],
    [
      { ...scene, lengths: [{ of: ["O", "A"], label: "3 m" }] },
      "lengths: squared paper shows it by its squares; leave it out",
    ],
    [
      sheet(
        { O: [0, 0], A: [7, 1], B: [1, 7], C: [5, 5] },
        {
          lines: [
            ["O", "A"],
            ["O", "B"],
            ["O", "C"],
          ],
          equal: [
            [
              ["O", "A"],
              ["O", "B"],
              ["O", "C"],
            ],
          ],
        },
      ),
      "",
    ],
    [
      sheet(
        { O: [0, 0], A: [8, 0], B: [5, 6] },
        {
          lines: [
            ["O", "A"],
            ["O", "B"],
          ],
          equal: [
            [
              ["O", "A"],
              ["O", "B"],
            ],
          ],
        },
      ),
      "equal[0][1]: OB and OA are not equally long on the paper",
    ],
    [
      sheet({ A: [1, 5], B: [4, 5] }, { shapes: [{ regular: 3, on: ["A", "B"] }] }),
      "shapes[0].regular: on squared paper must be 4",
    ],
    [
      sheet({ A: [4, 2], B: [1, 2] }, { shapes: [{ regular: 4, on: ["A", "B"] }] }),
      "shapes[0]: a corner falls off the paper",
    ],
  ];
  for (const [bad, problem] of cases) {
    const found = check(bad);
    if (problem === "") assert.deepEqual(found, []);
    else
      assert.ok(
        found.some((p) => p.startsWith(problem)),
        `expected "${problem}", got ${JSON.stringify(found)}`,
      );
  }
  // A slanting square stands on the crossings, its corners whole.
  const slanted = sheet(
    { A: [3, 1], B: [5, 2] },
    { shapes: [{ regular: 4, on: ["A", "B"], names: ["C", "D"] }] },
  );
  assert.deepEqual(check(slanted), []);
  assert.match(
    describe(slanted),
    /C stands 4 squares from the left edge of the paper and 4 squares/,
  );
});
