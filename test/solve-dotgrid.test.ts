import assert from "node:assert/strict";
import { test } from "node:test";
import type { DotgridScene } from "../src/kinds/dotgrid.ts";
import { SceneError } from "../src/render.ts";
import { dotgridSolver } from "../src/solve/dotgrid.ts";
import { checkTask, prove } from "../src/solve/index.ts";
import { unread } from "../src/solve/proof.ts";
import { examples, pictures, turns } from "./uses.ts";

const gallery = examples("dotgrid") as DotgridScene[];
const numbers = (...ns: number[]) => ns.map((number) => ({ number }));
const texts = (...ts: string[]) => ts.map((text) => ({ text }));
const refused = (scene: unknown, question: unknown, choices?: unknown[], givens?: unknown) => {
  try {
    prove("dotgrid", scene, question, givens, choices && pictures(choices));
  } catch (error) {
    assert.ok(error instanceof SceneError);
    return [...error.problems];
  }
  assert.fail(`${JSON.stringify(question)} was not refused`);
};
const answer = (scene: unknown, question: unknown, choices?: unknown[]) => {
  const proof = prove("dotgrid", scene, question, undefined, choices && pictures(choices));
  return proof.proved ? proof.answer : proof;
};
type Corners = number[][];
const paper = { kind: "dotgrid", lattice: "square", look: "dots", columns: 5, rows: 5 };
const drawn = (...shapes: object[]) => ({ ...paper, shapes });
const fill = (corners: Corners, k = 0, more: object = {}) => ({
  corners,
  color: k % 2 ? "blue" : "yellow",
  ...more,
});
const cut = (...parts: Corners[]) => drawn(...parts.map((c, k) => fill(c, k)));
const whole = drawn(
  fill([
    [0, 0],
    [4, 0],
    [4, 4],
    [0, 4],
  ]),
);
/** Cuts of the square of 4 by 4, A to E as the topic draws them; C is right for four parts. */
const cuts = [
  cut(
    [
      [0, 0],
      [4, 0],
      [0, 4],
    ],
    [
      [4, 0],
      [4, 4],
      [0, 4],
    ],
  ),
  cut(
    [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ],
    [
      [0, 2],
      [2, 2],
      [2, 4],
      [0, 4],
    ],
    [
      [2, 0],
      [4, 0],
      [4, 4],
      [2, 4],
    ],
  ),
  gallery[32],
  cut(
    [
      [0, 0],
      [2, 0],
      [2, 1],
      [0, 1],
    ],
    [
      [0, 1],
      [2, 1],
      [2, 4],
      [0, 4],
    ],
    [
      [2, 0],
      [4, 0],
      [4, 3],
      [2, 3],
    ],
    [
      [2, 3],
      [4, 3],
      [4, 4],
      [2, 4],
    ],
  ),
  cut(
    [
      [0, 0],
      [4, 0],
      [0, 4],
    ],
    [
      [4, 0],
      [4, 2],
      [2, 2],
    ],
    [
      [2, 2],
      [4, 2],
      [4, 4],
      [0, 4],
    ],
  ),
];

test("the topic's squared paper proves its keys under every order of the options", () => {
  const tasks = [
    { scene: gallery[28], question: { ask: "perimeter" }, options: numbers(12, 5, 10, 8, 14) },
    {
      scene: gallery[29],
      question: { ask: "longest-perimeter" },
      options: [...texts("C", "A", "B"), { text: "They are all as long" }],
    },
    {
      // Four shapes and "they are all as long" make the five options a task needs.
      scene: {
        ...gallery[29]!,
        shapes: [
          ...gallery[29]!.shapes!,
          {
            color: "blue",
            corners: [
              [8, 2],
              [10, 2],
              [10, 4],
              [8, 4],
            ],
            label: "D",
          },
        ],
      },
      question: { ask: "longest-perimeter" },
      options: [...texts("C", "A", "B", "D"), { text: "They are all as long" }],
    },
  ];
  for (const t of tasks)
    for (const turned of turns({ solver: "dotgrid", ...t, key: 0 }))
      assert.deepEqual(checkTask(turned), []);
  const task = { solver: "dotgrid", scene: gallery[31], question: { ask: "right-cut", k: 4 } };
  const offered = pictures(cuts);
  const key = offered.options.findIndex((o) => o.letter === "C");
  for (const turned of turns({ ...task, ...offered, key })) assert.deepEqual(checkTask(turned), []);
});

test("perimeter counts the sides round a shape, by its index or label", () => {
  assert.deepEqual(answer(gallery[29], { ask: "perimeter", shape: "B" }), { number: 10 });
  assert.deepEqual(answer(gallery[29], { ask: "perimeter", shape: 2 }), { number: 14 });
  const proof = prove("dotgrid", gallery[29], { ask: "longest-perimeter" });
  assert.deepEqual(unread(dotgridSolver.facts(gallery[29]!), proof.reads), []);
  const one = prove("dotgrid", gallery[29], { ask: "perimeter", shape: "A" });
  assert.deepEqual(unread(dotgridSolver.facts(gallery[29]!), one.reads), [
    "shapes[1]",
    "shapes[2]",
  ]);
  // The areas a scene carries as facts are not in the picture, so no question has to read them.
  const scene = { ...whole, facts: { areas: [16] } };
  const task = { scene, solver: "dotgrid", options: numbers(8, 15, 16, 17, 20), key: 2 };
  for (const ask of ["perimeter", "area"])
    assert.deepEqual(checkTask({ ...task, question: { ask } }), []);
});

test("right-cut picks the cut into equal parts, of k parts or of any number", () => {
  assert.deepEqual(answer(whole, { ask: "right-cut", k: 4 }, cuts), { letter: "C" });
  assert.deepEqual(answer(whole, { ask: "right-cut", k: 2 }, cuts), { letter: "A" });
  const halves = cut(
    [
      [0, 0],
      [2, 0],
      [2, 4],
      [0, 4],
    ],
    [
      [2, 0],
      [4, 0],
      [4, 4],
      [2, 4],
    ],
  );
  const proof = prove(
    "dotgrid",
    whole,
    { ask: "right-cut" },
    undefined,
    pictures([halves, cuts[4]]),
  );
  assert.deepEqual(proof.proved && proof.answer, { letter: "A" });
  const both = prove(
    "dotgrid",
    whole,
    { ask: "right-cut" },
    undefined,
    pictures([halves, cuts[0]]),
  );
  assert.equal(both.proved, false);
  assert.deepEqual(!both.proved && both.candidates, [{ letter: "A" }, { letter: "B" }]);
  // An L of three squares and its mirror image are equal only when they may be turned over.
  const strip = drawn(
    fill([
      [0, 0],
      [3, 0],
      [3, 2],
      [0, 2],
    ]),
  );
  const ells = cut(
    [
      [0, 0],
      [2, 0],
      [2, 1],
      [1, 1],
      [1, 2],
      [0, 2],
    ],
    [
      [2, 0],
      [3, 0],
      [3, 2],
      [1, 2],
      [1, 1],
      [2, 1],
    ],
  );
  const rows = cut(
    [
      [0, 0],
      [3, 0],
      [3, 1],
      [0, 1],
    ],
    [
      [0, 1],
      [3, 1],
      [3, 2],
      [0, 2],
    ],
  );
  const three = cut(
    [
      [0, 0],
      [1, 0],
      [1, 2],
      [0, 2],
    ],
    [
      [1, 0],
      [2, 0],
      [2, 2],
      [1, 2],
    ],
    [
      [2, 0],
      [3, 0],
      [3, 2],
      [2, 2],
    ],
  );
  assert.deepEqual(answer(strip, { ask: "right-cut", k: 3 }, [ells, rows, three]), {
    letter: "C",
  });
  assert.deepEqual(answer(strip, { ask: "right-cut", k: 2, flip: true }, [ells, three]), {
    letter: "A",
  });
});

test("a question the paper does not fit is refused, saying why", () => {
  const two = drawn(
    fill([
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ]),
    fill(
      [
        [2, 2],
        [4, 2],
        [4, 4],
        [2, 4],
      ],
      1,
    ),
  );
  assert.deepEqual(refused(two, { ask: "perimeter" }), [
    "shapes[1]: touches shapes[0]; their lines would make sides of their own",
    "question.shape: the scene has 2 shapes; name the one asked by its index or label",
  ]);
  const slant = drawn(
    fill([
      [0, 0],
      [2, 0],
      [0, 2],
    ]),
  );
  assert.deepEqual(refused(slant, { ask: "perimeter" }), [
    "shapes[0].corners[1]: its side slants; perimeter counts along the lines",
  ]);
  const nested = drawn(
    fill([
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
    ]),
    fill(
      [
        [1, 1],
        [2, 1],
        [2, 2],
        [1, 2],
      ],
      1,
      { style: "band" },
    ),
  );
  assert.deepEqual(refused(nested, { ask: "perimeter", shape: 0 }), [
    "shapes[1]: touches shapes[0]; their lines would make sides of their own",
  ]);
  assert.deepEqual(refused(gallery[29], { ask: "perimeter", shape: "Z" }), [
    "question.shape: none of shapes is labelled Z",
  ]);
  assert.deepEqual(refused(gallery[28], { ask: "longest-perimeter" }), [
    "shapes: longest-perimeter compares two shapes or more",
    "shapes[0].label: longest-perimeter names a shape by its label; give it one",
  ]);
  const same = drawn(
    fill(
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      0,
      { label: "A" },
    ),
    fill(
      [
        [3, 3],
        [4, 3],
        [4, 4],
        [3, 4],
      ],
      1,
      { label: "A" },
    ),
  );
  assert.deepEqual(refused(same, { ask: "longest-perimeter" }), [
    "shapes: longest-perimeter names a shape by its label, and two shapes share one",
  ]);
  const tie = drawn(
    fill(
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      0,
      { label: "A" },
    ),
    fill(
      [
        [3, 3],
        [4, 3],
        [4, 4],
        [3, 4],
      ],
      1,
      { label: "B" },
    ),
  );
  assert.deepEqual(refused(tie, { ask: "longest-perimeter" }), [
    "shapes: two shapes go 4 round, the longest alike",
  ]);
  const triangles = { ...paper, lattice: "triangle", columns: 4, rows: 4 };
  assert.deepEqual(refused(triangles, { ask: "perimeter" }), [
    "lattice: perimeter reads squared paper, a square lattice",
  ]);
  assert.deepEqual(refused(undefined, { ask: "perimeter" }), [
    "scene: perimeter reads a scene of dotgrid, the shapes on squared paper, and the task has none",
  ]);
  assert.equal(dotgridSolver.solve(undefined, { ask: "perimeter" }, {}).proved, false);
});

test("right-cut is refused for a figure, or options, that make no cut of it", () => {
  assert.deepEqual(refused(two(), { ask: "right-cut", k: 1, flip: "yes" }, cuts), [
    "question.k: must be from 2 to 8",
    "question.flip: must be true or false",
    "shapes: right-cut cuts one figure, and the scene has 2",
  ]);
  const odd = drawn(
    fill(
      [
        [0, 0],
        [3, 0],
        [0, 1],
      ],
      0,
      { label: "F" },
    ),
  );
  assert.deepEqual(refused(odd, { ask: "right-cut" }, cuts), [
    "shapes[0].label: the figure to cut has no label",
    "shapes[0]: has a side along no line of the paper and no line from corner to corner",
  ]);
  const other = { ...cuts[0]!, columns: 6, look: "lines" };
  const marked = cut([
    [0, 0],
    [4, 0],
    [4, 4],
    [0, 4],
  ]);
  (marked.shapes[0] as { label?: string; style?: string }).label = "A";
  (marked.shapes[0] as { label?: string; style?: string }).style = "band";
  assert.deepEqual(refused(whole, { ask: "right-cut" }, [other, marked]), [
    "choices[0].columns: a picture option is drawn on the paper of the figure",
    "choices[0].look: a picture option is drawn on the paper of the figure",
    "choices[1].shapes[0].label: a part of a cut has no label",
    "choices[1].shapes[0].style: a part of a cut is shaded, style fill",
  ]);
  const short = cut([
    [0, 0],
    [4, 0],
    [4, 2],
    [0, 2],
  ]);
  const askew = cut(
    [
      [0, 0],
      [2, 0],
      [0, 1],
    ],
    [
      [2, 0],
      [4, 0],
      [4, 4],
      [0, 4],
      [0, 1],
    ],
  );
  const smaller = drawn(
    fill([
      [0, 0],
      [3, 0],
      [3, 3],
      [0, 3],
    ]),
  );
  assert.deepEqual(refused(smaller, { ask: "right-cut" }, [short, cuts[0]]), [
    "choices[0]: is no cut of the figure: a part reaches outside the figure",
    "choices[1]: is no cut of the figure: a part reaches outside the figure",
  ]);
  assert.deepEqual(refused(whole, { ask: "right-cut" }, [askew, cuts[0]]), [
    "choices[0]: is no cut of the figure: shapes[0] has a side along no line of the paper and no line from corner to corner",
  ]);
  assert.deepEqual(refused(whole, { ask: "right-cut" }, [short, cuts[0]]), [
    "choices[0]: is no cut of the figure: the parts leave a gap in the figure",
  ]);
  const swapped = structuredClone(cuts[0]!) as { shapes: { color: string }[] };
  swapped.shapes.reverse();
  for (const s of swapped.shapes) s.color = "red";
  assert.deepEqual(refused(whole, { ask: "right-cut" }, [cuts[0], swapped]), [
    "choices[1]: looks the same as choices[0]",
  ]);
});

function two() {
  return drawn(
    fill([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]),
    fill(
      [
        [3, 3],
        [4, 3],
        [4, 4],
        [3, 4],
      ],
      1,
    ),
  );
}

const squares = (columns: number, rows: number, ...shapes: object[]) => ({
  kind: "dotgrid",
  lattice: "square",
  look: "lines",
  columns,
  rows,
  shapes,
});
const box = (x: number, y: number, w: number, h: number) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];
const named = (corners: Corners, label: string, k = 0) => fill(corners, k, { label });
const house = squares(
  8,
  7,
  fill([
    [1, 3],
    [3, 1],
    [5, 3],
    [5, 5],
    [1, 5],
  ]),
);
/** A tilted shape of 10 squares, and beside it a square of 4. */
const tilted = [
  [3, 0],
  [4, 3],
  [1, 4],
  [0, 1],
];
const twoShapes = squares(10, 6, named(tilted, "A"), named(box(6, 1, 2, 2), "B", 1));
const threeShapes = squares(
  12,
  6,
  named(box(0, 0, 7, 1), "A"),
  named(
    [
      [9, 0],
      [11, 2],
      [9, 4],
      [7, 2],
    ],
    "B",
    1,
  ),
  named(
    [
      [0, 2],
      [3, 2],
      [3, 3],
      [1, 3],
      [1, 5],
      [0, 5],
    ],
    "C",
  ),
);

test("areas: the squares a shape covers and leaves, the largest shape and how much larger one is", () => {
  const tasks = [
    { scene: house, question: { ask: "area" }, options: numbers(12, 14, 10, 8, 13) },
    {
      scene: house,
      question: { ask: "area", outside: true },
      options: numbers(30, 12, 42, 28, 32),
    },
    {
      scene: threeShapes,
      question: { ask: "largest-area" },
      options: [...texts("B", "A", "C"), { text: "They all cover the same" }],
    },
    {
      scene: twoShapes,
      question: { ask: "larger-by", a: "A", b: "B" },
      options: numbers(6, 10, 12, 8, 4),
    },
  ];
  for (const t of tasks)
    for (const turned of turns({ solver: "dotgrid", ...t, key: 0 }))
      assert.deepEqual(checkTask(turned), [], JSON.stringify(t.question));
  assert.deepEqual(answer(twoShapes, { ask: "area", shape: 1 }), { number: 4 });
  assert.deepEqual(answer(twoShapes, { ask: "area", outside: true }), { number: 45 - 14 });
  // By index or by label the same; a third shape stays unread.
  const proof = prove("dotgrid", threeShapes, { ask: "larger-by", a: 1, b: "C" });
  assert.deepEqual(proof.proved && proof.answer, { number: 3 });
  assert.deepEqual(unread(dotgridSolver.facts(threeShapes as DotgridScene), proof.reads), [
    "shapes[0]",
  ]);
  // The largest may end in a half, and be half a square larger than the next.
  const half = squares(
    8,
    4,
    named(
      [
        [0, 0],
        [3, 0],
        [0, 3],
      ],
      "A",
    ),
    named(box(4, 0, 2, 2), "B", 1),
  );
  assert.deepEqual(answer(half, { ask: "largest-area" }), { text: "A" });
});

test("the area of any slanting shape is what Pick's count of the points inside and on it gives", () => {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  // The points of the paper inside or on a triangle, by the side of each side they lie on.
  const pick = (t: [number, number][]) => {
    const side = ([ax, ay]: number[], [bx, by]: number[], x: number, y: number) =>
      (bx! - ax!) * (y - ay!) - (by! - ay!) * (x - ax!);
    let all = 0;
    for (let x = 0; x < 8; x++)
      for (let y = 0; y < 8; y++) {
        const s = t.map((p, i) => side(p, t[(i + 1) % 3]!, x, y));
        if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) all++;
      }
    const edge = t.reduce((sum, p, i) => {
      const q = t[(i + 1) % 3]!;
      return sum + gcd(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]));
    }, 0);
    return all - edge + edge / 2 - 1;
  };
  let whole = 0;
  for (let a = 1; a < 8; a++)
    for (let b = 0; b < 8; b += 3)
      for (let c = 1; c < 8; c += 2) {
        const t: [number, number][] = [
          [0, b],
          [a, 0],
          [7, c],
        ];
        const want = pick(t);
        if (want <= 0) continue;
        const scene = squares(8, 8, fill(t));
        if (Number.isInteger(want)) {
          whole++;
          assert.deepEqual(answer(scene, { ask: "area" }), { number: want }, JSON.stringify(t));
        } else
          assert.deepEqual(refused(scene, { ask: "area" }), [
            `question.ask: the answer of area is ${want}, no whole number of squares`,
          ]);
      }
  assert.ok(whole > 10);
});

test("an area is refused where shapes meet, a shape is not named, or the answer is no whole number", () => {
  const triangles = { ...paper, lattice: "triangle", columns: 4, rows: 4 };
  for (const question of [
    { ask: "area" },
    { ask: "largest-area" },
    { ask: "larger-by", a: 0, b: 1 },
  ])
    assert.deepEqual(refused(triangles, question), [
      `lattice: ${question.ask} reads squared paper, a square lattice`,
    ]);
  assert.deepEqual(refused(squares(4, 4), { ask: "area", outside: true }), [
    "shapes: area reads a shape, and the paper has none",
  ]);
  assert.deepEqual(refused(twoShapes, { ask: "area" }), [
    "question.shape: the scene has 2 shapes; name the one asked by its index or label",
  ]);
  assert.deepEqual(refused(twoShapes, { ask: "area", shape: "A", outside: true }), [
    "question.shape: outside counts the squares no shape covers; leave shape out",
  ]);
  assert.deepEqual(refused(twoShapes, { ask: "area", outside: 1, shape: "C" }), [
    "question.outside: must be true or false",
    "question.shape: none of shapes is labelled C",
  ]);
  const odd = squares(
    8,
    4,
    fill([
      [0, 0],
      [3, 0],
      [0, 3],
    ]),
  );
  assert.deepEqual(refused(odd, { ask: "area" }), [
    "question.ask: the answer of area is 4.5, no whole number of squares",
  ]);
  assert.deepEqual(refused(odd, { ask: "area", outside: true }), [
    "question.ask: the answer of area is 16.5, no whole number of squares",
  ]);
  const both = squares(
    8,
    4,
    named(
      [
        [0, 0],
        [3, 0],
        [0, 3],
      ],
      "A",
    ),
    named(box(4, 0, 2, 2), "B", 1),
  );
  assert.deepEqual(refused(both, { ask: "larger-by", a: "A", b: "B" }), [
    "question.ask: a covers 0.5 squares more than b, no whole number",
  ]);
  assert.deepEqual(refused(twoShapes, { ask: "larger-by", a: "B", b: "A" }), [
    "question.a: covers 4 squares and b 10; a is the larger one",
  ]);
  assert.deepEqual(refused(twoShapes, { ask: "larger-by", a: "A", b: 0 }), [
    "question.b: names the shape a names; larger-by compares two",
  ]);
  assert.deepEqual(refused(twoShapes, { ask: "larger-by", a: "A" }), [
    "question.b: must be the index of one of shapes, or its label",
  ]);
  assert.deepEqual(refused(house, { ask: "largest-area" }), [
    "shapes: largest-area compares two shapes or more",
    "shapes[0].label: largest-area names a shape by its label; give it one",
  ]);
  const tie = squares(8, 4, named(box(0, 0, 4, 1), "A"), named(box(5, 0, 2, 2), "B", 1));
  assert.deepEqual(refused(tie, { ask: "largest-area" }), [
    "shapes: two shapes cover 4 squares, the most alike",
  ]);
  // Two slanting sides that cross off the points of the paper, a corner on a slanting side, a shape inside.
  const band = { style: "band" };
  for (const other of [
    [
      [3, 1],
      [6, 1],
      [3, 3],
    ],
    [
      [2, 1],
      [6, 1],
      [6, 0],
    ],
    [
      [1, 1],
      [2, 2],
      [1, 3],
    ],
  ])
    assert.deepEqual(
      refused(
        squares(
          8,
          6,
          fill(
            [
              [0, 0],
              [4, 2],
              [0, 4],
            ],
            0,
            band,
          ),
          fill(other, 1, band),
        ),
        { ask: "area", outside: true },
      ),
      ["shapes[1]: touches shapes[0]; shapes to measure lie apart"],
      JSON.stringify(other),
    );
});
