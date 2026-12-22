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
